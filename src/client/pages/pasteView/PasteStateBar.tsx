import type { PasteTtlOption, PasteVisibility } from '../../../shared/types';

export function PasteStateBar({
  name, stateName, visibility, permanent, burnAfterRead, stateTtl, busy,
  onStateNameChange, onPatch,
}: {
  name: string; stateName: string; visibility: PasteVisibility;
  permanent: boolean; burnAfterRead: boolean; stateTtl: '' | PasteTtlOption; busy: boolean;
  onStateNameChange: (v: string) => void;
  onPatch: (patch: { visibility?: PasteVisibility; ttl?: PasteTtlOption }) => void;
}) {
  const selectStyle = {
    width: 'auto', height: 30, marginBottom: 0, padding: '0 8px',
    backgroundColor: '#1a1a1a', border: '1px solid #333', borderRadius: 4,
    fontSize: 11, fontFamily: 'Fira Mono, Menlo, Monaco, Consolas, monospace', cursor: 'pointer',
  };
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'flex-end', paddingTop: 6, borderTop: '1px solid #2c2c2c', width: '100%' }}>
      {!name && (
        <input
          type="text" placeholder="name (if permanent)" value={stateName}
          onChange={(e) => onStateNameChange(e.target.value)}
          style={{ width: 140, height: 30, marginBottom: 0, padding: '0 8px', backgroundColor: '#1a1a1a', color: '#e0e0e0', border: '1px solid #333', borderRadius: 4, fontSize: 11, fontFamily: 'Fira Mono, Menlo, Monaco, Consolas, monospace' }}
        />
      )}
      <select aria-label="Paste visibility" disabled={busy} value={visibility} onChange={(e) => onPatch({ visibility: e.target.value as PasteVisibility })} style={{ ...selectStyle, color: visibility === 'private' ? '#ffb74d' : '#b0b0b0' }}>
        <option value="public">public</option><option value="private">private</option>
      </select>
      <select aria-label="Paste lifecycle" disabled={busy} value={stateTtl} onChange={(e) => { const next = e.target.value as PasteTtlOption | ''; if (next) onPatch({ ttl: next }); }} style={{ ...selectStyle, color: permanent ? '#90ee90' : '#b0b0b0' }}>
        <option value="">{permanent ? 'permanent' : burnAfterRead ? '1 read' : 'keep expiry'}</option>
        <option value="30d">30d</option><option value="7d">7d</option><option value="24h">24h</option><option value="1h">1h</option><option value="burn">1 read</option><option value="permanent">permanent</option>
      </select>
    </div>
  );
}
