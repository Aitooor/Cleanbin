import crypto from 'node:crypto';
import type { Context } from 'hono';
import type { PasteTtlOption } from '../../shared/types.js';
import { isValidCustomSlug, isValidPasteId, MAX_PASTE_CONTENT_LENGTH, MAX_PASTE_NAME_LENGTH, normalizeCustomSlug, normalizeEmail } from '../../shared/validation.js';
import { getOptionalActiveSession } from '../middleware/auth.js';
import { resolveOrigin } from '../services/auth.js';
import { canView } from '../services/pasteAccess.js';
import { createPaste, getPaste, getPasteMetadata } from '../services/pastes.js';
import { addPasteToCache, invalidateCache, removePasteFromCache } from '../services/pastesCache.js';
import { checkQuotaBeforeCreate, hasExplicitBearerHeader, parseVisibility, VALID_TTL_OPTIONS } from './pasteQuota.js';

export async function handleCliRawUpload(c: Context): Promise<Response> {
  const session = await getOptionalActiveSession(c);
  if (hasExplicitBearerHeader(c) && !session) return c.text('Invalid or revoked API token\n', 401);
  const content = await c.req.text().catch(() => '');
  if (!content) return c.text('Content is required\n', 400);
  if (content.length > MAX_PASTE_CONTENT_LENGTH) return c.text('Paste content is too large\n', 413);

  const rawTtl = (c.req.header('x-ttl') || c.req.query('ttl') || '').trim().toLowerCase();
  if (rawTtl && !VALID_TTL_OPTIONS.has(rawTtl as PasteTtlOption)) {
    return c.text('Invalid TTL (use 1h, 24h, 7d, 30d, burn, or permanent)\n', 400);
  }
  const ttlOption = rawTtl ? (rawTtl as PasteTtlOption) : undefined;
  if (ttlOption === 'permanent' && !session) return c.text('Authentication required for permanent pastes (Authorization: Bearer cb_...)\n', 401);

  const rawVisibility = (c.req.header('x-visibility') || c.req.query('visibility') || '').trim();
  const visibility = parseVisibility(rawVisibility) ?? 'public';
  if (rawVisibility && !parseVisibility(rawVisibility)) return c.text('Invalid visibility (use public or private)\n', 400);
  if (visibility === 'private' && !session) return c.text('Authentication required for private pastes (Authorization: Bearer cb_...)\n', 401);

  const permanent = Boolean(session && ttlOption === 'permanent');
  const owner = session ? normalizeEmail(session.email) : null;
  const filenameParam = c.req.param('filename') ? decodeURIComponent(c.req.param('filename')!) : '';
  let trimmedName = (c.req.header('x-name') || c.req.query('name') || filenameParam || '').trim();
  if (permanent && !trimmedName) trimmedName = `cli-${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;
  trimmedName = trimmedName.slice(0, MAX_PASTE_NAME_LENGTH);

  const slug = normalizeCustomSlug(c.req.header('x-slug') || c.req.query('slug'));
  if (slug) {
    if (!session) return c.text('Authentication required for custom links (Authorization: Bearer cb_...)\n', 401);
    if (!isValidCustomSlug(slug)) return c.text('Invalid custom link (3-48 lowercase chars: a-z, 0-9, -, _)\n', 400);
    if (await getPasteMetadata(slug)) return c.text('This custom link is already taken\n', 409);
  }
  const quotaError = await checkQuotaBeforeCreate(owner, session?.role ?? null, content, visibility);
  if (quotaError) return c.text(`${quotaError}\n`, 403);

  const id = slug || crypto.randomUUID();
  const created = await createPaste(id, content, trimmedName, permanent, owner, { ttl: ttlOption, burnAfterRead: !permanent && ttlOption === 'burn', visibility });
  try { addPasteToCache(created); } catch { invalidateCache(); }
  c.header('Content-Type', 'text/plain; charset=utf-8');
  c.header('Cache-Control', 'no-store');
  return c.body(`${resolveOrigin(c)}/${id}\n`, 201);
}

export async function handleGetRaw(c: Context): Promise<Response> {
  const id = c.req.param('id');
  if (!isValidPasteId(id)) return c.text('Invalid paste ID\n', 400);
  const [meta, session] = await Promise.all([getPasteMetadata(id), getOptionalActiveSession(c)]);
  if (!meta || !canView(meta, session)) return c.text('Paste not found\n', 404);
  const paste = await getPaste(id, { touch: true });
  if (!paste) return c.text('Paste not found\n', 404);
  if (paste.burned) removePasteFromCache(id);
  if (paste.content.startsWith('cb-e2ee:v1:') || paste.content.startsWith('cb-e2ee:v2p:')) {
    return c.text('This paste is end-to-end encrypted in the browser and cannot be decrypted by the server.\n', 400);
  }
  c.header('Content-Type', 'text/plain; charset=utf-8');
  c.header('Cache-Control', 'no-store');
  c.header('X-Content-Type-Options', 'nosniff');
  return c.body(paste.content);
}
