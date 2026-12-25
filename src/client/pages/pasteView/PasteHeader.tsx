import type React from 'react';
import { FiAlignLeft, FiClipboard, FiCode, FiCopy, FiDownload, FiEdit2, FiEye, FiEyeOff, FiFilePlus, FiFileText, FiGrid, FiHelpCircle, FiLock, FiMoon, FiSearch, FiSliders, FiSun } from 'react-icons/fi';
import type { PasteTtlOption, PasteVisibility } from '../../../shared/types';
import type { CleanbinTheme } from '../../hooks/useTheme';
import { formatPasteNameHtml, LANGUAGE_NAMES } from './highlight';
import { PasteSearchBar } from './PasteSearchBar';
import { PasteStateBar } from './PasteStateBar';

const btn: React.CSSProperties = { backgroundColor: 'var(--cb-bg)', color: 'var(--cb-text-muted)', border: '1px solid var(--cb-border)', borderRadius: 4, padding: 8, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' };

interface PasteHeaderProps {
  name: string; content: string; tags: string[]; version: number; visibility: PasteVisibility; isEncrypted: boolean;
  permanent: boolean; burnAfterRead: boolean; burned: boolean; unopenedBurnPreview: boolean;
  timeLeftLabel: string | null; needsUnlock: boolean; langOverride: string; detectedLang: string;
  isMarkdownCapable: boolean; markdownPreview: boolean; wordWrap: boolean; canEdit: boolean; canManageState: boolean;
  showStateBar: boolean; stateName: string; stateTtl: '' | PasteTtlOption; stateBusy: boolean;
  theme: CleanbinTheme; searchOpen: boolean; searchQuery: string; searchMatchCount: number; searchActiveIndex: number;
  onLangChange: (l: string) => void; onToggleMarkdown: () => void; onToggleWrap: () => void;
  onToggleTheme: () => void; onToggleSearch: () => void; onSearchQueryChange: (q: string) => void;
  onSearchNext: () => void; onSearchPrev: () => void; onOpenShortcuts: () => void;
  onCopy: () => void; onOpenRaw: () => void; onDownload: () => void; onOpenQr: () => void;
  onClone: () => void; onEdit: () => void; onOpenDiff: () => void; onToggleStateBar: () => void; onNew: () => void;
  onStateNameChange: (v: string) => void;
  onStatePatch: (patch: { visibility?: PasteVisibility; ttl?: PasteTtlOption }) => void;
}

export function PasteHeader(p: PasteHeaderProps) {
  const ready = !p.needsUnlock && Boolean(p.content);
  return (
    <div style={{ alignSelf: 'flex-end', margin: '12px 12px 0 12px', maxWidth: 620, padding: 8, background: 'var(--cb-surface-alpha)', border: '1px solid var(--cb-border)', borderRadius: 6, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flexShrink: 0 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'flex-end', fontSize: 11, fontFamily: 'Fira Mono, Menlo, Monaco, Consolas, monospace' }}>
        {p.visibility === 'private' && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--cb-warn)' }}><FiEyeOff size={11} /> Private</span>}
        {p.isEncrypted && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--cb-ok)' }}><FiLock size={11} /> E2EE</span>}
        {p.version > 1 && <button type="button" onClick={p.onOpenDiff} title="View revision history diff" style={{ background: 'none', border: 0, padding: 0, font: 'inherit', color: 'var(--cb-link-fold)', cursor: 'pointer', textDecoration: 'underline' }}>Edited · v{p.version}</button>}
        {p.unopenedBurnPreview && <span style={{ color: 'var(--cb-warn)' }}>1 read · ready (unopened)</span>}
        {!p.unopenedBurnPreview && p.burned && <span style={{ color: 'var(--cb-danger)' }}>Burned · deleted from server</span>}
        {!p.permanent && !p.burnAfterRead && p.timeLeftLabel && <span style={{ color: 'var(--cb-warn)' }}>{p.timeLeftLabel}</span>}
      </div>
      {p.name && <div title={p.name} style={{ maxWidth: 460, fontSize: 13, color: 'var(--cb-text-muted)', fontFamily: 'Fira Mono, Menlo, Monaco, Consolas, monospace', textAlign: 'right', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }} dangerouslySetInnerHTML={{ __html: formatPasteNameHtml(p.name) }} />}
      {p.tags.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, justifyContent: 'flex-end' }}>
          {p.tags.map((t) => <span key={t} style={{ fontSize: 10, padding: '1px 6px', borderRadius: 4, background: 'var(--cb-code-bg)', color: 'var(--cb-text-muted)', border: '1px solid var(--cb-border)', fontFamily: 'monospace' }}>#{t}</span>)}
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        {ready && (
          <select aria-label="Syntax highlight language" value={p.langOverride} onChange={(e) => p.onLangChange(e.target.value)} style={{ width: 'auto', height: 34, marginBottom: 0, padding: '0 8px', backgroundColor: 'var(--cb-bg)', color: 'var(--cb-text-dim)', border: '1px solid var(--cb-border)', borderRadius: 4, fontFamily: 'Fira Mono, Menlo, Monaco, Consolas, monospace', fontSize: 11, cursor: 'pointer' }}>
            <option value="auto">auto · {p.detectedLang}</option><option value="plaintext">plaintext</option>
            {LANGUAGE_NAMES.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        )}
        {!p.needsUnlock && p.isMarkdownCapable && (
          <button type="button" onClick={p.onToggleMarkdown} style={{ ...btn, height: 34, padding: '0 9px', gap: 5, fontSize: 11, fontFamily: 'monospace', backgroundColor: p.markdownPreview ? 'var(--cb-surface-hover)' : 'var(--cb-bg)' }}>
            {p.markdownPreview ? <FiCode size={14} /> : <FiEye size={14} />}<span>{p.markdownPreview ? 'Code' : 'Preview'}</span>
          </button>
        )}
        {ready && (
          <>
            <button type="button" onClick={p.onToggleSearch} title="Search in paste (/)" aria-label="Search in paste" style={{ ...btn, backgroundColor: p.searchOpen ? 'var(--cb-surface-hover)' : 'var(--cb-bg)' }}><FiSearch size={16} /></button>
            <button type="button" onClick={p.onToggleWrap} title="Toggle word wrap (w)" aria-label="Toggle word wrap" style={{ ...btn, backgroundColor: p.wordWrap ? 'var(--cb-surface-hover)' : 'var(--cb-bg)', color: p.wordWrap ? 'var(--cb-text)' : 'var(--cb-text-dim)' }}><FiAlignLeft size={16} /></button>
            <button type="button" onClick={p.onCopy} title="Copy code (c)" aria-label="Copy code" style={btn}><FiClipboard size={16} /></button>
            <button type="button" onClick={p.onOpenRaw} title="Raw text (r)" aria-label="Open raw text" style={btn}><FiFileText size={16} /></button>
            <button type="button" onClick={p.onDownload} title="Download file" aria-label="Download file" style={btn}><FiDownload size={16} /></button>
            <button type="button" onClick={p.onOpenQr} title="Share via QR code" aria-label="Share via QR code" style={btn}><FiGrid size={16} /></button>
            <button type="button" onClick={p.onClone} title="Clone paste" aria-label="Clone paste" style={btn}><FiCopy size={16} /></button>
            {p.canEdit && !p.burned && !p.unopenedBurnPreview && <button type="button" onClick={p.onEdit} title="Edit paste (e)" aria-label="Edit paste" style={btn}><FiEdit2 size={16} /></button>}
            {p.canManageState && !p.unopenedBurnPreview && <button type="button" onClick={p.onToggleStateBar} title="Change paste state" aria-label="Change paste state" style={{ ...btn, backgroundColor: p.showStateBar ? 'var(--cb-surface-hover)' : 'var(--cb-bg)' }}><FiSliders size={16} /></button>}
          </>
        )}
        <button type="button" onClick={p.onToggleTheme} title="Toggle theme (t)" aria-label="Toggle theme" style={btn}>{p.theme === 'dark' ? <FiSun size={16} /> : <FiMoon size={16} />}</button>
        <button type="button" onClick={p.onOpenShortcuts} title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts" style={btn}><FiHelpCircle size={16} /></button>
        <button type="button" onClick={p.onNew} title="New paste (n)" aria-label="New paste" style={btn}><FiFilePlus size={16} /></button>
      </div>
      {p.searchOpen && ready && <PasteSearchBar query={p.searchQuery} matchCount={p.searchMatchCount} activeIndex={p.searchActiveIndex} onQueryChange={p.onSearchQueryChange} onNext={p.onSearchNext} onPrev={p.onSearchPrev} onClose={p.onToggleSearch} />}
      {p.showStateBar && p.canManageState && !p.needsUnlock && (
        <PasteStateBar name={p.name} stateName={p.stateName} visibility={p.visibility} permanent={p.permanent} burnAfterRead={p.burnAfterRead} stateTtl={p.stateTtl} busy={p.stateBusy} onStateNameChange={p.onStateNameChange} onPatch={p.onStatePatch} />
      )}
    </div>
  );
}
