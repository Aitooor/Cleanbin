import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { PasteTtlOption, PasteVisibility } from '../../shared/types';
import { useNotification } from '../components/NotificationProvider';
import { ShareQrModal } from '../components/ShareQrModal';
import { ShortcutsModal } from '../components/ShortcutsModal';
import { useTheme } from '../hooks/useTheme';
import { listenBroadcast, postBroadcast } from '../utils/broadcast';
import { decryptPastePayload } from '../utils/e2ee';
import { decryptPasteWithPassword, isPasswordEncryptedContent } from '../utils/e2eePassword';
import { renderSafeMarkdown } from '../utils/markdown';
import { downloadPasteFile } from '../utils/pasteDownload';
import { buildPasteTarget, type LineRange, parsePasteFragment } from '../utils/urlHash';
import { highlightPaste } from './pasteView/highlight';
import { PasteCodeView } from './pasteView/PasteCodeView';
import { PasteHeader } from './pasteView/PasteHeader';
import { PasteUnlockPrompt } from './pasteView/PasteUnlockPrompt';
import { useExpiryCountdown } from './pasteView/useCountdown';
import { usePasteData } from './pasteView/usePasteData';
import { usePasteSearch } from './pasteView/usePasteSearch';
import { useViewerShortcuts } from './pasteView/useViewerShortcuts';

