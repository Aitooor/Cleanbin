import type { ApiTokenInfo } from '../../shared/types';
import { computeDemoStorageStats, demoState, estimateCompressedBytes, jsonResponse, parseJson, randomShortId } from './state';

function adminSettingsPayload() {
  return {
    registrationMode: demoState.registrationMode,
    requireEmailVerification: demoState.requireEmailVerification,
    mailerConfigured: true,
    defaultUserDeleteLimit: demoState.defaultDeleteLimit,
    maxPastesPerUser: demoState.maxPastesPerUser,
    maxPublicPastesPerUser: demoState.maxPublicPastesPerUser,
    maxPrivatePastesPerUser: demoState.maxPrivatePastesPerUser,
    maxStorageMbPerUser: demoState.maxStorageMbPerUser,
    storage: computeDemoStorageStats(),
  };
}

export async function handleDemoSettings(path: string, method: string, init?: RequestInit): Promise<Response | null> {
  if (path === '/api/health' && method === 'GET') {
    return jsonResponse({ status: 'ok', database: 'ok', uptimeSec: 0 });
  }
  if (path === '/api/openapi.json' && method === 'GET') {
    return jsonResponse({ openapi: '3.1.0', info: { title: 'Cleanbin API', version: '2.6.0' }, paths: { '/api/health': {}, '/raw': {}, '/api/paste': {} } });
  }
  if (path === '/api/settings' && method === 'GET') {
    if (demoState.currentUser?.role === 'admin') return jsonResponse(adminSettingsPayload());
    return jsonResponse({ registrationMode: demoState.registrationMode, requireEmailVerification: demoState.requireEmailVerification });
  }
  if (path === '/api/settings' && method === 'PATCH') {
    if (demoState.currentUser?.role !== 'admin') return jsonResponse({ message: 'Forbidden' }, 403);
    const body = await parseJson(init);
    if (body.registrationMode === 'invite' || body.registrationMode === 'open') demoState.registrationMode = body.registrationMode;
    if (typeof body.requireEmailVerification === 'boolean') demoState.requireEmailVerification = body.requireEmailVerification;
    if (typeof body.defaultUserDeleteLimit === 'number' && body.defaultUserDeleteLimit >= 0) demoState.defaultDeleteLimit = Math.floor(body.defaultUserDeleteLimit);
    if (typeof body.maxPastesPerUser === 'number' && body.maxPastesPerUser >= 0) demoState.maxPastesPerUser = Math.floor(body.maxPastesPerUser);
    if (typeof body.maxPublicPastesPerUser === 'number' && body.maxPublicPastesPerUser >= 0) demoState.maxPublicPastesPerUser = Math.floor(body.maxPublicPastesPerUser);
    if (typeof body.maxPrivatePastesPerUser === 'number' && body.maxPrivatePastesPerUser >= 0) demoState.maxPrivatePastesPerUser = Math.floor(body.maxPrivatePastesPerUser);
    if (typeof body.maxStorageMbPerUser === 'number' && body.maxStorageMbPerUser >= 0) demoState.maxStorageMbPerUser = Math.round(body.maxStorageMbPerUser * 100) / 100;
    return jsonResponse(adminSettingsPayload());
  }
  if (path === '/api/settings/compact' && method === 'POST') {
    if (demoState.currentUser?.role !== 'admin') return jsonResponse({ message: 'Forbidden' }, 403);
    return jsonResponse({ storage: computeDemoStorageStats() });
  }
  if (path === '/api/tokens' && method === 'GET') {
    if (!demoState.currentUser) return jsonResponse({ message: 'Unauthorized' }, 401);
    const owned = Array.from(demoState.pastes.values()).filter((p) => p.owner === demoState.currentUser!.email);
    const rawBytes = owned.reduce((acc, p) => acc + new TextEncoder().encode(p.content).byteLength, 0);
    const storedBytes = owned.reduce((acc, p) => acc + estimateCompressedBytes(p.content), 0);
    const privateCount = owned.filter((p) => p.visibility === 'private').length;
    const unlimited = demoState.currentUser.role === 'admin';
    return jsonResponse({
      tokens: demoState.tokens,
      usage: { pasteCount: owned.length, publicCount: owned.length - privateCount, privateCount, rawBytes, storedBytes, maxPastesPerUser: unlimited ? 0 : demoState.maxPastesPerUser, maxPublicPastesPerUser: unlimited ? 0 : demoState.maxPublicPastesPerUser, maxPrivatePastesPerUser: unlimited ? 0 : demoState.maxPrivatePastesPerUser, maxStorageMbPerUser: unlimited ? 0 : demoState.maxStorageMbPerUser },
    });
  }
  if (path === '/api/tokens' && method === 'POST') {
    if (!demoState.currentUser) return jsonResponse({ message: 'Unauthorized' }, 401);
    const body = await parseJson(init);
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) return jsonResponse({ message: 'Token label is required' }, 400);
    const rawToken = `cb_demo_${randomShortId()}${randomShortId()}${randomShortId()}`;
    const item: ApiTokenInfo = { id: `demo-tok-${randomShortId()}`, name, tokenPrefix: rawToken.slice(0, 10), createdAt: new Date().toISOString(), lastUsedAt: null };
    demoState.tokens = [item, ...demoState.tokens];
    return jsonResponse({ token: rawToken, item }, 201);
  }
  if (path.startsWith('/api/tokens/') && method === 'DELETE') {
    if (!demoState.currentUser) return jsonResponse({ message: 'Unauthorized' }, 401);
    demoState.tokens = demoState.tokens.filter((t) => t.id !== decodeURIComponent(path.slice('/api/tokens/'.length)));
    return jsonResponse({ success: true });
  }
  return null;
}
