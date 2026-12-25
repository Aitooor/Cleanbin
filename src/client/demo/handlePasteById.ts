import { decoratePaste } from './pastesFilter';
import { demoState, jsonResponse, parseJson } from './state';

export async function handleDemoPasteById(url: URL, method: string, init?: RequestInit): Promise<Response | null> {
  const path = url.pathname;
  const shareMatch = path.match(/^\/api\/paste\/([^/]+)\/share$/);
  if (shareMatch && method === 'POST') {
    const item = demoState.pastes.get(decodeURIComponent(shareMatch[1]));
    if (!item) return jsonResponse({ message: 'Paste not found' }, 404);
    const body = await parseJson(init);
    const target = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (body.action === 'add' || body.action === 'remove') {
      if (!target.includes('@')) return jsonResponse({ message: 'A valid email is required' }, 400);
      if (body.action === 'add') {
        if (!demoState.users.has(target)) return jsonResponse({ message: 'No user account exists with that email' }, 404);
        if (item.owner === target) return jsonResponse({ message: 'The owner already has access' }, 400);
        if (!item.sharedWith.includes(target)) item.sharedWith = [...item.sharedWith, target];
      } else item.sharedWith = item.sharedWith.filter((e) => e !== target);
      return jsonResponse({ sharedWith: item.sharedWith, owner: item.owner });
    }
    return jsonResponse({ message: 'Action must be "add" or "remove"' }, 400);
  }
  if (/^\/api\/paste\/([^/]+)\/presence$/.test(path)) return jsonResponse({ self: demoState.currentUser?.email ?? '', editors: [] });
  if (/^\/api\/paste\/([^/]+)\/revisions$/.test(path)) return jsonResponse({ revisions: [] });
  if (/^\/api\/paste\/([^/]+)\/revisions\/(\d+)$/.test(path)) return jsonResponse({ message: 'Revision not found' }, 404);
  const pasteMatch = path.match(/^\/api\/paste\/([^/]+)$/);
  if (!pasteMatch) return null;
  const id = decodeURIComponent(pasteMatch[1]);
  const item = demoState.pastes.get(id);
  if (!item) return jsonResponse({ message: 'Paste not found' }, 404);
  if (method === 'GET') {
    const canView = item.visibility !== 'private' || (demoState.currentUser && (demoState.currentUser.role === 'admin' || item.owner === demoState.currentUser.email || item.sharedWith.includes(demoState.currentUser.email)));
    if (!canView) return jsonResponse({ message: 'Paste not found' }, 404);
    if (item.burnAfterRead && (url.searchParams.get('touch') !== '1' || url.searchParams.get('confirmBurn') === '0')) {
      return jsonResponse({ content: '', name: '', permanent: false, visibility: item.visibility ?? 'public', burnAfterRead: true, requiresReveal: true, burned: false, expiresAt: item.expiresAt ?? null, owner: null, sharedWith: [], canEdit: false, canManageState: false, version: item.version, createdAt: item.createdAt, updatedAt: item.updatedAt });
    }
    if (url.searchParams.get('touch') === '1') {
      if (item.burnAfterRead) { demoState.pastes.delete(id); return jsonResponse({ ...decoratePaste(item), burnAfterRead: true, burned: true, expiresAt: null, canEdit: false }); }
      if (!item.permanent) item.expiresAt = new Date(Date.now() + 30 * 86400_000).toISOString();
    }
    return jsonResponse({ ...decoratePaste(item), burned: false });
  }
  if (method === 'PATCH' || method === 'PUT') {
    const body = await parseJson(init);
    if (typeof body.version === 'number' && body.version !== item.version) return jsonResponse({ error: 'Conflict', paste: { id: item.id, name: item.name, content: item.content, version: item.version, updatedAt: item.updatedAt } }, 409);
    if (typeof body.name === 'string') item.name = body.name.trim();
    if (typeof body.content === 'string') item.content = body.content;
    if (body.visibility === 'public' || body.visibility === 'private') item.visibility = body.visibility;
    if (typeof body.ttl === 'string') {
      if (body.ttl === 'permanent') { if (!item.name.trim()) return jsonResponse({ message: 'Name is required for permanent pastes' }, 400); item.permanent = true; item.burnAfterRead = false; delete item.expiresAt; }
      else { item.permanent = false; item.burnAfterRead = body.ttl === 'burn'; const ms = body.ttl === '1h' ? 3_600_000 : body.ttl === '24h' ? 86_400_000 : body.ttl === '7d' || item.burnAfterRead ? 7 * 86_400_000 : 30 * 86_400_000; item.expiresAt = new Date(Date.now() + ms).toISOString(); }
    }
    if (demoState.currentUser?.role === 'admin' && body.owner !== undefined) item.owner = typeof body.owner === 'string' && body.owner.trim() ? body.owner.trim().toLowerCase() : null;
    item.updatedAt = new Date().toISOString();
    if (typeof body.name === 'string' || typeof body.content === 'string') item.version += 1;
    return jsonResponse({ success: true, paste: { ...item, visibility: item.visibility ?? 'public', burnAfterRead: Boolean(item.burnAfterRead), expiresAt: item.expiresAt ?? null } });
  }
  if (method === 'DELETE') { demoState.pastes.delete(id); return jsonResponse({ success: true, id }); }
  return null;
}