export default function PasteViewPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { addNotification } = useNotification();
  const { theme, toggleTheme } = useTheme();
  const data = usePasteData(id, location.state);
  const search = usePasteSearch(data.content);
  const [showStateBar, setShowStateBar] = useState(false);
  const [stateBusy, setStateBusy] = useState(false);
  const [showImports, setShowImports] = useState(false);
  const [langOverride, setLangOverride] = useState('auto');
  const [mdPreview, setMdPreview] = useState(false);
  const [wordWrap, setWordWrap] = useState(true);
  const [qrOpen, setQrOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [unlockInput, setUnlockInput] = useState('');
  const [unlockErr, setUnlockErr] = useState<string | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [unlockedPass, setUnlockedPass] = useState('');
  const [selectedLines, setSelectedLines] = useState<LineRange | null>(null);
  const timeLeftLabel = useExpiryCountdown(data.expiresAt, data.permanent, data.burnAfterRead);

  useEffect(() => {
    const sync = () => { const p = parsePasteFragment(window.location.hash, searchParams); if (p.key) setActiveKey(p.key); setSelectedLines(p.lines); };
    sync(); window.addEventListener('hashchange', sync); return () => window.removeEventListener('hashchange', sync);
  }, [location.hash, searchParams]);
  useEffect(() => {
    if (!data.rawServer || data.unlockMode !== 'link') return;
    const key = activeKey || parsePasteFragment(window.location.hash, searchParams).key;
    if (!key) return;
    let cancelled = false;
    decryptPastePayload(data.rawServer, key).then((dec) => { if (!cancelled) { data.setContent(dec.content); data.setName(dec.name); data.setUnlockMode('none'); setUnlockErr(null); } }).catch(() => { if (!cancelled) setUnlockErr('Invalid decryption key.'); });
    return () => { cancelled = true; };
  }, [data.rawServer, data.unlockMode, activeKey, searchParams]);
  useEffect(() => (!id ? undefined : listenBroadcast((m) => { if (m?.type === 'paste_touched' && m.id === id && m.expiresAt) data.setExpiresAt(m.expiresAt); })), [id]);

  const highlight = useMemo(() => highlightPaste(data.content, langOverride), [data.content, langOverride]);
  const isMd = Boolean(data.content) && (langOverride === 'markdown' || (langOverride === 'auto' && highlight.detectedLang === 'markdown') || /\.(md|markdown)$/i.test(data.name.trim()));
  const mdHtml = useMemo(() => (mdPreview && data.content ? renderSafeMarkdown(data.content) : ''), [mdPreview, data.content]);
  const copyContent = () => navigator.clipboard?.writeText(data.content).then(() => addNotification('Code copied'), () => addNotification('Could not copy'));
  const openRaw = () => (data.rawServer || data.burnAfterRead || import.meta.env.VITE_DEMO_MODE === '1' ? window.open(URL.createObjectURL(new Blob([data.content], { type: 'text/plain;charset=utf-8' })), '_blank', 'noopener,noreferrer') : id && window.open(`/raw/${encodeURIComponent(id)}`, '_blank', 'noopener,noreferrer'));
  const openEdit = () => id && data.canEdit && !data.burned && !data.unopened && navigate(`/edit/${encodeURIComponent(id)}`, { state: { editContent: data.content, editName: data.name, editVersion: data.version, editEncryptionMode: data.rawServer ? (isPasswordEncryptedContent(data.rawServer) ? 'password' : 'link') : 'none', editKey: activeKey, editPassphrase: unlockedPass } });
  const locked = data.needsReveal || data.unlockMode !== 'none';
  useViewerShortcuts({ onNew: () => navigate('/'), onEdit: openEdit, onCopy: copyContent, onRaw: openRaw, onToggleWrap: () => setWordWrap((v) => !v), onOpenSearch: () => search.setOpen(true), onToggleTheme: toggleTheme, onToggleShortcuts: () => setShortcutsOpen((v) => !v) }, !locked);

  const handleUnlock = () => {
    if (!data.rawServer) return;
    if (data.unlockMode === 'link') { setActiveKey(unlockInput.trim()); return; }
    decryptPasteWithPassword(data.rawServer, unlockInput).then((dec) => { setUnlockedPass(unlockInput); data.setContent(dec.content); data.setName(dec.name); data.setUnlockMode('none'); setUnlockErr(null); }).catch(() => setUnlockErr('Wrong passphrase.'));
  };
  const handleStatePatch = async (patch: { visibility?: PasteVisibility; ttl?: PasteTtlOption }) => {
    if (!id || stateBusy || !data.canManageState) return;
    setStateBusy(true);
    try {
      const payload: Record<string, unknown> = { ...patch, ...(data.rawServer && patch.ttl === 'permanent' ? { name: 'Encrypted paste' } : data.stateName.trim() && data.stateName.trim() !== data.name.trim() ? { name: data.stateName.trim() } : {}) };
      const res = await fetch(`/api/paste/${encodeURIComponent(id)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) { addNotification(body.message || body.error || 'Could not update paste state.'); return; }
      const s = body.paste;
      if (s) { data.setName(s.name ?? ''); data.setStateName(s.name ?? ''); data.setPermanent(Boolean(s.permanent)); data.setVisibility(s.visibility === 'private' ? 'private' : 'public'); data.setBurnAfterRead(Boolean(s.burnAfterRead)); data.setExpiresAt(typeof s.expiresAt === 'string' ? s.expiresAt : null); data.setStateTtl(s.permanent ? 'permanent' : s.burnAfterRead ? 'burn' : patch.ttl ?? ''); }
      postBroadcast({ type: 'paste_updated', id }); addNotification('Paste state updated.');
    } finally { setStateBusy(false); }
  };

  const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
  const activeRange = search.activeLine ? { start: search.activeLine, end: search.activeLine } : selectedLines;
  return (
    <div style={{ minHeight: '100vh', height: '100vh', width: '100vw', background: 'var(--cb-bg)', display: 'flex', flexDirection: 'column' }}>
      <PasteHeader name={data.name} content={data.content} version={data.version} visibility={data.visibility} isEncrypted={Boolean(data.rawServer)} permanent={data.permanent} burnAfterRead={data.burnAfterRead} burned={data.burned} unopenedBurnPreview={data.unopened} timeLeftLabel={timeLeftLabel} needsUnlock={locked} langOverride={langOverride} detectedLang={highlight.detectedLang} isMarkdownCapable={isMd} markdownPreview={mdPreview} wordWrap={wordWrap} canEdit={data.canEdit} canManageState={data.canManageState} showStateBar={showStateBar} stateName={data.stateName} stateTtl={data.stateTtl} stateBusy={stateBusy} theme={theme} searchOpen={search.open} searchQuery={search.query} searchMatchCount={search.matchingLines.length} searchActiveIndex={search.activeIndex} onLangChange={(l) => { setLangOverride(l); if (l !== 'markdown' && l !== 'auto') setMdPreview(false); }} onToggleMarkdown={() => setMdPreview((v) => !v)} onToggleWrap={() => setWordWrap((v) => !v)} onToggleTheme={toggleTheme} onToggleSearch={() => search.setOpen((v) => !v)} onSearchQueryChange={search.setQuery} onSearchNext={search.next} onSearchPrev={search.prev} onOpenShortcuts={() => setShortcutsOpen(true)} onCopy={copyContent} onOpenRaw={openRaw} onDownload={() => downloadPasteFile(data.content, data.name, id || 'paste', highlight.detectedLang)} onOpenQr={() => setQrOpen(true)} onClone={() => id && navigate(`/clone/${encodeURIComponent(id)}`, { state: { clonedContent: data.content, clonedName: data.name } })} onEdit={openEdit} onOpenDiff={() => id && navigate(`/diff/${encodeURIComponent(id)}`)} onToggleStateBar={() => setShowStateBar((v) => !v)} onNew={() => navigate('/')} onStateNameChange={data.setStateName} onStatePatch={(p) => void handleStatePatch(p)} />
      {data.needsReveal ? <PasteUnlockPrompt mode="burn" value="" error={null} onChange={() => {}} onSubmit={() => void data.revealBurnPaste()} /> : data.unlockMode !== 'none' ? <PasteUnlockPrompt mode={data.unlockMode} value={unlockInput} error={unlockErr} onChange={setUnlockInput} onSubmit={handleUnlock} /> : mdPreview ? <div style={{ width: '100vw', flex: 1, display: 'flex', justifyContent: 'center', overflow: 'hidden' }}><div className="cb-md" dangerouslySetInnerHTML={{ __html: mdHtml }} /></div> : <PasteCodeView highlight={highlight} showImports={showImports} selectedLines={activeRange} wordWrap={wordWrap} onExpandImports={() => setShowImports(true)} onCollapseImports={() => setShowImports(false)} onLineClick={(ln, sh) => { if (!id) return; const nr = sh && selectedLines ? { start: Math.min(selectedLines.start, ln), end: Math.max(selectedLines.start, ln) } : { start: ln, end: ln }; setSelectedLines(nr); const t = buildPasteTarget(id, { key: activeKey, lines: nr }); if (import.meta.env.VITE_DEMO_MODE === '1') navigate(t.routePath, { replace: true, state: location.state }); else window.history.replaceState(window.history.state, '', t.routePath); }} />}
      <ShareQrModal open={qrOpen} url={shareUrl} onClose={() => setQrOpen(false)} onCopyUrl={() => navigator.clipboard?.writeText(shareUrl).then(() => addNotification('Link copied'), () => addNotification('Could not copy'))} />
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <footer style={{ flexShrink: 0, textAlign: 'center', color: 'var(--cb-text-footer)', fontSize: 12, padding: '6px 0' }}><a style={{ color: 'inherit' }} href={`${import.meta.env.BASE_URL}about.html`}>Cleanbin</a>{' · '}<button type="button" onClick={() => navigate('/')} style={{ border: 0, background: 'none', color: 'var(--cb-accent-soft)', cursor: 'pointer', font: 'inherit', padding: 0 }}>Create a temporary paste</button></footer>
    </div>
  );
}
