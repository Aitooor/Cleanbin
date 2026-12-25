import type React from 'react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useNotification } from '../components/NotificationProvider';
import { useSession } from '../hooks/useSession';
import { SetupPasswordStep, type SetupSecret, SetupTotpStep } from './setup/SetupSteps';

export default function SetupPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { refreshSession } = useSession();
  const { addNotification } = useNotification();

  const token = searchParams.get('token');
  const challenge = searchParams.get('challenge');
  const preVerified = searchParams.get('verified') === '1';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [needsPw, setNeedsPw] = useState(Boolean(token && !preVerified));
  const [secret, setSecret] = useState<SetupSecret | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);

  const requestSecret = async (payload: Record<string, string>) => {
    setBusy(true);
    try {
      const res = await fetch('/api/setup/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.needsPassword) { setNeedsPw(true); return; }
        addNotification(data.message || 'Could not start the setup.');
        return;
      }
      setNeedsPw(false);
      setSecret({ groupedSecret: data.groupedSecret, otpauthUrl: data.otpauthUrl, totpOptional: Boolean(data.totpOptional) });
    } catch { addNotification('Could not start the setup.'); }
    finally { setBusy(false); }
  };

  useEffect(() => {
    if (!token && !challenge) { setFatal('This setup link is incomplete. Ask an administrator for a new one.'); return; }
    if (challenge) void requestSecret({ challenge });
    else if (token && preVerified) void requestSecret({ token });
  }, [token, challenge, preVerified]);

  const handlePasswordSubmit = async () => {
    if (busy || !token) return;
    if (password.length < 10) { addNotification('Password must be at least 10 characters.'); return; }
    if (password !== confirmPassword) { addNotification('Passwords do not match.'); return; }
    await requestSecret({ token, password });
  };

  const handleActivate = async (skipTotp = false) => {
    if (busy || !secret) return;
    const norm = code.trim();
    if (!skipTotp && !/^\d{6}$/.test(norm)) { addNotification('Enter the 6-digit code from your authenticator app.'); return; }
    setBusy(true);
    try {
      const payload = token ? { token } : { challenge: challenge || '' };
      const res = await fetch('/api/setup/complete', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(skipTotp ? { ...payload, skipTotp: true } : { ...payload, code: norm }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) { await refreshSession(); navigate('/dashboard'); return; }
      addNotification(data.message || 'Invalid verification code.');
    } catch { addNotification('Could not complete the setup.'); }
    finally { setBusy(false); }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Enter') return;
    if (secret) void handleActivate();
    else if (token && needsPw) void handlePasswordSubmit();
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--cb-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, fontFamily: 'Fira Mono, Menlo, Monaco, Consolas, monospace' }}>
      <div onKeyDown={onKeyDown} style={{ width: '100%', maxWidth: 420, padding: 22, background: 'var(--cb-bg)', border: '1px solid var(--cb-border)', borderRadius: 4 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
          <h1 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--cb-text)' }}>cleanbin · setup</h1>
          <Link to="/" style={{ fontSize: 11, color: 'var(--cb-text-faint)', textDecoration: 'none' }}>← editor</Link>
        </div>
        {fatal && <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--cb-danger)', lineHeight: 1.5 }}>{fatal}</p>}
        {!fatal && !secret && token && needsPw && (
          <SetupPasswordStep password={password} confirmPassword={confirmPassword} busy={busy} onPasswordChange={setPassword} onConfirmChange={setConfirmPassword} onSubmit={() => void handlePasswordSubmit()} />
        )}
        {!fatal && secret && (
          <SetupTotpStep secret={secret} preVerifiedPassword={preVerified} code={code} busy={busy} onCodeChange={setCode} onActivate={() => void handleActivate(false)} onSkip={() => void handleActivate(true)} onBack={() => navigate('/login')} />
        )}
        {!fatal && !secret && (!token || !needsPw) && <p style={{ margin: '12px 0 0', fontSize: 12, color: 'var(--cb-text-dim)' }}>Preparing setup…</p>}
      </div>
    </div>
  );
}
