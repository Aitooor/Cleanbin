import { Hono } from 'hono';
import { isValidEmail } from '../../shared/validation.js';
import { requireAdmin } from '../middleware/auth.js';
import { revokeUserApiTokens } from '../services/apiTokens.js';
import { resolveOrigin } from '../services/auth.js';
import { buildSetupUrl } from '../services/invites.js';
import { sendInvitationEmail } from '../services/mailer.js';
import { deletePasskey, hasPasskey } from '../services/passkeys.js';
import { getAllUsersPasteUsage } from '../services/pastes.js';
import { revokeUserSessions } from '../services/sessions.js';
import {
  createUser,
  deleteUser,
  ImmutableUserError,
  listUsers,
  UserExistsError,
  UserNotFoundError,
  UserValidationError,
} from '../services/users.js';
import { handleUserPatch, parseLimit, parseRole } from './usersPatch.js';

export const usersRoutes = new Hono();

usersRoutes.get('/api/users', async (c) => {
  const admin = await requireAdmin(c);
  if (admin instanceof Response) return admin;
  const [users, usageByOwner] = await Promise.all([listUsers(), getAllUsersPasteUsage()]);
  const list = await Promise.all(
    users.map(async (u) => {
      const usage = u.email ? usageByOwner.get(u.email.toLowerCase()) : undefined;
      return { ...u, hasPasskey: u.email ? await hasPasskey(u.email) : false, pasteCount: usage?.pasteCount ?? 0, storedBytes: usage?.storedBytes ?? 0 };
    })
  );
  return c.json(list);
});

usersRoutes.post('/api/users', async (c) => {
  const admin = await requireAdmin(c);
  if (admin instanceof Response) return admin;
  const body = ((await c.req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
  if (!isValidEmail(body.email)) return c.json({ message: 'A valid email is required' }, 400);
  const role = parseRole(body.role);
  if (!role) return c.json({ message: 'Role must be "admin" or "user"' }, 400);
  const limit = body.permanentDeleteLimit === undefined ? 0 : parseLimit(body.permanentDeleteLimit);
  if (limit === null) return c.json({ message: 'permanentDeleteLimit must be an integer greater than or equal to 0' }, 400);
  try {
    const { user, inviteToken } = await createUser({ email: body.email, role, permanentDeleteLimit: limit });
    let emailSent = false;
    let setupUrl: string | undefined;
    if (inviteToken) {
      const url = buildSetupUrl(inviteToken, resolveOrigin(c));
      const delivery = await sendInvitationEmail(user.email, url);
      emailSent = delivery.sent;
      if (!delivery.sent) setupUrl = url;
    }
    return c.json({ ...user, emailSent, ...(setupUrl ? { setupUrl } : {}) }, 201);
  } catch (error) {
    if (error instanceof UserExistsError) return c.json({ message: error.message }, 409);
    if (error instanceof UserValidationError) return c.json({ message: error.message }, 400);
    return c.json({ message: 'Internal server error' }, 500);
  }
});

usersRoutes.patch('/api/users/:email', async (c) => {
  const admin = await requireAdmin(c);
  if (admin instanceof Response) return admin;
  const email = decodeURIComponent(c.req.param('email') || '').trim();
  if (!email) return c.json({ message: 'Email is required' }, 400);
  try {
    return await handleUserPatch(c, email, ((await c.req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>);
  } catch (error) {
    if (error instanceof ImmutableUserError) return c.json({ message: error.message }, 403);
    if (error instanceof UserNotFoundError) return c.json({ message: error.message }, 404);
    if (error instanceof UserValidationError) return c.json({ message: error.message }, 400);
    return c.json({ message: 'Internal server error' }, 500);
  }
});

usersRoutes.delete('/api/users/:email', async (c) => {
  const admin = await requireAdmin(c);
  if (admin instanceof Response) return admin;
  const email = decodeURIComponent(c.req.param('email') || '').trim();
  if (!email) return c.json({ message: 'Email is required' }, 400);
  try {
    await deleteUser(email);
    await Promise.all([deletePasskey(email), revokeUserSessions(email), revokeUserApiTokens(email)]);
    return c.json({ message: 'User deleted' });
  } catch (error) {
    if (error instanceof ImmutableUserError) return c.json({ message: error.message }, 403);
    if (error instanceof UserNotFoundError) return c.json({ message: error.message }, 404);
    return c.json({ message: 'Internal server error' }, 500);
  }
});
