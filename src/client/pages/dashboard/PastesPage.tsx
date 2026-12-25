import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { DashboardUser, ListedPaste, PasteFilterRule, PasteListQuery, PasteMatchMode, PasteScope } from '../../../shared/types';
import { normalizeTags } from '../../../shared/validation';
import BulkDeleteModal, { type BulkDeleteMode } from '../../components/BulkDeleteModal';
import { Button, ConfirmModal, type ConfirmRequest } from '../../components/CleanUi';
import FiltersBar from '../../components/FiltersBar';
import { useNotification } from '../../components/NotificationProvider';
import { usePastes } from '../../hooks/usePastes';
import { useSession } from '../../hooks/useSession';
import { listenBroadcast, postBroadcast } from '../../utils/broadcast';
import { PasteEditModal } from './pastes/PasteEditModal';
import { PasteShareModal } from './pastes/PasteShareModal';
import { PastesTable } from './pastes/PastesTable';
import { PastesToolbar } from './pastes/PastesToolbar';
import { decodeSort, type EditState, type ShareState, type SortValue } from './pastes/types';
import { useOpenPasteEdit, usePastePresence } from './pastes/usePastesHelpers';

export default function PastesPage() {
  const navigate = useNavigate();
  const { role } = useSession();
  const { addNotification } = useNotification();
  const isAdmin = role === 'admin';
  const [scope, setScope] = useState<PasteScope>(isAdmin ? 'all' : 'default');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [sortValue, setSortValue] = useState<SortValue>('default');
  const [showFilters, setShowFilters] = useState(false);
  const [draftRules, setDraftRules] = useState<PasteFilterRule[]>([]);
  const [activeRules, setActiveRules] = useState<PasteFilterRule[]>([]);
  const [matchMode, setMatchMode] = useState<PasteMatchMode>('AND');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleteMode, setDeleteMode] = useState<BulkDeleteMode | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [editing, setEditing] = useState<EditState | null>(null);
  const [sharing, setSharing] = useState<ShareState | null>(null);
  const [users, setUsers] = useState<DashboardUser[]>([]);

  useEffect(() => { const t = window.setTimeout(() => setDebouncedQuery(searchInput.trim()), 280); return () => window.clearTimeout(t); }, [searchInput]);
  const listQuery = useMemo<PasteListQuery>(() => ({ scope, query: debouncedQuery, filterRules: activeRules, matchMode, ...decodeSort(sortValue) }), [scope, debouncedQuery, activeRules, matchMode, sortValue]);
  const { items, total, page, totalPages, loading, error, setPage, refresh, removeIds, updatePaste } = usePastes(50, listQuery);
  const pageIds = useMemo(() => items.map((p) => p.id), [items]);
  const presence = usePastePresence(pageIds, editing?.id ?? null);
  const openEdit = useOpenPasteEdit(isAdmin, setEditing);

  useEffect(() => { setSelectedIds(new Set()); }, [page, listQuery]);
  useEffect(() => { if (isAdmin) fetch('/api/users').then((r) => (r.ok ? r.json() : [])).then((l) => { if (Array.isArray(l)) setUsers(l); }).catch(() => {}); }, [isAdmin]);
  useEffect(() => listenBroadcast((m) => { if (m?.type?.startsWith('paste')) refresh(); }), [refresh]);

  const copyText = useCallback((v: string, msg: string) => navigator.clipboard?.writeText(v).then(() => addNotification(msg), () => addNotification('Could not copy')), [addNotification]);
  const hasFilters = debouncedQuery.length > 0 || activeRules.length > 0 || sortValue !== 'default';

  const saveEdit = async (overrideVersion?: number) => {
    if (!editing) return;
    setEditing((p) => (p ? { ...p, saving: true, error: null } : p));
    const payload: Record<string, unknown> = { name: editing.name, content: editing.content, tags: normalizeTags(editing.tags), version: overrideVersion ?? editing.version };
    if (editing.canManageState) {
      if (editing.visibility !== editing.initialVisibility) payload.visibility = editing.visibility;
      if (editing.ttlChoice) payload.ttl = editing.ttlChoice;
      if (isAdmin && editing.owner.trim() !== editing.initialOwner.trim()) payload.owner = editing.owner.trim() || null;
    }
    const res = await fetch(`/api/paste/${editing.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const body = await res.json().catch(() => ({}));
    if (res.status === 409) { setEditing((p) => (p ? { ...p, saving: false, conflict: true, error: body?.error || 'Conflict', conflictVersion: body?.paste?.version, conflictName: body?.paste?.name, conflictContent: body?.paste?.content } : p)); return; }
    if (!res.ok) { setEditing((p) => (p ? { ...p, saving: false, error: body?.message || body?.error || 'Failed to save paste.' } : p)); return; }
    if (body?.paste) updatePaste(editing.id, { ...body.paste, permanent: Boolean(body.paste.permanent), burnAfterRead: Boolean(body.paste.burnAfterRead) });
    addNotification('Paste saved'); postBroadcast({ type: 'paste_updated', id: editing.id }); setEditing(null);
  };

  const changeShare = async (email: string, action: 'add' | 'remove') => {
    if (!sharing) return;
    setSharing((p) => (p ? { ...p, busy: true } : p));
    const res = await fetch(`/api/paste/${sharing.id}/share`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, action }) });
    const body = await res.json().catch(() => ({}));
    if (res.ok && Array.isArray(body.sharedWith)) { setSharing((p) => (p ? { ...p, list: body.sharedWith, email: '', busy: false } : p)); updatePaste(sharing.id, { sharedWith: body.sharedWith }); addNotification(action === 'add' ? 'Collaborator added' : 'Collaborator removed'); }
    else { setSharing((p) => (p ? { ...p, busy: false } : p)); addNotification(body.message || 'Failed to update access'); }
  };

  const handleDelete = async (row: ListedPaste) => {
    const res = await fetch(`/api/paste/${row.id}`, { method: 'DELETE' });
    if (res.ok) { removeIds([row.id]); addNotification('Paste deleted'); postBroadcast({ type: 'paste_deleted', id: row.id }); } else addNotification('Failed to delete paste');
  };

  return (
    <>
      <PastesToolbar isAdmin={isAdmin} searchInput={searchInput} debouncedQuery={debouncedQuery} scope={scope} sortValue={sortValue} activeRules={activeRules} selectedCount={selectedIds.size} total={total} hasFilters={hasFilters} onSearchChange={setSearchInput} onScopeChange={setScope} onSortChange={setSortValue} onToggleFilters={() => { setDraftRules(activeRules); setShowFilters((v) => !v); }} onOpenDelete={setDeleteMode} onRemoveRule={(i) => setActiveRules((p) => p.filter((_, idx) => idx !== i))} onClearFilters={() => { setSearchInput(''); setDebouncedQuery(''); setSortValue('default'); setDraftRules([]); setActiveRules([]); setMatchMode('AND'); }} />
      {showFilters && <FiltersBar rules={draftRules} matchMode={matchMode} onRulesChange={setDraftRules} onMatchModeChange={setMatchMode} onApply={() => { setActiveRules(draftRules.filter((r) => r.value.trim().length > 0)); setShowFilters(false); }} onClear={() => { setDraftRules([]); setActiveRules([]); }} />}
      {error && <div className="cb-notice cb-notice--danger">{error}</div>}
      {loading ? <div className="cb-empty">Loading pastes…</div> : items.length === 0 ? <div className="cb-empty">{hasFilters ? 'No pastes match the active filters.' : 'No pastes yet.'}</div> : (
        <PastesTable items={items} selectedIds={selectedIds} allSelected={items.length > 0 && items.every((p) => selectedIds.has(p.id))} presence={presence} onToggleAll={(c) => setSelectedIds(c ? new Set(items.map((p) => p.id)) : new Set())} onToggleOne={(id) => setSelectedIds((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; })} onCopy={copyText} onClone={(id) => navigate(`/clone/${id}`)} onShare={(r) => setSharing({ id: r.id, list: r.sharedWith ?? [], email: '', busy: false })} onEdit={openEdit} onDelete={(r) => setConfirm({ title: 'delete paste', description: `Delete "${r.name || r.id}"? This cannot be undone.`, confirmLabel: 'Delete', danger: true, onConfirm: () => { setConfirm(null); void handleDelete(r); } })} />
      )}
      <div className="cb-pagination"><span>page {page} of {totalPages}</span><Button size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>prev</Button><Button size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>next</Button></div>
      {deleteMode && <BulkDeleteModal defaultMode={deleteMode} selectedIds={Array.from(selectedIds)} selectedRows={items.filter((p) => selectedIds.has(p.id))} scope={scope} query={debouncedQuery} filterRules={activeRules} matchMode={matchMode} onClose={() => setDeleteMode(null)} onDeleted={(ids) => { removeIds(ids); setSelectedIds(new Set()); refresh(); addNotification(`Deleted ${ids.length} paste${ids.length === 1 ? '' : 's'}`); postBroadcast({ type: 'pastes_bulk_deleted', ids }); }} />}
      {editing && <PasteEditModal editing={editing} isAdmin={isAdmin} users={users} presenceEditors={presence[editing.id] ?? []} onChange={(patch) => setEditing((p) => (p ? { ...p, ...patch } : p))} onSave={() => void saveEdit()} onReloadTheirs={() => setEditing((p) => (p ? { ...p, name: p.conflictName ?? p.name, content: p.conflictContent ?? p.content, version: p.conflictVersion ?? p.version, conflict: false, error: null } : p))} onOverwrite={() => void saveEdit(editing.conflictVersion)} onClose={() => setEditing(null)} />}
      {sharing && <PasteShareModal sharing={sharing} users={users} onEmailChange={(email) => setSharing((p) => (p ? { ...p, email } : p))} onAdd={() => void changeShare(sharing.email.trim(), 'add')} onRemove={(e) => void changeShare(e, 'remove')} onClose={() => setSharing(null)} />}
      {confirm && <ConfirmModal {...confirm} onClose={() => setConfirm(null)} />}
    </>
  );
}
