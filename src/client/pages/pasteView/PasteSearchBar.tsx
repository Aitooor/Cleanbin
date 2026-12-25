import { FiChevronDown, FiChevronUp, FiX } from '../../components/Icons';

interface PasteSearchBarProps {
  query: string;
  matchCount: number;
  activeIndex: number;
  onQueryChange: (q: string) => void;
  onNext: () => void;
  onPrev: () => void;
  onClose: () => void;
}

const iconBtn = {
  background: 'var(--cb-bg)', color: 'var(--cb-text-muted)', border: '1px solid var(--cb-border)', borderRadius: 4,
  padding: '4px 6px', cursor: 'pointer', display: 'flex', alignItems: 'center',
};

export function PasteSearchBar(p: PasteSearchBarProps) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%', paddingTop: 6, borderTop: '1px solid var(--cb-border-soft)' }}>
      <input
        type="search"
        placeholder="Find in paste…"
        aria-label="Find in paste"
        autoFocus
        value={p.query}
        onChange={(e) => p.onQueryChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') p.onClose();
          else if (e.key === 'Enter') (e.shiftKey ? p.onPrev : p.onNext)();
        }}
        style={{ flex: 1, minWidth: 120, height: 30, marginBottom: 0, padding: '0 8px', background: 'var(--cb-bg-alt)', color: 'var(--cb-text)', border: '1px solid var(--cb-border)', borderRadius: 4, fontSize: 11, fontFamily: 'monospace' }}
      />
      <span style={{ fontSize: 11, color: 'var(--cb-text-dim)', minWidth: 44, textAlign: 'center', fontFamily: 'monospace' }}>
        {p.query ? (p.matchCount > 0 ? `${p.activeIndex + 1}/${p.matchCount}` : '0/0') : ''}
      </span>
      <button type="button" style={iconBtn} onClick={p.onPrev} disabled={p.matchCount === 0} title="Previous match" aria-label="Previous match"><FiChevronUp size={14} /></button>
      <button type="button" style={iconBtn} onClick={p.onNext} disabled={p.matchCount === 0} title="Next match" aria-label="Next match"><FiChevronDown size={14} /></button>
      <button type="button" style={iconBtn} onClick={p.onClose} title="Close search" aria-label="Close search"><FiX size={14} /></button>
    </div>
  );
}
