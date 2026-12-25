import type { ListedPaste } from '../../shared/types';
import { Button } from './CleanUi';

export type BulkDeleteMode = 'all' | 'permanent' | 'temporary' | 'filtered' | 'selected';

const MODE_LABELS: Record<BulkDeleteMode, string> = {
  all: 'all',
  permanent: 'permanent',
  temporary: 'temporary',
  filtered: 'filtered',
  selected: 'selected',
};

interface BulkDeletePreviewProps {
  mode: BulkDeleteMode;
  onModeChange: (mode: BulkDeleteMode) => void;
  modeAvailable: Record<BulkDeleteMode, boolean>;
  loading: boolean;
  rows: ListedPaste[];
  total: number;
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

export function BulkDeletePreview({
  mode,
  onModeChange,
  modeAvailable,
  loading,
  rows,
  total,
  page,
  totalPages,
  onPageChange,
}: BulkDeletePreviewProps) {
  return (
    <>
      <div className="cb-tabs">
        {(Object.keys(MODE_LABELS) as BulkDeleteMode[]).map((option) => (
          <button
            key={option}
            type="button"
            className={`cb-tab ${mode === option ? 'cb-tab--active' : ''}`.trim()}
            disabled={!modeAvailable[option]}
            onClick={() => onModeChange(option)}
          >
            {MODE_LABELS[option]}
          </button>
        ))}
      </div>
      {loading ? (
        <div className="cb-section-sub">Loading preview…</div>
      ) : rows.length === 0 ? (
        <div className="cb-empty">Nothing matches this mode.</div>
      ) : (
        <>
          <div className="cb-table-wrap">
            <table className="cb-table">
              <thead><tr><th>name</th><th>uuid</th><th>type</th></tr></thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td><span className="cb-truncate">{row.name || 'untitled'}</span></td>
                    <td style={{ color: '#888' }} title={row.id}>{row.id.slice(0, 8)}</td>
                    <td><span className={`cb-tag ${row.permanent ? 'cb-tag--perm' : ''}`}>{row.permanent ? 'perm' : 'temp'}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="cb-pagination">
            <span>{total} paste{total === 1 ? '' : 's'} · page {page}/{totalPages}</span>
            <Button size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>prev</Button>
            <Button size="sm" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>next</Button>
          </div>
        </>
      )}
    </>
  );
}
