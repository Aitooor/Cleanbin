import type React from 'react';
import { useMemo } from 'react';
import { renderSVG } from 'uqr';

export interface SetupSecret {
  groupedSecret: string;
  otpauthUrl: string;
  totpOptional: boolean;
}

const cleanBtnPrimary: React.CSSProperties = {
  width: '100%', background: 'var(--cb-surface-hover)', color: 'var(--cb-text)', border: '1px solid var(--cb-border-strong)',
  borderRadius: 4, padding: '9px 14px', fontFamily: 'inherit', fontSize: 12, fontWeight: 600, cursor: 'pointer',
};

const cleanBtnSecondary: React.CSSProperties = {
  width: '100%', marginTop: 8, background: 'var(--cb-bg)', color: 'var(--cb-text-muted)', border: '1px solid var(--cb-border)',
  borderRadius: 4, padding: '9px 14px', fontFamily: 'inherit', fontSize: 12, cursor: 'pointer',
};

export function SetupPasswordStep({
  password, confirmPassword, busy, onPasswordChange, onConfirmChange, onSubmit,
}: {
  password: string; confirmPassword: string; busy: boolean;
  onPasswordChange: (v: string) => void; onConfirmChange: (v: string) => void; onSubmit: () => void;
}) {
  return (
    <>
      <p style={{ margin: '0 0 16px', fontSize: 12, color: 'var(--cb-text-dim)', lineHeight: 1.5 }}>
        Step 1 of 2 · Choose a password (10+ characters) to activate your account.
      </p>
      <input type="password" placeholder="new password" value={password} onChange={(e) => onPasswordChange(e.target.value)} style={{ marginBottom: 8, fontFamily: 'inherit', fontSize: 13 }} />
      <input type="password" placeholder="confirm password" value={confirmPassword} onChange={(e) => onConfirmChange(e.target.value)} style={{ marginBottom: 14, fontFamily: 'inherit', fontSize: 13 }} />
      <button onClick={onSubmit} disabled={busy} className="login-secondary-button" style={cleanBtnPrimary}>continue</button>
    </>
  );
}

export function SetupTotpStep({
  secret, preVerifiedPassword, code, busy, onCodeChange, onActivate, onSkip, onBack,
}: {
  secret: SetupSecret; preVerifiedPassword: boolean; code: string; busy: boolean;
  onCodeChange: (v: string) => void; onActivate: () => void; onSkip: () => void; onBack: () => void;
}) {
  const qrSvg = useMemo(() => {
    try {
      return renderSVG(secret.otpauthUrl, { whiteColor: '#e8e8e8', blackColor: '#141414', border: 2 })
        .replace('<svg ', '<svg width="168" height="168" style="display:block;border-radius:3px;" ');
    } catch { return ''; }
  }, [secret.otpauthUrl]);

  return (
    <>
      <p style={{ margin: '0 0 12px', fontSize: 12, color: 'var(--cb-text-dim)', lineHeight: 1.5 }}>
        {secret.totpOptional
          ? preVerifiedPassword
            ? 'Email verified · Finish without 2FA below, or optionally scan this QR code to enable 2FA.'
            : 'Optional · Scan this QR code to enable 2FA, or skip and finish activation.'
          : 'Required for admins · Scan this QR code or enter the secret key, then type the 6-digit code.'}
      </p>
      {qrSvg && (
        <div style={{ display: 'flex', justifyContent: 'center', margin: '0 0 12px', padding: 12, background: 'var(--cb-bg-alt)', border: '1px solid var(--cb-border)', borderRadius: 4 }}>
          <div aria-label="Authenticator QR code" style={{ width: 168, height: 168, lineHeight: 0 }} dangerouslySetInnerHTML={{ __html: qrSvg }} />
        </div>
      )}
      <div style={{ margin: '0 0 12px', padding: 12, background: 'var(--cb-bg-alt)', border: '1px solid var(--cb-border)', borderRadius: 4 }}>
        <div style={{ fontSize: 11, color: 'var(--cb-text-dim)', marginBottom: 4 }}>secret key</div>
        <code style={{ fontSize: 13, letterSpacing: 1, color: 'var(--cb-text)', wordBreak: 'break-all' }}>{secret.groupedSecret}</code>
      </div>
      <input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" value={code} onChange={(e) => onCodeChange(e.target.value.replace(/\D/g, ''))} style={{ marginBottom: 12, letterSpacing: 4, textAlign: 'center', fontFamily: 'inherit', fontSize: 13 }} />
      <button onClick={onActivate} disabled={busy} className="login-secondary-button" style={cleanBtnPrimary}>activate 2fa</button>
      {secret.totpOptional && <button onClick={onSkip} disabled={busy} className="login-secondary-button" style={cleanBtnSecondary}>skip 2fa &amp; finish</button>}
      <button onClick={onBack} className="login-secondary-button" style={cleanBtnSecondary}>back to sign in</button>
    </>
  );
}
