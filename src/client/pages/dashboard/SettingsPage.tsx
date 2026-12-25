import { useCallback, useEffect, useState } from 'react';
import type { RegistrationMode, StorageStats } from '../../../shared/types';
import { useNotification } from '../../components/NotificationProvider';
import { useSession } from '../../hooks/useSession';
import { formatBytes } from '../../utils/format';
import { SettingsQuotasCard, SettingsRegistrationCard, SettingsStorageCard } from './settings/SettingsSections';

export default function SettingsPage() {
  const { role } = useSession();
  const { addNotification } = useNotification();
  const isAdmin = role === 'admin';

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [compactBusy, setCompactBusy] = useState(false);
  const [regMode, setRegMode] = useState<RegistrationMode>('invite');
  const [requireVerify, setRequireVerify] = useState(false);
  const [mailerReady, setMailerReady] = useState(false);
  const [quotas, setQuotas] = useState({ maxPastes: '100', maxPublic: '0', maxPrivate: '25', maxStorageMb: '10', defaultCap: '2' });
  const [storage, setStorage] = useState<StorageStats | null>(null);

  const applyPayload = useCallback((d: Record<string, unknown>) => {
    if (d.registrationMode === 'open' || d.registrationMode === 'invite') setRegMode(d.registrationMode);
    if (typeof d.requireEmailVerification === 'boolean') setRequireVerify(d.requireEmailVerification);
    if (typeof d.mailerConfigured === 'boolean') setMailerReady(d.mailerConfigured);
    setQuotas((prev) => ({
      maxPastes: typeof d.maxPastesPerUser === 'number' ? String(d.maxPastesPerUser) : prev.maxPastes,
      maxPublic: typeof d.maxPublicPastesPerUser === 'number' ? String(d.maxPublicPastesPerUser) : prev.maxPublic,
      maxPrivate: typeof d.maxPrivatePastesPerUser === 'number' ? String(d.maxPrivatePastesPerUser) : prev.maxPrivate,
      maxStorageMb: typeof d.maxStorageMbPerUser === 'number' ? String(d.maxStorageMbPerUser) : prev.maxStorageMb,
      defaultCap: typeof d.defaultUserDeleteLimit === 'number' ? String(d.defaultUserDeleteLimit) : prev.defaultCap,
    }));
    if (d.storage && typeof d.storage === 'object') setStorage(d.storage as StorageStats);
  }, []);

  useEffect(() => {
    if (!isAdmin) { setLoading(false); return; }
    fetch('/api/settings', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(applyPayload)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [isAdmin, applyPayload]);

  if (!isAdmin) return <div className="cb-empty">Administrator role is required to manage instance settings.</div>;
  if (loading) return <div className="cb-empty">Loading settings…</div>;

  const savePatch = async (override: Record<string, unknown> = {}, msg?: string) => {
    if (busy) return;
    const nums = { cap: Number(quotas.defaultCap), maxPastes: Number(quotas.maxPastes), maxPublic: Number(quotas.maxPublic), maxPrivate: Number(quotas.maxPrivate), maxMb: Number(quotas.maxStorageMb) };
    if (![nums.cap, nums.maxPastes, nums.maxPublic, nums.maxPrivate].every((n) => Number.isInteger(n) && n >= 0) || !Number.isFinite(nums.maxMb) || nums.maxMb < 0) {
      addNotification('All quota values must be valid non-negative numbers (0 = unlimited).');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ registrationMode: regMode, requireEmailVerification: requireVerify, defaultUserDeleteLimit: nums.cap, maxPastesPerUser: nums.maxPastes, maxPublicPastesPerUser: nums.maxPublic, maxPrivatePastesPerUser: nums.maxPrivate, maxStorageMbPerUser: nums.maxMb, ...override }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) { applyPayload(data); addNotification(msg || 'Instance settings saved.'); }
      else addNotification((data as { message?: string }).message || 'Failed to save settings.');
    } finally { setBusy(false); }
  };

  const handleCompact = async () => {
    if (compactBusy) return;
    setCompactBusy(true);
    try {
      const res = await fetch('/api/settings/compact', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.storage) { setStorage(data.storage as StorageStats); addNotification(`Database compacted & vacuumed (${formatBytes((data.storage as StorageStats).storedBytes)} compressed).`); }
      else addNotification('Storage compaction failed.');
    } finally { setCompactBusy(false); }
  };

  return (
    <>
      <SettingsRegistrationCard regMode={regMode} requireEmailVerification={requireVerify} mailerConfigured={mailerReady} busy={busy} onSavePatch={(ov, m) => void savePatch(ov, m)} onToggleVerify={(n) => { setRequireVerify(n); void savePatch({ requireEmailVerification: n }, n ? 'Email verification enabled for open sign-ups.' : 'Email verification disabled.'); }} />
      <SettingsQuotasCard values={quotas} busy={busy} onChange={(k, v) => setQuotas((prev) => ({ ...prev, [k]: v }))} onSave={() => void savePatch()} />
      <SettingsStorageCard storage={storage} busy={compactBusy} onCompact={() => void handleCompact()} />
    </>
  );
}
