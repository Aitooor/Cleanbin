import type React from 'react';
import { FiKey } from '../../components/Icons';

export const loginPrimaryBtn: React.CSSProperties = {
  width: '100%', background: 'var(--cb-surface-hover)', color: 'var(--cb-text)', border: '1px solid var(--cb-border-strong)',
  borderRadius: 4, padding: '9px 14px', fontFamily: 'inherit', fontSize: 12, fontWeight: 600, cursor: 'pointer',
};

export const loginSecondaryBtn: React.CSSProperties = {
  width: '100%', marginTop: 8, background: 'var(--cb-bg)', color: 'var(--cb-text-muted)', border: '1px solid var(--cb-border)',
  borderRadius: 4, padding: '9px 14px', fontFamily: 'inherit', fontSize: 12, cursor: 'pointer',
};

export function LoginTotpForm({
  code, busy, onCodeChange, onVerify, onBack,
}: { code: string; busy: boolean; onCodeChange: (v: string) => void; onVerify: () => void; onBack: () => void }) {
  return (
    <>
      <p style={{ margin: '0 0 16px', fontSize: 12, color: 'var(--cb-text-dim)', lineHeight: 1.5 }}>Enter the 6-digit code from your authenticator app.</p>
      <input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" value={code} onChange={(e) => onCodeChange(e.target.value.replace(/\D/g, ''))} style={{ marginBottom: 12, letterSpacing: 4, textAlign: 'center', fontFamily: 'inherit', fontSize: 13 }} />
      <button onClick={onVerify} disabled={busy} className="login-secondary-button" style={loginPrimaryBtn}>verify</button>
      <button onClick={onBack} className="login-secondary-button" style={loginSecondaryBtn}>back</button>
    </>
  );
}

export function LoginRegisterForm({
  email, password, confirmPassword, busy, onEmailChange, onPasswordChange, onConfirmChange, onSubmit,
}: {
  email: string; password: string; confirmPassword: string; busy: boolean;
  onEmailChange: (v: string) => void; onPasswordChange: (v: string) => void; onConfirmChange: (v: string) => void; onSubmit: () => void;
}) {
  return (
    <>
      <p style={{ margin: '0 0 14px', fontSize: 12, color: 'var(--cb-text-dim)', lineHeight: 1.5 }}>Create a free account (optional 2FA/passkeys can be configured later in settings).</p>
      <input type="email" placeholder="email" value={email} onChange={(e) => onEmailChange(e.target.value)} style={{ marginBottom: 8, fontFamily: 'inherit', fontSize: 13 }} />
      <input type="password" placeholder="password (10+ chars)" value={password} onChange={(e) => onPasswordChange(e.target.value)} style={{ marginBottom: 8, fontFamily: 'inherit', fontSize: 13 }} />
      <input type="password" placeholder="confirm password" value={confirmPassword} onChange={(e) => onConfirmChange(e.target.value)} style={{ marginBottom: 14, fontFamily: 'inherit', fontSize: 13 }} />
      <button onClick={onSubmit} disabled={busy} className="login-secondary-button" style={loginPrimaryBtn}>create account</button>
    </>
  );
}

export function LoginCredentialsForm({
  email, password, busy, passkeyRegistered, onEmailChange, onPasswordChange, onLogin, onPasskeyLogin, onDemoEnter,
}: {
  email: string; password: string; busy: boolean; passkeyRegistered: boolean | null;
  onEmailChange: (v: string) => void; onPasswordChange: (v: string) => void;
  onLogin: () => void; onPasskeyLogin: () => void; onDemoEnter: () => void;
}) {
  return (
    <>
      <p style={{ margin: '0 0 16px', fontSize: 12, color: 'var(--cb-text-dim)', lineHeight: 1.5 }}>Sign in to manage permanent pastes.</p>
      <input type="email" placeholder="email" value={email} onChange={(e) => onEmailChange(e.target.value)} style={{ marginBottom: 8, fontFamily: 'inherit', fontSize: 13 }} />
      <input type="password" placeholder="password" value={password} onChange={(e) => onPasswordChange(e.target.value)} style={{ marginBottom: 14, fontFamily: 'inherit', fontSize: 13 }} />
      <button onClick={onLogin} disabled={busy} className="login-secondary-button" style={loginPrimaryBtn}>sign in</button>
      {import.meta.env.VITE_DEMO_MODE === '1' && (
        <button type="button" className="login-secondary-button" onClick={onDemoEnter} style={loginSecondaryBtn}>enter demo dashboard (demo@example.com)</button>
      )}
      {passkeyRegistered && (
        <>
          <p style={{ margin: '14px 0 8px', fontSize: 11, color: 'var(--cb-text-faint)', textAlign: 'center' }}>or</p>
          <button onClick={onPasskeyLogin} className="login-secondary-button" style={{ ...loginSecondaryBtn, marginTop: 0, color: 'var(--cb-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <FiKey size={14} />sign in with passkey
          </button>
        </>
      )}
    </>
  );
}
