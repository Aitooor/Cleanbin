import type React from 'react';
import type { LineRange } from '../../utils/urlHash';
import type { HighlightResult } from './highlight';

export function PasteCodeView({
  highlight,
  showImports,
  selectedLines,
  wordWrap,
  onExpandImports,
  onCollapseImports,
  onLineClick,
}: {
  highlight: HighlightResult;
  showImports: boolean;
  selectedLines: LineRange | null;
  wordWrap: boolean;
  onExpandImports: () => void;
  onCollapseImports: () => void;
  onLineClick: (lineNo: number, shiftKey: boolean) => void;
}) {
  const { linesHtml, importStart, importEnd, importCount, detectedLang } = highlight;
  const rows: React.ReactNode[] = [];

  for (let idx = 0; idx < linesHtml.length; idx += 1) {
    const lineNo = idx + 1;
    if (!showImports && importStart >= 0 && idx >= importStart && idx <= importEnd) {
      if (idx === importStart) {
        rows.push(
          <div key={`imp-${lineNo}`} id={`cb-line-${lineNo}`} style={{ display: 'flex', alignItems: 'baseline', padding: '0 8px', cursor: 'pointer' }} onClick={onExpandImports}>
            <span style={{ width: '3.5ch', marginRight: 14, textAlign: 'right', color: 'var(--cb-line-num)', userSelect: 'none', flexShrink: 0, fontSize: '0.88em' }}>{lineNo}</span>
            <span style={{ flex: 1 }}>
              <span style={{ color: 'var(--cb-link-fold)', marginRight: 6, userSelect: 'none' }}>▶</span>
              <span dangerouslySetInnerHTML={{ __html: linesHtml[idx] }} />
              <span style={{ color: 'var(--cb-text-faint)', fontSize: '0.85em', marginLeft: 8, userSelect: 'none' }}>({importCount} imports)</span>
            </span>
          </div>
        );
      }
      continue;
    }
    const isSelected = selectedLines !== null && lineNo >= selectedLines.start && lineNo <= selectedLines.end;
    rows.push(
      <div key={lineNo} id={`cb-line-${lineNo}`} style={{ display: 'flex', alignItems: 'baseline', padding: '0 8px', backgroundColor: isSelected ? 'var(--cb-line-sel)' : 'transparent', borderLeft: isSelected ? '2px solid var(--cb-line-sel-border)' : '2px solid transparent' }}>
        <span onClick={(e) => onLineClick(lineNo, e.shiftKey)} title="Click to link line (Shift+Click for range)" style={{ width: '3.5ch', marginRight: 14, textAlign: 'right', color: isSelected ? 'var(--cb-text)' : 'var(--cb-line-num)', userSelect: 'none', cursor: 'pointer', flexShrink: 0, fontSize: '0.88em' }}>{lineNo}</span>
        <span style={{ flex: 1, minWidth: 0 }}>
          {showImports && importStart >= 0 && idx === importStart && (
            <span onClick={onCollapseImports} title="Collapse imports" style={{ color: 'var(--cb-link-fold)', marginRight: 6, cursor: 'pointer', display: 'inline-block', transform: 'rotate(90deg)', userSelect: 'none' }}>▶</span>
          )}
          <span dangerouslySetInnerHTML={{ __html: linesHtml[idx] || '&#8203;' }} />
        </span>
      </div>
    );
  }

  return (
    <div style={{ width: '100vw', flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'stretch', overflow: 'hidden' }}>
      <pre className={`hljs ${detectedLang}`} style={{ width: '100vw', height: '100%', margin: 0, padding: '10px 5vw 18px 4vw', fontSize: 'clamp(11px, 2vw, 14px)', lineHeight: 1.75, fontFamily: 'Fira Mono, Menlo, Monaco, Consolas, monospace', color: 'var(--cb-text)', background: 'none', overflow: 'auto', boxSizing: 'border-box', whiteSpace: wordWrap ? 'pre-wrap' : 'pre', overflowWrap: wordWrap ? 'anywhere' : 'normal' }}>
        {rows}
      </pre>
    </div>
  );
}
