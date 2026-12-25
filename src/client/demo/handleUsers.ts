import { demoState, type DemoUser, estimateCompressedBytes, jsonResponse, parseJson, randomShortId } from './state';

export async function handleDemoUsers(path: string, method: string, init?: RequestInit): Promise<Response | null> {
  const baseUrl = import.meta.env.BASE_URL || '/Cleanbin/';
  if (path === '/api/users' && method === 'GET') {
    return jsonResponse(
      Array.from(demoState.users.values()).map((u) => {
        const owned = Array.from(demoState.pastes.values()).filter((p) => p.owner === u.email);
        return { ...u, pasteCount: owned.length, storedBytes: owned.reduce((a, p) => a + estimateCompressedBytes(p.content), 0) };
      })
    );
  }
  if (path === '/api/users' && method === 'POST') {
    const body = await parseJson(init);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!email.includes('@')) return jsonResponse({ message: 'A valid email is required' }, 400);
    if (demoState.users.has(email)) return jsonResponse({ message: 'User already exists' }, 409);
    const record: DemoUser = {
      email,
      role: body.role === 'admin' ? 'admin' : 'user',
      status: 'invited',
      permanentDeleteLimit: typeof body.permanentDeleteLimit === 'number' ? body.permanentDeleteLimit : 0,
      totpEnabled: false,
      invitePending: true,
      hasPasskey: false,
      immutable: false,
      createdAt: new Date().toISOString(),
    };
    demoState.users.set(email, record);
    return jsonResponse({ ...record, emailSent: false, setupUrl: `${window.location.origin}${baseUrl}#/setup?token=demo-${randomShortId()}` }, 201);
  }
  if (path.startsWith('/api/users/')) {
    const email = decodeURIComponent(path.slice('/api/users/'.length)).toLowerCase();
    const record = demoState.users.get(email);
    if (!record) return jsonResponse({ message: 'User not found' }, 404);
    if (method === 'DELETE') {
      if (record.immutable) return jsonResponse({ message: 'Primary admin account cannot be deleted' }, 403);
      demoState.users.delete(email);
      return jsonResponse({ message: 'User deleted' });
    }
    if (method === 'PATCH') {
      const body = await parseJson(init);
      const setupUrl = `${window.location.origin}${baseUrl}#/setup?token=demo-${randomShortId()}`;
      if (body.action === 'resend-invite' || body.action === 'reset-password') {
        if (body.action === 'reset-password') { record.totpEnabled = false; record.hasPasskey = false; record.invitePending = true; }
        return jsonResponse({ emailSent: false, setupUrl });
      }
      if (body.action === 'reset-2fa') { record.totpEnabled = false; return jsonResponse({ message: 'Two-factor authentication reset' }); }
      if (body.action === 'remove-passkey') { record.hasPasskey = false; return jsonResponse({ message: 'Passkey removed' }); }
      if (!record.immutable && (body.role === 'admin' || body.role === 'user')) record.role = body.role;
      if (typeof body.permanentDeleteLimit === 'number') record.permanentDeleteLimit = body.permanentDeleteLimit;
      return jsonResponse(record);
    }
  }
  return null;
}
