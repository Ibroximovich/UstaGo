import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ImagePlus,
  MapPin,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Skeleton,
  Textarea,
  VerificationStatusBadge,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError } from '@/services/api';
import { getCategories } from '@/services/categories.service';
import {
  getMyMasterProfile,
  updateMyMasterProfile,
} from '@/services/masters.service';
import { cn } from '@/utils/cn';
import type { Category, OwnMasterProfile } from '@/types';

export function MasterProfileEditPage() {
  const { refreshMe } = useAuth();
  const toast = useToast();

  const [profile, setProfile] = useState<OwnMasterProfile | null>(null);
  const [allCategories, setAllCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [bio, setBio] = useState('');
  const [experienceYears, setExperienceYears] = useState('0');
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [districts, setDistricts] = useState<string[]>([]);
  const [districtDraft, setDistrictDraft] = useState('');
  const [portfolioImages, setPortfolioImages] = useState<string[]>([]);
  const [imageDraft, setImageDraft] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, cats] = await Promise.all([getMyMasterProfile(), getCategories()]);
      setProfile(p);
      setAllCategories(cats);
      setBio(p.bio ?? '');
      setExperienceYears(String(p.experienceYears));
      setSelectedCategoryIds(p.categories.map((c) => c.id));
      setDistricts(p.districts);
      setPortfolioImages(p.portfolioImages);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Profilni yuklab bo‘lmadi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const toggleCategory = (catId: string) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId],
    );
  };

  const addDistrict = () => {
    const trimmed = districtDraft.trim();
    if (trimmed.length < 2) return;
    if (!districts.includes(trimmed)) {
      setDistricts((prev) => [...prev, trimmed]);
    }
    setDistrictDraft('');
  };

  const addPortfolioImage = () => {
    const trimmed = imageDraft.trim();
    if (!trimmed) return;
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
      toast.error('Rasm havolasi http:// yoki https:// bilan boshlanishi kerak.');
      return;
    }
    if (!portfolioImages.includes(trimmed)) {
      setPortfolioImages((prev) => [...prev, trimmed]);
    }
    setImageDraft('');
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    const exp = Number(experienceYears);
    if (Number.isNaN(exp) || exp < 0 || exp > 70) {
      toast.error('Tajriba yili 0 dan 70 gacha bo‘lishi kerak.');
      return;
    }

    setSaving(true);
    try {
      const updated = await updateMyMasterProfile({
        bio: bio.trim() || null,
        experienceYears: Math.floor(exp),
        districts,
        portfolioImages,
        categoryIds: selectedCategoryIds,
      });
      setProfile(updated);
      await refreshMe();
      toast.success('Profilingiz muvaffaqiyatli saqlandi!');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Saqlashda xatolik yuz berdi.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 lg:px-8 space-y-5">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-72 w-full rounded-card" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="mx-auto w-full max-w-xl px-4 py-16">
        <EmptyState
          title="Profilni yuklab bo‘lmadi"
          description={error ?? 'Usta profili topilmadi.'}
          action={
            <Button variant="primary" onClick={() => void loadData()}>
              Qayta urinish
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <Link to="/master/dashboard" className="inline-block">
        <Button variant="ghost" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />}>
          Kabinetga qaytish
        </Button>
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Usta profilini tahrirlash
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Ma’lumotlaringiz to‘liq bo‘lsa, mijozlar sizga ko‘proq ishonch bildiradi
          </p>
        </div>
        <VerificationStatusBadge status={profile.verificationStatus} />
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        <Card className="space-y-4">
          <Textarea
            label="O‘zingiz haqingizda (Bio)"
            placeholder="Tajribangiz, qanday ishlarni sifatli bajarishingiz haqida yozing..."
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={4}
          />

          <Input
            label="Tajriba (yil)"
            type="number"
            min={0}
            max={70}
            value={experienceYears}
            onChange={(e) => setExperienceYears(e.target.value)}
          />
        </Card>

        {/* Categories */}
        <Card className="space-y-3">
          <h2 className="text-base font-bold text-slate-900">Xizmat kategoriyalari</h2>
          <p className="text-xs text-slate-500">
            Buyurtmalar lentasida aynan shu kategoriyalardagi e’lonlar ko‘rinadi
          </p>

          <div className="flex flex-wrap gap-2">
            {allCategories.map((category) => {
              const selected = selectedCategoryIds.includes(category.id);
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => toggleCategory(category.id)}
                  className={cn(
                    'min-h-[44px] rounded-full border px-4 text-sm font-semibold transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
                    selected
                      ? 'border-primary-600 bg-primary-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
                  )}
                >
                  {category.name}
                </button>
              );
            })}
          </div>
        </Card>

        {/* Districts */}
        <Card className="space-y-3">
          <h2 className="text-base font-bold text-slate-900">Xizmat ko‘rsatadigan tumanlar</h2>
          <div className="flex gap-2">
            <Input
              placeholder="Masalan: Chilonzor"
              value={districtDraft}
              onChange={(e) => setDistrictDraft(e.target.value)}
              leftAddon={<MapPin className="h-4 w-4" />}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addDistrict();
                }
              }}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={addDistrict}
              leftIcon={<Plus className="h-4 w-4" />}
              className="shrink-0"
            >
              Qo‘shish
            </Button>
          </div>

          {districts.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {districts.map((district) => (
                <Badge key={district} variant="neutral" className="gap-1.5 py-1.5 pl-3 pr-1.5">
                  <span>{district}</span>
                  <button
                    type="button"
                    aria-label={`${district} tumanini o‘chirish`}
                    onClick={() => setDistricts((prev) => prev.filter((d) => d !== district))}
                    className="rounded-full p-0.5 hover:bg-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </Badge>
              ))}
            </div>
          )}
        </Card>

        {/* Portfolio Images */}
        <Card className="space-y-3">
          <h2 className="text-base font-bold text-slate-900">Portfolio rasmlari</h2>
          <div className="flex gap-2">
            <Input
              placeholder="https://example.com/work.jpg"
              value={imageDraft}
              onChange={(e) => setImageDraft(e.target.value)}
              leftAddon={<ImagePlus className="h-4 w-4" />}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addPortfolioImage();
                }
              }}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={addPortfolioImage}
              leftIcon={<Plus className="h-4 w-4" />}
              className="shrink-0"
            >
              Qo‘shish
            </Button>
          </div>

          {portfolioImages.length > 0 && (
            <div className="space-y-2">
              {portfolioImages.map((url, idx) => (
                <div
                  key={`${url}-${idx}`}
                  className="flex items-center justify-between gap-3 rounded-control border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                >
                  <span className="truncate text-slate-700">{url}</span>
                  <button
                    type="button"
                    aria-label="Rasmni o‘chirish"
                    onClick={() => setPortfolioImages((prev) => prev.filter((_, i) => i !== idx))}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Button
          type="submit"
          variant="accent"
          size="lg"
          fullWidth
          loading={saving}
          leftIcon={<Save className="h-4 w-4" />}
        >
          O‘zgarishlarni saqlash
        </Button>
      </form>
    </div>
  );
}
