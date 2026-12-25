import type { Context } from 'hono';
import type { PasteTtlOption } from '../../shared/types.js';
import { isValidEmail, isValidPasteId, MAX_PASTE_CONTENT_LENGTH, MAX_PASTE_NAME_LENGTH, normalizeEmail, normalizeTags } from '../../shared/validation.js';
import { requireSession } from '../middleware/auth.js';
import { canEdit, canManageState, getOwner, getSharedWith, isAdmin } from '../services/pasteAccess.js';
import { type getPaste, getPasteMetadata, type PasteStatePatch, updatePaste, updatePasteState } from '../services/pastes.js';
import { invalidateCache, updatePasteInCache } from '../services/pastesCache.js';
import { getUser } from '../services/users.js';
import { checkQuotaBeforeUpdate, checkQuotaBeforeVisibilityChange, parseVisibility, VALID_TTL_OPTIONS } from './pasteQuota.js';

export async function handlePatchPaste(c: Context): Promise<Response> {
  const auth = await requireSession(c);
  if (auth instanceof Response) return auth;
  const id = c.req.param('id');
  if (!isValidPasteId(id)) return c.json({ message: 'Invalid ID' }, 400);
  const meta = await getPasteMetadata(id);
  if (!meta) return c.json({ message: 'Paste not found' }, 404);
  if (!canEdit(meta, auth)) return c.json({ error: 'You do not have access to this paste' }, 403);

  const { name, content, tags: bodyTags, version, visibility, ttl, owner: bodyOwner } = ((await c.req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
  const patch: { name?: string; content?: string; tags?: string[]; expectedVersion?: number } = {};
  const statePatch: PasteStatePatch = {};
  if (bodyTags !== undefined) patch.tags = normalizeTags(bodyTags);

  if (name !== undefined) {
    if (typeof name !== 'string') return c.json({ message: 'Invalid name' }, 400);
    if (name.trim().length > MAX_PASTE_NAME_LENGTH) return c.json({ message: `Name cannot exceed ${MAX_PASTE_NAME_LENGTH} characters` }, 400);
    patch.name = name.trim();
  }
  if (content !== undefined) {
    if (typeof content !== 'string' || !content) return c.json({ message: 'Invalid content' }, 400);
    if (content.length > MAX_PASTE_CONTENT_LENGTH) return c.json({ message: 'Paste content is too large' }, 413);
    const qe = await checkQuotaBeforeUpdate(meta, content);
    if (qe) return c.json({ message: qe, error: qe }, 403);
    patch.content = content;
  }
  if (version !== undefined) {
    if (typeof version !== 'number' || !Number.isInteger(version) || version < 0) return c.json({ message: 'Invalid version' }, 400);
    patch.expectedVersion = version;
  }
  if (visibility !== undefined) {
    const parsed = parseVisibility(visibility);
    if (!parsed) return c.json({ message: 'visibility must be "public" or "private"' }, 400);
    statePatch.visibility = parsed;
  }
  if (ttl !== undefined) {
    if (typeof ttl !== 'string' || !VALID_TTL_OPTIONS.has(ttl as PasteTtlOption)) return c.json({ message: 'ttl must be 1h, 24h, 7d, 30d, burn, or permanent' }, 400);
    statePatch.ttl = ttl as PasteTtlOption;
  }
  if (bodyOwner !== undefined) {
    if (!isAdmin(auth)) return c.json({ message: 'Only an administrator can reassign ownership' }, 403);
    if (bodyOwner === null || bodyOwner === '') statePatch.owner = null;
    else {
      if (!isValidEmail(bodyOwner)) return c.json({ message: 'A valid owner email is required' }, 400);
      const target = normalizeEmail(bodyOwner);
      if (!(await getUser(target))) return c.json({ message: 'No user account exists with that email' }, 404);
      statePatch.owner = target;
    }
  }
  const wantsState = Object.keys(statePatch).length > 0;
  if (wantsState && !canManageState(meta, auth)) return c.json({ message: 'Only the owner or an administrator can change visibility, expiration, or ownership.' }, 403);
  if ((statePatch.ttl ? statePatch.ttl === 'permanent' : meta.permanent) && !(patch.name ?? meta.name ?? '').trim()) {
    return c.json({ message: 'Name is required for permanent pastes' }, 400);
  }
  if (statePatch.visibility && statePatch.visibility !== meta.visibility) {
    const vqe = await checkQuotaBeforeVisibilityChange(statePatch.owner !== undefined ? statePatch.owner : meta.owner, statePatch.visibility);
    if (vqe) return c.json({ message: vqe, error: vqe }, 403);
  }
  if (patch.name === undefined && patch.content === undefined && patch.tags === undefined && !wantsState) return c.json({ message: 'No changes provided' }, 400);

  let updated = null as Awaited<ReturnType<typeof getPaste>>;
  if (patch.name !== undefined || patch.content !== undefined || patch.tags !== undefined) {
    const result = await updatePaste(id, patch);
    if (result.status === 'not_found') return c.json({ message: 'Paste not found' }, 404);
    if (result.status === 'conflict') {
      return c.json({ error: 'This paste was changed by someone else while you were editing it.', paste: { id, name: result.paste.name ?? '', content: result.paste.content, version: result.paste.version, updatedAt: result.paste.updatedAt ?? null } }, 409);
    }
    updated = result.paste;
  }
  if (wantsState) {
    const sr = await updatePasteState(id, statePatch);
    if (sr.status === 'not_found') return c.json({ message: 'Paste not found' }, 404);
    if (sr.status === 'invalid') return c.json({ message: sr.message }, 400);
    updated = updated ? { ...updated, ...sr.paste, content: updated.content, name: updated.name, version: updated.version } : sr.paste;
  }
  invalidateCache();
  const fp = updated!;
  try { updatePasteInCache(id, fp); } catch { invalidateCache(); }
  return c.json({
    success: true,
    paste: { id, name: fp.name ?? '', content: fp.content, tags: fp.tags ?? [], owner: getOwner(fp), sharedWith: getSharedWith(fp), permanent: fp.permanent, visibility: fp.visibility ?? 'public', burnAfterRead: Boolean(fp.burnAfterRead), expiresAt: fp.expiresAt ?? null, version: fp.version, updatedAt: fp.updatedAt ?? null },
  });
}
