import type { DashboardUser } from '../../../../shared/types';
import { Button, Modal } from '../../../components/CleanUi';
import type { ShareState } from './types';

export function PasteShareModal({
  sharing, users, onEmailChange, onAdd, onRemove, onClose,
}: {
  sharing: ShareState; users: DashboardUser[];
  onEmailChange: (v: string) => void; onAdd: () => void; onRemove: (email: string) => void; onClose: () => void;
}) {
  return (
    <Modal title="share paste" onClose={onClose} footer={<Button onClick={onClose}>Done</Button>}>
      <p className="cb-section-sub">Collaborators can view and edit this paste from their dashboard.</p>
      <div style={{ display: 'flex', gap: 8 }}>
        <input className="cb-input" list="cleanbin-users-list" placeholder="teammate@example.com" value={sharing.email} onChange={(e) => onEmailChange(e.target.value)} />
        <datalist id="cleanbin-users-list">{users.map((u) => <option key={u.email} value={u.email} />)}</datalist>
        <Button variant="primary" disabled={sharing.busy || !sharing.email.trim()} onClick={onAdd}>Add</Button>
      </div>
      {sharing.list.length === 0 ? (
        <div className="cb-section-sub">Not shared with anyone yet.</div>
      ) : (
        <div>
          {sharing.list.map((addr) => (
            <div className="cb-kv-row" key={addr}>
              <span>{addr}</span>
              <Button size="sm" variant="danger" disabled={sharing.busy} onClick={() => onRemove(addr)}>remove</Button>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
