import { Badge, Button, Card, VerificationStatusBadge } from '@/components/ui';
import { resolveMediaUrl } from '@/config/env';
import { formatDateTime } from '@/utils/format';
import type { AdminMasterItem, Decision } from '@/types';

export const actions: Record<Decision,string> = {
  APPROVED: 'Tasdiqlash', REJECTED: 'Rad etish', BLOCKED: 'Bloklash', UNBLOCKED: 'Blokdan chiqarish',
};

function waiting(date: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(date)) / 60000));
  return Math.floor(minutes / 60) + ' soat ' + minutes % 60 + ' daqiqa';
}

export function ModerationCard({ master: m, decide }: { master: AdminMasterItem; decide: (action: Decision) => void }) {
  const photo = resolveMediaUrl(m.user.avatarUrl);
  const buttons: Decision[] = m.verificationStatus === 'BLOCKED' ? ['UNBLOCKED'] :
    m.verificationStatus === 'PENDING' ? ['APPROVED','REJECTED','BLOCKED'] : ['BLOCKED'];
  return (
    <Card className={'space-y-4 break-words text-sm ' + (m.overdue ? 'border-rose-300 bg-rose-50/50' : '')}>
      <div className="flex flex-wrap items-center gap-3">
        {photo && <a href={photo} target="_blank" rel="noreferrer">
          <img src={photo} alt="Profil rasmi" className="h-16 w-16 rounded-2xl object-cover" />
        </a>}
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-bold">{m.user.fullName}</h3>
          <p className="text-slate-600">{m.user.phone} · {m.user.phoneVerifiedAt ? 'Tasdiqlangan raqam' : 'Tasdiqlanmagan raqam'}</p>
        </div>
        <VerificationStatusBadge status={m.verificationStatus} />
        {m.overdue && <Badge variant="danger">48 soatdan oshgan</Badge>}
      </div>
      <div className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2">
        <div><p className="text-xs text-slate-500">Mutaxassislik va tajriba</p>
          {m.categories.map(c=>c.name).join(', ') || 'Ko‘rsatilmagan'} · {m.experienceYears} yil</div>
        <div><p className="text-xs text-slate-500">Viloyat</p>{m.region?.name ?? 'Aniqlashtirilmagan'}</div>
        <div><p className="text-xs text-slate-500">Xizmat hududlari</p>{m.districts.join(', ') || 'Ko‘rsatilmagan'}</div>
        <div><p className="text-xs text-slate-500">Yuborilgan vaqt</p>{m.submittedAt ? new Date(m.submittedAt).toLocaleString('uz-UZ', { timeZone: 'Asia/Tashkent' }) : 'Avvalgi profil'}</div>
        <div>{m.verificationStatus === 'PENDING' && m.submittedAt ?
          <><p className="text-xs text-slate-500">Kutish vaqti</p>{waiting(m.submittedAt)}</> :
          <>{m.isAvailable ? 'Bo‘sh' : 'Band'} · {m.offersCount} ta taklif · {m.reviewsCount} ta baho</>}</div>
      </div>
      <p className="whitespace-pre-wrap">{m.bio}</p>
      {m.portfolioImages.length > 0 && <div className="flex flex-wrap gap-2">
        {m.portfolioImages.map((url,i)=><a key={i} href={resolveMediaUrl(url) ?? undefined} target="_blank" rel="noreferrer">
          <img loading="lazy" src={resolveMediaUrl(url) ?? undefined} className="h-16 w-16 rounded-xl object-cover" alt={`Ish namunasi ${i+1}`} />
        </a>)}
      </div>}
      {m.moderationReason && <p className="rounded-lg bg-amber-50 p-3 text-amber-900">{m.moderationReason}</p>}
      <details>
        <summary className="min-h-11 cursor-pointer py-3 font-semibold text-slate-600">Qarorlar tarixi ({m.decisions.length})</summary>
        {!m.decisions.length && <p>Oldingi qaror yo‘q.</p>}
        {m.decisions.map(d=><div className="space-y-1 border-t py-3" key={d.id}>
          <p>{formatDateTime(d.createdAt)} · {d.admin.fullName} · {actions[d.action]}</p>
          <div className="flex flex-wrap items-center gap-2"><VerificationStatusBadge status={d.previousStatus} /> → <VerificationStatusBadge status={d.newStatus} /></div>
          {d.reason && <p>{d.reason}</p>}
        </div>)}
      </details>
      <div className="flex flex-wrap gap-2">
        {buttons.map(a=><Button key={a} className="flex-1 sm:flex-none" variant={a==='BLOCKED'?'danger':a==='REJECTED'?'secondary':'primary'}
          onClick={()=>decide(a)}>{actions[a]}</Button>)}
      </div>
    </Card>
  );
}
