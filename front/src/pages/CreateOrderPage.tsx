import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  ImagePlus,
  MapPin,
  Plus,
  Trash2,
  Zap,
} from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Card, Input, Select, Textarea } from '@/components/ui';
import { useToast } from '@/context/ToastContext';
import { ApiError } from '@/services/api';
import { getCategories } from '@/services/categories.service';
import { createOrder } from '@/services/orders.service';
import { cn } from '@/utils/cn';
import type { Category, PreferredTime } from '@/types';

const preferredTimeOptions: Array<{
  value: PreferredTime;
  title: string;
  subtitle: string;
  ttlHint: string;
}> = [
  { value: 'NOW', title: 'Hozir', subtitle: 'Shoshilinch', ttlHint: '4 soat amal qiladi' },
  { value: 'TODAY', title: 'Bugun', subtitle: 'Kun davomida', ttlHint: '12 soat amal qiladi' },
  { value: 'TOMORROW', title: 'Ertaga', subtitle: 'Rejalashtirilgan', ttlHint: '24 soat amal qiladi' },
];

export function CreateOrderPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState(searchParams.get('categoryId') ?? '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [district, setDistrict] = useState('');
  const [preferredTime, setPreferredTime] = useState<PreferredTime>('TODAY');
  const [expiresInHours, setExpiresInHours] = useState('');
  const [imageUrlDraft, setImageUrlDraft] = useState('');
  const [images, setImages] = useState<string[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    getCategories()
      .then((data) => {
        if (!active) return;
        setCategories(data);
        const paramId = searchParams.get('categoryId');
        if (paramId && data.some((c) => c.id === paramId)) {
          setCategoryId(paramId);
        }
      })
      .catch(() => {
        // user sees empty select fallback
      });
    return () => {
      active = false;
    };
  }, [searchParams]);

  const handleAddImage = () => {
    const trimmed = imageUrlDraft.trim();
    if (!trimmed) return;
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
      setFieldErrors((prev) => ({
        ...prev,
        imageUrl: 'Rasm havolasi http:// yoki https:// bilan boshlanishi kerak',
      }));
      return;
    }
    if (images.length >= 10) {
      toast.info('Ko‘pi bilan 10 ta rasm qo‘shish mumkin.');
      return;
    }
    if (!images.includes(trimmed)) {
      setImages((prev) => [...prev, trimmed]);
    }
    setImageUrlDraft('');
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.imageUrl;
      return next;
    });
  };

  const validate = () => {
    const errors: Record<string, string> = {};
    if (!categoryId) errors.categoryId = 'Kategoriyani tanlang';
    if (title.trim().length < 3) errors.title = 'Sarlavha kamida 3 ta belgi bo‘lsin';
    if (description.trim().length < 10) {
      errors.description = 'Muammo tavsifi kamida 10 ta belgi bo‘lsin';
    }
    if (district.trim().length < 2) errors.district = 'Tumanni kiriting';
    if (expiresInHours) {
      const num = Number(expiresInHours);
      if (Number.isNaN(num) || num < 1 || num > 168) {
        errors.expiresInHours = '1 dan 168 soatgacha qiymat kiriting';
      }
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      const created = await createOrder({
        categoryId,
        title: title.trim(),
        description: description.trim(),
        district: district.trim(),
        preferredTime,
        images,
        ...(expiresInHours ? { expiresInHours: Number(expiresInHours) } : {}),
      });
      toast.success('E’loningiz yaratildi! Ustalar tez orada taklif yuborishadi.');
      navigate(`/orders/${created.id}`, { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.message);
      } else {
        setFormError('E’lon yaratishda kutilmagan xatolik yuz berdi.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <Link to="/orders/my" className="inline-block">
        <Button variant="ghost" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />}>
          Buyurtmalarimga qaytish
        </Button>
      </Link>

      <div className="space-y-1">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          Yangi so‘rov (e’lon) yaratish
        </h1>
        <p className="text-sm text-slate-600">
          Muammoingizni qisqa yozing — ko‘pi bilan 5 ta tasdiqlangan usta taklif yuboradi.
        </p>
      </div>

      {formError && (
        <div
          role="alert"
          className="rounded-control border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
        >
          {formError}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <Card className="space-y-4">
          <h2 className="text-base font-bold text-slate-900">Asosiy ma’lumotlar</h2>

          <Select
            label="Kategoriya"
            placeholder="Kategoriyani tanlang"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            error={fieldErrors.categoryId}
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
          />

          <Input
            label="Qisqa sarlavha"
            placeholder="Masalan: Oshxonadagi rozetka ishlamayapti"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            error={fieldErrors.title}
          />

          <Textarea
            label="Muammo tavsifi"
            placeholder="Nima sodir bo‘lganini va qanday yordam kerakligini batafsil yozing..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            error={fieldErrors.description}
            rows={4}
          />
        </Card>

        <Card className="space-y-4">
          <h2 className="text-base font-bold text-slate-900">Manzil va vaqt</h2>

          <Input
            label="Tuman"
            placeholder="Masalan: Chilonzor"
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            error={fieldErrors.district}
            leftAddon={<MapPin className="h-4 w-4" />}
          />

          <div className="space-y-2">
            <span className="block text-sm font-medium text-slate-800">Qachon usta kerak?</span>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {preferredTimeOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setPreferredTime(opt.value)}
                  className={cn(
                    'flex min-h-[76px] flex-col items-start justify-center rounded-card border-2 p-3 text-left transition-all',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
                    preferredTime === opt.value
                      ? 'border-primary-600 bg-primary-50 text-primary-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300',
                  )}
                >
                  <span className="flex items-center gap-1.5 text-sm font-bold">
                    {opt.value === 'NOW' ? (
                      <Zap className="h-4 w-4 text-amber-500" />
                    ) : (
                      <Clock className="h-4 w-4 text-primary-500" />
                    )}
                    {opt.title}
                  </span>
                  <span className="text-xs text-slate-500">{opt.subtitle}</span>
                  <span className="mt-1 text-[11px] font-medium text-slate-400">
                    {opt.ttlHint}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <Input
            label="E’lon amal qilish muddati (soat, ixtiyoriy)"
            type="number"
            min={1}
            max={168}
            placeholder="Bo‘sh qoldirsangiz avtomatik belgilanadi"
            value={expiresInHours}
            onChange={(e) => setExpiresInHours(e.target.value)}
            error={fieldErrors.expiresInHours}
            helperText="1 dan 168 soatgacha (7 kungacha)"
          />
        </Card>

        <Card className="space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Rasmlar (ixtiyoriy)</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Muammoni ko‘rsatuvchi rasm havolalarini qo‘shishingiz mumkin (http/https)
            </p>
          </div>

          <div className="flex gap-2">
            <Input
              placeholder="https://example.com/photo.jpg"
              value={imageUrlDraft}
              onChange={(e) => setImageUrlDraft(e.target.value)}
              error={fieldErrors.imageUrl}
              leftAddon={<ImagePlus className="h-4 w-4" />}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddImage();
                }
              }}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={handleAddImage}
              leftIcon={<Plus className="h-4 w-4" />}
              className="shrink-0"
            >
              Qo‘shish
            </Button>
          </div>

          {images.length > 0 && (
            <div className="space-y-2">
              {images.map((url, idx) => (
                <div
                  key={`${url}-${idx}`}
                  className="flex items-center justify-between gap-3 rounded-control border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                >
                  <span className="truncate text-slate-700">{url}</span>
                  <button
                    type="button"
                    aria-label="Rasmni o‘chirish"
                    onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Button type="submit" variant="accent" size="lg" fullWidth loading={submitting}>
          E’lonni joylashtirish
        </Button>
      </form>
    </div>
  );
}
