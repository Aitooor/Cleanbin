import { startAuthentication } from '@simplewebauthn/browser';
import type React from 'react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { RegistrationMode } from '../../shared/types';
import { useNotification } from '../components/NotificationProvider';
import { useSession } from '../hooks/useSession';
import { LoginCredentialsForm, LoginRegisterForm, LoginTotpForm } from './login/LoginForms';

export default function LoginPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [regMode, setRegMode] = useState<RegistrationMode>('invite');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passkeyReg, setPasskeyReg] = useState<boolean | null>(null);
  const [totpChallenge, setTotpChallenge] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const { refreshSession } = useSession();
  const { addNotification } = useNotification();

  useEffect(() => {
    let active = true;
    fetch('/api/auth/passkey/status').then((r) => (r.ok ? r.json() : null)).then((d) => { if (active && d) setPasskeyReg(!!d.registered); }).catch(() => {});
    fetch('/api/settings').then((r) => (r.ok ? r.json() : null)).then((d) => { if (active && d?.registrationMode === 'open') setRegMode('open'); }).catch(() => {});
    return () => { active = false; };
  }, []);

  const handleLogin = async () => {
    if (busy || !/\S+@\S+\.\S+/.test(email)) { if (!/\S+@\S+\.\S+/.test(email)) addNotification('Please enter a valid email.'); return; }
    setBusy(true);
    try {
      const res = await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { addNotification(data.message || 'Invalid credentials'); return; }
      if (data.totpRequired && typeof data.challenge === 'string') { setTotpChallenge(data.challenge); return; }
      if (data.setupRequired && typeof data.challenge === 'string') { navigate(`/setup?challenge=${encodeURIComponent(data.challenge)}`); return; }
      await refreshSession(); navigate('/dashboard');
    } finally { setBusy(false); }
  };
  const handleRegister = async () => {
    if (busy) return;
    if (!/\S+@\S+\.\S+/.test(email.trim())) { addNotification('Please enter a valid email.'); return; }
    if (password.length < 10) { addNotification('Password must be at least 10 characters.'); return; }
    if (password !== confirmPassword) { addNotification('Passwords do not match.'); return; }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim(), password }) });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.verificationEmailSent) { addNotification('Verification link sent. Check your email.'); setPassword(''); setConfirmPassword(''); setMode('login'); return; }
      if (res.ok && data.setupRequired && typeof data.challenge === 'string') { navigate(`/setup?challenge=${encodeURIComponent(data.challenge)}`); return; }
      if (res.ok && data.authenticated) { await refreshSession(); navigate('/dashboard'); return; }
      addNotification(data.message || 'Registration failed.');
    } finally { setBusy(false); }
  };
  const handleVerifyTotp = async () => {
    if (!totpChallenge || busy || !/^\d{6}$/.test(totpCode.trim())) { if (totpChallenge && !busy) addNotification('Enter the 6-digit code from your authenticator app.'); return; }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/2fa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ challenge: totpChallenge, code: totpCode.trim() }) });
      if (res.ok) { await refreshSession(); navigate('/dashboard'); return; }
      addNotification((await res.json().catch(() => ({}))).message || 'Invalid verification code');
    } finally { setBusy(false); }
  };
  const handlePasskeyLogin = async () => {
    try {
      const optRes = await fetch('/api/auth/passkey/login-options', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim() || undefined }) });
      if (!optRes.ok) { addNotification('Could not start passkey sign in.'); return; }
      const authRes = await startAuthentication({ optionsJSON: await optRes.json() });
      const verRes = await fetch('/api/auth/passkey/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ response: authRes }) });
      if (verRes.ok) { await refreshSession(); navigate('/dashboard'); } else addNotification((await verRes.json().catch(() => ({}))).message || 'Passkey sign in failed');
    } catch { addNotification('Passkey sign in was cancelled.'); }
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter') void (totpChallenge ? handleVerifyTotp() : mode === 'register' && regMode === 'open' ? handleRegister() : handleLogin());
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--cb-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, fontFamily: 'Fira Mono, Menlo, Monaco, Consolas, monospace' }}>
      <div onKeyDown={onKeyDown} style={{ width: '100%', maxWidth: 360, padding: 22, background: 'var(--cb-bg)', border: '1px solid var(--cb-border)', borderRadius: 4 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}><h1 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--cb-text)' }}>cleanbin</h1><Link to="/" style={{ fontSize: 11, color: 'var(--cb-text-faint)', textDecoration: 'none' }}>← editor</Link></div>
        {!totpChallenge && regMode === 'open' && (
          <div style={{ display: 'flex', gap: 6, marginBottom: 14, borderBottom: '1px solid var(--cb-border-soft)', paddingBottom: 10 }}>
            {(['login', 'register'] as const).map((m) => <button key={m} type="button" onClick={() => setMode(m)} className="login-secondary-button" style={{ flex: 1, padding: '6px 10px', fontSize: 11, fontFamily: 'inherit', borderRadius: 4, background: mode === m ? 'var(--cb-surface-hover)' : 'var(--cb-bg)', color: mode === m ? 'var(--cb-text)' : 'var(--cb-text-dim)', border: `1px solid ${mode === m ? 'var(--cb-border-strong)' : 'var(--cb-border)'}` }}>{m === 'login' ? 'sign in' : 'create account'}</button>)}
          </div>
        )}
        {totpChallenge ? <LoginTotpForm code={totpCode} busy={busy} onCodeChange={setTotpCode} onVerify={() => void handleVerifyTotp()} onBack={() => { setTotpChallenge(null); setTotpCode(''); }} /> : mode === 'register' && regMode === 'open' ? <LoginRegisterForm email={email} password={password} confirmPassword={confirmPassword} busy={busy} onEmailChange={setEmail} onPasswordChange={setPassword} onConfirmChange={setConfirmPassword} onSubmit={() => void handleRegister()} /> : <LoginCredentialsForm email={email} password={password} busy={busy} passkeyRegistered={passkeyReg} onEmailChange={setEmail} onPasswordChange={setPassword} onLogin={() => void handleLogin()} onPasskeyLogin={() => void handlePasskeyLogin()} onDemoEnter={() => { void fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'demo@example.com', password: 'demo' }) }).then(async () => { await refreshSession(); navigate('/dashboard'); }); }} />}
      </div>
    </div>
  );
}
