import { useEffect, useState } from 'react';
import type { PasteRevisionSummary } from '../../../shared/types';

export interface DiffState {
  loading: boolean;
  error: string | null;
  leftLabel: string;
  rightLabel: string;
  leftText: string;
  rightText: string;
  revisions: PasteRevisionSummary[];
  selectedVersion: number | null;
  currentVersion: number;
}

const EMPTY: DiffState = {
  loading: true, error: null, leftLabel: '', rightLabel: '', leftText: '', rightText: '',
  revisions: [], selectedVersion: null, currentVersion: 1,
};

export function useDiffData(idA: string | undefined, idB: string | undefined, requestedVersion: number | null) {
  const [state, setState] = useState<DiffState>(EMPTY);

  useEffect(() => {
    if (!idA) return;
    let active = true;
    setState((s) => ({ ...s, loading: true, error: null }));

    const run = async () => {
      if (idB) {
        const [rA, rB] = await Promise.all([
          fetch(`/api/paste/${encodeURIComponent(idA)}`),
          fetch(`/api/paste/${encodeURIComponent(idB)}`),
        ]);
        if (!rA.ok || !rB.ok) throw new Error('One or both pastes could not be loaded.');
        const [a, b] = await Promise.all([rA.json(), rB.json()]);
        if (!active) return;
        setState({
          loading: false, error: null,
          leftLabel: a.name ? `${idA} · ${a.name}` : idA,
          rightLabel: b.name ? `${idB} · ${b.name}` : idB,
          leftText: typeof a.content === 'string' ? a.content : '',
          rightText: typeof b.content === 'string' ? b.content : '',
          revisions: [], selectedVersion: null, currentVersion: 1,
        });
        return;
      }

      const [curRes, revRes] = await Promise.all([
        fetch(`/api/paste/${encodeURIComponent(idA)}`),
        fetch(`/api/paste/${encodeURIComponent(idA)}/revisions`),
      ]);
      if (!curRes.ok) throw new Error('Paste not found or inaccessible.');
      const cur = await curRes.json();
      const revBody = revRes.ok ? await revRes.json() : { revisions: [] };
      const revisions: PasteRevisionSummary[] = Array.isArray(revBody.revisions) ? revBody.revisions : [];
      const curVer = typeof cur.version === 'number' ? cur.version : 1;
      const targetVer = requestedVersion ?? revisions[0]?.version ?? null;
      let leftText = '';
      let leftLabel = 'no prior revision';
      if (targetVer !== null) {
        const detRes = await fetch(`/api/paste/${encodeURIComponent(idA)}/revisions/${targetVer}`);
        if (detRes.ok) {
          const det = await detRes.json();
          leftText = typeof det.revision?.content === 'string' ? det.revision.content : '';
          leftLabel = `v${targetVer}`;
        }
      }
      if (!active) return;
      setState({
        loading: false, error: null,
        leftLabel, rightLabel: `v${curVer} (current)`,
        leftText, rightText: typeof cur.content === 'string' ? cur.content : '',
        revisions, selectedVersion: targetVer, currentVersion: curVer,
      });
    };

    run().catch((err: unknown) => {
      if (!active) return;
      setState({ ...EMPTY, loading: false, error: err instanceof Error ? err.message : 'Failed to load diff.' });
    });
    return () => { active = false; };
  }, [idA, idB, requestedVersion]);

  return state;
}
