import type { DashboardUser, PasteTtlOption, PasteVisibility } from '../../../../shared/types';
import { Button, Modal } from '../../../components/CleanUi';
import type { EditState } from './types';

export function PasteEditModal({
  editing, isAdmin, users, presenceEditors, onChange, onSave, onReloadTheirs, onOverwrite, onClose,
}: {
  editing: EditState; isAdmin: boolean; users: DashboardUser[]; presenceEditors: string[];
  onChange: (patch: Partial<EditState>) => void;
  onSave: () => void; onReloadTheirs: () => void; onOverwrite: () => void; onClose: () => void;
}) {
  return (
    <Modal title={`edit · ${editing.name || editing.id.slice(0, 8)}`} wide onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={editing.saving} onClick={onSave}>{editing.saving ? 'Saving…' : 'Save'}</Button></>}>
      {presenceEditors.length > 0 && <div className="cb-notice cb-notice--warn">Also editing right now: {presenceEditors.join(', ')}</div>}
      {editing.error && (
        <div className="cb-notice cb-notice--warn">
          <div>{editing.error}</div>
          {editing.conflict && (
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <Button size="sm" onClick={onReloadTheirs}>Reload theirs</Button>
              <Button size="sm" variant="danger" onClick={onOverwrite}>Overwrite with mine</Button>
            </div>
          )}
        </div>
      )}
      <label className="cb-field"><span className="cb-label">name</span><input className="cb-input" value={editing.name} onChange={(e) => onChange({ name: e.target.value })} /></label>
      <label className="cb-field"><span className="cb-label">tags (comma-separated, max 5)</span><input className="cb-input" placeholder="notes, api, config" value={editing.tags} onChange={(e) => onChange({ tags: e.target.value })} /></label>
      {editing.canManageState && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <label className="cb-field" style={{ flex: '1 1 130px' }}>
            <span className="cb-label">visibility</span>
            <select className="cb-select" value={editing.visibility} onChange={(e) => onChange({ visibility: e.target.value as PasteVisibility })}>
              <option value="public">public</option><option value="private">private</option>
            </select>
          </label>
          <label className="cb-field" style={{ flex: '1 1 170px' }}>
            <span className="cb-label">lifecycle / expiration</span>
            <select className="cb-select" value={editing.ttlChoice} onChange={(e) => onChange({ ttlChoice: e.target.value as '' | PasteTtlOption })}>
              <option value="">keep current ({editing.currentPermanent ? 'permanent' : editing.currentBurn ? '1 read' : 'temporary'})</option>
              <option value="permanent">permanent</option><option value="30d">30 days</option><option value="7d">7 days</option><option value="24h">24 hours</option><option value="1h">1 hour</option><option value="burn">1 read (burn)</option>
            </select>
          </label>
          {isAdmin && (
            <label className="cb-field" style={{ flex: '1 1 200px' }}>
              <span className="cb-label">owner (blank = anonymous)</span>
              <input className="cb-input" list="cleanbin-edit-owners-list" placeholder="owner@example.com" value={editing.owner} onChange={(e) => onChange({ owner: e.target.value })} />
              <datalist id="cleanbin-edit-owners-list">{users.map((u) => <option key={u.email} value={u.email} />)}</datalist>
            </label>
          )}
        </div>
      )}
      <label className="cb-field"><span className="cb-label">content</span><textarea className="cb-textarea" value={editing.content} onChange={(e) => onChange({ content: e.target.value })} /></label>
    </Modal>
  );
}
