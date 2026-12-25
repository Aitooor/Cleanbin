import type { PasteFilterRule, PasteTtlOption, PasteVisibility } from '../../shared/types';
import { isValidCustomSlug, normalizeCustomSlug } from '../../shared/validation';
import { decoratePaste, filterPastesList } from './pastesFilter';
import { type DemoPaste, demoState, estimateCompressedBytes, jsonResponse, parseJson, randomShortId } from './state';

function checkDemoCreateQuota(content: string, visibility: PasteVisibility): string | null {
  const user = demoState.currentUser;
  if (!user || user.role === 'admin') return null;
  const owned = Array.from(demoState.pastes.values()).filter((p) => p.owner === user.email);
  if (demoState.maxPastesPerUser > 0 && owned.length >= demoState.maxPastesPerUser) return `Paste limit reached (${demoState.maxPastesPerUser} pastes max).`;
  const priv = owned.filter((p) => p.visibility === 'private').length;
  if (visibility === 'private' && demoState.maxPrivatePastesPerUser > 0 && priv >= demoState.maxPrivatePastesPerUser) return `Private paste limit reached (${demoState.maxPrivatePastesPerUser} max).`;
  if (visibility === 'public' && demoState.maxPublicPastesPerUser > 0 && owned.length - priv >= demoState.maxPublicPastesPerUser) return `Public paste limit reached (${demoState.maxPublicPastesPerUser} max).`;
  if (demoState.maxStorageMbPerUser > 0 && owned.reduce((a, p) => a + estimateCompressedBytes(p.content), 0) + estimateCompressedBytes(content) > Math.round(demoState.maxStorageMbPerUser * 1024 * 1024)) {
    return `Disk quota reached (${demoState.maxStorageMbPerUser} MB max on disk).`;
  }
  return null;
}

export async function handleDemoPastes(url: URL, method: string, init?: RequestInit): Promise<Response | null> {
  const path = url.pathname;
  if (path === '/api/paste' && method === 'GET') {
    const found = demoState.pastes.get(url.searchParams.get('id') || '');
    if (!found) return jsonResponse({ message: 'Paste not found' }, 404);
    if (found.burnAfterRead) return jsonResponse({ message: 'One-time pastes cannot be preloaded without opening them' }, 403);
    return jsonResponse({ id: found.id, content: found.content, name: found.name, permanent: found.permanent });
  }
  if (path === '/api/paste' && method === 'POST') {
    const body = await parseJson(init);
    const content = typeof body.content === 'string' ? body.content : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const ttl = (typeof body.ttl === 'string' ? body.ttl : undefined) as PasteTtlOption | undefined;
    const visibility: PasteVisibility = body.visibility === 'private' && demoState.currentUser ? 'private' : 'public';
    const permanent = Boolean(demoState.currentUser && (ttl === 'permanent' || (ttl === undefined && body.permanent !== false && body.permanent !== 'false' && body.burnAfterRead !== true)));
    const burnAfterRead = !permanent && (body.burnAfterRead === true || ttl === 'burn');
    if (!content.trim()) return jsonResponse({ message: 'Content cannot be empty' }, 400);
    if (permanent && !name) return jsonResponse({ message: 'Name is required for permanent pastes.' }, 400);
    const slug = normalizeCustomSlug(body.slug);
    if (slug) {
      if (!demoState.currentUser) return jsonResponse({ message: 'Sign in to use custom links.' }, 401);
      if (!isValidCustomSlug(slug)) return jsonResponse({ message: 'Custom link must be 3-48 lowercase chars (a-z, 0-9, -, _) and not reserved.' }, 400);
      if (demoState.pastes.has(slug)) return jsonResponse({ message: 'This custom link is already taken.' }, 409);
    }
    const qe = checkDemoCreateQuota(content, visibility);
    if (qe) return jsonResponse({ message: qe }, 403);
    let id = slug || randomShortId();
    if (!slug) while (demoState.pastes.has(id)) id = randomShortId();
    const ttlMs = ttl === '1h' ? 3_600_000 : ttl === '24h' ? 86_400_000 : ttl === '7d' || burnAfterRead ? 7 * 86_400_000 : 30 * 86_400_000;
    const nowIso = new Date().toISOString();
    const rec: DemoPaste = { id, name, content, permanent, visibility, burnAfterRead, createdAt: nowIso, updatedAt: nowIso, ...(permanent ? {} : { expiresAt: new Date(Date.now() + ttlMs).toISOString() }), owner: demoState.currentUser ? demoState.currentUser.email : null, sharedWith: [], version: 1 };
    demoState.pastes.set(id, rec);
    return jsonResponse({ id, burnAfterRead, visibility }, 201);
  }
  if (path === '/api/pastes/presence') return jsonResponse({ editors: {} });
  if (path === '/api/pastes' && method === 'GET') {
    let filterRules: PasteFilterRule[] | undefined;
    try { const p = url.searchParams.get('filterRules') ? JSON.parse(url.searchParams.get('filterRules')!) : undefined; if (Array.isArray(p)) filterRules = p; } catch { filterRules = undefined; }
    const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(1000, Math.max(1, Number.parseInt(url.searchParams.get('limit') || '50', 10) || 50));
    const matched = filterPastesList({ scope: url.searchParams.get('scope') || 'all', type: url.searchParams.get('type') || undefined, filter: url.searchParams.get('filter') || undefined, filterField: url.searchParams.get('filterField') || undefined, filterRules, matchMode: url.searchParams.get('matchMode') || 'AND', sort: url.searchParams.get('sort') || undefined, dir: url.searchParams.get('dir') || 'desc' });
    const slice = matched.slice((page - 1) * limit, page * limit);
    const items = url.searchParams.get('ids_only') === '1' ? slice.map((p) => ({ id: p.id, name: p.name, permanent: p.permanent, owner: p.owner, mine: Boolean(demoState.currentUser && p.owner === demoState.currentUser.email) })) : slice.map(decoratePaste);
    return jsonResponse({ total: matched.length, page, limit, items, truncated: false });
  }
  if (path === '/api/pastes' && method === 'DELETE') {
    const body = await parseJson(init);
    const ids = Array.isArray(body.ids) && body.ids.length > 0 ? body.ids.map(String) : filterPastesList({ scope: (body.scope as string) || url.searchParams.get('scope') || 'all', type: (body.type as string) || url.searchParams.get('type') || undefined, filter: typeof body.filter === 'string' ? body.filter : undefined, filterField: typeof body.filterField === 'string' ? body.filterField : undefined, filterRules: Array.isArray(body.filterRules) ? (body.filterRules as PasteFilterRule[]) : undefined, matchMode: (body.matchMode as string) || url.searchParams.get('matchMode') || 'AND' }).map((p) => p.id);
    const deleted = ids.filter((id) => demoState.pastes.delete(id));
    return jsonResponse({ deleted: deleted.length, ids: deleted });
  }
  return null;
}
