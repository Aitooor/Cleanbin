import { demoState, jsonResponse, parseJson } from './state';

export async function handleDemoAuth(url: URL, method: string, init?: RequestInit): Promise<Response | null> {
  const path = url.pathname;
  if (path === '/api/auth/register' && method === 'POST') {
    if (demoState.registrationMode !== 'open') return jsonResponse({ message: 'Public registration is disabled.' }, 403);
    const body = await parseJson(init);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!email.includes('@')) return jsonResponse({ message: 'A valid email is required' }, 400);
    if (typeof body.password !== 'string' || body.password.length < 10) return jsonResponse({ message: 'Password must be at least 10 characters.' }, 400);
    if (demoState.users.has(email)) return jsonResponse({ message: 'An account with this email already exists.' }, 409);
    demoState.users.set(email, { email, role: 'user', status: 'active', permanentDeleteLimit: demoState.defaultDeleteLimit, totpEnabled: false, invitePending: false, hasPasskey: false, immutable: false, createdAt: new Date().toISOString() });
    demoState.currentUser = { email, role: 'user', permanentDeleteLimit: demoState.defaultDeleteLimit };
    return jsonResponse({ authenticated: true, email, role: 'user' }, 201);
  }
  if (path === '/api/auth' && method === 'GET') {
    if (!demoState.currentUser) return jsonResponse({ authenticated: false, email: null, role: null, totpEnabled: false, permanentDeleteLimit: null });
    return jsonResponse({ authenticated: true, email: demoState.currentUser.email, role: demoState.currentUser.role, totpEnabled: Boolean(demoState.users.get(demoState.currentUser.email)?.totpEnabled), permanentDeleteLimit: demoState.currentUser.permanentDeleteLimit });
  }
  if (path === '/api/auth/totp/start' && method === 'POST') {
    if (!demoState.currentUser) return jsonResponse({ message: 'Unauthorized' }, 401);
    return jsonResponse({ secret: 'JBSWY3DPEHPK3PXP', groupedSecret: 'JBSW Y3DP EHPK 3PXP', otpauthUrl: `otpauth://totp/Cleanbin:${encodeURIComponent(demoState.currentUser.email)}?secret=JBSWY3DPEHPK3PXP&issuer=Cleanbin` });
  }
  if (path === '/api/auth/totp/enable' && method === 'POST') {
    if (!demoState.currentUser) return jsonResponse({ message: 'Unauthorized' }, 401);
    const u = demoState.users.get(demoState.currentUser.email); if (u) u.totpEnabled = true;
    return jsonResponse({ totpEnabled: true });
  }
  if (path === '/api/auth/totp' && method === 'DELETE') {
    if (!demoState.currentUser) return jsonResponse({ message: 'Unauthorized' }, 401);
    if (demoState.currentUser.role === 'admin') return jsonResponse({ message: 'Two-factor authentication is mandatory for administrators.' }, 403);
    const u = demoState.users.get(demoState.currentUser.email); if (u) u.totpEnabled = false;
    return jsonResponse({ totpEnabled: false });
  }
  if (path === '/api/auth' && method === 'POST') {
    const body = await parseJson(init);
    const email = (typeof body.email === 'string' && body.email.trim().toLowerCase()) || 'demo@example.com';
    const existing = demoState.users.get(email);
    demoState.currentUser = { email, role: existing?.role ?? 'admin', permanentDeleteLimit: existing?.role === 'user' ? existing.permanentDeleteLimit : null };
    return jsonResponse({ authenticated: true, email, role: demoState.currentUser.role });
  }
  if (path === '/api/auth/2fa' && method === 'POST') {
    demoState.currentUser = { email: 'demo@example.com', role: 'admin', permanentDeleteLimit: null };
    return jsonResponse({ authenticated: true, email: 'demo@example.com', role: 'admin' });
  }
  if (path === '/api/auth/passkey/status') {
    const qEmail = (url.searchParams.get('email') || demoState.currentUser?.email || '').trim().toLowerCase();
    return jsonResponse({ registered: Array.from(demoState.users.values()).some((i) => i.hasPasskey && i.email === 'demo@example.com'), hasPasskey: Boolean(qEmail && demoState.users.get(qEmail)?.hasPasskey) });
  }
  if (path === '/api/auth/passkey/register' && method === 'POST') {
    if (!demoState.currentUser) return jsonResponse({ message: 'Unauthorized' }, 401);
    const u = demoState.users.get(demoState.currentUser.email); if (u) u.hasPasskey = true;
    return jsonResponse({ verified: true, passwordLoginDisabled: true, totpRemoved: false });
  }
  if (path === '/api/auth/passkey' && method === 'DELETE') {
    if (!demoState.currentUser) return jsonResponse({ message: 'Unauthorized' }, 401);
    const u = demoState.users.get(demoState.currentUser.email); if (u) u.hasPasskey = false;
    return jsonResponse({ message: 'Passkey removed' });
  }
  if (path === '/api/sessions' && method === 'GET') return jsonResponse({ currentId: 'demo-sess-current', sessions: demoState.sessions });
  if (path === '/api/sessions' && method === 'DELETE') { demoState.currentUser = null; return jsonResponse({ message: 'Signed out' }); }
  if (path.startsWith('/api/sessions/') && method === 'DELETE') {
    const sid = decodeURIComponent(path.slice('/api/sessions/'.length));
    demoState.sessions = demoState.sessions.filter((s) => s.id !== sid);
    if (sid === 'demo-sess-current') demoState.currentUser = null;
    return jsonResponse({ message: 'Session revoked' });
  }
  if (path === '/api/setup/start' && method === 'POST') return jsonResponse({ email: 'invited@example.com', needsPassword: true, secret: 'JBSWY3DPEHPK3PXP', groupedSecret: 'JBSW Y3DP EHPK 3PXP', otpauthUrl: 'otpauth://totp/Cleanbin:invited@example.com?secret=JBSWY3DPEHPK3PXP&issuer=Cleanbin' });
  if (path === '/api/setup/complete' && method === 'POST') { demoState.currentUser = { email: 'demo@example.com', role: 'admin', permanentDeleteLimit: null }; return jsonResponse({ verified: true, email: 'demo@example.com', role: 'admin' }); }
  return null;
}
