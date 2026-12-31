import {useState} from 'react';
import type {LocationFix} from '@/services/location';
import {requestLocation} from '@/services/location';
import {Button,Input,Modal} from '@/components/ui';
import type {OfferSummary,OrderItem} from '@/types';
import {formatDateTime,formatPriceUZS} from '@/utils/format';
import {confirmMatch,reschedule} from '@/services/orders.service';
import {ApiError} from '@/services/api';
import {utcTime} from './ArrivalTime';

// Click to recenter a small Web Mercator viewport. No location is read on mount.
function PointMap({point,select}:{point:LocationFix|null;select:(p:LocationFix)=>void}) {
  const [zoom,setZoom]=useState(point?16:5);
  const [failed,setFailed]=useState(false);
  const scale=256*2**zoom;
  const x=((point?.locationLng ?? 64)+180)/360*scale;
  const lat=Math.min(85.0511,Math.max(-85.0511,point?.locationLat ?? 41));
  const y=(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*scale/2;
  const tiles=[];
  for(let i=Math.floor(x/256)-1;i<=Math.floor(x/256)+1;i++){
    for(let j=Math.floor(y/256)-1;j<=Math.floor(y/256)+1;j++){
      if(j<0 || j>=2**zoom) continue;
      tiles.push(<img key={zoom+'-'+i+'-'+j} alt="" draggable={false} onError={()=>setFailed(true)}
        className="pointer-events-none absolute h-64 w-64 max-w-none"
        style={{left:'calc(50% + '+(256*i-x)+'px)',top:'calc(50% + '+(256*j-y)+'px)'}}
        src={'https://tile.openstreetmap.org/'+zoom+'/'+((i+2**zoom)%2**zoom)+'/'+j+'.png'}/>);
    }
  }
  return <div className="space-y-2">
    <p>Xaritani kattalashtiring va xizmat joyini bosing. Belgini tekshiring.</p>
    <button type="button" aria-label="Xaritada nuqta tanlash" className="relative block h-56 w-full max-w-md overflow-hidden rounded-xl bg-slate-100"
      onClick={e=>{
        const r=e.currentTarget.getBoundingClientRect();
        const u=x+e.clientX-r.left-r.width/2, v=y+e.clientY-r.top-r.height/2;
        if(v>=0 && v<=scale) select({locationLng:((u+scale)%scale)/scale*360-180,
          locationLat:Math.atan(Math.sinh(Math.PI*(1-2*v/scale)))*180/Math.PI});
      }}>{tiles}
      {point && <span className="absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-red-600 shadow"/>}
    </button>
    <div className="flex items-center gap-2">
      <Button variant="secondary" disabled={zoom<=3} onClick={()=>setZoom(zoom-1)}>−</Button>
      <Button variant="secondary" disabled={zoom>=19} onClick={()=>setZoom(zoom+1)}>+</Button>
      <a className="text-xs underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
    </div>
    {failed && <p role="alert">Xarita to‘liq yuklanmadi. Internetni tekshiring yoki GPSdan foydalaning.</p>}
  </div>;
}

type Props={order:OrderItem;offer:OfferSummary;close:()=>void;reload:()=>Promise<void>};
export function ServicePoint({order,offer,close,reload}:Props) {
  const existing=order.status==='MATCHED';
  const [point,setPoint]=useState<LocationFix|null>(order.locationLat!=null && order.locationLng!=null
    ?{locationLat:order.locationLat,locationLng:order.locationLng}:null);
  const [map,setMap]=useState(false);
  const [locating,setLocating]=useState(false);
  const [address,setAddress]=useState(order.address??'');
  const [landmark,setLandmark]=useState(order.landmark??'');
  const [shareContact,setPhone]=useState(false);
  const [shareLocation,setPlace]=useState(false);
  const [time,setTime]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const date=existing?order.scheduledAt:offer.scheduledAt || utcTime(time);
  const expired=!existing && !(date && Date.parse(date)>Date.now());
  const disabled=expired || locating || !point || !shareContact || !shareLocation || busy;
  const locate=async()=>{
    setLocating(true);
    setError('');
    const fix=await requestLocation().catch(()=>null);
    if(fix) {setPoint(fix);setMap(false);setPlace(false);}
    else {setMap(true);setError('GPS olinmadi. Xaritadan nuqta tanlang.');}
    setLocating(false);
  };
  const submit=async()=>{
    if(disabled || !point)return;
    setBusy(true);
    try {
      await confirmMatch(order.id,offer.id,{...point,shareContact,shareLocation,address,landmark,
        ...(!existing && !offer.scheduledAt && {scheduledAt:utcTime(time)})},existing);
      close();
      await reload();
    } catch(e) {setError(e instanceof ApiError?e.message:'Saqlab bo‘lmadi. Qayta urining.');}
    finally {setBusy(false);}
  };
  return <Modal open onClose={()=>{if(!busy)close();}} title={existing?'Aloqa va manzilni ulashish':'Ustani tanlashni tasdiqlang'}
    description="Telefon, aniq nuqta, yozma manzil va mo‘ljal ish davomida faqat tanlangan ustaga ko‘rinadi."
    footer={<><Button variant="secondary" disabled={busy} onClick={close}>Bekor qilish</Button>
      <Button variant="accent" loading={busy} disabled={disabled} onClick={()=>void submit()}>{existing?'Ulashish':'Ha, tanlayman'}</Button></>}>
    <fieldset disabled={busy} className="min-w-0 space-y-3 text-sm">
      <div className="space-y-1 rounded-xl bg-slate-50 p-3">
        <strong>{offer.master?.user.fullName} · ⭐ {Number(offer.master?.ratingAvg??0).toFixed(1)}</strong>
        <p>{formatPriceUZS(offer.proposedPrice)}</p>
        {date && <p>Kelish · {formatDateTime(date)} (Toshkent)</p>}
        {!existing && !offer.scheduledAt && <Input label="Avvalgi taklif uchun kelishilgan vaqt" type="datetime-local" value={time} onChange={e=>setTime(e.target.value)} />}
        {expired && date && <p role="alert">Taklif vaqti o‘tgan.</p>}
      </div>
      <Button fullWidth variant="secondary" loading={locating} onClick={()=>void locate()}>📍 Hozirgi joylashuvimni aniqlash</Button>
      <Button fullWidth variant="secondary" disabled={locating} onClick={()=>setMap(!map)}>🗺 Xaritadan manzilni tanlash</Button>
      {map && <PointMap point={point} select={p=>{setPoint(p);setPlace(false);setError('');}}/>}
      <p role="status">{point?'Xizmat joyi · '+point.locationLat.toFixed(6)+', '+point.locationLng.toFixed(6):'Xizmat joyini aniq belgilang.'}</p>
      <Input label="Manzil, ko‘cha va uy raqami" maxLength={240} value={address} onChange={e=>setAddress(e.target.value)} />
      <Input label="Mo‘ljal va qo‘shimcha izoh" maxLength={240} value={landmark} onChange={e=>setLandmark(e.target.value)} />
      <label className="flex min-h-11 items-start gap-2"><input className="h-5 w-5 shrink-0" type="checkbox" name="shareContact" checked={shareContact} onChange={e=>setPhone(e.target.checked)}/>
        Telefon raqamimni tanlangan ustaga ko‘rsatishga roziman.</label>
      <label className="flex min-h-11 items-start gap-2"><input className="h-5 w-5 shrink-0" type="checkbox" name="shareLocation" checked={shareLocation} onChange={e=>setPlace(e.target.checked)}/>
        Aniq xizmat lokatsiyamni tanlangan ustaga ko‘rsatishga roziman.</label>
      {error && <p role="alert" className="text-rose-700">{error}</p>}
    </fieldset>
  </Modal>;
}

export function ChangeTime({order,reload}:Pick<Props,'order'|'reload'>) {
  const [open,setOpen]=useState(false), [value,setValue]=useState(''), [busy,setBusy]=useState(false), [error,setError]=useState('');
  async function save(){
    if(busy)return;
    setBusy(true);
    try {await reschedule(order.id,utcTime(value));setOpen(false);await reload();}
    catch(e){setError(e instanceof ApiError?e.message:'Vaqt saqlanmadi.');}
    finally{setBusy(false);}
  }
  return <><Button variant="secondary" onClick={()=>setOpen(true)}>Kelish vaqtini o‘zgartirish</Button>
    {open && <Modal open title="Yangi kelish vaqti" description="Usta bilan kelishgan vaqtingizni kiriting. Ikkala tomonga xabar yuboriladi."
      onClose={()=>{if(!busy)setOpen(false);}} footer={<Button loading={busy} disabled={!(Date.parse(utcTime(value))>Date.now())} onClick={()=>void save()}>Tasdiqlash</Button>}>
      <Input type="datetime-local" label="Sana va soat · Toshkent" value={value} onChange={e=>setValue(e.target.value)}/>
      {error && <p role="alert">{error}</p>}
    </Modal>}
  </>;
}
