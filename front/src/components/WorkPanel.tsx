import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Modal, Select, Textarea } from '@/components/ui';
import { useToast } from '@/context/ToastContext';
import { complain, workAction } from '@/services/orders.service';
import { ApiError } from '@/services/api';
import { formatDateTime } from '@/utils/format';
import type { ComplaintReason, OrderItem, WorkAction } from '@/types';

export const complaintLabels: Record<ComplaintReason,string> = {
  NO_SHOW: 'Usta kelmadi', QUALITY: 'Ish sifatsiz bajarildi', PRICE: 'Narx bo‘yicha kelishmovchilik',
  CLIENT_ISSUE: 'Mijoz bilan muammo', CONDUCT: 'Noto‘g‘ri muomala', OTHER: 'Boshqa',
};

const actions = {
  WORKING: ['Hali ishlayapman', '3 soatdan keyin yana eslatilsinmi?'],
  REQUEST: ['Ishni yakunladim', 'Mijozga tasdiqlash so‘rovi yuboriladi. Faqat mijoz tasdiqlasa ish yakunlanadi.'],
  CONTINUE: ['Ishni davom ettirish', 'Tanlangan usta bilan ish davom etadi. Usta yana yakunlash so‘rovini yubora oladi.'],
  OBJECT: ['Ish hali tugamadi', 'Bu shikoyat emas. E’tirozingiz saqlanadi. Buyurtma sizning tasdig‘ingizsiz yakunlanmaydi.'],
  NO_SHOW: ['Usta kelmadi', 'Aloqa va lokatsiya yopiladi. Yangi qidiruv faqat siz tasdiqlasangiz boshlanadi.'],
  UNABLE: ['Ishni bajara olmayman', 'Mijozga xabar boradi. Kontaktlar, lokatsiya va rasmlar yopiladi.'],
  RESTART: ['Boshqa usta qidirish', 'Joriy buyurtma bekor qilinadi. Shu ma’lumotlar va rasmlar bilan umumiy qidiruv boshlanadi. Avvalgi usta yangi so‘rovni olmaydi.'],
  REPORT: ['Shikoyat qilish', 'Shikoyatingizni administrator ko‘rib chiqadi.'],
};

type Props = {
  order: OrderItem;
  owner: boolean;
  reload: () => Promise<void>;
  close: (status: 'COMPLETED' | 'CANCELLED') => void;
};

