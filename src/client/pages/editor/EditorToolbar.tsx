import { FiEye, FiEyeOff, FiFilePlus, FiLogIn, FiMoon, FiSave, FiSliders, FiSun, FiUpload } from '../../components/Icons';
import type { PasteTtlOption, PasteVisibility } from '../../../shared/types';
import type { CleanbinTheme } from '../../hooks/useTheme';

export type EncryptionMode = 'none' | 'link' | 'password';

const iconBtn: React.CSSProperties = {
  backgroundColor: 'var(--cb-bg)', color: 'var(--cb-text)', border: '1px solid var(--cb-border)', borderRadius: 4,
  padding: 10, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
};

interface EditorToolbarProps {
  editMode?: boolean;
  isLoggedIn: boolean;
  isPermanent: boolean;
  isPrivate: boolean;
  isBurn: boolean;
  encryptionMode: EncryptionMode;
  encryptionPassword: string;
  customSlug: string;
  theme: CleanbinTheme;
  ttl: PasteTtlOption;
  hasContent: boolean;
  saving: boolean;
  onNavigateDashboard: () => void;
  onNavigateLogin: () => void;
  onEncryptionModeChange: (m: EncryptionMode) => void;
  onPasswordChange: (p: string) => void;
  onSlugChange: (s: string) => void;
  onToggleTheme: () => void;
  onToggleVisibility: () => void;
  onTtlChange: (t: PasteTtlOption) => void;
  onImportClick: () => void;
  onClear: () => void;
  onSave: () => void;
}

export function EditorToolbar(p: EditorToolbarProps) {
  const encrypted = p.encryptionMode !== 'none';
  return (
    <div className="editor-buttons" style={{ display: 'flex', gap: 8, backgroundColor: 'var(--cb-bg)', padding: 5, borderRadius: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      {p.isLoggedIn ? (
        <button onClick={p.onNavigateDashboard} style={iconBtn} title="Dashboard" aria-label="Dashboard"><FiSliders size={20} /></button>
      ) : (
        <button onClick={p.onNavigateLogin} style={{ ...iconBtn, color: 'var(--cb-text-dim)' }} title="Log in" aria-label="Log in"><FiLogIn size={20} /></button>
      )}
      <button type="button" onClick={p.onToggleTheme} style={iconBtn} title="Toggle light/dark theme" aria-label="Toggle theme">{p.theme === 'dark' ? <FiSun size={18} /> : <FiMoon size={18} />}</button>
      <button type="button" onClick={p.onImportClick} style={iconBtn} title="Import local file (or drag & drop)" aria-label="Import file"><FiUpload size={18} /></button>
      <select
        aria-label="Encryption mode"
        title="Client-side encryption"
        value={p.encryptionMode}
        onChange={(e) => p.onEncryptionModeChange(e.target.value as EncryptionMode)}
        style={{ height: 42, width: 'auto', marginBottom: 0, padding: '0 8px', borderRadius: 4, border: `1px solid ${encrypted ? 'var(--cb-enc-border)' : 'var(--cb-border)'}`, backgroundColor: encrypted ? 'var(--cb-enc-bg)' : 'var(--cb-bg)', color: encrypted ? 'var(--cb-ok)' : 'var(--cb-text-dim)', fontFamily: 'monospace', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}
      >
        <option value="none">No E2EE</option>
        <option value="link">E2EE Key</option>
        <option value="password">E2EE Pass</option>
      </select>
      {p.encryptionMode === 'password' && (
        <input type="password" placeholder="Passphrase" aria-label="Encryption passphrase" value={p.encryptionPassword} onChange={(e) => p.onPasswordChange(e.target.value)} style={{ height: 42, width: 130, marginBottom: 0, padding: '0 8px', borderRadius: 4, border: '1px solid var(--cb-enc-border)', backgroundColor: 'var(--cb-enc-bg)', color: 'var(--cb-text)', fontFamily: 'monospace', fontSize: 11 }} />
      )}
      {p.isLoggedIn && !p.editMode && (
        <input type="text" placeholder="custom-slug" aria-label="Custom link slug" maxLength={48} value={p.customSlug} onChange={(e) => p.onSlugChange(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))} style={{ height: 42, width: 118, marginBottom: 0, padding: '0 8px', borderRadius: 4, border: '1px solid var(--cb-border)', backgroundColor: 'var(--cb-bg)', color: 'var(--cb-text)', fontFamily: 'monospace', fontSize: 11 }} />
      )}
      {p.isLoggedIn && !p.editMode && (
        <button type="button" onClick={p.onToggleVisibility} style={{ ...iconBtn, backgroundColor: p.isPrivate ? 'var(--cb-priv-bg)' : 'var(--cb-bg)', color: p.isPrivate ? 'var(--cb-warn)' : 'var(--cb-text-dim)', borderColor: p.isPrivate ? 'var(--cb-priv-border)' : 'var(--cb-border)', padding: '0 10px', height: 42, gap: 5, fontFamily: 'monospace', fontSize: 11, fontWeight: 600 }} aria-label="Toggle paste visibility" aria-pressed={p.isPrivate}>
          {p.isPrivate ? <FiEyeOff size={15} /> : <FiEye size={15} />}<span>{p.isPrivate ? 'Priv' : 'Pub'}</span>
        </button>
      )}
      {!p.editMode && (
        <select aria-label="Paste expiration" value={p.ttl} onChange={(e) => p.onTtlChange(e.target.value as PasteTtlOption)} style={{ width: 'auto', height: 42, marginBottom: 0, padding: '0 10px', borderRadius: 4, border: `1px solid ${p.isPermanent ? 'var(--cb-perm-border)' : p.isBurn ? 'var(--cb-burn-border)' : 'var(--cb-border)'}`, backgroundColor: p.isPermanent ? 'var(--cb-perm-bg)' : p.isBurn ? 'var(--cb-burn-bg)' : 'var(--cb-bg)', color: p.isPermanent ? 'var(--cb-ok)' : p.isBurn ? 'var(--cb-warn)' : 'var(--cb-text-muted)', fontFamily: 'monospace', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}>
          <option value="30d">30d</option><option value="7d">7d</option><option value="24h">24h</option><option value="1h">1h</option><option value="burn">1 read</option>
          {p.isLoggedIn && <option value="permanent">Perm</option>}
        </select>
      )}
      {!p.editMode && (
        <button onClick={p.onClear} disabled={!p.hasContent} style={{ ...iconBtn, backgroundColor: !p.hasContent ? 'var(--cb-surface-hover)' : 'var(--cb-bg)', color: !p.hasContent ? 'var(--cb-text-faint)' : 'var(--cb-text)', cursor: !p.hasContent ? 'not-allowed' : 'pointer' }} title="New"><FiFilePlus size={20} /></button>
      )}
      <button onClick={p.onSave} disabled={p.saving} style={iconBtn} title="Save (Ctrl+S)"><FiSave size={20} /></button>
    </div>
  );
}
export type { PasteVisibility };
