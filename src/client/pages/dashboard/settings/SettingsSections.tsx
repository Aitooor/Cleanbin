import type { RegistrationMode, StorageStats } from '../../../../shared/types';
import { Button } from '../../../components/CleanUi';
import { formatBytes } from '../../../utils/format';

export function SettingsRegistrationCard({
  regMode, requireEmailVerification, mailerConfigured, busy, onSavePatch, onToggleVerify,
}: {
  regMode: RegistrationMode; requireEmailVerification: boolean; mailerConfigured: boolean; busy: boolean;
  onSavePatch: (override: Record<string, unknown>, msg: string) => void;
  onToggleVerify: (next: boolean) => void;
}) {
  return (
    <div className="cb-panel">
      <div className="cb-section-head">
        <span className="cb-section-title">registration & anti-spam</span>
        <span className="cb-section-sub">
          {regMode === 'open' ? 'Public registration active on /login (2FA mandatory only for admins).' : 'Invite-only · only administrators can invite accounts.'}
        </span>
      </div>
      <div className="cb-kv-row">
        <div>
          <div>registration mode</div>
          <div className="cb-section-sub">Switch between administrator invitations and public self-registration.</div>
        </div>
        <div className="cb-tabs" style={{ borderBottom: 'none', paddingBottom: 0 }}>
          <button type="button" className={`cb-tab ${regMode === 'invite' ? 'cb-tab--active' : ''}`.trim()} disabled={busy} onClick={() => onSavePatch({ registrationMode: 'invite' }, 'Registration set to invite-only.')}>invite only</button>
          <button type="button" className={`cb-tab ${regMode === 'open' ? 'cb-tab--active' : ''}`.trim()} disabled={busy} onClick={() => onSavePatch({ registrationMode: 'open' }, 'Open registration enabled.')}>open registration</button>
        </div>
      </div>
      <div className="cb-kv-row">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>require email verification</span>
            <span className={`cb-tag ${mailerConfigured ? 'cb-tag--perm' : 'cb-tag--warn'}`}>{mailerConfigured ? 'resend ready' : 'mailer not configured'}</span>
          </div>
          <div className="cb-section-sub">
            {mailerConfigured ? 'When enabled, public sign-ups receive a one-time email link before activating 2FA.' : 'Set RESEND_API_KEY and MAIL_FROM on the server to enable email verification.'}
          </div>
        </div>
        <input type="checkbox" aria-label="Require email verification" className="cb-checkbox" checked={requireEmailVerification} disabled={busy || (!mailerConfigured && !requireEmailVerification)} onChange={(e) => onToggleVerify(e.target.checked)} />
      </div>
    </div>
  );
}

export function SettingsQuotasCard({
  values, busy, onChange, onSave,
}: {
  values: { maxPastes: string; maxPublic: string; maxPrivate: string; maxStorageMb: string; defaultCap: string };
  busy: boolean;
  onChange: (field: 'maxPastes' | 'maxPublic' | 'maxPrivate' | 'maxStorageMb' | 'defaultCap', value: string) => void;
  onSave: () => void;
}) {
  const fields: Array<['maxPastes' | 'maxPublic' | 'maxPrivate' | 'maxStorageMb' | 'defaultCap', string, string]> = [
    ['maxPastes', 'max total pastes', '1'], ['maxPublic', 'max public pastes', '1'],
    ['maxPrivate', 'max private pastes', '1'], ['maxStorageMb', 'max disk (MB compressed)', '0.5'],
    ['defaultCap', 'default perm delete cap', '1'],
  ];
  return (
    <div className="cb-panel">
      <div className="cb-section-head">
        <span className="cb-section-title">user quotas & limits</span>
        <span className="cb-section-sub">Applies to standard user accounts (0 = unlimited). Administrators are never capped.</span>
      </div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        {fields.map(([key, label, step]) => (
          <label key={key} className="cb-field" style={{ flex: '1 1 150px' }}>
            <span className="cb-label">{label}</span>
            <input type="number" min={0} step={step} className="cb-input" value={values[key]} onChange={(e) => onChange(key, e.target.value)} />
          </label>
        ))}
        <Button variant="primary" disabled={busy} onClick={onSave}>Save quotas</Button>
      </div>
    </div>
  );
}

export function SettingsStorageCard({
  storage, busy, onCompact,
}: { storage: StorageStats | null; busy: boolean; onCompact: () => void }) {
  return (
    <div className="cb-panel">
      <div className="cb-section-head">
        <div>
          <span className="cb-section-title">disk footprint & compression</span>
          <div className="cb-section-sub">Pastes are stored as pure Brotli-11 text streams without JSON metadata or Base64 inflation.</div>
        </div>
        <Button disabled={busy} onClick={onCompact}>{busy ? 'compacting…' : 'compact & vacuum db'}</Button>
      </div>
      {storage && (
        <div className="cb-stats">
          <div className="cb-stat"><span className="cb-stat-label">stored pastes</span><span className="cb-stat-val">{storage.pasteCount}</span></div>
          <div className="cb-stat"><span className="cb-stat-label">raw text size</span><span className="cb-stat-val">{formatBytes(storage.rawBytes)}</span></div>
          <div className="cb-stat"><span className="cb-stat-label">compressed payload</span><span className="cb-stat-val cb-stat-val--perm">{formatBytes(storage.storedBytes)}{storage.savingsPercent > 0 ? <span style={{ fontSize: 11, marginLeft: 6, color: '#90ee90' }}>(-{storage.savingsPercent}%)</span> : null}</span></div>
          {storage.dbFileBytes !== null && <div className="cb-stat"><span className="cb-stat-label">sqlite db on disk</span><span className="cb-stat-val">{formatBytes(storage.dbFileBytes)}</span></div>}
        </div>
      )}
    </div>
  );
}
