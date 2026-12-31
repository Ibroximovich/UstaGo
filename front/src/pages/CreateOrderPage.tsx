import { localDate, utcTime } from '@/components/ArrivalTime';
import { AreaPicker } from '@/components/AreaPicker';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, MapPin, Wrench, Zap } from 'lucide-react';
import { createSelectedImageFile, PortfolioFilePicker, type SelectedImageFile } from '@/components/masters/ImageFilePicker';
import { checkOrderPhoto } from '@/services/upload.service';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Card, Input, Textarea } from '@/components/ui';
import { useToast } from '@/context/ToastContext';
import { ApiError } from '@/services/api';
import { getMasterById } from '@/services/masters.service';
import { getCategories } from '@/services/categories.service';
import { requestLocation, type LocationFix } from '@/services/location';
import { createOrder } from '@/services/orders.service';
import { cn } from '@/utils/cn';
import type { Category, PreferredTime } from '@/types';

const preferredTimeOptions = [
  { value: 'NOW', title: 'Hozir', dot: 'bg-rose-500' },
  { value: 'TODAY', title: 'Bugun', dot: 'bg-amber-400' },
  { value: 'TOMORROW', title: 'Ertaga', dot: 'bg-blue-500' },
] as const;

const choice = (selected: boolean) => cn(
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-2 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-primary-500',
  selected ? 'border-primary-600 bg-primary-50 text-primary-800 ring-1 ring-inset ring-primary-600'
    : 'border-slate-200 bg-white text-slate-700 hover:border-primary-300',
);

