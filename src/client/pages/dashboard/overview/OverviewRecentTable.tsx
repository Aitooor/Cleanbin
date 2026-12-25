import { FiExternalLink } from '../../../components/Icons';
import type { ListedPaste } from '../../../../shared/types';
import { IconButton } from '../../../components/CleanUi';
import { formatDateTime } from '../../../utils/format';

export function OverviewRecentTable({
  pastes,
  onCopyId,
}: {
  pastes: ListedPaste[];
  onCopyId: (id: string) => void;
}) {
  if (pastes.length === 0) return <div className="cb-empty">No pastes stored yet.</div>;
  return (
    <div className="cb-table-wrap">
      <table className="cb-table">
        <thead>
          <tr><th>name</th><th>uuid</th><th>type</th><th>created</th><th className="cb-right" /></tr>
        </thead>
        <tbody>
          {pastes.map((row) => (
            <tr key={row.id}>
              <td><span className="cb-truncate">{row.name || 'untitled'}</span></td>
              <td>
                <button type="button" className="cb-id-btn" title={`Copy ${row.id}`} onClick={() => onCopyId(row.id)}>
                  {row.id.slice(0, 8)}
                </button>
              </td>
              <td>
                <span className={`cb-tag ${row.permanent ? 'cb-tag--perm' : row.burnAfterRead ? 'cb-tag--warn' : ''}`}>
                  {row.permanent ? 'perm' : row.burnAfterRead ? '1 read' : 'temp'}
                </span>
              </td>
              <td style={{ color: '#666', whiteSpace: 'nowrap' }}>{formatDateTime(row.createdAt)}</td>
              <td className="cb-right">
                <IconButton
                  label="Open paste"
                  size="sm"
                  onClick={() =>
                    window.open(
                      import.meta.env.VITE_DEMO_MODE === '1' ? `${import.meta.env.BASE_URL}#/${row.id}` : `/${row.id}`,
                      '_blank'
                    )
                  }
                >
                  <FiExternalLink size={14} />
                </IconButton>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
