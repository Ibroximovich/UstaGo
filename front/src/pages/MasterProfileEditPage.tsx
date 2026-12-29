import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  MapPin,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { ApplicationStatus } from '@/components/masters/ApplicationStatus';
import { Link, useNavigate } from 'react-router-dom';
import {
  AvatarFilePicker,
  createSelectedImageFile,
  PortfolioFilePicker,
  ReplaceImage,
  type SelectedImageFile,
} from '@/components/masters/ImageFilePicker';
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
import { resolveMediaUrl } from '@/config/env';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError } from '@/services/api';
import { getCategories } from '@/services/categories.service';
import {
  getMyMasterProfile,
  submitApplication,
  updateMyMasterProfile,
} from '@/services/masters.service';
import { uploadImagesFormData, validateImageFile } from '@/services/upload.service';
import { cn } from '@/utils/cn';
import type { Category, OwnMasterProfile } from '@/types';

const MAX_PORTFOLIO_FILES = 20;

export function MasterProfileEditPage() {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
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

  // Existing & newly selected avatar
  const [existingAvatarUrl, setExistingAvatarUrl] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<SelectedImageFile | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);

  // Existing & newly selected portfolio images
  const [portfolioImages, setPortfolioImages] = useState<string[]>([]);
  const [newPortfolioFiles, setNewPortfolioFiles] = useState<SelectedImageFile[]>([]);

  const portfolioRef = useRef<SelectedImageFile[]>([]);
  portfolioRef.current = newPortfolioFiles;

  useEffect(() => {
    return () => {
      for (const item of portfolioRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, cats] = await Promise.all([getMyMasterProfile(), getCategories()]);
      setProfile(p);
      setAllCategories(cats);
      setFullName(p.user.fullName);
      setBio(p.bio ?? '');
      setExperienceYears(p.experienceProvided ? String(p.experienceYears) : '');
      setSelectedCategoryIds(p.categories.map((c) => c.id));
      setDistricts(p.districts);
      setExistingAvatarUrl(p.user.avatarUrl ?? null);
      setAvatarFile(null);
      setRemoveAvatar(false);
      setPortfolioImages(p.portfolioImages);
      setNewPortfolioFiles([]);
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

  const handleSelectAvatar = (file: File) => {
    const err = validateImageFile(file);
    if (err) {
      toast.error(err);
      return;
    }
    setAvatarFile(createSelectedImageFile(file));
    setRemoveAvatar(false);
  };

  const handleRemoveAvatar = () => {
    setAvatarFile(null);
    setExistingAvatarUrl(null);
    setRemoveAvatar(true);
  };

  const handleAddPortfolioFiles = (files: File[]) => {
    const remaining = MAX_PORTFOLIO_FILES - portfolioImages.length - newPortfolioFiles.length;
    if (remaining <= 0) {
      toast.info(`Ko‘pi bilan ${MAX_PORTFOLIO_FILES} ta rasm saqlash mumkin.`);
      return;
    }
    const accepted: SelectedImageFile[] = [];
    for (const file of files.slice(0, remaining)) {
      const err = validateImageFile(file);
      if (err) {
        toast.error(err);
      } else {
        accepted.push(createSelectedImageFile(file));
      }
    }
    if (accepted.length > 0) {
      setNewPortfolioFiles((prev) => [...prev, ...accepted]);
    }
  };

  const replacePortfolio = (item: string | number, file: File) => {
    const error = validateImageFile(file);
    if (error) return toast.error(error);
    const next = createSelectedImageFile(file);
    if (typeof item === 'number') {
      setPortfolioImages(images => images.filter((_,i) => i !== item));
      setNewPortfolioFiles(files => [...files,next]);
    } else {
      const current = newPortfolioFiles.find(image => image.id === item);
      if (current) URL.revokeObjectURL(current.previewUrl);
      setNewPortfolioFiles(files => files.map(image => image.id === item ? next : image));
    }
  };

  const handleRemoveNewPortfolioFile = (id: string) => {
    setNewPortfolioFiles((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const missing = [
    !existingAvatarUrl && !avatarFile && 'Profil rasmi',
    fullName.trim().split(/\s+/).filter(word => /\p{L}/u.test(word)).length < 2 && 'Ism va familiya',
    !profile?.user.phoneVerifiedAt && 'Tasdiqlangan telefon',
    !selectedCategoryIds.length && 'Mutaxassislik',
    (!experienceYears.trim() || !Number.isInteger(Number(experienceYears)) || Number(experienceYears)<0 || Number(experienceYears)>70) && 'Ish tajribasi',
    !districts.length && 'Xizmat hududi',
    !bio.trim() && 'O‘zingiz haqingizda',
  ].filter(Boolean);
  const draft = profile?.verificationStatus === 'DRAFT' || profile?.verificationStatus === 'REJECTED';
  const handleSave = async (submit: boolean) => {
    if (saving || !profile) return;
    if (submit && missing.length) return toast.error('To‘ldiring. ' + missing.join(', '));
    if (!draft && missing.length) return toast.error('Majburiy maydonlarni to‘ldiring.');
    if (fullName.trim() && fullName.trim().length < 2) return toast.error('Ism kamida ikki belgidan iborat bo‘lsin.');
    const exp = Number(experienceYears);
    if (!Number.isInteger(exp) || exp < 0 || exp > 70) {
      toast.error('Tajriba yili 0 dan 70 gacha bo‘lishi kerak.');
      return;
    }

    setSaving(true);
    try {
      let avatarUrlPayload: string | null | undefined;
      if (avatarFile) {
        const urls = await uploadImagesFormData([avatarFile.file], 'avatars');
        avatarUrlPayload = urls[0] ?? null;
      } else if (removeAvatar) {
        avatarUrlPayload = null;
      }

      let nextPortfolioImages = portfolioImages;
      if (newPortfolioFiles.length > 0) {
        for (let i = 0; i < newPortfolioFiles.length; i += 10) {
          const urls = await uploadImagesFormData(newPortfolioFiles.slice(i, i+10).map(item => item.file), 'portfolio');
          nextPortfolioImages = [...nextPortfolioImages, ...urls];
        }
      }

      const updated = await updateMyMasterProfile({
        ...(avatarUrlPayload !== undefined ? { avatarUrl: avatarUrlPayload } : {}),
        bio: bio.trim() || null,
        ...(fullName.trim() && { fullName: fullName.trim() }),
        experienceYears: experienceYears.trim() ? exp : null,
        districts,
        portfolioImages: nextPortfolioImages,
        categoryIds: selectedCategoryIds,
      });

      setProfile(updated);
      setFullName(updated.user.fullName);
      newPortfolioFiles.forEach(item => URL.revokeObjectURL(item.previewUrl));
      setExistingAvatarUrl(updated.user.avatarUrl ?? null);
      setAvatarFile(null);
      setRemoveAvatar(false);
      setPortfolioImages(updated.portfolioImages);
      setNewPortfolioFiles([]);
      if (submit) {
        await submitApplication();
        await refreshMe();
        navigate('/master/dashboard', { replace: true });
        return;
      }
      await refreshMe();
      if (!draft && updated.verificationStatus === 'DRAFT') {
        toast.info('Profil qoralamaga o‘tdi. Qayta tasdiqlashga yuboring.');
        return;
      }
      toast.success('Profilingiz muvaffaqiyatli saqlandi!');
    } catch (err) {
      toast.error(err instanceof ApiError && err.code !== 'VALIDATION_ERROR' ? err.message : 'Maydonlarni tekshiring va qayta urinib ko‘ring.');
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
            {draft ? 'Usta profilingizni to‘ldiring' : 'Usta profilini tahrirlash'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Ma’lumotlaringiz to‘liq bo‘lsa, mijozlar sizga ko‘proq ishonch bildiradi
          </p>
        </div>
        <VerificationStatusBadge status={profile.verificationStatus} />
      </div>

      <ApplicationStatus profile={profile} editing />
      {profile.verificationStatus !== 'PENDING' && profile.verificationStatus !== 'BLOCKED' && (
      <form onSubmit={e => { e.preventDefault(); void handleSave(false); }}>
        <fieldset disabled={saving} className="min-w-0 space-y-5">
        <Card className="space-y-3">
          <div className="flex justify-between text-sm font-semibold"><span>Profil to‘liqligi</span><span>{7 - missing.length} / 7</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-primary-600" style={{ width: (7-missing.length)*100/7+'%' }} /></div>
          {!!missing.length && <p className="text-sm text-slate-600">To‘ldirish kerak — {missing.join(', ')}</p>}
          {!draft && <p className="text-sm text-amber-800">Ism, profil rasmi yoki mutaxassislik o‘zgarsa, profilingiz qoralamaga o‘tadi. Uni qayta tasdiqlashga yuboring.</p>}
          <Input label="Ism va familiya" maxLength={120} value={fullName} onChange={e=>setFullName(e.target.value)} />
          <Input label={profile.user.phoneVerifiedAt ? 'Tasdiqlangan telefon' : 'Telefon tasdiqlanmagan'} readOnly value={profile.user.phone}
            helperText="Raqamni yangilash uchun botga /phone yuboring va yangi kontaktingizni ulashing." />
        </Card>
        {/* Avatar */}
        <Card className="space-y-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Profil rasmi</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Telefondan yoki kompyuterdan rasm yuklang (max 5 MB)
            </p>
          </div>
          <AvatarFilePicker
            value={avatarFile}
            existingUrl={resolveMediaUrl(existingAvatarUrl)}
            onSelect={handleSelectAvatar}
            onRemove={handleRemoveAvatar}
          />
        </Card>

        <Card className="space-y-4">
          <Textarea
            label="O‘zingiz haqingizda" maxLength={2000}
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
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input maxLength={100}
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
                    className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </Badge>
              ))}
            </div>
          )}
        </Card>

        {/* Portfolio Images */}
        <Card className="space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Bajargan ishlaringizdan rasmlar (ixtiyoriy)</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Ish namunalaringizni joylashtirish mijozlarning sizga bo‘lgan ishonchini oshirishi mumkin.
            </p>
          </div>

          {portfolioImages.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {portfolioImages.map((url, idx) => (
                <div
                  key={`${url}-${idx}`}
                  className="group relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                >
                  <img
                    src={resolveMediaUrl(url) ?? url}
                    alt={`Portfolio rasm ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    aria-label="Rasmni o‘chirish"
                    onClick={() => setPortfolioImages((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute right-2 top-2 inline-flex h-11 w-11 items-center justify-center rounded-full bg-slate-900/70 text-white backdrop-blur-sm transition-colors hover:bg-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  <ReplaceImage select={file => replacePortfolio(idx,file)} />
                </div>
              ))}
            </div>
          )}

          <PortfolioFilePicker
            items={newPortfolioFiles}
            onAddFiles={handleAddPortfolioFiles}
            onReplace={replacePortfolio}
            onRemove={handleRemoveNewPortfolioFile}
            maxFiles={Math.max(0, MAX_PORTFOLIO_FILES - portfolioImages.length)}
          />
        </Card>

        <Button
          type="submit"
          variant={draft ? 'secondary' : 'accent'}
          size="lg"
          fullWidth
          loading={saving}
          leftIcon={<Save className="h-4 w-4" />}
        >
          {draft ? 'Qoralamani saqlash' : 'O‘zgarishlarni saqlash'}
        </Button>
        {draft && <Button size="lg" fullWidth disabled={!!missing.length} loading={saving}
          onClick={() => void handleSave(true)}>Tasdiqlashga yuborish</Button>}
        </fieldset>
      </form>)}
    </div>
  );
}
