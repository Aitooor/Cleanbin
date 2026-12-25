import type { Context } from 'hono';
import { isValidEmail, isValidPasteId, normalizeEmail } from '../../shared/validation.js';
import { requireSession } from '../middleware/auth.js';
import { canEdit, getOwner, getSharedWith, isAdmin, isOwner } from '../services/pasteAccess.js';
import { getPasteMetadata, updatePaste } from '../services/pastes.js';
import { updatePasteInCache } from '../services/pastesCache.js';
import { heartbeat } from '../services/presence.js';
import { getUser } from '../services/users.js';

export async function handleSharePaste(c: Context): Promise<Response> {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const id = c.req.param('id');
  if (!isValidPasteId(id)) return c.json({ message: 'Invalid ID' }, 400);
  const meta = await getPasteMetadata(id);
  if (!meta) return c.json({ message: 'Paste not found' }, 404);
  if (!isAdmin(auth) && !isOwner(meta, auth.email)) {
    return c.json({ error: 'Only the owner or an admin can manage access', message: 'Forbidden' }, 403);
  }
  const { email, action } = ((await c.req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
  if (!isValidEmail(email)) return c.json({ message: 'A valid email is required' }, 400);
  if (action !== 'add' && action !== 'remove') return c.json({ message: 'Action must be "add" or "remove"' }, 400);

  const target = normalizeEmail(email);
  const owner = getOwner(meta);
  if (action === 'add') {
    if (!(await getUser(target))) return c.json({ message: 'No user account exists with that email' }, 404);
    if (owner !== null && owner === target) return c.json({ message: 'The owner already has access' }, 400);
  }
  const shared = new Set(getSharedWith(meta));
  if (action === 'add') shared.add(target);
  else shared.delete(target);
  if (owner !== null) shared.delete(owner);

  const result = await updatePaste(id, { sharedWith: [...shared] });
  if (result.status === 'not_found') return c.json({ message: 'Paste not found' }, 404);
  if (result.status === 'conflict') return c.json({ error: 'The paste changed, please retry' }, 409);
  updatePasteInCache(id, { sharedWith: getSharedWith(result.paste) });
  return c.json({ sharedWith: getSharedWith(result.paste), owner: getOwner(result.paste) });
}

export async function handlePastePresence(c: Context): Promise<Response> {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const id = c.req.param('id');
  if (!isValidPasteId(id)) return c.json({ message: 'Invalid ID' }, 400);
  const meta = await getPasteMetadata(id);
  if (!meta) return c.json({ message: 'Paste not found' }, 404);
  if (!canEdit(meta, auth)) return c.json({ error: 'You do not have access to this paste' }, 403);
  return c.json({ self: normalizeEmail(auth.email), editors: heartbeat(id, auth.email) });
}
