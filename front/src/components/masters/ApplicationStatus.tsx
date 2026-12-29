import { Link, useNavigate } from 'react-router-dom';
import { Button, Card } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { formatDateTime } from '@/utils/format';
import type { OwnMasterProfile } from '@/types';
import { useState } from 'react';

export function ApplicationStatus({ profile, editing = false }: { profile: OwnMasterProfile; editing?: boolean }) {
  const { switchMode } = useAuth();
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const toast = useToast();
  const status = profile.verificationStatus;
  const date = profile.submittedAt;
  const after = (hours: number) => formatDateTime(new Date(Date.parse(date!) + hours * 3600000).toISOString());

  async function open(mode: 'CLIENT' | 'MASTER') {
    setBusy(true);
    try {
      await switchMode(mode);
      navigate(mode === 'CLIENT' ? '/' : '/master/dashboard');
    } catch { toast.error('Rejimni almashtirib bo‘lmadi. Qayta urinib ko‘ring.'); }
    finally { setBusy(false); }
  }

  if (status === 'PENDING') return (
    <Card className="space-y-3 border-primary-200 bg-primary-50 text-sm leading-6" role="status">
      <h2 className="text-lg font-bold">✅ Arizangiz muvaffaqiyatli yuborildi!</h2>
      <p>Ma’lumotlaringiz administrator tomonidan tekshirilmoqda.</p>
      <p>⏳ Tekshiruv jarayoni 24 soatdan 48 soatgacha davom etadi.</p>
      {date && <dl className="rounded-xl bg-white p-3">
        <dt className="text-slate-500">Ariza yuborilgan vaqt</dt><dd className="font-semibold">{formatDateTime(date)}</dd>
        <dt className="mt-2 text-slate-500">Kutilayotgan muddat</dt><dd className="font-semibold">{after(24)} – {after(48)}</dd>
        {Date.now() > Date.parse(date) + 48*3600000 && <dd className="mt-2 text-amber-800">Tekshiruv cho‘zildi. Arizangiz hali ko‘rib chiqilmoqda.</dd>}
      </dl>}
      <p>Natija haqida sizga Telegram orqali xabar beramiz.</p>
      <p>Tekshiruv davomida platformadan mijoz sifatida foydalanishingiz mumkin.</p>
      <Button loading={busy} onClick={() => void open('CLIENT')}>👤 Mijoz rejimiga o‘tish</Button>
    </Card>
  );
  if (status === 'APPROVED') return !profile.isAvailable && (
    <Card className="space-y-2 border-emerald-200 bg-emerald-50 text-sm leading-6 text-emerald-950">
      <h2 className="font-bold">🎉 Tabriklaymiz! Profilingiz tasdiqlandi.</h2>
      <p>Endi UstaTop orqali buyurtmalar olishingiz va mijozlarga o‘z xizmatlaringizni taklif qilishingiz mumkin.</p>
      <p>Ishni boshlash uchun «Bo‘shman» holatini yoqing.</p>
      {editing && <Button loading={busy} onClick={() => void open('MASTER')}>🛠 Usta kabinetiga o‘tish</Button>}
    </Card>
  );
  if (status === 'DRAFT' && editing) return null;
  return (
    <Card className="space-y-3 break-words text-sm">
      <h2 className="font-bold">{status === 'REJECTED' ? '❌ Arizangiz rad etildi.' :
        status === 'BLOCKED' ? 'Usta profilingiz bloklandi.' : 'Profilingiz qoralama holatida.'}</h2>
      {profile.moderationReason && <p>Sabab: {profile.moderationReason}</p>}
      {status === 'REJECTED' && <p>Profilingizdagi kamchiliklarni tuzatib, qayta tasdiqlashga yuborishingiz mumkin.</p>}
      {!editing && status !== 'BLOCKED' && <Link className="inline-flex min-h-11 items-center font-bold text-primary-700" to="/master/profile">Profilni tahrirlash</Link>}
    </Card>
  );
}
