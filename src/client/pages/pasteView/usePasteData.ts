import { useCallback, useEffect, useState } from 'react';
import type { PasteTtlOption, PasteVisibility } from '../../../shared/types';
import { postBroadcast } from '../../utils/broadcast';
import { isEncryptedPasteContent } from '../../utils/e2ee';
import { isPasswordEncryptedContent } from '../../utils/e2eePassword';

interface UnburnedState { unburnedPreview?: { content: string; name: string; encrypted: boolean }; }

export function usePasteData(id: string | undefined, routerState: unknown) {
  const [rawServer, setRawServer] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [name, setName] = useState('');
  const [version, setVersion] = useState(1);
  const [createdAt, setCreatedAt] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [permanent, setPermanent] = useState(false);
  const [visibility, setVisibility] = useState<PasteVisibility>('public');
  const [burnAfterRead, setBurnAfterRead] = useState(false);
  const [burned, setBurned] = useState(false);
  const [needsReveal, setNeedsReveal] = useState(false);
  const [canEdit, setCanEdit] = useState(false);
  const [canManageState, setCanManageState] = useState(false);
  const [stateTtl, setStateTtl] = useState<'' | PasteTtlOption>('');
  const [stateName, setStateName] = useState('');
  const [unopened, setUnopened] = useState(false);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [unlockMode, setUnlockMode] = useState<'none' | 'link' | 'password'>('none');

  const applyPastePayload = useCallback((pasteId: string, d: Record<string, unknown>) => {
    const fc = typeof d.content === 'string' ? d.content : '';
    const fn = typeof d.name === 'string' ? d.name : '';
    setPermanent(d.permanent === true); setVisibility(d.visibility === 'private' ? 'private' : 'public');
    setVersion(typeof d.version === 'number' ? d.version : 1);
    setCreatedAt(typeof d.createdAt === 'string' ? d.createdAt : null);
    setUpdatedAt(typeof d.updatedAt === 'string' ? d.updatedAt : null);
    setBurnAfterRead(Boolean(d.burnAfterRead)); setBurned(Boolean(d.burned));
    setNeedsReveal(Boolean(d.requiresReveal));
    setCanEdit(Boolean(d.canEdit)); setCanManageState(Boolean(d.canManageState)); setStateName(fn);
    setStateTtl(d.permanent ? 'permanent' : d.burnAfterRead ? 'burn' : '');
    if (d.requiresReveal) { setRawServer(null); setUnlockMode('none'); setContent(''); setName(''); }
    else if (isPasswordEncryptedContent(fc)) { setRawServer(fc); setUnlockMode('password'); }
    else if (isEncryptedPasteContent(fc)) { setRawServer(fc); setUnlockMode('link'); }
    else { setRawServer(null); setUnlockMode('none'); setContent(fc); setName(fn); }
    if (typeof d.expiresAt === 'string') { setExpiresAt(d.expiresAt); postBroadcast({ type: 'paste_touched', id: pasteId, expiresAt: d.expiresAt }); }
    else setExpiresAt(null);
  }, []);

  useEffect(() => {
    if (!id) return;
    const rs = (routerState ?? null) as UnburnedState | null;
    if (rs?.unburnedPreview) {
      setContent(rs.unburnedPreview.content); setName(rs.unburnedPreview.name); setVersion(1);
      setBurnAfterRead(true); setBurned(false); setNeedsReveal(false); setCanEdit(false); setUnopened(true); setRawServer(null); setUnlockMode('none');
      return;
    }
    setUnopened(false);
    let active = true;
    fetch(`/api/paste/${encodeURIComponent(id)}?touch=1&confirmBurn=0`).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => {
      if (active) applyPastePayload(id, d);
    }).catch(() => { if (active) { setRawServer(null); setUnlockMode('none'); setNeedsReveal(false); setCanEdit(false); setContent('Paste not found or already burned.'); } });
    return () => { active = false; };
  }, [id, routerState, applyPastePayload]);

  const revealBurnPaste = useCallback(async () => {
    if (!id) return;
    try {
      const r = await fetch(`/api/paste/${encodeURIComponent(id)}?touch=1`);
      if (!r.ok) { setNeedsReveal(false); setContent('Paste not found or already burned.'); return; }
      applyPastePayload(id, await r.json());
    } catch { setNeedsReveal(false); setContent('Paste not found or already burned.'); }
  }, [id, applyPastePayload]);

  return {
    rawServer, content, name, version, createdAt, updatedAt, permanent, visibility, burnAfterRead, burned,
    needsReveal, canEdit, canManageState, stateTtl, stateName, unopened, expiresAt, unlockMode, revealBurnPaste,
    setContent, setName, setVersion, setPermanent, setVisibility, setBurnAfterRead,
    setStateTtl, setStateName, setExpiresAt, setUnlockMode,
  };
}
