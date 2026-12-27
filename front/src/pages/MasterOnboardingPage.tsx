import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  RefreshCw,
  Save,
  Sparkles,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  AvatarFilePicker,
  createSelectedImageFile,
  PortfolioFilePicker,
  type SelectedImageFile,
} from '@/components/masters/ImageFilePicker';
import { Button, Card, EmptyState, Input, Skeleton, Textarea } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError } from '@/services/api';
import { getCategories } from '@/services/categories.service';
import { updateMyMasterProfile } from '@/services/masters.service';
import { uploadImagesFormData, validateImageFile } from '@/services/upload.service';
import { cn } from '@/utils/cn';
import type { Category } from '@/types';

const MAX_PORTFOLIO_FILES = 10;

export function MasterOnboardingPage() {
  const { user, refreshMe } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);

  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [experienceYears, setExperienceYears] = useState('');
  const [bio, setBio] = useState('');
  const [avatar, setAvatar] = useState<SelectedImageFile | null>(null);
  const [portfolioFiles, setPortfolioFiles] = useState<SelectedImageFile[]>([]);

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    categories?: string;
    experienceYears?: string;
  }>({});

  const portfolioRef = useRef<SelectedImageFile[]>([]);
  portfolioRef.current = portfolioFiles;

  useEffect(() => {
    return () => {
      for (const item of portfolioRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const loadCategories = async () => {
    setLoadingCategories(true);
    setCategoriesError(null);
    try {
      const data = await getCategories();
      setCategories(data);
    } catch {
      setCategoriesError('Kategoriyalarni yuklab bo‘lmadi. Qayta urinib ko‘ring.');
    } finally {
      setLoadingCategories(false);
    }
  };

  useEffect(() => {
    void loadCategories();
  }, []);

  const toggleCategory = (categoryId: string) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(categoryId)
        ? prev.filter((id) => id !== categoryId)
        : [...prev, categoryId],
    );
    setFieldErrors((prev) => ({ ...prev, categories: undefined }));
  };

  const handleSelectAvatar = (file: File) => {
    const error = validateImageFile(file);
    if (error) {
      toast.error(error);
      return;
    }
    setAvatar(createSelectedImageFile(file));
  };

  const handleAddPortfolioFiles = (files: File[]) => {
    const remaining = MAX_PORTFOLIO_FILES - portfolioFiles.length;
    if (remaining <= 0) {
      toast.info(`Ko‘pi bilan ${MAX_PORTFOLIO_FILES} ta rasm tanlash mumkin.`);
      return;
    }

    const accepted: SelectedImageFile[] = [];
    for (const file of files.slice(0, remaining)) {
      const error = validateImageFile(file);
      if (error) {
        toast.error(error);
      } else {
        accepted.push(createSelectedImageFile(file));
      }
    }

    if (accepted.length > 0) {
      setPortfolioFiles((prev) => [...prev, ...accepted]);
    }
  };

  const handleRemovePortfolioFile = (id: string) => {
    setPortfolioFiles((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const validate = () => {
    const errors: { categories?: string; experienceYears?: string } = {};
    if (selectedCategoryIds.length === 0) {
      errors.categories = 'Kamida 1 ta xizmat kategoriyasini tanlang.';
    }
    const exp = Number(experienceYears);
    if (!experienceYears || Number.isNaN(exp) || exp <= 0 || exp > 70) {
      errors.experienceYears = 'Tajriba yilini 1 dan 70 gacha kiriting.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (!validate()) return;

    setSaving(true);
    try {
      let uploadedAvatarUrl: string | undefined;
      let uploadedPortfolioUrls: string[] = [];

      if (avatar) {
        const urls = await uploadImagesFormData([avatar.file], 'avatars');
        uploadedAvatarUrl = urls[0];
      }

      if (portfolioFiles.length > 0) {
        uploadedPortfolioUrls = await uploadImagesFormData(
          portfolioFiles.map((item) => item.file),
          'portfolio',
        );
      }

      await updateMyMasterProfile({
        ...(uploadedAvatarUrl ? { avatarUrl: uploadedAvatarUrl } : {}),
        categoryIds: selectedCategoryIds,
        experienceYears: Math.floor(Number(experienceYears)),
        bio: bio.trim() || null,
        ...(uploadedPortfolioUrls.length > 0 ? { portfolioImages: uploadedPortfolioUrls } : {}),
      });

      await refreshMe();

      toast.success('Profilingiz saqlandi! Kabinetingizga xush kelibsiz.');
      navigate('/master/dashboard', { replace: true });
    } catch (error) {
      setFormError(
        error instanceof ApiError
          ? error.message
          : 'Profilni saqlashda kutilmagan xatolik yuz berdi.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = () => {
    toast.info('Profilingizni istalgan vaqt "Profilim" bo‘limida to‘ldirishingiz mumkin.');
    navigate('/master/dashboard', { replace: true });
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 sm:py-12 space-y-6">
      {/* Header */}
      <div className="space-y-2 text-center sm:text-left">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-accent-50 px-3 py-1 text-xs font-bold text-accent-700 border border-accent-100">
          <Sparkles className="h-3.5 w-3.5" />
          <span>1 daqiqalik sozlash</span>
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          Xush kelibsiz{user?.fullName ? `, ${user.fullName}` : ''}!
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Usta profilingizni to‘ldiring — mijozlar sizga tezroq ishonch bildiradi va
          buyurtmalar lentasida kerakli e’lonlar ko‘rinadi.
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
        {/* Categories */}
        <Card className="space-y-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Mutaxassislik (Xizmat kategoriyalari) <span className="text-rose-500">*</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Kamida 1 ta yo‘nalishni tanlang
            </p>
          </div>

          {loadingCategories ? (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-control" />
              ))}
            </div>
          ) : categoriesError ? (
            <EmptyState
              title="Xatolik"
              description={categoriesError}
              className="py-6"
              action={
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  leftIcon={<RefreshCw className="h-4 w-4" />}
                  onClick={() => void loadCategories()}
                >
                  Qayta urinish
                </Button>
              }
            />
          ) : (
            <div className="flex flex-wrap gap-2">
              {categories.map((category) => {
                const selected = selectedCategoryIds.includes(category.id);
                return (
                  <button
                    key={category.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleCategory(category.id)}
                    className={cn(
                      'inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition-all',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
                      selected
                        ? 'border-primary-600 bg-primary-600 text-white shadow-sm'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50',
                    )}
                  >
                    {selected && <Check className="h-4 w-4 shrink-0" />}
                    <span>{category.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          {fieldErrors.categories && (
            <p className="text-xs font-medium text-rose-600">{fieldErrors.categories}</p>
          )}
        </Card>

        {/* Experience & Bio */}
        <Card className="space-y-4">
          <Input
            label="Tajriba (yil) *"
            type="number"
            min={1}
            max={70}
            inputMode="numeric"
            placeholder="Masalan: 3"
            value={experienceYears}
            onChange={(e) => {
              setExperienceYears(e.target.value);
              setFieldErrors((prev) => ({ ...prev, experienceYears: undefined }));
            }}
            error={fieldErrors.experienceYears}
          />

          <Textarea
            label="O‘zingiz haqingizda (Bio)"
            placeholder="Qanday ishlarni sifatli bajarasiz, asbob-uskunalaringiz va afzalliklaringiz haqida qisqa yozing..."
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={4}
          />
        </Card>

        {/* Avatar */}
        <Card className="space-y-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Profil rasmi (Avatar)</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Ixtiyoriy. Telefondan yoki kompyuterdan rasm tanlang.
            </p>
          </div>
          <AvatarFilePicker
            value={avatar}
            onSelect={handleSelectAvatar}
            onRemove={() => setAvatar(null)}
          />
        </Card>

        {/* Portfolio */}
        <Card className="space-y-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Portfolio rasmlari</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Ixtiyoriy. Oldingi ishlaringizdan namunalar qo‘shishingiz mumkin.
            </p>
          </div>

          <PortfolioFilePicker
            items={portfolioFiles}
            onAddFiles={handleAddPortfolioFiles}
            onRemove={handleRemovePortfolioFile}
            maxFiles={MAX_PORTFOLIO_FILES}
          />
        </Card>

        {/* Actions */}
        <div className="flex flex-col gap-2.5 pt-2 sm:flex-row-reverse">
          <Button
            type="submit"
            variant="accent"
            size="lg"
            fullWidth
            loading={saving}
            leftIcon={<Save className="h-4 w-4" />}
          >
            Saqlash va davom etish
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            fullWidth
            disabled={saving}
            onClick={handleSkip}
          >
            Keyinroq to‘ldirish
          </Button>
        </div>
      </form>
    </div>
  );
}