export function CreateOrderPage() {
  const [searchParams] = useSearchParams();
  const targetId = searchParams.get('targetMasterId');
  const direct = targetId !== null;
  const [name, setName] = useState('');
  const [unavailable, setUnavailable] = useState('');
  const navigate = useNavigate();
  const toast = useToast();

  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState(searchParams.get('categoryId') ?? '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [regionCode, setRegionCode] = useState('');
  const [allowedCodes, setAllowedCodes] = useState<string[]>();
  const [districtCode, setDistrictCode] = useState('');
  const [address, setAddress] = useState('');
  const [location, setLocation] = useState<LocationFix | null>();
  const [locating, setLocating] = useState(false);
  const [preferredTime, setPreferredTime] = useState<PreferredTime>('NOW');
  const [clock,setClock]=useState('');
  const requestedAt=clock && preferredTime!=='NOW' ? utcTime(localDate(preferredTime)+'T'+clock) : '';
  const [images, setImages] = useState<SelectedImageFile[]>([]);
  const [checking, setChecking] = useState(false);
  const [imageError, setImageError] = useState('');
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [requestId] = useState(() => {
    if (crypto.randomUUID) return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    return Array.from(bytes, (b, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + b.toString(16).padStart(2, '0')).join('');
  });
  const busy = useRef(false);
  const previews = useRef(new Set<string>());
  const category = categories.find(item => item.id === categoryId);
  const problem = category?.problems?.find(item => item.title === title);
  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, []);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    setLoading(true);
    setUnavailable('');
    setName('');
    setFormError(null);
    Promise.all([getCategories(), direct ? (/^[a-f0-9-]{36}$/i.test(targetId)
      ? getMasterById(targetId) : Promise.reject(new Error())) : null])
      .then(([data, master]) => {
        if (!active) return;
        setAllowedCodes(master?.serviceAreas?.map(d => d.districtCode));
        setRegionCode(master?.regionCode ?? '');
        setDistrictCode('');
        if (master) {
          setName(master.user.fullName);
          if (!master.isAvailable) setUnavailable('Usta hozir band.');
          else if (!master.regionCode || !master.serviceAreas?.length) setUnavailable('Usta xizmat hududini hali aniqlashtirmagan.');
        }
        const choices = data.filter(c => (!master || master.categories.some(item => item.id === c.id)) && c.isActive !== false && c.problems?.length)
          .sort((a, b) => Number(b.slug === 'santexnik') - Number(a.slug === 'santexnik'));
        setCategories(choices);
        const id = searchParams.get('categoryId');
        setCategoryId(choices.find(c => c.id === id)?.id ?? (master ? choices[0]?.id ?? '' : ''));
        setTitle('');
      })
      .catch(() => {
        if (!active) return;
        setCategories([]);
        if (direct) setUnavailable('Usta ma’lumotini yuklab bo‘lmadi.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [searchParams, reload, direct, targetId]);

  const addImages = async (files: File[]) => {
    if (busy.current) return;
    setImageError('');
    if (files.length + images.length > 5) {
      setImageError('Ko‘pi bilan 5 ta rasm tanlang.');
      return;
    }
    busy.current = true;
    setChecking(true);
    try {
      for (const file of files) await checkOrderPhoto(file);
      const items = files.map(createSelectedImageFile);
      items.forEach(item => previews.current.add(item.previewUrl));
      setImages(previous => [...previous, ...items]);
    } catch (error) {
      setImageError(error instanceof Error ? error.message : 'Rasmni qayta tanlang.');
    } finally {
      busy.current = false;
      setChecking(false);
    }
  };

  const removeImage = (id: string) => {
    const item = images.find(image => image.id === id);
    if (!item || busy.current) return;
    URL.revokeObjectURL(item.previewUrl);
    previews.current.delete(item.previewUrl);
    setImages(images.filter(image => image.id !== id));
    setImageError('');
  };

  const locate = async () => {
    if (busy.current) return;
    busy.current = true;
    setLocating(true);
    try {
      setLocation(await requestLocation());
    } finally {
      busy.current = false;
      setLocating(false);
    }
  };

  const validate = () => {
    const errors: Record<string, string> = {};
    if (!category) errors.categoryId = 'Xizmat turini tanlang.';
    else if (!problem) errors.title = 'Muammoni tanlang.';
    if (problem?.requiresDescription && !description.trim()) errors.description = 'Muammoni qisqacha yozing.';
    if (!regionCode || !districtCode) errors.district = 'Viloyat va tuman yoki shaharni tanlang.';
    if (preferredTime!=='NOW' && (!requestedAt || Date.parse(requestedAt)<=Date.now())) errors.clock='Kelajakdagi soatni tanlang.';
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (busy.current || loading || unavailable || (direct && !name) || !validate()) return;
    busy.current = true;

    setSubmitting(true);
    try {
      const created = await createOrder({
        requestId,
        ...(direct && { type: 'DIRECT' as const, targetMasterId: targetId }),
        categoryId,
        title,
        description: description.trim(),
        regionCode, districtCode,
        ...(address.trim() && { address: address.trim() }),
        ...location,
        preferredTime, ...(requestedAt && {requestedAt}),
      }, images.map(image => image.file));
      toast.success(direct ? 'Shaxsiy so‘rov yuborildi.' : '✅ E’loningiz muvaffaqiyatli joylashtirildi! Ustalardan takliflarni kuting.');
      navigate(`/orders/${created.id}`, { replace: true });
    } catch (error) {
      busy.current = false;
      setSubmitting(false);
      if (direct && error instanceof ApiError && ['MASTER_BUSY','MASTER_UNAVAILABLE','MASTER_CATEGORY_MISMATCH',
        'OUTSIDE_SERVICE_AREA','SELF_ORDER'].includes(error.code)) {
        if (error.code === 'OUTSIDE_SERVICE_AREA') setFormError(error.message);
        else setUnavailable(error.message);
        return;
      }
      setFormError(error instanceof ApiError && ['INVALID_PROBLEM', 'INVALID_CATEGORY', 'INVALID_IMAGE',
        'DESCRIPTION_REQUIRED', 'TOO_MANY_FILES', 'FILE_TOO_LARGE', 'NETWORK_ERROR'].includes(error.code)
        ? error.message : 'E’lonni joylashtirib bo‘lmadi. Qayta urinib ko‘ring.');
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-4 pb-10 pt-4 sm:px-6 sm:pt-6">
      <div className="flex items-center gap-3">
        <Link to="/orders/my" aria-label="Buyurtmalarimga qaytish"
          className="grid h-11 w-11 place-items-center rounded-full border border-slate-200 bg-white text-slate-700">
          <ArrowLeft size={20} />
        </Link>
        <h1 className="text-2xl font-extrabold tracking-tight">{direct ? (name ? name + 'ga shaxsiy so‘rov' : 'Shaxsiy so‘rov') : 'Yangi e’lon'}</h1>
      </div>
      {direct && <p className="rounded-xl bg-primary-50 p-3 text-sm font-medium text-primary-800">
        Bu so‘rov faqat tanlangan ustaga yuboriladi.
      </p>}
      {direct && (unavailable || formError) && <Card padding="sm" className="space-y-2 text-sm">
        {unavailable && <p role="alert" className="font-bold text-amber-800">{unavailable}</p>}
        <Link className="block py-2 font-semibold text-primary-700" to="/masters">Boshqa ustalarni ko‘rish</Link>
        <Link className="block py-2 font-semibold text-primary-700"
          to={categoryId ? '/orders/new?categoryId=' + categoryId : '/orders/new'}>Umumiy so‘rov qoldirish</Link>
        {unavailable && <Button variant="secondary" onClick={() => setReload(reload+1)}>Qayta urinish</Button>}
      </Card>}
      <form hidden={!!unavailable} onSubmit={handleSubmit} noValidate className="space-y-4">
        <fieldset className="min-w-0 space-y-4" disabled={submitting || checking}>
          <Card padding="sm" className="space-y-4 sm:p-6">
            <div className="space-y-3">
              <h2 className="font-bold">Qaysi xizmat kerak?</h2>
              {loading ? <p role="status">Xizmatlar yuklanmoqda…</p> : !categories.length ? (
                <div className="space-y-2 text-sm">
                  <p>Hozircha xizmatlar mavjud emas.</p>
                  <Button variant="secondary" onClick={() => setReload(reload + 1)}>Qayta urinish</Button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  {categories.map(item => {
                    const selected = item.id === categoryId;
                    const Icon = item.slug === 'elektrik' ? Zap : Wrench;
                    return (
                      <button key={item.id} type="button" aria-pressed={selected}
                        className={cn(choice(selected), 'relative min-h-20 flex-col py-3 sm:flex-row sm:text-base')}
                        onClick={() => {
                          if (!selected) { setCategoryId(item.id); setTitle(''); setFieldErrors({}); }
                        }}>
                        <Icon size={24} className={item.slug === 'elektrik' ? 'text-amber-500' : 'text-primary-600'} />
                        {item.name}
                        {selected && <Check className="absolute right-2 top-2 rounded-full bg-primary-600 p-0.5 text-white" size={18} />}
                      </button>
                    );
                  })}
                </div>
              )}
              {fieldErrors.categoryId && <p className="text-sm text-rose-600">{fieldErrors.categoryId}</p>}
            </div>

            {category && <div className="space-y-3 border-t border-slate-100 pt-4">
              <h2 className="font-bold">Muammoni tanlang</h2>
              <div className="flex flex-wrap gap-2">
                {category.problems?.map(item => (
                  <button key={item.title} type="button" aria-pressed={item.title === title}
                    className={cn(choice(item.title === title), 'max-w-full rounded-full px-3 py-2')}
                    onClick={() => {
                      setTitle(item.title);
                      setFieldErrors(prev => ({ ...prev, title: '', description: '' }));
                    }}>
                    {item.title === title && <Check size={16} className="shrink-0" />}{item.title}
                  </button>
                ))}
              </div>
              {fieldErrors.title && <p className="text-sm text-rose-600">{fieldErrors.title}</p>}
            </div>}

            <Textarea
              label={problem?.requiresDescription ? 'Tavsif (majburiy)' : 'Tavsif (ixtiyoriy)'}
              placeholder="Muammo haqida qo‘shimcha ma’lumot yozing..."
              maxLength={1000} rows={3} required={problem?.requiresDescription}
              value={description} onChange={e => {
                setDescription(e.target.value);
                if (fieldErrors.description) setFieldErrors({ ...fieldErrors, description: '' });
              }}
              error={fieldErrors.description || undefined} helperText={description.length + '/1000'}
            />

            <div className="flex items-center justify-between">
              <h2 className="font-bold">Rasmlar <span className="text-sm font-normal text-slate-500">(ixtiyoriy)</span></h2>
              <span className="text-sm font-semibold text-primary-700" aria-live="polite">{images.length}/5</span>
            </div>
            <PortfolioFilePicker order items={images} maxFiles={5} onAddFiles={addImages} onRemove={removeImage} />
            <p className="text-xs text-slate-500" role="status">
              {checking ? 'Rasmlar tekshirilmoqda…' : 'JPG, PNG yoki WebP · Har biri 5 MB gacha'}
            </p>
            {imageError && <p role="alert" className="break-words text-sm text-rose-600">{imageError}</p>}
          </Card>

          <Card padding="sm" className="space-y-4 sm:p-6">
            <h2 className="font-bold">Qachon usta kerak?</h2>
            <div className="grid grid-cols-3 gap-2">
              {preferredTimeOptions.map(opt => (
                <button key={opt.value} type="button" aria-pressed={preferredTime === opt.value}
                  onClick={() => setPreferredTime(opt.value)} className={cn(choice(preferredTime === opt.value), 'min-h-12')}>
                  <span className={cn('h-2.5 w-2.5 rounded-full', opt.dot)} />{opt.title}
                </button>
              ))}
            </div>
            {preferredTime!=='NOW' && <label className="block text-sm font-semibold">Kelish soati · Toshkent vaqti
              <input type="time" required className="mt-2 block min-h-12 w-full rounded-xl border px-3"
                value={clock} onChange={e=>setClock(e.target.value)} />
              <span role="alert" className="text-rose-700">{fieldErrors.clock}</span>
            </label>}
            <div className="space-y-2">
              <Button fullWidth variant="secondary" loading={locating} leftIcon={<MapPin size={18} />}
                onClick={() => void locate()}>
                {locating ? 'Lokatsiya aniqlanmoqda…' : 'Lokatsiyamni yuborish'}
              </Button>
              <p role="status" className={cn('text-sm', location ? 'font-semibold text-emerald-700' : 'text-slate-600')}>
                {location ? 'Lokatsiya aniqlandi' : location === null
                  ? 'Lokatsiya olinmadi. Tuman orqali davom eting.'
                  : 'Ixtiyoriy. Aniq manzilni faqat tanlagan ustangiz ko‘radi.'}
              </p>
            </div>
            <AreaPicker allowedCodes={allowedCodes} regionCode={regionCode} codes={districtCode ? [districtCode] : []}
              onChange={(region, codes) => {
                setRegionCode(region);
                setDistrictCode(codes[0] ?? '');
                if (fieldErrors.district) setFieldErrors({ ...fieldErrors, district: '' });
              }} />
            {fieldErrors.district && <p role="alert" className="text-sm text-rose-700">{fieldErrors.district}</p>}
            <Input label="Aniq manzil (ixtiyoriy)" maxLength={240} placeholder="Ko‘cha, uy, mo‘ljal"
              value={address} onChange={e => setAddress(e.target.value)} />
          </Card>
        </fieldset>
        {formError && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{formError}</p>}
        {Object.values(fieldErrors).some(Boolean) && <p role="alert" className="text-sm text-rose-600">
          {Object.values(fieldErrors).find(Boolean)}
        </p>}
        <Button type="submit" variant="accent" size="lg" fullWidth loading={submitting}
          disabled={checking || locating || loading || !categories.length}>
          {submitting ? (images.length ? 'Rasmlar yuklanmoqda…' : 'Joylashtirilmoqda…')
            : formError ? 'Qayta urinish' : direct ? 'Shaxsiy so‘rov yuborish' : 'E’lonni joylashtirish'}
        </Button>
        <p className="text-center text-sm text-slate-500">{direct ? 'Narxni tanlangan usta taklif qiladi.' : 'Narxni ustalar taklif qiladi.'}</p>
      </form>
    </div>
  );
}
