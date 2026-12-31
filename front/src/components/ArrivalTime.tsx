import type {OrderItem,PreferredTime} from '@/types';
import {Input} from '@/components/ui';
import {formatDateTime} from '@/utils/format';

export const localDate=(preference:PreferredTime,anchor=Date.now())=>
  new Date(anchor+(preference==='TOMORROW'?29:5)*3600000).toISOString().slice(0,10);
export function utcTime(local:string) {
  const time=Date.parse(local+'+05:00');
  return Number.isFinite(time)?new Date(time).toISOString():'';
}

export function arrival(order:OrderItem,value:string) {
  if (order.preferredTime==='NOW') {
    const minutes=Number(value);
    return Number.isInteger(minutes) && minutes>0 && minutes<=1440 ? {arrivalMinutes:minutes} : null;
  }
  const scheduledAt=value ? utcTime(localDate(order.preferredTime,Date.parse(order.createdAt))+'T'+value) : order.requestedAt;
  return scheduledAt && Date.parse(scheduledAt)>Date.now()?{scheduledAt}:null;
}
export function ArrivalTime({order,value,change}:{order:OrderItem;value:string;change:(value:string)=>void}) {
  if (order.preferredTime==='NOW') return <Input label="Kelish vaqti (daqiqa)" type="number" min={1} max={1440}
    placeholder="15, 30, 45, 60 yoki 90" value={value} required onChange={e=>change(e.target.value)} />;
  const requested=order.requestedAt;
  return <div>
    <Input label="Kelish soati · Toshkent" type="time" required
      value={value || (requested?new Date(Date.parse(requested)+5*3600000).toISOString().slice(11,16):'')}
      onChange={e=>change(e.target.value)} />
    <p className="mt-1 text-xs text-slate-600">{requested?'Mijoz istagi · '+formatDateTime(requested)+'. ':' '}Shu kun uchun boshqa vaqtni taklif qilishingiz mumkin.</p>
  </div>;
}
