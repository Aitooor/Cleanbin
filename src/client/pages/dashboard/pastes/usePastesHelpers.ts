import { useCallback, useEffect, useState } from 'react';
import type { ListedPaste } from '../../../../shared/types';
import type { EditState } from './types';

export function usePastePresence(pageIds: string[], editingId: string | null) {
  const [presence, setPresence] = useState<Record<string, string[]>>({});
  useEffect(() => {
    if (pageIds.length === 0) { setPresence({}); return; }
    let active = true;
    const poll = async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const res = await fetch(`/api/pastes/presence?ids=${encodeURIComponent(pageIds.join(','))}`);
        if (!res.ok) return;
        const body = await res.json();
        if (active && typeof body?.editors === 'object') setPresence(body.editors);
      } catch { /* best effort */ }
    };
    void poll();
    const id = window.setInterval(poll, 5000);
    return () => { active = false; clearInterval(id); };
  }, [pageIds]);

  useEffect(() => {
    if (!editingId) return;
    let active = true;
    const beat = async () => {
      try {
        const res = await fetch(`/api/paste/${editingId}/presence`, { method: 'POST' });
        if (!res.ok) return;
        const body = await res.json();
        if (active && Array.isArray(body.editors)) setPresence((prev) => ({ ...prev, [editingId]: body.editors }));
      } catch { /* best effort */ }
    };
    void beat();
    const id = window.setInterval(beat, 5000);
    return () => { active = false; clearInterval(id); };
  }, [editingId]);

  return presence;
}

export function useOpenPasteEdit(isAdmin: boolean, setEditing: React.Dispatch<React.SetStateAction<EditState | null>>) {
  return useCallback((paste: ListedPaste) => {
    const initVis = paste.visibility === 'private' ? 'private' : 'public';
    const initOwner = paste.owner ?? '';
    setEditing({
      id: paste.id, name: paste.name || '', content: paste.content || '',
      tags: Array.isArray(paste.tags) ? paste.tags.join(', ') : '',
      visibility: initVis, initialVisibility: initVis, ttlChoice: '',
      currentPermanent: Boolean(paste.permanent), currentBurn: Boolean(paste.burnAfterRead),
      owner: initOwner, initialOwner: initOwner,
      canManageState: Boolean(paste.canManageState || isAdmin || paste.mine),
      version: typeof paste.version === 'number' ? paste.version : 0,
      updatedAt: paste.updatedAt, saving: false, conflict: false, error: null,
    });
    fetch(`/api/paste/${paste.id}`).then((r) => (r.ok ? r.json() : null)).then((b) => {
      if (!b) return;
      setEditing((p) => (p && p.id === paste.id ? {
        ...p, name: b.name ?? p.name, content: b.content ?? p.content,
        tags: Array.isArray(b.tags) ? b.tags.join(', ') : p.tags,
        visibility: b.visibility === 'private' ? 'private' : 'public',
        initialVisibility: b.visibility === 'private' ? 'private' : 'public',
        currentPermanent: Boolean(b.permanent), currentBurn: Boolean(b.burnAfterRead),
        owner: typeof b.owner === 'string' ? b.owner : p.owner,
        initialOwner: typeof b.owner === 'string' ? b.owner : p.initialOwner,
        canManageState: Boolean(b.canManageState ?? p.canManageState),
        version: b.version ?? p.version, updatedAt: b.updatedAt ?? p.updatedAt,
      } : p));
    }).catch(() => {});
  }, [isAdmin, setEditing]);
}
