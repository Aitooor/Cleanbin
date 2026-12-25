import { useMemo, useState } from 'react';
import { FiArrowLeft, FiMoon, FiSun } from '../components/Icons';
import { useNavigate, useParams } from 'react-router-dom';
import { useTheme } from '../hooks/useTheme';
import { computeLineDiff } from '../utils/lineDiff';
import { useDiffData } from './diff/useDiffData';

const btnStyle: React.CSSProperties = {
  background: 'var(--cb-bg)', color: 'var(--cb-text-muted)', border: '1px solid var(--cb-border)',
  borderRadius: 4, padding: '6px 10px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6,
  fontSize: 12, fontFamily: 'Fira Mono, Menlo, Monaco, Consolas, monospace',
};

export default function DiffPage() {
  const { idA, idB } = useParams<{ idA: string; idB?: string }>();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [selectedVer, setSelectedVer] = useState<number | null>(null);
  const [compareId, setCompareId] = useState(idB ?? '');
  const data = useDiffData(idA, idB, selectedVer);
  const diff = useMemo(() => computeLineDiff(data.leftText, data.rightText), [data.leftText, data.rightText]);

  const handleCompareSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = compareId.trim();
    if (idA && target) navigate(`/diff/${encodeURIComponent(idA)}/${encodeURIComponent(target)}`);
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--cb-bg)', color: 'var(--cb-text)', display: 'flex', flexDirection: 'column', fontFamily: 'Fira Mono, Menlo, Monaco, Consolas, monospace' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '10px 14px', borderBottom: '1px solid var(--cb-border)', background: 'var(--cb-surface)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" style={btnStyle} onClick={() => (idA ? navigate(`/${encodeURIComponent(idA)}`) : navigate('/'))}><FiArrowLeft size={14} /><span>Back</span></button>
          <span style={{ fontSize: 12, color: 'var(--cb-text-muted)' }}>
            {data.leftLabel || idA} → {data.rightLabel || idB || 'current'}
          </span>
          {!data.loading && !data.error && (
            <span style={{ fontSize: 12 }}>
              <span style={{ color: 'var(--cb-diff-add-fg)' }}>+{diff.stats.added}</span>{' '}
              <span style={{ color: 'var(--cb-diff-del-fg)' }}>-{diff.stats.removed}</span>
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {!idB && data.revisions.length > 0 && (
            <select aria-label="Select revision to compare" value={data.selectedVersion ?? ''} onChange={(e) => setSelectedVer(e.target.value ? Number(e.target.value) : null)} style={{ width: 'auto', height: 32, marginBottom: 0, padding: '0 8px', fontSize: 11, fontFamily: 'inherit', background: 'var(--cb-bg)', color: 'var(--cb-text)', border: '1px solid var(--cb-border)', borderRadius: 4 }}>
              {data.revisions.map((r) => <option key={r.version} value={r.version}>v{r.version}</option>)}
            </select>
          )}
          <form onSubmit={handleCompareSubmit} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input type="text" aria-label="Compare with paste ID" placeholder="compare paste id" value={compareId} onChange={(e) => setCompareId(e.target.value)} style={{ width: 150, height: 32, marginBottom: 0, padding: '0 8px', fontSize: 11, fontFamily: 'inherit' }} />
            <button type="submit" style={{ ...btnStyle, height: 32 }}>Diff</button>
          </form>
          <button type="button" style={btnStyle} onClick={toggleTheme} aria-label="Toggle theme">{theme === 'dark' ? <FiSun size={14} /> : <FiMoon size={14} />}</button>
        </div>
      </header>
      <main style={{ flex: 1, overflow: 'auto', padding: '10px 0', fontSize: 'clamp(11px, 1.8vw, 13px)', lineHeight: 1.65 }}>
        {data.loading ? <div style={{ padding: 20, color: 'var(--cb-text-dim)' }}>Loading diff…</div> : data.error ? <div style={{ padding: 20, color: 'var(--cb-danger)' }}>{data.error}</div> : !idB && data.revisions.length === 0 ? <div style={{ padding: 20, color: 'var(--cb-text-dim)' }}>No previous revisions stored for this paste yet. Edit the paste or enter another paste ID above to compare.</div> : (
          diff.lines.map((line, idx) => {
            const bg = line.type === 'add' ? 'var(--cb-diff-add-bg)' : line.type === 'del' ? 'var(--cb-diff-del-bg)' : 'transparent';
            const fg = line.type === 'add' ? 'var(--cb-diff-add-fg)' : line.type === 'del' ? 'var(--cb-diff-del-fg)' : 'var(--cb-text)';
            const sign = line.type === 'add' ? '+' : line.type === 'del' ? '-' : ' ';
            return (
              <div key={idx} style={{ display: 'flex', background: bg, padding: '0 12px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                <span style={{ width: '4ch', textAlign: 'right', color: 'var(--cb-line-num)', userSelect: 'none', marginRight: 8, flexShrink: 0 }}>{line.oldLine ?? ''}</span>
                <span style={{ width: '4ch', textAlign: 'right', color: 'var(--cb-line-num)', userSelect: 'none', marginRight: 10, flexShrink: 0 }}>{line.newLine ?? ''}</span>
                <span style={{ width: '2ch', color: fg, userSelect: 'none', flexShrink: 0 }}>{sign}</span>
                <span style={{ flex: 1, color: line.type === 'same' ? 'var(--cb-text)' : fg }}>{line.text || ' '}</span>
              </div>
            );
          })
        )}
      </main>
    </div>
  );
}
