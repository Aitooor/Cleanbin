import { startRegistration } from '@simplewebauthn/browser';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ApiTokenInfo, DashboardSessionInfo, UserQuotaUsage } from '../../../shared/types';
import { ConfirmModal, type ConfirmRequest } from '../../components/CleanUi';
import { useNotification } from '../../components/NotificationProvider';
import { useSession } from '../../hooks/useSession';
import { formatBytes } from '../../utils/format';
import { AccountAuthPanel, AccountSessionsPanel } from './account/AccountSecurityPanels';
import { AccountTokensPanel } from './account/AccountTokensPanel';

export default function AccountPage() {
  const navigate = useNavigate();
  const { email, role, totpEnabled, permanentDeleteLimit, refreshSession, signOut } = useSession();
  const { addNotification } = useNotification();
  const isAdmin = role === 'admin';
  const [passkeyReg, setPasskeyReg] = useState<boolean | null>(null);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [totpSetup, setTotpSetup] = useState<{ groupedSecret: string; otpauthUrl: string } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [totpBusy, setTotpBusy] = useState(false);
  const [sessions, setSessions] = useState<DashboardSessionInfo[] | null>(null);
  const [tokens, setTokens] = useState<ApiTokenInfo[] | null>(null);
  const [usage, setUsage] = useState<UserQuotaUsage | null>(null);
  const [tokenLabel, setTokenLabel] = useState('');
  const [tokenBusy, setTokenBusy] = useState(false);
  const [freshToken, setFreshToken] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  const loadSessions = useCallback(() => fetch('/api/sessions').then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => setSessions(Array.isArray(d.sessions) ? d.sessions : [])).catch(() => setSessions([])), []);
  const loadTokens = useCallback(() => fetch('/api/tokens', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => { setTokens(Array.isArray(d.tokens) ? d.tokens : []); if (d.usage) setUsage(d.usage); }).catch(() => setTokens([])), []);

  useEffect(() => {
    if (!email) return;
    fetch(`/api/auth/passkey/status?email=${encodeURIComponent(email)}`).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => setPasskeyReg(!!d.hasPasskey)).catch(() => setPasskeyReg(false));
  }, [email]);
  useEffect(() => { void loadSessions(); void loadTokens(); }, [loadSessions, loadTokens]);

  const registerPasskey = async () => {
    setPasskeyBusy(true);
    try {
      if (import.meta.env.VITE_DEMO_MODE === '1') { if ((await fetch('/api/auth/passkey/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ demo: true }) })).ok) { setPasskeyReg(true); addNotification('Simulated passkey active.'); } return; }
      const optRes = await fetch('/api/auth/passkey/register-options', { method: 'POST' });
      if (!optRes.ok) { addNotification('Could not start passkey registration.'); return; }
      const verRes = await fetch('/api/auth/passkey/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ response: await startRegistration({ optionsJSON: await optRes.json() }) }) });
      if (verRes.ok) { setPasskeyReg(true); addNotification('Passkey registered.'); } else addNotification('Passkey registration failed.');
    } catch { addNotification('Passkey registration cancelled.'); } finally { setPasskeyBusy(false); }
  };

  const handleCreateToken = async () => {
    if (tokenBusy || !tokenLabel.trim()) { if (!tokenLabel.trim()) addNotification('Enter a label for the API token.'); return; }
    setTokenBusy(true);
    try {
      const res = await fetch('/api/tokens', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: tokenLabel.trim() }) });
      const data = await res.json().catch(() => ({}));
      if (res.status === 201 && typeof data.token === 'string') { setTokenLabel(''); setFreshToken(data.token); addNotification('API token created.'); await loadTokens(); }
      else addNotification(data.message || 'Could not create API token.');
    } finally { setTokenBusy(false); }
  };

  const copyText = (text: string, msg: string) => navigator.clipboard?.writeText(text).then(() => addNotification(msg), () => addNotification('Could not copy'));
  const openConfirm = (r: ConfirmRequest) => setConfirm({ ...r, onConfirm: () => { setConfirm(null); r.onConfirm(); } });

  return (
    <>
      <div className="cb-panel">
        <span className="cb-section-title">identity & quota</span>
        <div className="cb-kv-row"><span className="cb-label">email</span><span>{email}</span></div>
        <div className="cb-kv-row"><span className="cb-label">role</span><span className={`cb-tag ${isAdmin ? 'cb-tag--accent' : ''}`}>{role}</span></div>
        {usage && <><div className="cb-kv-row"><span className="cb-label">pastes & visibility</span><span>{usage.pasteCount}{usage.maxPastesPerUser > 0 ? ` / ${usage.maxPastesPerUser}` : ''} total · {usage.publicCount}{usage.maxPublicPastesPerUser ? ` / ${usage.maxPublicPastesPerUser}` : ''} public · {usage.privateCount}{usage.maxPrivatePastesPerUser ? ` / ${usage.maxPrivatePastesPerUser}` : ''} private</span></div><div className="cb-kv-row"><span className="cb-label">disk usage</span><span>{formatBytes(usage.storedBytes)}{usage.maxStorageMbPerUser > 0 ? ` / ${usage.maxStorageMbPerUser} MB` : ' (unlimited)'} on disk</span></div></>}
        {!isAdmin && permanentDeleteLimit !== null && <div className="cb-kv-row"><span className="cb-label">permanent delete cap</span><span>{permanentDeleteLimit} per batch</span></div>}
      </div>
      <AccountTokensPanel originUrl={typeof window !== 'undefined' ? window.location.origin : 'https://cleanbin.xyz'} tokens={tokens} tokenLabel={tokenLabel} freshToken={freshToken} busy={tokenBusy} onLabelChange={setTokenLabel} onCreate={() => void handleCreateToken()} onRevoke={(tok) => void fetch(`/api/tokens/${encodeURIComponent(tok.id)}`, { method: 'DELETE' }).then((r) => { if (r.ok) { addNotification('API token revoked.'); void loadTokens(); } })} onCopy={copyText} onConfirm={openConfirm} />
      <AccountAuthPanel isAdmin={isAdmin} passkeyRegistered={passkeyReg} passkeyBusy={passkeyBusy} totpEnabled={totpEnabled} totpSetup={totpSetup} totpCode={totpCode} totpBusy={totpBusy} onRegisterPasskey={() => void registerPasskey()} onRemovePasskey={() => void fetch('/api/auth/passkey', { method: 'DELETE' }).then((r) => { if (r.ok) { setPasskeyReg(false); addNotification('Passkey removed.'); } })} onStartTotp={() => void fetch('/api/auth/totp/start', { method: 'POST' }).then((r) => r.json()).then((d) => { if (d.otpauthUrl) { setTotpSetup({ groupedSecret: d.groupedSecret, otpauthUrl: d.otpauthUrl }); setTotpCode(''); } })} onConfirmTotp={() => { setTotpBusy(true); void fetch('/api/auth/totp/enable', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: totpCode.trim() }) }).then(async (r) => { if (r.ok) { setTotpSetup(null); setTotpCode(''); await refreshSession(); addNotification('Two-factor authentication enabled.'); } else addNotification('Invalid verification code.'); }).finally(() => setTotpBusy(false)); }} onDisableTotp={() => void fetch('/api/auth/totp', { method: 'DELETE' }).then(async (r) => { if (r.ok) { await refreshSession(); addNotification('Two-factor authentication disabled.'); } })} onTotpCodeChange={setTotpCode} onCancelTotp={() => setTotpSetup(null)} onConfirm={openConfirm} />
      <AccountSessionsPanel sessions={sessions} onSignOutAll={() => void signOut().then(() => navigate('/login'))} onRevoke={(s) => void fetch(`/api/sessions/${encodeURIComponent(s.id)}`, { method: 'DELETE' }).then(async (r) => { if (r.ok) { if (s.current) { await signOut(); navigate('/login'); } else { addNotification('Device signed out.'); void loadSessions(); } } })} onConfirm={openConfirm} />
      {confirm && <ConfirmModal {...confirm} onClose={() => setConfirm(null)} />}
    </>
  );
}
