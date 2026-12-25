import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ListedPaste } from '../../../shared/types';
import { Button } from '../../components/CleanUi';
import { useNotification } from '../../components/NotificationProvider';
import { useSession } from '../../hooks/useSession';
import { formatBytes } from '../../utils/format';
import { OverviewRecentTable } from './overview/OverviewRecentTable';

const SAMPLE_SIZE = 1000;

export default function OverviewPage() {
  const navigate = useNavigate();
  const { role } = useSession();
  const { addNotification } = useNotification();
  const isAdmin = role === 'admin';

  const [pastes, setPastes] = useState<ListedPaste[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [usersCount, setUsersCount] = useState<number | null>(null);
  const [storedBytes, setStoredBytes] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/pastes?page=1&limit=${SAMPLE_SIZE}`)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((body) => {
        if (!active) return;
        setPastes(Array.isArray(body.items) ? body.items : []);
        setTotal(typeof body.total === 'number' ? body.total : 0);
      })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    fetch('/api/users').then((r) => (r.ok ? r.json() : Promise.reject())).then((list) => {
      if (active) setUsersCount(Array.isArray(list) ? list.length : 0);
    }).catch(() => {});
    fetch('/api/settings').then((r) => (r.ok ? r.json() : Promise.reject())).then((data) => {
      if (active && typeof data?.storage?.storedBytes === 'number') setStoredBytes(data.storage.storedBytes);
    }).catch(() => {});
    return () => { active = false; };
  }, [isAdmin]);

  const permanentCount = useMemo(() => pastes.filter((p) => p.permanent).length, [pastes]);
  const recentPastes = useMemo(() => pastes.slice(0, 10), [pastes]);
  const copyId = (id: string) =>
    navigator.clipboard?.writeText(id).then(() => addNotification('UUID copied'), () => addNotification('Could not copy UUID'));

  return (
    <>
      <div className="cb-stats">
        <div className="cb-stat"><span className="cb-stat-label">total pastes</span><span className="cb-stat-val">{loading ? '—' : total}</span></div>
        <div className="cb-stat"><span className="cb-stat-label">permanent</span><span className="cb-stat-val cb-stat-val--perm">{loading ? '—' : permanentCount}</span></div>
        <div className="cb-stat"><span className="cb-stat-label">temporary</span><span className="cb-stat-val cb-stat-val--warn">{loading ? '—' : pastes.length - permanentCount}</span></div>
        {isAdmin && <div className="cb-stat"><span className="cb-stat-label">on disk</span><span className="cb-stat-val cb-stat-val--perm">{storedBytes !== null ? formatBytes(storedBytes) : '—'}</span></div>}
        {isAdmin && <div className="cb-stat"><span className="cb-stat-label">accounts</span><span className="cb-stat-val">{usersCount ?? '—'}</span></div>}
      </div>
      <div className="cb-section-head">
        <span className="cb-section-title">recent pastes</span>
        <Button size="sm" onClick={() => navigate('/dashboard/pastes')}>view all →</Button>
      </div>
      {loading ? <div className="cb-empty">Loading…</div> : <OverviewRecentTable pastes={recentPastes} onCopyId={copyId} />}
    </>
  );
}
