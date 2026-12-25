import crypto from 'node:crypto';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { PasteTtlOption } from '../../shared/types.js';
import { isValidCustomSlug, isValidPasteId, MAX_PASTE_CONTENT_LENGTH, MAX_PASTE_NAME_LENGTH, normalizeCustomSlug, normalizeEmail } from '../../shared/validation.js';
import { getConfig } from '../config.js';
import { getOptionalActiveSession, requireSession } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { canEdit, canManageState, canView, getOwner, getSharedWith } from '../services/pasteAccess.js';
import { createPaste, deletePaste, getPaste, getPasteMetadata } from '../services/pastes.js';
import { addPasteToCache, invalidateCache, removePasteFromCache } from '../services/pastesCache.js';
import { handlePatchPaste } from './pastePatch.js';
import { checkQuotaBeforeCreate, hasExplicitBearerHeader, parseVisibility, VALID_TTL_OPTIONS } from './pasteQuota.js';
import { handleCliRawUpload, handleGetRaw } from './pasteRaw.js';
import { handleGetRevision, handleListRevisions } from './pasteRevisions.js';
import { handlePastePresence, handleSharePaste } from './pasteShare.js';

export const pasteRoutes = new Hono();
const createLimiter = rateLimit({ name: 'create-paste', windowMs: 60_000, limit: () => getConfig().rateLimit.pastePerMin });
const jsonBody1Mb = bodyLimit({ maxSize: 1_100_000, onError: (c) => c.json({ message: 'Paste content is too large' }, 413) });
const rawBody1Mb = bodyLimit({ maxSize: 1_100_000, onError: (c) => c.text('Paste content is too large\n', 413) });

pasteRoutes.post('/raw', createLimiter, rawBody1Mb, handleCliRawUpload);
pasteRoutes.put('/raw', createLimiter, rawBody1Mb, handleCliRawUpload);
pasteRoutes.put('/raw/:filename', createLimiter, rawBody1Mb, handleCliRawUpload);
pasteRoutes.post('/api/raw', createLimiter, rawBody1Mb, handleCliRawUpload);

pasteRoutes.post('/api/paste', createLimiter, jsonBody1Mb, async (c) => {
  const session = await getOptionalActiveSession(c);
  if (hasExplicitBearerHeader(c) && !session) return c.json({ message: 'Invalid or revoked API token' }, 401);
  const { content, name, permanent: bodyPerm, ttl: bodyTtl, burnAfterRead: bodyBurn, visibility: bodyVis, slug: bodySlug } = ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  if (typeof content !== 'string' || !content) return c.json({ message: 'Content is required' }, 400);
  if (content.length > MAX_PASTE_CONTENT_LENGTH) return c.json({ message: 'Paste content is too large' }, 413);
  const slug = normalizeCustomSlug(bodySlug);
  if (slug) {
    if (!session) return c.json({ message: 'Sign in to use custom links.' }, 401);
    if (!isValidCustomSlug(slug)) return c.json({ message: 'Custom link must be 3-48 lowercase chars (a-z, 0-9, -, _) and not reserved.' }, 400);
    if (await getPasteMetadata(slug)) return c.json({ message: 'This custom link is already taken.' }, 409);
  }
  const ttlOption = typeof bodyTtl === 'string' && VALID_TTL_OPTIONS.has(bodyTtl as PasteTtlOption) ? (bodyTtl as PasteTtlOption) : undefined;
  if (bodyVis !== undefined && !parseVisibility(bodyVis)) return c.json({ message: 'visibility must be "public" or "private"' }, 400);
  const visibility = parseVisibility(bodyVis) ?? 'public';
  if (visibility === 'private' && !session) return c.json({ message: 'Sign in to create private pastes.' }, 401);
  const permanent = Boolean(session && (ttlOption === 'permanent' || (ttlOption === undefined && bodyPerm !== false && bodyPerm !== 'false' && bodyBurn !== true)));
  const burnAfterRead = !permanent && (bodyBurn === true || ttlOption === 'burn');
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  if (trimmedName.length > MAX_PASTE_NAME_LENGTH) return c.json({ message: `Name cannot exceed ${MAX_PASTE_NAME_LENGTH} characters.` }, 400);
  if (permanent && !trimmedName) return c.json({ message: 'Name is required for permanent pastes.' }, 400);
  const owner = session ? normalizeEmail(session.email) : null;
  const qe = await checkQuotaBeforeCreate(owner, session?.role ?? null, content, visibility);
  if (qe) return c.json({ message: qe, error: qe }, 403);
  const id = slug || crypto.randomUUID();
  const created = await createPaste(id, content, trimmedName, permanent, owner, { ttl: ttlOption, burnAfterRead, visibility });
  try { addPasteToCache(created); } catch { invalidateCache(); }
  return c.json({ id, burnAfterRead, visibility }, 201);
});

