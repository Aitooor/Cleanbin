import { useCallback, useEffect, useRef, useState } from 'react';
import { useNotification } from '../components/NotificationProvider';
import { useFileDrop } from '../hooks/useFileDrop';
import { useSession } from '../hooks/useSession';
import { useTheme } from '../hooks/useTheme';
import { applyTabIndent } from './editor/editorIndent';
import { EditorStatusFooter } from './editor/EditorStatusFooter';
import { EditorToolbar } from './editor/EditorToolbar';
import { useEditorController } from './editor/useEditorController';

export default function EditorPage({ cloneMode = false, editMode = false }: { cloneMode?: boolean; editMode?: boolean }) {
  const { authenticated: isLoggedIn } = useSession();
  const { addNotification } = useNotification();
  const { theme, toggleTheme } = useTheme();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [markdownPreview, setMarkdownPreview] = useState(false);
  const [previewHtml, setPreviewHtml] = useState('');
  const ed = useEditorController({ cloneMode, editMode, isLoggedIn });
  const fileDrop = useFileDrop(
    useCallback((fn: string, text: string) => { ed.setContent(text); ed.setName((p) => (p.trim() ? p : fn)); addNotification(`Loaded ${fn}`); }, [ed.setContent, ed.setName, addNotification]),
    addNotification
  );
  useEffect(() => {
    if (!markdownPreview || !ed.content) { setPreviewHtml(''); return; }
    let active = true;
    void import('../utils/markdown').then((m) => { if (active) setPreviewHtml(m.renderSafeMarkdown(ed.content)); });
    return () => { active = false; };
  }, [markdownPreview, ed.content]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); void ed.handleSave(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ed.handleSave]);

  return (
    <div className="main-container" style={{ height: '100vh', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', boxSizing: 'border-box' }} onDragOver={fileDrop.onDragOver} onDragLeave={fileDrop.onDragLeave} onDrop={fileDrop.onDrop}>
      <div className="editor-container" style={{ flex: 1, display: 'flex', flexDirection: 'column', position: 'relative', height: '100%', outline: fileDrop.isDragging ? '2px dashed var(--cb-accent)' : 'none', outlineOffset: -4 }}>
        <input ref={fileInputRef} type="file" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void fileDrop.importFile(f); e.target.value = ''; }} />
        <input type="text" className="editor-name-input" placeholder={editMode ? 'Edit paste name' : ed.isPermanent ? 'Enter name (required for permanent)' : 'Enter name (optional)'} value={ed.name} onChange={(e) => ed.setName(e.target.value)} style={{ marginBottom: 4, padding: 10, borderRadius: 4, border: '1px solid var(--cb-border)', backgroundColor: 'var(--cb-bg)', color: 'var(--cb-text)', fontFamily: 'monospace' }} />
        <p className="editor-name-hint">{editMode ? 'Editing existing paste · URL stays the same · previous content is saved in revision history.' : <>In name: use <code>&lt;br&gt;</code> for line breaks and <code>&lt;hr&gt;</code> for a horizontal line · drop a text/code file to import.</>}</p>
        {markdownPreview ? (
          <div style={{ flex: 1, width: '100%', overflow: 'auto', padding: '10px 4vw', backgroundColor: 'var(--cb-bg)' }}><div className="cb-md" dangerouslySetInnerHTML={{ __html: previewHtml }} /></div>
        ) : (
          <textarea ref={textareaRef} value={ed.content} onChange={(e) => ed.setContent(e.target.value)} onKeyDown={(e) => applyTabIndent(e, ed.content, ed.setContent, textareaRef)} placeholder="Write your paste here (or drag & drop a file)..." className="editor-textarea" style={{ flex: 1, width: '100%', backgroundColor: 'var(--cb-bg)', color: 'var(--cb-text)', border: 'none', padding: 10, fontFamily: 'monospace', resize: 'none', overflowY: 'auto' }} />
        )}
        <EditorStatusFooter content={ed.content} markdownPreview={markdownPreview} onTogglePreview={() => setMarkdownPreview((v) => !v)} />
        <EditorToolbar editMode={editMode} isLoggedIn={isLoggedIn} isPermanent={ed.isPermanent} isPrivate={ed.isPrivate} isBurn={ed.isBurn} encryptionMode={ed.encryptionMode} encryptionPassword={ed.encryptionPassword} customSlug={ed.customSlug} theme={theme} ttl={ed.ttl} hasContent={Boolean(ed.content)} saving={ed.saving} onNavigateDashboard={() => ed.navigate('/dashboard')} onNavigateLogin={() => ed.navigate('/login')} onEncryptionModeChange={ed.setEncryptionMode} onPasswordChange={ed.setEncryptionPassword} onSlugChange={ed.setCustomSlug} onToggleTheme={toggleTheme} onToggleVisibility={() => ed.setVisibility((v) => (v === 'private' ? 'public' : 'private'))} onTtlChange={ed.setTtl} onImportClick={() => fileInputRef.current?.click()} onClear={() => ed.setContent('')} onSave={() => void ed.handleSave()} />
      </div>
    </div>
  );
}
