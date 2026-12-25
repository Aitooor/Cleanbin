import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ListedPaste, PasteFilterRule, PasteMatchMode, PasteScope } from '../../shared/types';
import { type BulkDeleteMode, BulkDeletePreview } from './BulkDeletePreview';
import { Button, Modal } from './CleanUi';

export type { BulkDeleteMode };

type BulkDeleteModalProps = {
  defaultMode: BulkDeleteMode;
  selectedIds: string[];
  selectedRows: ListedPaste[];
  scope: PasteScope;
  query: string;
  filterRules: PasteFilterRule[];
  matchMode: PasteMatchMode;
  onClose: () => void;
  onDeleted: (ids: string[]) => void;
};

const PREVIEW_PAGE_SIZE = 10;

export default function BulkDeleteModal(props: BulkDeleteModalProps) {
  const { defaultMode, selectedIds, selectedRows, scope, query, filterRules, matchMode, onClose, onDeleted } = props;
  const [mode, setMode] = useState<BulkDeleteMode>(defaultMode);
  const [stage, setStage] = useState<1 | 2>(1);
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewItems, setPreviewItems] = useState<ListedPaste[]>([]);
  const [previewTotal, setPreviewTotal] = useState(0);
  const [previewLoading, setPreviewLoading] = useState(true);
  const [previewPage, setPreviewPage] = useState(1);

  const isSelectedMode = mode === 'selected';
  const modeAvailable: Record<BulkDeleteMode, boolean> = {
    all: true, permanent: true, temporary: true,
    filtered: query.trim().length > 0 || filterRules.length > 0,
    selected: selectedIds.length > 0,
  };
  const runPreview = useCallback(async (targetMode: BulkDeleteMode, page: number) => {
    setPreviewLoading(true);
    const params = new URLSearchParams({ scope, page: String(page), limit: String(PREVIEW_PAGE_SIZE), force: '1' });
    if (targetMode === 'permanent' || targetMode === 'temporary') params.set('type', targetMode);
    else if (targetMode === 'filtered') {
      if (query.trim()) params.set('filter', query.trim());
      if (filterRules.length > 0) { params.set('filterRules', JSON.stringify(filterRules)); params.set('matchMode', matchMode); }
    }
    try {
      const res = await fetch(`/api/pastes?${params.toString()}`);
      if (!res.ok) throw new Error('preview failed');
      const body = await res.json();
      setPreviewItems(Array.isArray(body.items) ? body.items : []);
      setPreviewTotal(typeof body.total === 'number' ? body.total : 0);
      setPreviewPage(page);
    } catch { setPreviewItems([]); setPreviewTotal(0); }
    finally { setPreviewLoading(false); }
  }, [scope, query, filterRules, matchMode]);
  useEffect(() => { setStage(1); setPreviewPage(1); if (mode === 'selected') setPreviewLoading(false); else void runPreview(mode, 1); }, [mode, runPreview]);

  const rows = useMemo(
    () => (isSelectedMode ? selectedRows.slice((previewPage - 1) * PREVIEW_PAGE_SIZE, previewPage * PREVIEW_PAGE_SIZE) : previewItems),
    [isSelectedMode, selectedRows, previewItems, previewPage]
  );
  const total = isSelectedMode ? selectedRows.length : previewTotal;
  const totalPages = Math.max(1, Math.ceil(total / PREVIEW_PAGE_SIZE));

  const handleDelete = async () => {
    if (confirmText.trim().toUpperCase() !== 'DELETE') return;
    setBusy(true); setError(null);
    const body: Record<string, unknown> = { confirm: true, scope };
    if (mode === 'selected') body.ids = selectedIds;
    else if (mode === 'filtered') {
      body.type = 'all';
      if (query.trim()) body.filter = query.trim();
      if (filterRules.length > 0) { body.filterRules = filterRules; body.matchMode = matchMode; }
    } else body.type = mode;
    try {
      const res = await fetch('/api/pastes', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) { const f = await res.json().catch(() => ({})); setError(f.error || f.message || 'Deletion failed.'); setBusy(false); return; }
      const data = await res.json().catch(() => ({}));
      onDeleted(Array.isArray(data.ids) ? data.ids : []);
      onClose();
    } catch { setError('Deletion failed.'); setBusy(false); }
  };

  return (
    <Modal title={stage === 1 ? 'delete pastes' : 'confirm deletion'} wide onClose={onClose} footer={stage === 1 ? (
      <><Button onClick={onClose}>Cancel</Button><Button variant="danger" disabled={previewLoading || total === 0} onClick={() => setStage(2)}>Continue ({total})</Button></>
    ) : (
      <><Button onClick={() => setStage(1)} disabled={busy}>Back</Button><Button variant="danger" disabled={busy || confirmText.trim().toUpperCase() !== 'DELETE'} onClick={() => void handleDelete()}>{busy ? 'Deleting…' : `Delete ${total} permanently`}</Button></>
    )}>
      {stage === 1 ? (
        <BulkDeletePreview mode={mode} onModeChange={setMode} modeAvailable={modeAvailable} loading={previewLoading} rows={rows} total={total} page={previewPage} totalPages={totalPages} onPageChange={(p) => (isSelectedMode ? setPreviewPage(p) : void runPreview(mode, p))} />
      ) : (
        <><div className="cb-notice cb-notice--danger">Irreversible action. Type <strong>DELETE</strong> to remove {total} paste{total === 1 ? '' : 's'}.</div><input className="cb-input" placeholder="Type DELETE to confirm" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoFocus />{error && <div className="cb-notice cb-notice--danger">{error}</div>}</>
      )}
    </Modal>
  );
}
