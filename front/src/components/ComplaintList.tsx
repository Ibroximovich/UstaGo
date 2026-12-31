import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, Modal, Textarea } from '@/components/ui';
import { complaintLabels } from './WorkPanel';
import { useToast } from '@/context/ToastContext';
import { getComplaints, resolveComplaint } from '@/services/admin.service';
import { ApiError } from '@/services/api';
import { formatDateTime } from '@/utils/format';
import type { ComplaintItem, PaginatedResult } from '@/types';

export function ComplaintList({id}:{id?:string}) {
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [list, setList] = useState<PaginatedResult<ComplaintItem>>();
  const [error, setError] = useState(false);
  const [item, setItem] = useState<ComplaintItem | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  useEffect(() => {
    let active = true;
    setError(false);
    setList(undefined);
    getComplaints(page,id).then(data => { if (active) setList(data); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [page, version,id]);

  const resolve = async () => {
    if (!item || !note.trim() || busy) return;
    setBusy(true);
    try {
      await resolveComplaint(item.id, note.trim());
      setItem(null);
      setVersion(v => v + 1);
      toast.success('Shikoyat hal qilindi.');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Saqlab bo‘lmadi.');
      if (err instanceof ApiError && err.status === 409) { setItem(null); setVersion(v=>v+1); }
    } finally { setBusy(false); }
  };

  if (error) return <div role="alert">Shikoyatlar yuklanmadi. <Button onClick={()=>setVersion(v=>v+1)}>Qayta urinish</Button></div>;
  if (!list) return <p role="status">Shikoyatlar yuklanmoqda…</p>;
  return (
    <div className="space-y-4">
      {id && <Link className="font-bold text-primary-700" to="/admin">Barcha shikoyatlar</Link>}
      {!list.items.length && <Card>Hozircha shikoyat yo‘q.</Card>}
      {list.items.map(c => (
        <Card key={c.id} className="space-y-3 break-words text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant={c.status === 'OPEN' ? 'warning' : 'success'}>
              {c.status === 'OPEN' ? 'Ochiq · OPEN' : 'Hal qilindi · RESOLVED'}
            </Badge>
            <span className="text-slate-500">{formatDateTime(c.createdAt)}</span>
          </div>
          <Link className="block break-all font-bold text-primary-700 underline" to={'/orders/'+c.orderId}>Buyurtma № {c.orderId}</Link>
          <p>Mijoz · {c.client}<br />Usta · {c.master}</p>
          <h3 className="font-bold">{c.fromClient ? 'Mijoz' : 'Usta'} shikoyati · {complaintLabels[c.reason]}</h3>
          <p className="whitespace-pre-wrap">{c.comment || 'Izoh yozilmagan.'}</p>
          {c.status === 'OPEN' ? (
            <Button variant="secondary" onClick={() => {setItem(c); setNote('');}}>Hal qilish</Button>
          ) : <p className="rounded-xl bg-emerald-50 p-3 text-emerald-900">
            Admin izohi · {c.adminNote} {c.resolvedAt && formatDateTime(c.resolvedAt)}
          </p>}
        </Card>
      ))}
      {list.pagination.totalPages > 1 && <div className="flex flex-wrap items-center justify-center gap-3">
        <Button disabled={page===1} onClick={()=>setPage(page-1)}>Oldingi</Button>
        {page} / {list.pagination.totalPages}
        <Button disabled={page>=list.pagination.totalPages} onClick={()=>setPage(page+1)}>Keyingi</Button>
      </div>}
      <Modal open={!!item} onClose={()=>{if (!busy) setItem(null);}} title="Shikoyatni hal qilish"
        description="Qaroringizni izohlang. Hisob avtomatik bloklanmaydi."
        footer={<>
          <Button variant="secondary" disabled={busy} onClick={()=>setItem(null)}>Ortga</Button>
          <Button disabled={!note.trim()} loading={busy} onClick={()=>void resolve()}>Hal qilindi deb belgilash</Button>
        </>}>
        <Textarea label="Admin izohi" value={note} required maxLength={500} onChange={e=>setNote(e.target.value)} />
      </Modal>
    </div>
  );
}
