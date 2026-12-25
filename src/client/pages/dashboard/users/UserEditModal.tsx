import { FiClipboard } from '../../../components/Icons';
import type { DashboardUser, SessionRole } from '../../../../shared/types';
import { Button, IconButton, Modal } from '../../../components/CleanUi';

export function UserEditModal({
  target, editRole, editLimit, editPassword, resetUrl, busy,
  onRoleChange, onLimitChange, onPasswordChange, onSave, onAction, onCopyLink, onClose,
}: {
  target: DashboardUser; editRole: SessionRole; editLimit: string; editPassword: string; resetUrl: string | null; busy: boolean;
  onRoleChange: (r: SessionRole) => void; onLimitChange: (v: string) => void; onPasswordChange: (v: string) => void;
  onSave: () => void; onAction: (email: string, action: string, msg: string) => void; onCopyLink: (u: string) => void; onClose: () => void;
}) {
  return (
    <Modal title={`account · ${target.email}`} onClose={onClose} footer={target.immutable ? <Button onClick={onClose}>Close</Button> : <><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy} onClick={onSave}>Save</Button></>}>
      {!target.immutable ? (
        <>
          <label className="cb-field"><span className="cb-label">role</span><select className="cb-select" value={editRole} onChange={(e) => onRoleChange(e.target.value as SessionRole)}><option value="user">user</option><option value="admin">admin</option></select></label>
          <label className="cb-field"><span className="cb-label">permanent delete limit</span><input type="number" min={0} className="cb-input" value={editLimit} onChange={(e) => onLimitChange(e.target.value)} /></label>
          <label className="cb-field"><span className="cb-label">set password directly (optional)</span><input type="password" className="cb-input" placeholder="leave empty to keep current" value={editPassword} onChange={(e) => onPasswordChange(e.target.value)} /></label>
          <hr className="cb-divider" />
        </>
      ) : <div className="cb-notice">Environment admin role and limits are fixed via env vars. Recovery actions below remain available.</div>}
      <div className="cb-kv-row"><div><div>passkey</div><div className="cb-section-sub">Removing passkey restores password + 2FA login.</div></div><Button size="sm" variant="danger" disabled={busy || !target.hasPasskey} onClick={() => onAction(target.email, 'remove-passkey', 'Passkey removed')}>remove passkey</Button></div>
      <div className="cb-kv-row"><div><div>two-factor (totp)</div><div className="cb-section-sub">Forces new 2FA setup on next sign-in.</div></div><Button size="sm" disabled={busy || !target.totpEnabled} onClick={() => onAction(target.email, 'reset-2fa', '2FA reset')}>reset 2fa</Button></div>
      <div className="cb-kv-row"><div><div>password recovery</div><div className="cb-section-sub">Revokes sessions, clears 2FA/passkey, issues setup link.</div></div><Button size="sm" disabled={busy} onClick={() => onAction(target.email, 'reset-password', 'Reset link sent')}>reset password</Button></div>
      {resetUrl && <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input className="cb-input" readOnly value={resetUrl} onFocus={(e) => e.target.select()} /><IconButton label="Copy reset link" onClick={() => onCopyLink(resetUrl)}><FiClipboard size={15} /></IconButton></div>}
    </Modal>
  );
}
