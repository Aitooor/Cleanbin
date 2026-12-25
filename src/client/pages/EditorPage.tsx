import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import type { PasteTtlOption, PasteVisibility } from '../../shared/types';
import { useNotification } from '../components/NotificationProvider';
import { useFileDrop } from '../hooks/useFileDrop';
import { useSession } from '../hooks/useSession';
import { useTheme } from '../hooks/useTheme';
import { postBroadcast } from '../utils/broadcast';
import { encryptPastePayload } from '../utils/e2ee';
import { encryptPasteWithPassword } from '../utils/e2eePassword';
import { buildPasteTarget } from '../utils/urlHash';
import { applyTabIndent } from './editor/editorIndent';
import { EditorToolbar, type EncryptionMode } from './editor/EditorToolbar';

interface CloneRouterState { clonedContent?: string; clonedName?: string; }
export default function EditorPage({ cloneMode = false }: { cloneMode?: boolean }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { id: cloneId } = useParams<{ id: string }>();
  const { authenticated: isLoggedIn } = useSession();
  const { addNotification } = useNotification();
  const { theme, toggleTheme } = useTheme();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [content, setContent] = useState('');
  const [name, setName] = useState('');
  const [customSlug, setCustomSlug] = useState('');
  const [ttl, setTtl] = useState<PasteTtlOption>('30d');
  const [visibility, setVisibility] = useState<PasteVisibility>('public');
  const [encryptionMode, setEncryptionMode] = useState<EncryptionMode>('none');
  const [encryptionPassword, setEncryptionPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const isPermanent = isLoggedIn && ttl === 'permanent';
  const isPrivate = isLoggedIn && visibility === 'private';
  const isBurn = ttl === 'burn';
  const fileDrop = useFileDrop(
    useCallback((fn: string, text: string) => { setContent(text); setName((p) => (p.trim() ? p : fn)); addNotification(`Loaded ${fn}`); }, [addNotification]),
    addNotification
  );
  useEffect(() => { if (!isLoggedIn && ttl === 'permanent') setTtl('30d'); if (!isLoggedIn && visibility === 'private') setVisibility('public'); }, [isLoggedIn, ttl, visibility]);
  useEffect(() => {
    if (!cloneMode) return;
    const state = (location.state ?? null) as CloneRouterState | null;
    if (typeof state?.clonedContent === 'string') { setContent(state.clonedContent); if (state.clonedName?.trim()) setName(`${state.clonedName.trim()} (copy)`); return; }
    if (!cloneId) return;
    let active = true;
    fetch(`/api/paste?id=${encodeURIComponent(cloneId)}`).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => { if (!active) return; setContent(typeof d.content === 'string' ? d.content : ''); if (typeof d.name === 'string' && d.name.trim()) setName(`${d.name.trim()} (copy)`); }).catch(() => { if (active) addNotification('Failed to load paste for cloning.'); });
    return () => { active = false; };
  }, [cloneMode, cloneId, location.state, addNotification]);

  const handleSave = useCallback(async () => {
    if (saving) return;
    if (isPermanent && !name.trim()) { addNotification('Please provide a name for the paste.'); return; }
    if (!content) { addNotification('Content is empty!'); return; }
    if (encryptionMode === 'password' && !encryptionPassword) { addNotification('Enter a passphrase for password E2EE.'); return; }
    setSaving(true);
    try {
      let payloadContent = content; let payloadName = name; let keyB64Url: string | null = null;
      if (encryptionMode === 'link') {
        const enc = await encryptPastePayload({ name: name.trim(), content });
        payloadContent = enc.payload; payloadName = isPermanent ? 'Encrypted paste' : ''; keyB64Url = enc.keyB64Url;
      } else if (encryptionMode === 'password') {
        payloadContent = await encryptPasteWithPassword({ name: name.trim(), content }, encryptionPassword);
        payloadName = isPermanent ? 'Encrypted paste' : '';
      }
      const res = await fetch('/api/paste', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: payloadContent, name: payloadName, permanent: isPermanent, ttl, burnAfterRead: isBurn, visibility: isPrivate ? 'private' : 'public', ...(isLoggedIn && customSlug.trim() ? { slug: customSlug.trim() } : {}) }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { addNotification(data.message || 'Failed to save paste.'); return; }
      const target = buildPasteTarget(data.id, { key: keyB64Url });
      postBroadcast({ type: 'paste_created', paste: { id: data.id, name: payloadName, permanent: isPermanent, createdAt: new Date().toISOString() } });
      if (isBurn) {
        navigator.clipboard?.writeText(target.fullShareUrl).then(() => addNotification('One-time link copied! Self-destructs on first open.'), () => {});
        navigate(target.routePath, { state: { unburnedPreview: { content, name: name.trim(), encrypted: encryptionMode !== 'none' } } });
        return;
      }
      if (encryptionMode === 'link') navigator.clipboard?.writeText(target.fullShareUrl).then(() => addNotification('Encrypted URL copied (key stays in # fragment).'), () => {});
      if (encryptionMode === 'password') addNotification('Password-encrypted paste saved. Share the passphrase separately.');
      navigate(target.routePath);
    } catch { addNotification('Failed to encrypt or save paste.'); }
    finally { setSaving(false); }
  }, [saving, isPermanent, isPrivate, isBurn, isLoggedIn, customSlug, encryptionMode, encryptionPassword, name, content, ttl, addNotification, navigate]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); void handleSave(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleSave]);

  return (
    <div className="main-container" style={{ height: '100vh', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', boxSizing: 'border-box' }} onDragOver={fileDrop.onDragOver} onDragLeave={fileDrop.onDragLeave} onDrop={fileDrop.onDrop}>
      <div className="editor-container" style={{ flex: 1, display: 'flex', flexDirection: 'column', position: 'relative', height: '100%', outline: fileDrop.isDragging ? '2px dashed #4a90e2' : 'none', outlineOffset: -4 }}>
        <input ref={fileInputRef} type="file" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void fileDrop.importFile(f); e.target.value = ''; }} />
        <input type="text" className="editor-name-input" placeholder={isPermanent ? 'Enter name (required for permanent)' : 'Enter name (optional)'} value={name} onChange={(e) => setName(e.target.value)} style={{ marginBottom: 4, padding: 10, borderRadius: 4, border: '1px solid #333', backgroundColor: '#1e1e1e', color: '#e0e0e0', fontFamily: 'monospace' }} />
        <p className="editor-name-hint">In name: use <code>&lt;br&gt;</code> for line breaks and <code>&lt;hr&gt;</code> for a horizontal line · drop a text/code file to import.</p>
        <textarea ref={textareaRef} value={content} onChange={(e) => setContent(e.target.value)} onKeyDown={(e) => applyTabIndent(e, content, setContent, textareaRef)} placeholder="Write your paste here (or drag & drop a file)..." className="editor-textarea" style={{ flex: 1, width: '100%', backgroundColor: '#1e1e1e', color: '#e0e0e0', border: 'none', padding: 10, fontFamily: 'monospace', resize: 'none', overflowY: 'auto' }} />
        <EditorToolbar isLoggedIn={isLoggedIn} isPermanent={isPermanent} isPrivate={isPrivate} isBurn={isBurn} encryptionMode={encryptionMode} encryptionPassword={encryptionPassword} customSlug={customSlug} theme={theme} ttl={ttl} hasContent={Boolean(content)} saving={saving} onNavigateDashboard={() => navigate('/dashboard')} onNavigateLogin={() => navigate('/login')} onEncryptionModeChange={setEncryptionMode} onPasswordChange={setEncryptionPassword} onSlugChange={setCustomSlug} onToggleTheme={toggleTheme} onToggleVisibility={() => setVisibility((v) => (v === 'private' ? 'public' : 'private'))} onTtlChange={setTtl} onImportClick={() => fileInputRef.current?.click()} onClear={() => setContent('')} onSave={() => void handleSave()} />
      </div>
    </div>
  );
}
