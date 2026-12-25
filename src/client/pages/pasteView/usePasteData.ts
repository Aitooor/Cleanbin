import { useEffect, useState } from 'react';
import type { PasteTtlOption, PasteVisibility } from '../../../shared/types';
import { postBroadcast } from '../../utils/broadcast';
import { isEncryptedPasteContent } from '../../utils/e2ee';
import { isPasswordEncryptedContent } from '../../utils/e2eePassword';

interface UnburnedState { unburnedPreview?: { content: string; name: string; encrypted: boolean }; }

export function usePasteData(id: string | undefined, routerState: unknown) {
  const [rawServer, setRawServer] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [name, setName] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [version, setVersion] = useState(1);
  const [createdAt, setCreatedAt] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [permanent, setPermanent] = useState(false);
  const [visibility, setVisibility] = useState<PasteVisibility>('public');
  const [burnAfterRead, setBurnAfterRead] = useState(false);
  const [burned, setBurned] = useState(false);
  const [canEdit, setCanEdit] = useState(false);
  const [canManageState, setCanManageState] = useState(false);
  const [stateTtl, setStateTtl] = useState<'' | PasteTtlOption>('');
  const [stateName, setStateName] = useState('');
  const [unopened, setUnopened] = useState(false);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [unlockMode, setUnlockMode] = useState<'none' | 'link' | 'password'>('none');

  useEffect(() => {
    if (!id) return;
    const rs = (routerState ?? null) as UnburnedState | null;
    if (rs?.unburnedPreview) {
      setContent(rs.unburnedPreview.content); setName(rs.unburnedPreview.name); setTags([]); setVersion(1);
      setBurnAfterRead(true); setBurned(false); setCanEdit(false); setUnopened(true); setRawServer(null); setUnlockMode('none');
      return;
    }
    setUnopened(false);
    let active = true;
    fetch(`/api/paste/${encodeURIComponent(id)}?touch=1`).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => {
      if (!active) return;
      const fc = typeof d.content === 'string' ? d.content : '';
      const fn = typeof d.name === 'string' ? d.name : '';
      setPermanent(d.permanent === true); setVisibility(d.visibility === 'private' ? 'private' : 'public');
      setTags(Array.isArray(d.tags) ? d.tags.map(String) : []); setVersion(typeof d.version === 'number' ? d.version : 1);
      setCreatedAt(typeof d.createdAt === 'string' ? d.createdAt : null);
      setUpdatedAt(typeof d.updatedAt === 'string' ? d.updatedAt : null);
      setBurnAfterRead(Boolean(d.burnAfterRead)); setBurned(Boolean(d.burned));
      setCanEdit(Boolean(d.canEdit)); setCanManageState(Boolean(d.canManageState)); setStateName(fn);
      setStateTtl(d.permanent ? 'permanent' : d.burnAfterRead ? 'burn' : '');
      if (isPasswordEncryptedContent(fc)) { setRawServer(fc); setUnlockMode('password'); }
      else if (isEncryptedPasteContent(fc)) { setRawServer(fc); setUnlockMode('link'); }
      else { setRawServer(null); setUnlockMode('none'); setContent(fc); setName(fn); }
      if (typeof d.expiresAt === 'string') { setExpiresAt(d.expiresAt); postBroadcast({ type: 'paste_touched', id, expiresAt: d.expiresAt }); }
      else setExpiresAt(null);
    }).catch(() => { if (active) { setRawServer(null); setUnlockMode('none'); setCanEdit(false); setContent('Paste not found or already burned.'); } });
    return () => { active = false; };
  }, [id, routerState]);

  return {
    rawServer, content, name, tags, version, createdAt, updatedAt, permanent, visibility, burnAfterRead, burned,
    canEdit, canManageState, stateTtl, stateName, unopened, expiresAt, unlockMode,
    setContent, setName, setTags, setVersion, setPermanent, setVisibility, setBurnAfterRead,
    setStateTtl, setStateName, setExpiresAt, setUnlockMode,
  };
}
