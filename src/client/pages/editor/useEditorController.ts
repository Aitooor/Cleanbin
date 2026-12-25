import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import type { PasteTtlOption, PasteVisibility } from '../../../shared/types';
import { normalizeTags } from '../../../shared/validation';
import { useNotification } from '../../components/NotificationProvider';
import { postBroadcast } from '../../utils/broadcast';
import { encryptPastePayload } from '../../utils/e2ee';
import { encryptPasteWithPassword } from '../../utils/e2eePassword';
import { buildPasteTarget } from '../../utils/urlHash';
import type { EncryptionMode } from './EditorToolbar';

interface EditorRouterState { clonedContent?: string; clonedName?: string; editContent?: string; editName?: string; editTags?: string[]; editVersion?: number; }

export function useEditorController({ cloneMode = false, editMode = false, isLoggedIn }: { cloneMode?: boolean; editMode?: boolean; isLoggedIn: boolean }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { id: routeId } = useParams<{ id: string }>();
  const { addNotification } = useNotification();
  const [content, setContent] = useState('');
  const [name, setName] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [customSlug, setCustomSlug] = useState('');
  const [ttl, setTtl] = useState<PasteTtlOption>('30d');
  const [visibility, setVisibility] = useState<PasteVisibility>('public');
  const [encryptionMode, setEncryptionMode] = useState<EncryptionMode>('none');
  const [encryptionPassword, setEncryptionPassword] = useState('');
  const [version, setVersion] = useState<number | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  const isPermanent = isLoggedIn && ttl === 'permanent';
  const isPrivate = isLoggedIn && visibility === 'private';
  const isBurn = ttl === 'burn';

  useEffect(() => { if (!isLoggedIn && ttl === 'permanent') setTtl('30d'); if (!isLoggedIn && visibility === 'private') setVisibility('public'); }, [isLoggedIn, ttl, visibility]);
  useEffect(() => {
    const state = (location.state ?? null) as EditorRouterState | null;
    if (editMode) {
      if (typeof state?.editContent === 'string') { setContent(state.editContent); setName(state.editName ?? ''); setTagsInput((state.editTags ?? []).join(', ')); setVersion(state.editVersion); return; }
      if (!routeId) return;
      let active = true;
      fetch(`/api/paste/${encodeURIComponent(routeId)}`).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => {
        if (!active) return;
        setContent(typeof d.content === 'string' ? d.content : ''); setName(typeof d.name === 'string' ? d.name : '');
        setTagsInput(Array.isArray(d.tags) ? d.tags.join(', ') : ''); setVersion(typeof d.version === 'number' ? d.version : undefined);
      }).catch(() => { if (active) addNotification('Failed to load paste for editing.'); });
      return () => { active = false; };
    }
    if (!cloneMode) return;
    if (typeof state?.clonedContent === 'string') { setContent(state.clonedContent); if (state.clonedName?.trim()) setName(`${state.clonedName.trim()} (copy)`); return; }
    if (!routeId) return;
    let active = true;
    fetch(`/api/paste?id=${encodeURIComponent(routeId)}`).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => {
      if (!active) return; setContent(typeof d.content === 'string' ? d.content : ''); if (typeof d.name === 'string' && d.name.trim()) setName(`${d.name.trim()} (copy)`);
    }).catch(() => { if (active) addNotification('Failed to load paste for cloning.'); });
    return () => { active = false; };
  }, [cloneMode, editMode, routeId, location.state, addNotification]);

  const handleSave = useCallback(async () => {
    if (saving) return;
    if (!editMode && isPermanent && !name.trim()) { addNotification('Please provide a name for the paste.'); return; }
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
      const tags = normalizeTags(tagsInput);
      if (editMode && routeId) {
        const res = await fetch(`/api/paste/${encodeURIComponent(routeId)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: payloadContent, name: payloadName.trim(), tags, ...(version !== undefined ? { version } : {}) }) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) { addNotification(data.message || data.error || 'Failed to update paste.'); return; }
        postBroadcast({ type: 'paste_updated', id: routeId }); addNotification('Paste updated.'); navigate(buildPasteTarget(routeId, { key: keyB64Url }).routePath); return;
      }
      const res = await fetch('/api/paste', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: payloadContent, name: payloadName, permanent: isPermanent, ttl, burnAfterRead: isBurn, visibility: isPrivate ? 'private' : 'public', ...(tags.length ? { tags } : {}), ...(isLoggedIn && customSlug.trim() ? { slug: customSlug.trim() } : {}) }) });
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
  }, [saving, editMode, routeId, version, isPermanent, isPrivate, isBurn, isLoggedIn, customSlug, tagsInput, encryptionMode, encryptionPassword, name, content, ttl, addNotification, navigate]);

  return { content, setContent, name, setName, tagsInput, setTagsInput, customSlug, setCustomSlug, ttl, setTtl, visibility, setVisibility, encryptionMode, setEncryptionMode, encryptionPassword, setEncryptionPassword, saving, isPermanent, isPrivate, isBurn, handleSave, navigate };
}
