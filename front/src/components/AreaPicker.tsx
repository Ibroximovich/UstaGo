import { useEffect, useState } from 'react';
import { Input, Select } from '@/components/ui';
import { api } from '@/services/api';

type Area = { code: string; name: string };
type Region = Area & { districts: Area[] };
let catalog: Promise<Region[]> | undefined;

function loadCatalog() {
  return catalog ??= api.get<{ regions: Region[] }>('/regions', { skipAuth: true })
    .then(response => response.data.regions)
    .catch(error => { catalog = undefined; throw error; });
}

const normalize = (text: string) => text.toLowerCase().replace(/['‘’ʻʼ`\s]/g, '');
const option = ({ code, name }: Area) => ({ value: code, label: name });

interface Props {
  regionCode: string;
  codes: string[];
  allowedCodes?: string[];
  multiple?: boolean;
  filter?: boolean;
  onChange: (region: string, districts: string[]) => void;
}

export function AreaPicker({ regionCode, codes, allowedCodes, multiple, filter, onChange }: Props) {
  const [regions, setRegions] = useState<Region[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  useEffect(() => {
    let active = true;
    setFailed(false);
    loadCatalog().then(rows => { if (active) setRegions(rows); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt]);

  if (failed) return <p role="alert" className="text-sm text-rose-700">
    Hududlar yuklanmadi. <button type="button" className="underline" onClick={() => setAttempt(attempt + 1)}>Qayta urinish</button>
  </p>;
  if (!regions) return <p role="status" className="text-sm text-slate-500">Hududlar yuklanmoqda…</p>;
  if (!regions.length) return <p role="status">Hududlar hozircha mavjud emas.</p>;
  const available = allowedCodes ? regions.filter(r => r.districts.some(d => allowedCodes.includes(d.code))) : regions;
  const districts = available.find(r => r.code === regionCode)?.districts
    .filter(d => !allowedCodes || allowedCodes.includes(d.code)) ?? [];
  const results = districts.filter(d => normalize(d.name).includes(normalize(query)));
  const remove = (code: string) => onChange(regionCode, codes.filter(c => c !== code));
  return (
    <div className="min-w-0 space-y-3">
      <Select label="Viloyat" name="regionCode" value={regionCode}
        options={[{ value: '', label: filter ? 'Barcha viloyatlar' : 'Viloyatni tanlang' }, ...available.map(option)]}
        onChange={e => { setQuery(''); onChange(e.target.value, []); }} />
      {regionCode && (filter ?
        <Select label="Tuman yoki shahar" name="districtCode" value={codes[0] || ''}
          options={[{ value: '', label: 'Barcha hududlar' }, ...districts.map(option)]}
          onChange={e => onChange(regionCode, e.target.value ? [e.target.value] : [])} /> :
        <>
          <Input label={multiple ? 'Xizmat tumanlari va shaharlari' : 'Tuman yoki shahar'}
            placeholder="Tuman yoki shaharni qidiring" value={query} onChange={e => setQuery(e.target.value)} />
          {codes.length > 0 && <div className="flex flex-wrap gap-2">
            {districts.filter(d => codes.includes(d.code)).map(d =>
              <button type="button" key={d.code} onClick={() => remove(d.code)}
                aria-label={d.name + ' tanlovini olib tashlash'}
                className="rounded-full bg-primary-50 px-3 py-2 text-sm font-medium text-primary-700">{d.name} ×</button>)}
          </div>}
          <div className="max-h-52 divide-y divide-slate-100 overflow-y-auto rounded-control border border-slate-200">
            {results.map(d => <label key={d.code} className="flex min-h-11 cursor-pointer items-center gap-3 px-3 text-sm">
              <input type={multiple ? 'checkbox' : 'radio'} name="districtCode" value={d.code}
                className="h-5 w-5 shrink-0 accent-primary-600" checked={codes.includes(d.code)}
                onChange={e => {
                  if (e.target.checked) onChange(regionCode, multiple ? [...codes, d.code] : [d.code]);
                  else remove(d.code);
                }} />
              {d.name}
            </label>)}
            {!results.length && <p className="p-3 text-sm text-slate-500">Hudud topilmadi.</p>}
          </div>
        </>)}
    </div>
  );
}
