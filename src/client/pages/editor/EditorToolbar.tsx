import { FiEye, FiEyeOff, FiFilePlus, FiLogIn, FiMoon, FiSave, FiSliders, FiSun, FiUpload } from 'react-icons/fi';
import type { PasteTtlOption, PasteVisibility } from '../../../shared/types';
import type { CleanbinTheme } from '../../hooks/useTheme';

export type EncryptionMode = 'none' | 'link' | 'password';

const iconBtn: React.CSSProperties = {
  backgroundColor: '#1e1e1e', color: '#e0e0e0', border: '1px solid #333', borderRadius: 4,
  padding: 10, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
};

interface EditorToolbarProps {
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
    <div className="editor-buttons" style={{ display: 'flex', gap: 8, backgroundColor: '#1e1e1e', padding: 5, borderRadius: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      {p.isLoggedIn ? (
        <button onClick={p.onNavigateDashboard} style={iconBtn} title="Dashboard" aria-label="Dashboard"><FiSliders size={20} /></button>
      ) : (
        <button onClick={p.onNavigateLogin} style={{ ...iconBtn, color: '#888' }} title="Log in" aria-label="Log in"><FiLogIn size={20} /></button>
      )}
      <button type="button" onClick={p.onToggleTheme} style={iconBtn} title="Toggle light/dark theme" aria-label="Toggle theme">{p.theme === 'dark' ? <FiSun size={18} /> : <FiMoon size={18} />}</button>
      <button type="button" onClick={p.onImportClick} style={iconBtn} title="Import local file (or drag & drop)" aria-label="Import file"><FiUpload size={18} /></button>
      <select
        aria-label="Encryption mode"
        title="Client-side encryption"
        value={p.encryptionMode}
        onChange={(e) => p.onEncryptionModeChange(e.target.value as EncryptionMode)}
        style={{ height: 42, width: 'auto', marginBottom: 0, padding: '0 8px', borderRadius: 4, border: `1px solid ${encrypted ? '#355e38' : '#333'}`, backgroundColor: encrypted ? '#1e3320' : '#1e1e1e', color: encrypted ? '#90ee90' : '#888', fontFamily: 'monospace', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}
      >
        <option value="none">No E2EE</option>
        <option value="link">E2EE Key</option>
        <option value="password">E2EE Pass</option>
      </select>
      {p.encryptionMode === 'password' && (
        <input type="password" placeholder="Passphrase" aria-label="Encryption passphrase" value={p.encryptionPassword} onChange={(e) => p.onPasswordChange(e.target.value)} style={{ height: 42, width: 130, marginBottom: 0, padding: '0 8px', borderRadius: 4, border: '1px solid #355e38', backgroundColor: '#182419', color: '#e0e0e0', fontFamily: 'monospace', fontSize: 11 }} />
      )}
      {p.isLoggedIn && (
        <input type="text" placeholder="custom-slug" aria-label="Custom link slug" maxLength={48} value={p.customSlug} onChange={(e) => p.onSlugChange(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))} style={{ height: 42, width: 118, marginBottom: 0, padding: '0 8px', borderRadius: 4, border: '1px solid #333', backgroundColor: '#1e1e1e', color: '#e0e0e0', fontFamily: 'monospace', fontSize: 11 }} />
      )}
      {p.isLoggedIn && (
        <button type="button" onClick={p.onToggleVisibility} style={{ ...iconBtn, backgroundColor: p.isPrivate ? '#2b2418' : '#1e1e1e', color: p.isPrivate ? '#ffb74d' : '#888', borderColor: p.isPrivate ? '#5c4520' : '#333', padding: '0 10px', height: 42, gap: 5, fontFamily: 'monospace', fontSize: 11, fontWeight: 600 }} aria-label="Toggle paste visibility" aria-pressed={p.isPrivate}>
          {p.isPrivate ? <FiEyeOff size={15} /> : <FiEye size={15} />}<span>{p.isPrivate ? 'Priv' : 'Pub'}</span>
        </button>
      )}
      <select aria-label="Paste expiration" value={p.ttl} onChange={(e) => p.onTtlChange(e.target.value as PasteTtlOption)} style={{ width: 'auto', height: 42, marginBottom: 0, padding: '0 10px', borderRadius: 4, border: `1px solid ${p.isPermanent ? '#3d6b1f' : p.isBurn ? '#5c3c1e' : '#333'}`, backgroundColor: p.isPermanent ? '#2d5016' : p.isBurn ? '#2b1f14' : '#1e1e1e', color: p.isPermanent ? '#90ee90' : p.isBurn ? '#ffb74d' : '#b0b0b0', fontFamily: 'monospace', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}>
        <option value="30d">30d</option><option value="7d">7d</option><option value="24h">24h</option><option value="1h">1h</option><option value="burn">1 read</option>
        {p.isLoggedIn && <option value="permanent">Perm</option>}
      </select>
      <button onClick={p.onClear} disabled={!p.hasContent} style={{ ...iconBtn, backgroundColor: !p.hasContent ? '#555' : '#1e1e1e', color: !p.hasContent ? '#888' : '#e0e0e0', cursor: !p.hasContent ? 'not-allowed' : 'pointer' }} title="New"><FiFilePlus size={20} /></button>
      <button onClick={p.onSave} disabled={p.saving} style={iconBtn} title="Save (Ctrl+S)"><FiSave size={20} /></button>
    </div>
  );
}
export type { PasteVisibility };
