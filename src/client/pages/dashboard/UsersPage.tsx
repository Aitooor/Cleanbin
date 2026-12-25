import { useCallback, useEffect, useState } from 'react';
import type { DashboardUser, SessionRole } from '../../../shared/types';
import { ConfirmModal, type ConfirmRequest } from '../../components/CleanUi';
import { useNotification } from '../../components/NotificationProvider';
import { useSession } from '../../hooks/useSession';
import { UserEditModal, UsersInvitePanel, UsersTable } from './users/UsersSections';
export default function UsersPage() {
  const { role } = useSession();
  const { addNotification } = useNotification();
  const isAdmin = role === 'admin';

  const [users, setUsers] = useState<DashboardUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [newRole, setNewRole] = useState<SessionRole>('user');
  const [limitInput, setLimitInput] = useState('2');
  const [busy, setBusy] = useState(false);
  const [setupUrl, setSetupUrl] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<DashboardUser | null>(null);
  const [editRole, setEditRole] = useState<SessionRole>('user');
  const [editLimit, setEditLimit] = useState('0');
  const [editPassword, setEditPassword] = useState('');
  const [resetUrl, setResetUrl] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const fetchUsers = useCallback(async (): Promise<DashboardUser[]> => {
    if (!isAdmin) { setLoading(false); return []; }
    setLoading(true);
    try { const res = await fetch('/api/users'); if (!res.ok) return []; const d: DashboardUser[] = await res.json(); setUsers(d); return d; }
    finally { setLoading(false); }
  }, [isAdmin]);
  useEffect(() => { void fetchUsers(); }, [fetchUsers]);
  useEffect(() => {
    if (!isAdmin) return;
    fetch('/api/settings').then((r) => (r.ok ? r.json() : null)).then((d) => { if (typeof d?.defaultUserDeleteLimit === 'number') setLimitInput(String(d.defaultUserDeleteLimit)); }).catch(() => {});
  }, [isAdmin]);
  if (!isAdmin) return <div className="cb-empty">Administrator role is required to manage accounts.</div>;
  const copyLink = (url: string) => navigator.clipboard?.writeText(url).then(() => addNotification('Link copied'), () => addNotification('Could not copy link'));

  const handleInvite = async () => {
    if (busy) return;
    const limit = Number(limitInput);
    if (!Number.isInteger(limit) || limit < 0) { addNotification('Permanent delete limit must be >= 0.'); return; }
    if (!/\S+@\S+\.\S+/.test(email.trim())) { addNotification('Enter a valid email.'); return; }
    setBusy(true);
    try {
      const res = await fetch('/api/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim(), role: newRole, permanentDeleteLimit: limit }) });
      const data = await res.json().catch(() => ({}));
      if (res.status === 201) { setEmail(''); setSetupUrl(data.setupUrl || null); addNotification(data.setupUrl ? 'Account created. Copy manual setup link below.' : 'Invitation email sent.'); await fetchUsers(); }
      else addNotification(data.message || 'Failed to invite user.');
    } finally { setBusy(false); }
  };

  const handleSaveEdit = async () => {
    if (!editTarget || busy) return;
    const limit = Number(editLimit);
    if (!Number.isInteger(limit) || limit < 0) { addNotification('Limit must be >= 0.'); return; }
    setBusy(true);
    try {
      const patch: Record<string, unknown> = { role: editRole, permanentDeleteLimit: limit, ...(editPassword ? { password: editPassword } : {}) };
      const res = await fetch(`/api/users/${encodeURIComponent(editTarget.email)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) });
      const data = await res.json().catch(() => ({}));
      if (res.ok) { addNotification('Account updated'); setEditTarget(null); await fetchUsers(); }
      else addNotification(data.message || 'Failed to update account');
    } finally { setBusy(false); }
  };

  const runAction = async (targetEmail: string, action: string, okMsg: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(targetEmail)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        if (data.setupUrl) { if (action === 'resend-invite') setSetupUrl(data.setupUrl); else setResetUrl(data.setupUrl); addNotification('Link generated. Copy it below.'); }
        else addNotification(okMsg);
        const list = await fetchUsers();
        setEditTarget((cur) => (cur ? list.find((u) => u.email === cur.email) ?? cur : cur));
      } else addNotification(data.message || 'Action failed');
    } finally { setBusy(false); }
  };

  const performDelete = async (targetEmail: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(targetEmail)}`, { method: 'DELETE' });
      if (res.ok) { addNotification('Account deleted'); if (editTarget?.email === targetEmail) setEditTarget(null); await fetchUsers(); }
      else addNotification((await res.json().catch(() => ({}))).message || 'Failed to delete account');
    } finally { setBusy(false); }
  };

  return (
    <>
      <UsersInvitePanel email={email} newRole={newRole} limitInput={limitInput} busy={busy} setupUrl={setupUrl} onEmailChange={setEmail} onRoleChange={setNewRole} onLimitChange={setLimitInput} onInvite={() => void handleInvite()} onCopyLink={copyLink} />
      {loading ? <div className="cb-empty">Loading accounts…</div> : (
        <UsersTable users={users} busy={busy} onEdit={(u) => { setResetUrl(null); setEditTarget(u); setEditRole(u.role); setEditLimit(String(u.permanentDeleteLimit)); setEditPassword(''); }} onAction={(e, a, m) => void runAction(e, a, m)} onDelete={(e) => void performDelete(e)} onConfirm={(req) => setConfirm({ ...req, onConfirm: () => { setConfirm(null); req.onConfirm(); } })} />
      )}
      {editTarget && <UserEditModal target={editTarget} editRole={editRole} editLimit={editLimit} editPassword={editPassword} resetUrl={resetUrl} busy={busy} onRoleChange={setEditRole} onLimitChange={setEditLimit} onPasswordChange={setEditPassword} onSave={() => void handleSaveEdit()} onAction={(e, a, m) => void runAction(e, a, m)} onCopyLink={copyLink} onClose={() => setEditTarget(null)} />}
      {confirm && <ConfirmModal {...confirm} busy={busy} onClose={() => setConfirm(null)} />}
    </>
  );
}
