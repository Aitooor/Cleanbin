import { useMemo } from 'react';
import { renderSVG } from 'uqr';
import type { DashboardSessionInfo } from '../../../../shared/types';
import { Button, type ConfirmRequest } from '../../../components/CleanUi';
import { describeUserAgent, formatDateTime } from '../../../utils/format';

export function AccountAuthPanel({
  isAdmin, passkeyRegistered, passkeyBusy, totpEnabled, totpSetup, totpCode, totpBusy,
  onRegisterPasskey, onRemovePasskey, onStartTotp, onConfirmTotp, onDisableTotp, onTotpCodeChange, onCancelTotp, onConfirm,
}: {
  isAdmin: boolean; passkeyRegistered: boolean | null; passkeyBusy: boolean; totpEnabled: boolean;
  totpSetup: { groupedSecret: string; otpauthUrl: string } | null; totpCode: string; totpBusy: boolean;
  onRegisterPasskey: () => void; onRemovePasskey: () => void; onStartTotp: () => void; onConfirmTotp: () => void;
  onDisableTotp: () => void; onTotpCodeChange: (v: string) => void; onCancelTotp: () => void; onConfirm: (r: ConfirmRequest) => void;
}) {
  const qrSvg = useMemo(() => {
    if (!totpSetup?.otpauthUrl) return '';
    try {
      return renderSVG(totpSetup.otpauthUrl, { whiteColor: '#e8e8e8', blackColor: '#141414', border: 2 })
        .replace('<svg ', '<svg width="144" height="144" style="display:block;border-radius:3px;" ');
    } catch { return ''; }
  }, [totpSetup]);

  return (
    <div className="cb-panel">
      <span className="cb-section-title">authentication</span>
      <div className="cb-kv-row">
        <div>
          <div>passkey (webauthn)</div>
          <div className="cb-section-sub">{passkeyRegistered ? 'Active · replaces password and TOTP.' : 'Not registered · registering disables password login.'}</div>
        </div>
        {passkeyRegistered ? (
          <Button size="sm" variant="danger" disabled={passkeyBusy} onClick={onRemovePasskey}>remove passkey</Button>
        ) : (
          <Button size="sm" disabled={passkeyBusy || passkeyRegistered === null} onClick={() => onConfirm({ title: 'register passkey', description: 'Registering a passkey disables password sign-in on this domain. Continue?', confirmLabel: 'Register', onConfirm: onRegisterPasskey })}>register passkey</Button>
        )}
      </div>
      <div className="cb-kv-row">
        <div>
          <div>two-factor (totp)</div>
          <div className="cb-section-sub">{passkeyRegistered ? 'Superseded by passkey.' : totpEnabled ? (isAdmin ? 'Active · mandatory for admins.' : 'Active on password sign-in.') : (isAdmin ? 'Mandatory for admins.' : 'Off · optional for users.')}</div>
        </div>
        {!passkeyRegistered && !isAdmin ? (
          totpEnabled ? <Button size="sm" variant="danger" disabled={totpBusy} onClick={onDisableTotp}>disable 2fa</Button> : <Button size="sm" disabled={totpBusy} onClick={onStartTotp}>enable 2fa</Button>
        ) : (
          <span className={`cb-tag ${!passkeyRegistered && totpEnabled ? 'cb-tag--perm' : ''}`}>{passkeyRegistered ? 'off' : totpEnabled ? 'enabled' : 'off'}</span>
        )}
      </div>
      {totpSetup && !totpEnabled && !passkeyRegistered && (
        <div className="cb-notice" style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
          {qrSvg && <div aria-label="Authenticator QR code" style={{ width: 144, height: 144, lineHeight: 0, flexShrink: 0 }} dangerouslySetInnerHTML={{ __html: qrSvg }} />}
          <div style={{ flex: '1 1 210px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="cb-section-sub">Scan QR or enter secret: <code style={{ color: '#e0e0e0' }}>{totpSetup.groupedSecret}</code></div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input type="text" inputMode="numeric" maxLength={6} placeholder="123456" className="cb-input" value={totpCode} onChange={(e) => onTotpCodeChange(e.target.value.replace(/\D/g, ''))} style={{ width: 110, textAlign: 'center', letterSpacing: 2 }} />
              <Button variant="primary" size="sm" disabled={totpBusy} onClick={onConfirmTotp}>activate</Button>
              <Button size="sm" onClick={onCancelTotp}>cancel</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function AccountSessionsPanel({
  sessions, onSignOutAll, onRevoke, onConfirm,
}: { sessions: DashboardSessionInfo[] | null; onSignOutAll: () => void; onRevoke: (s: DashboardSessionInfo) => void; onConfirm: (r: ConfirmRequest) => void }) {
  return (
    <div className="cb-panel">
      <div className="cb-section-head">
        <span className="cb-section-title">active sessions</span>
        <Button size="sm" variant="danger" onClick={onSignOutAll}>sign out this device</Button>
      </div>
      {sessions === null ? <div className="cb-section-sub">Loading sessions…</div> : sessions.length === 0 ? <div className="cb-section-sub">No active sessions.</div> : sessions.map((s) => (
        <div className="cb-kv-row" key={s.id}>
          <div>
            <div>{describeUserAgent(s.userAgent)}{s.current ? <span style={{ color: '#90ee90', marginLeft: 8, fontSize: 11 }}>· current</span> : null}</div>
            <div className="cb-section-sub">created {formatDateTime(s.createdAt)} · active {formatDateTime(s.lastSeenAt)}</div>
          </div>
          <Button size="sm" onClick={() => onConfirm({ title: 'sign out session', description: s.current ? 'Sign out on this device?' : `Sign out ${describeUserAgent(s.userAgent)}?`, confirmLabel: 'Sign out', danger: true, onConfirm: () => onRevoke(s) })}>revoke</Button>
        </div>
      ))}
    </div>
  );
}