export function WorkPanel({order, owner, reload, close}: Props) {
  const [pending, setPending] = useState<WorkAction | 'REPORT' | null>(()=>
    owner && order.status==='MATCHED' && !order.myOpenComplaint &&
    new URLSearchParams(window.location.search).get('directAction')==='REPORT' ? 'REPORT' : null);
  const [reason, setReason] = useState<ComplaintReason>('OTHER');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  const toast = useToast();
  const navigate = useNavigate();
  const matched = order.status === 'MATCHED';
  const running = matched && !order.workStop;
  const waiting = running && !order.hasOpenComplaint && order.finishRequestedAt && !order.objectedAt;
  const reasons = Object.entries(complaintLabels)
    .filter(([key]) => owner ? key !== 'CLIENT_ISSUE' : !['NO_SHOW','QUALITY'].includes(key))
    .map(([value,label]) => ({value,label}));

  const submit = async () => {
    if (!pending || busy) return;
    setBusy(true);
    try {
      if (pending === 'REPORT') {
        await complain(order.id, reason, comment.trim());
        toast.success('Shikoyat yuborildi.');
      } else {
        const result = await workAction(order.id, pending);
        if (pending === 'RESTART') {
          toast.success('Yangi qidiruv boshlandi.');
          navigate('/orders/' + result.id, { replace: true });
          return;
        }
        toast.success(pending === 'REQUEST' ? 'Yakunlash so‘rovi yuborildi.' : 'Qaror saqlandi.');
      }
      setPending(null);
      await reload();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Amalni bajarib bo‘lmadi.');
      if (err instanceof ApiError && err.status === 409) { setPending(null); await reload(); }
    } finally { setBusy(false); }
  };

  return (
    <section className="space-y-3 border-t border-slate-100 pt-4">
      {order.completedAt && <p className="text-sm font-bold text-emerald-800">
        {order.completionMode === 'AUTO' ? 'Avtomatik yakunlandi' : 'Mijoz tasdiqladi'} · {formatDateTime(order.completedAt)}
      </p>}
      {waiting && <div className="space-y-1 rounded-xl bg-primary-50 p-3 text-sm text-primary-800">
        <p className="font-bold">Mijoz tasdig‘i kutilmoqda</p>
        <p>Faqat mijoz tasdiqlaganidan keyin ish yakunlanadi.</p>
      </div>}
      {matched && (order.workStop || order.objectedAt) && <p className="rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900">
        {order.workStop === 'NO_SHOW' ? 'Mijoz usta kelmaganini bildirdi.' : order.workStop === 'UNABLE'
          ? 'Usta ishni bajara olmaydi.' : 'Mijoz ish hali tugamaganini bildirdi.'}

      </p>}
      {order.hasOpenComplaint && <p className="text-sm font-semibold text-amber-800">Shikoyat ko‘rib chiqilmoqda.{matched && ' Administrator qarorigacha ishni yakunlash mumkin emas.'}</p>}
      {running && order.continuedAt && !waiting && <p>Ish davom etmoqda. Yangi yakunlash so‘rovini yuborish mumkin.</p>}
      {owner && order.restartedAs && <Link className="block py-2 font-semibold text-primary-700" to={'/orders/'+order.restartedAs.id}>Yangi buyurtmani ochish</Link>}
      <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
        {owner && running && <>
          <Button disabled={order.hasOpenComplaint} onClick={() => close('COMPLETED')}>Ish bajarildi</Button>
          {!order.hasOpenComplaint && !order.objectedAt && <Button variant="secondary" onClick={() => setPending('OBJECT')}>Ish hali tugamadi</Button>}
          {order.objectedAt && !order.hasOpenComplaint && <Button variant="secondary" onClick={() => setPending('CONTINUE')}>Ishni davom ettirish</Button>}
          <Button variant="secondary" onClick={() => setPending('NO_SHOW')}>Usta kelmadi</Button>
        </>}
        {!owner && running && <>
          {!waiting && !order.objectedAt && !order.hasOpenComplaint && <Button onClick={() => setPending('REQUEST')}>Ishni yakunladim</Button>}
          {!waiting && !order.objectedAt && !order.hasOpenComplaint && order.promptAt &&
            Date.parse(order.promptAt)<=Date.now() && (order.followUps??0)<2 &&
            <Button variant="secondary" onClick={()=>setPending('WORKING')}>Hali ishlayapman</Button>}
          <Button variant="secondary" onClick={() => setPending('UNABLE')}>Ishni bajara olmayman</Button>
        </>}
        {owner && matched && <>
          {(order.objectedAt || order.workStop) && <Button variant="accent" onClick={() => setPending('RESTART')}>Boshqa usta qidirish</Button>}
          <Button variant="danger" onClick={() => close('CANCELLED')}>Buyurtmani bekor qilish</Button>
        </>}
        {!order.myOpenComplaint && <Button variant="secondary" onClick={() => setPending('REPORT')}>Shikoyat qilish</Button>}
      </div>
      {pending && <Modal open onClose={() => { if (!busy) setPending(null); }}
        title={actions[pending][0]} description={actions[pending][1]}
        footer={<>
          <Button variant="secondary" fullWidth disabled={busy} onClick={() => setPending(null)}>Ortga</Button>
          <Button fullWidth loading={busy} onClick={() => void submit()}>{pending === 'REPORT' ? 'Yuborish' : 'Tasdiqlash'}</Button>
        </>}>
        {pending === 'REPORT' ? <div className="space-y-3">
          <Select label="Sabab" options={reasons} value={reason} onChange={e=>setReason(e.target.value as ComplaintReason)} />
          <Textarea label="Qisqa izoh (ixtiyoriy)" maxLength={500} value={comment} onChange={e=>setComment(e.target.value)} />
        </div> : <p className="text-sm font-semibold">{order.title}</p>}
      </Modal>}
    </section>
  );
}
