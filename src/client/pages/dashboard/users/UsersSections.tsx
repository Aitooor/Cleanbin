import { FiClipboard, FiEdit2, FiRefreshCw, FiShield, FiTrash2 } from '../../../components/Icons';
import type { DashboardUser, SessionRole } from '../../../../shared/types';
import { Button, type ConfirmRequest, IconButton } from '../../../components/CleanUi';
import { formatBytes, formatDate } from '../../../utils/format';

export { UserEditModal } from './UserEditModal';

export function UsersInvitePanel({
  email, newRole, limitInput, busy, setupUrl,
  onEmailChange, onRoleChange, onLimitChange, onInvite, onCopyLink,
}: {
  email: string; newRole: SessionRole; limitInput: string; busy: boolean; setupUrl: string | null;
  onEmailChange: (v: string) => void; onRoleChange: (r: SessionRole) => void; onLimitChange: (v: string) => void;
  onInvite: () => void; onCopyLink: (u: string) => void;
}) {
  return (
    <div className="cb-panel">
      <div className="cb-section-head">
        <span className="cb-section-title">invite account</span>
        <span className="cb-section-sub">Invitee sets password to join (2FA mandatory only for admins)</span>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label className="cb-field" style={{ flex: '1 1 220px' }}><span className="cb-label">email</span><input type="email" className="cb-input" placeholder="user@example.com" value={email} onChange={(e) => onEmailChange(e.target.value)} /></label>
        <label className="cb-field"><span className="cb-label">role</span><select className="cb-select" value={newRole} onChange={(e) => onRoleChange(e.target.value as SessionRole)}><option value="user">user</option><option value="admin">admin</option></select></label>
        <label className="cb-field" style={{ width: 110 }}><span className="cb-label">perm delete cap</span><input type="number" min={0} className="cb-input" value={limitInput} onChange={(e) => onLimitChange(e.target.value)} /></label>
        <Button variant="primary" disabled={busy} onClick={onInvite}>Invite</Button>
      </div>
      {setupUrl && <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input className="cb-input" readOnly value={setupUrl} onFocus={(e) => e.target.select()} /><IconButton label="Copy setup link" onClick={() => onCopyLink(setupUrl)}><FiClipboard size={15} /></IconButton></div>}
    </div>
  );
}

export function UsersTable({
  users, busy, onEdit, onAction, onDelete, onConfirm,
}: {
  users: DashboardUser[]; busy: boolean; onEdit: (u: DashboardUser) => void;
  onAction: (email: string, action: string, msg: string) => void; onDelete: (email: string) => void; onConfirm: (req: ConfirmRequest) => void;
}) {
  return (
    <div className="cb-table-wrap">
      <table className="cb-table">
        <thead><tr><th>email</th><th>role</th><th>usage</th><th>cap</th><th>status</th><th>2fa</th><th>passkey</th><th>created</th><th className="cb-right" /></tr></thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.email}>
              <td>{u.email}{u.immutable ? <span style={{ color: '#666' }}> (env)</span> : null}</td>
              <td><span className={`cb-tag ${u.role === 'admin' ? 'cb-tag--accent' : ''}`}>{u.role}</span></td>
              <td style={{ color: '#888', whiteSpace: 'nowrap' }}>{u.pasteCount ?? 0} · {formatBytes(u.storedBytes ?? 0)}</td>
              <td style={{ color: '#888' }}>{u.role === 'admin' ? '∞' : u.permanentDeleteLimit}</td>
              <td><span className={`cb-tag ${u.status === 'invited' ? 'cb-tag--warn' : ''}`}>{u.status}</span></td>
              <td><span className={`cb-tag ${u.totpEnabled ? 'cb-tag--perm' : ''}`}>{u.totpEnabled ? 'on' : 'off'}</span></td>
              <td><span className={`cb-tag ${u.hasPasskey ? 'cb-tag--perm' : ''}`}>{u.hasPasskey ? 'yes' : '—'}</span></td>
              <td style={{ color: '#666' }}>{formatDate(u.createdAt)}</td>
              <td className="cb-right">
                <span className="cb-row-actions">
                  {u.invitePending && !u.immutable && <IconButton label="Resend invite" size="sm" disabled={busy} onClick={() => onAction(u.email, 'resend-invite', 'Invite resent')}><FiRefreshCw size={14} /></IconButton>}
                  {u.totpEnabled && <IconButton label="Reset 2FA" size="sm" disabled={busy} onClick={() => onConfirm({ title: 'reset 2fa', description: `Reset two-factor authentication for ${u.email}?`, confirmLabel: 'Reset 2FA', danger: true, onConfirm: () => onAction(u.email, 'reset-2fa', '2FA reset') })}><FiShield size={14} /></IconButton>}
                  <IconButton label="Edit" size="sm" onClick={() => onEdit(u)}><FiEdit2 size={14} /></IconButton>
                  {!u.immutable && <IconButton label="Delete" size="sm" danger disabled={busy} onClick={() => onConfirm({ title: 'delete account', description: `Delete account ${u.email}?`, confirmLabel: 'Delete', danger: true, onConfirm: () => onDelete(u.email) })}><FiTrash2 size={14} /></IconButton>}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
