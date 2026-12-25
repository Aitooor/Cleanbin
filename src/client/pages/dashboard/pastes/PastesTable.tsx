import { FiClipboard, FiCopy, FiEdit2, FiEye, FiShare2, FiTrash2 } from 'react-icons/fi';
import type { ListedPaste } from '../../../../shared/types';
import { IconButton } from '../../../components/CleanUi';
import { formatDateTime } from '../../../utils/format';

interface PastesTableProps {
  items: ListedPaste[];
  selectedIds: Set<string>;
  allSelected: boolean;
  presence: Record<string, string[]>;
  onToggleAll: (checked: boolean) => void;
  onToggleOne: (id: string) => void;
  onCopy: (val: string, msg: string) => void;
  onClone: (id: string) => void;
  onShare: (row: ListedPaste) => void;
  onEdit: (row: ListedPaste) => void;
  onDelete: (row: ListedPaste) => void;
}

export function PastesTable(p: PastesTableProps) {
  const openRow = (id: string) =>
    window.open(import.meta.env.VITE_DEMO_MODE === '1' ? `${import.meta.env.BASE_URL}#/${id}` : `/${id}`, '_blank');
  const urlFor = (id: string) =>
    import.meta.env.VITE_DEMO_MODE === '1'
      ? `${window.location.origin}${import.meta.env.BASE_URL}#/${id}`
      : `${window.location.origin}/${id}`;

  return (
    <div className="cb-table-wrap">
      <table className="cb-table">
        <thead>
          <tr>
            <th style={{ width: 32 }}><input type="checkbox" className="cb-checkbox" checked={p.allSelected} onChange={(e) => p.onToggleAll(e.target.checked)} aria-label="Select page" /></th>
            <th>name</th><th>owner</th><th>uuid</th><th>type</th><th>created</th><th className="cb-right" />
          </tr>
        </thead>
        <tbody>
          {p.items.map((row) => (
            <tr key={row.id}>
              <td><input type="checkbox" className="cb-checkbox" checked={p.selectedIds.has(row.id)} onChange={() => p.onToggleOne(row.id)} aria-label={`Select ${row.name || row.id}`} /></td>
              <td>
                {p.presence[row.id]?.length ? <span className="cb-presence-dot" title={`Editing now: ${p.presence[row.id].join(', ')}`} /> : null}
                <span className="cb-truncate">{row.name || 'untitled'}</span>
                {row.tags && row.tags.length > 0 && (
                  <span style={{ display: 'inline-flex', gap: 4, marginLeft: 6, flexWrap: 'wrap' }}>
                    {row.tags.map((t) => <span key={t} className="cb-tag" style={{ fontSize: 10 }}>#{t}</span>)}
                  </span>
                )}
              </td>
              <td style={{ color: row.mine ? '#e0e0e0' : '#666' }}>{row.mine ? 'you' : row.owner || 'anon'}</td>
              <td><button type="button" className="cb-id-btn" title={`Copy ${row.id}`} onClick={() => p.onCopy(row.id, 'UUID copied')}>{row.id.slice(0, 8)}</button></td>
              <td>
                <span className={`cb-tag ${row.permanent ? 'cb-tag--perm' : row.burnAfterRead ? 'cb-tag--warn' : ''}`}>{row.permanent ? 'perm' : row.burnAfterRead ? '1 read' : 'temp'}</span>
                {row.visibility === 'private' && <span className="cb-tag cb-tag--warn" style={{ marginLeft: 6 }}>priv</span>}
              </td>
              <td style={{ color: '#666', whiteSpace: 'nowrap' }}>{formatDateTime(row.createdAt)}</td>
              <td className="cb-right">
                <span className="cb-row-actions">
                  <IconButton label="Open" size="sm" onClick={() => openRow(row.id)}><FiEye size={14} /></IconButton>
                  <IconButton label="Copy URL" size="sm" onClick={() => p.onCopy(urlFor(row.id), 'URL copied')}><FiClipboard size={14} /></IconButton>
                  <IconButton label="Clone" size="sm" onClick={() => p.onClone(row.id)}><FiCopy size={14} /></IconButton>
                  <IconButton label="Share" size="sm" onClick={() => p.onShare(row)}><FiShare2 size={14} /></IconButton>
                  <IconButton label="Edit" size="sm" onClick={() => p.onEdit(row)}><FiEdit2 size={14} /></IconButton>
                  <IconButton label="Delete" size="sm" danger onClick={() => p.onDelete(row)}><FiTrash2 size={14} /></IconButton>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