pasteRoutes.get('/api/paste', async (c) => {
  const id = c.req.query('id');
  if (!isValidPasteId(id)) return c.json({ message: 'Invalid ID' }, 400);
  const [meta, session] = await Promise.all([getPasteMetadata(id), getOptionalActiveSession(c)]);
  if (!meta || !canView(meta, session)) return c.json({ message: 'Paste not found' }, 404);
  if (meta.burnAfterRead) return c.json({ message: 'One-time pastes cannot be preloaded without opening them' }, 403);
  const paste = await getPaste(id, { touch: false });
  return paste ? c.json({ id, content: paste.content, name: paste.name ?? '', permanent: paste.permanent }) : c.json({ message: 'Paste not found' }, 404);
});

pasteRoutes.get('/raw/:id', handleGetRaw);
pasteRoutes.get('/api/paste/:id', async (c) => {
  const id = c.req.param('id');
  if (!isValidPasteId(id)) return c.json({ message: 'Invalid ID' }, 400);
  const [meta, session] = await Promise.all([getPasteMetadata(id), getOptionalActiveSession(c)]);
  if (!meta || !canView(meta, session)) return c.json({ error: 'Paste not found', message: 'Paste not found' }, 404);
  if (meta.burnAfterRead && (c.req.query('touch') !== '1' || c.req.query('confirmBurn') === '0')) return c.json({ content: '', name: '', permanent: false, visibility: meta.visibility, burnAfterRead: true, requiresReveal: true, burned: false, expiresAt: meta.expiresAt, owner: null, sharedWith: [], canEdit: false, canManageState: false, version: meta.version, createdAt: meta.createdAt, updatedAt: meta.updatedAt });
  const paste = await getPaste(id, { touch: c.req.query('touch') === '1' });
  if (!paste) return c.json({ error: 'Paste not found', message: 'Paste not found' }, 404);
  if (paste.burned) removePasteFromCache(id);
  const editable = !paste.burned && canEdit(paste, session);
  return c.json({ content: paste.content, name: paste.name ?? '', permanent: paste.permanent, visibility: paste.visibility ?? 'public', burnAfterRead: Boolean(paste.burnAfterRead), burned: Boolean(paste.burned), expiresAt: paste.permanent || paste.burned ? null : paste.expiresAt ?? null, owner: editable ? getOwner(paste) : null, sharedWith: editable ? getSharedWith(paste) : [], canEdit: editable, canManageState: !paste.burned && canManageState(paste, session), version: paste.version, createdAt: paste.createdAt ?? null, updatedAt: paste.updatedAt ?? paste.createdAt ?? null });
});

pasteRoutes.delete('/api/paste/:id', async (c) => {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const id = c.req.param('id');
  if (!isValidPasteId(id)) return c.json({ message: 'Invalid ID' }, 400);
  const meta = await getPasteMetadata(id);
  if (!meta) return c.json({ message: 'Paste not found' }, 404);
  if (!canEdit(meta, auth)) return c.json({ error: 'You do not have access to this paste' }, 403);
  await deletePaste(id);
  try { removePasteFromCache(id); } catch { invalidateCache(); }
  return c.json({ success: true });
});

pasteRoutes.patch('/api/paste/:id', jsonBody1Mb, handlePatchPaste);
pasteRoutes.get('/api/paste/:id/revisions', handleListRevisions);
pasteRoutes.get('/api/paste/:id/revisions/:version', handleGetRevision);
pasteRoutes.post('/api/paste/:id/share', handleSharePaste);
pasteRoutes.post('/api/paste/:id/presence', handlePastePresence);
