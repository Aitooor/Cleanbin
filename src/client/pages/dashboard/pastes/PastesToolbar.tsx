import { FiFilter, FiTrash2, FiX } from '../../../components/Icons';
import type { PasteFilterRule, PasteScope } from '../../../../shared/types';
import type { BulkDeleteMode } from '../../../components/BulkDeleteModal';
import { Button } from '../../../components/CleanUi';
import { SORT_OPTIONS, type SortValue } from './types';

interface PastesToolbarProps {
  isAdmin: boolean;
  searchInput: string;
  debouncedQuery: string;
  scope: PasteScope;
  sortValue: SortValue;
  activeRules: PasteFilterRule[];
  selectedCount: number;
  total: number;
  hasFilters: boolean;
  onSearchChange: (v: string) => void;
  onScopeChange: (s: PasteScope) => void;
  onSortChange: (s: SortValue) => void;
  onToggleFilters: () => void;
  onOpenDelete: (mode: BulkDeleteMode) => void;
  onRemoveRule: (idx: number) => void;
  onClearFilters: () => void;
}

export function PastesToolbar(p: PastesToolbarProps) {
  const scopeOptions: Array<{ value: PasteScope; label: string }> = p.isAdmin
    ? [{ value: 'all', label: 'all pastes' }, { value: 'mine', label: 'mine' }, { value: 'shared', label: 'shared with me' }, { value: 'anonymous', label: 'anonymous' }]
    : [{ value: 'default', label: 'mine & shared' }, { value: 'mine', label: 'only mine' }, { value: 'shared', label: 'shared with me' }];

  return (
    <>
      <div className="cb-toolbar">
        <input type="search" className="cb-input cb-toolbar-search" placeholder="search name, content, owner, uuid…" value={p.searchInput} onChange={(e) => p.onSearchChange(e.target.value)} />
        <select className="cb-select" value={p.scope} onChange={(e) => p.onScopeChange(e.target.value as PasteScope)} aria-label="Ownership scope">
          {scopeOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <select className="cb-select" value={p.sortValue} onChange={(e) => p.onSortChange(e.target.value as SortValue)} aria-label="Sort order">
          {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <Button onClick={p.onToggleFilters}><FiFilter size={13} />filters{p.activeRules.length > 0 ? ` (${p.activeRules.length})` : ''}</Button>
        <div className="cb-toolbar-end">
          <span className="cb-section-sub">{p.selectedCount > 0 ? `${p.selectedCount} selected` : `${p.total} total`}</span>
          <Button variant="danger" disabled={p.total === 0} onClick={() => p.onOpenDelete(p.selectedCount > 0 ? 'selected' : p.debouncedQuery || p.activeRules.length > 0 ? 'filtered' : 'all')}>
            <FiTrash2 size={13} />delete…
          </Button>
        </div>
      </div>
      {p.hasFilters && (
        <div className="cb-chips">
          {p.debouncedQuery && <span className="cb-chip">q: {p.debouncedQuery}<button type="button" onClick={() => p.onSearchChange('')} aria-label="Remove search"><FiX size={12} /></button></span>}
          {p.activeRules.map((r, i) => (
            <span className="cb-chip" key={i}>{r.negate ? 'not ' : ''}{r.field} {r.op} "{r.value}"<button type="button" onClick={() => p.onRemoveRule(i)} aria-label="Remove rule"><FiX size={12} /></button></span>
          ))}
          <Button size="sm" onClick={p.onClearFilters}>clear all</Button>
        </div>
      )}
    </>
  );
}
