import { Hono } from 'hono';
import type { PasteFilterRule, PasteRecord } from '../../shared/types.js';
import { isValidPasteId, normalizeEmail } from '../../shared/validation.js';
import { requireSession } from '../middleware/auth.js';
import { canEdit, resolveScope, selectVisible } from '../services/pasteAccess.js';
import { deletePaste, getAllPastes, getPasteMetadata } from '../services/pastes.js';
import { getCachedPage, invalidateCache, removePasteFromCache } from '../services/pastesCache.js';
import { activeEntriesFor } from '../services/presence.js';
import { getPermanentDeleteLimit } from '../services/users.js';
import { filterPastesByType, matchesFilterRules, matchesSimpleFilter, sortPastesForListing, withPasteAccess } from './pastesFilter.js';

export const pastesRoutes = new Hono();
pastesRoutes.get('/api/pastes', async (c) => {
  const viewer = await requireSession(c);
  if (viewer instanceof Response) return viewer;
  const scope = resolveScope(c.req.query('scope') || undefined, viewer);
  const page = Math.max(1, Number.parseInt(c.req.query('page') || '1', 10) || 1);
  const limit = Math.min(1000, Math.max(1, Number.parseInt(c.req.query('limit') || '50', 10) || 50));
  const idsOnly = c.req.query('ids_only') === '1';
  const filter = c.req.query('filter') || undefined;
  const sort = c.req.query('sort') || undefined;
  const type = c.req.query('type') || undefined;
  let filterRules: PasteFilterRule[] | undefined;
  try {
    const parsed = c.req.query('filterRules') ? JSON.parse(c.req.query('filterRules')!) : undefined;
    if (Array.isArray(parsed)) filterRules = parsed;
  } catch { filterRules = undefined; }
  const hasRules = Array.isArray(filterRules) && filterRules.length > 0;
  const hasQuery = !!filter?.trim() || hasRules || !!sort || (!!type && type !== 'all');
  c.header('Cache-Control', 'no-store');
  if (!hasQuery && scope === 'all' && viewer.role === 'admin' && !idsOnly) {
    const result = await getCachedPage(page, limit, c.req.query('force') === '1');
    return c.json({ total: result.total, page, limit, items: result.items.map((item) => withPasteAccess(item, viewer)) });
  }
  const maxScan = Number(process.env.PREVIEW_MAX_SCAN || 10_000);
  const scoped = selectVisible(await getAllPastes(), viewer, scope);
  let matched = filterPastesByType(scoped.slice(0, maxScan), type);
  if (hasRules && filterRules) matched = matched.filter((i) => matchesFilterRules(filterRules, i, c.req.query('matchMode') || 'AND'));
  else if (filter?.trim()) matched = matched.filter((i) => matchesSimpleFilter(i, filter, c.req.query('filterField') || undefined));
  matched = sortPastesForListing(matched, sort, c.req.query('dir') === 'asc' ? 'asc' : 'desc');
  const pageItems = matched.slice((page - 1) * limit, page * limit);
  const items = idsOnly
    ? pageItems.map((p) => ({ id: p.id, name: p.name, permanent: p.permanent, owner: p.owner ?? null, mine: p.owner === normalizeEmail(viewer.email) }))
    : pageItems.map((i) => withPasteAccess(i, viewer));
  return c.json({ total: matched.length, page, limit, items, truncated: scoped.length > maxScan });
});

pastesRoutes.delete('/api/pastes', async (c) => {
  const session = await requireSession(c);
  if (session instanceof Response) return session;
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const filter = typeof body.filter === 'string' ? body.filter : undefined;
  const filterRules = Array.isArray(body.filterRules) ? (body.filterRules as PasteFilterRule[]) : undefined;
  const hasIds = Array.isArray(body.ids) && body.ids.length > 0;
  const hasFilter = Boolean(filter?.trim()) || Boolean(filterRules?.length);
  let toDeleteIds: string[] = [];
  let loaded: PasteRecord[] | null = null;
  if (hasIds) {
    if (!(body.ids as unknown[]).every(isValidPasteId)) return c.json({ error: 'One or more paste ids are invalid.' }, 400);
    toDeleteIds = body.ids as string[];
  } else {
    if (!hasFilter && body.confirm !== true && body.confirm !== 'true') {
      return c.json({ error: 'Bulk deletion requires explicit confirmation (confirm: true) or a filter.' }, 400);
    }
    loaded = await getAllPastes();
    const scope = resolveScope((body.scope as string) || c.req.query('scope') || undefined, session);
    const base = filterPastesByType(selectVisible(loaded, session, scope), c.req.query('type') || (body.type as string) || 'all');
    const mode = String(body.matchMode || c.req.query('matchMode') || 'AND');
    toDeleteIds = filterRules?.length
      ? base.filter((i) => matchesFilterRules(filterRules, i, mode)).map((p) => p.id)
      : filter?.trim()
        ? base.filter((i) => matchesSimpleFilter(i, filter, (body.filterField as string) || c.req.query('filterField') || undefined)).map((p) => p.id)
        : base.map((p) => p.id);
  }
  if (session.role !== 'admin') {
    const all = loaded ?? (await getAllPastes());
    const allowed = new Set(all.filter((p) => canEdit(p, session)).map((p) => p.id));
    toDeleteIds = toDeleteIds.filter((id) => allowed.has(id));
    const permIds = new Set(all.filter((p) => p.permanent).map((p) => p.id));
    const permCount = toDeleteIds.filter((id) => permIds.has(id)).length;
    const limit = await getPermanentDeleteLimit(session.email);
    if (permCount > limit) return c.json({ error: `You can delete at most ${limit} permanent paste(s) per operation (requested ${permCount}).` }, 403);
  }
  for (const id of toDeleteIds) { await deletePaste(id); removePasteFromCache(id); }
  invalidateCache();
  return c.json({ deleted: toDeleteIds.length, ids: toDeleteIds });
});

pastesRoutes.get('/api/pastes/presence', async (c) => {
  const session = await requireSession(c);
  if (session instanceof Response) return session;
  const ids = (c.req.query('ids') || '').split(',').map((i) => i.trim()).filter(Boolean).slice(0, 100).filter(isValidPasteId);
  const activeMap = activeEntriesFor(ids, session.email);
  const editors: Record<string, string[]> = {};
  for (const id of Object.keys(activeMap)) {
    const meta = await getPasteMetadata(id);
    if (meta && canEdit(meta, session)) editors[id] = activeMap[id];
  }
  return c.json({ editors });
});
