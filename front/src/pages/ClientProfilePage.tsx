import React, { useEffect, useState } from 'react';
import { Phone, Save, User as UserIcon } from 'lucide-react';
import {
  AvatarFilePicker,
  createSelectedImageFile,
  type SelectedImageFile,
} from '@/components/masters/ImageFilePicker';
import { Badge, Button, Card, Input } from '@/components/ui';
import { resolveMediaUrl } from '@/config/env';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError } from '@/services/api';
import { uploadImagesFormData, validateImageFile } from '@/services/upload.service';
import { updateMyProfile } from '@/services/users.service';

export function ClientProfilePage() {
  const { user, refreshMe } = useAuth();
  const toast = useToast();

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [existingAvatarUrl, setExistingAvatarUrl] = useState<string | null>(
    user?.avatarUrl ?? null,
  );
  const [avatarFile, setAvatarFile] = useState<SelectedImageFile | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName);
    setExistingAvatarUrl(user.avatarUrl ?? null);
  }, [user]);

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

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (fullName.trim().length < 2) {
      toast.error('Ism va familiya kamida 2 ta belgidan iborat bo‘lishi kerak.');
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

      const updated = await updateMyProfile({
        fullName: fullName.trim(),
        ...(avatarUrlPayload !== undefined ? { avatarUrl: avatarUrlPayload } : {}),
      });

      setExistingAvatarUrl(updated.avatarUrl ?? null);
      setAvatarFile(null);
      setRemoveAvatar(false);
      await refreshMe();
      toast.success('Profilingiz muvaffaqiyatli yangilandi!');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Saqlashda xatolik yuz berdi.');
    } finally {
      setSaving(false);
    }
  };

  if (!user) return null;

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Profil sozlamalari
          </h1>
          <Badge variant="primary">{user.role === 'ADMIN' ? 'Admin' : 'Mijoz'}</Badge>
        </div>
        <p className="text-sm text-slate-600">
          Profil rasmingiz va ismingizni shu yerda yangilashingiz mumkin
        </p>
      </div>

      {user.masterProfile?.verificationStatus === 'APPROVED' && (
        <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Ism yoki suratni o‘zgartirsangiz, usta profilingizni qayta tasdiqlashga yuborishingiz kerak.</p>
      )}
      <form onSubmit={handleSave}>
        <fieldset className="min-w-0 space-y-5" disabled={['PENDING','BLOCKED'].includes(user.masterProfile?.verificationStatus ?? '')}>
        {['PENDING','BLOCKED'].includes(user.masterProfile?.verificationStatus ?? '') && (
          <p className="text-sm text-slate-600">Usta profilingiz holati tufayli ism va suratni hozircha o‘zgartirib bo‘lmaydi.</p>
        )}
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
          <Input
            label="Ism va familiya"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            leftAddon={<UserIcon className="h-4 w-4" />}
          />

          <Input
            label="Telefon raqam"
            value={user.phone}
            disabled
            leftAddon={<Phone className="h-4 w-4" />}
            helperText="Yangi raqamni tasdiqlash uchun botga /phone yuborib, o‘z kontaktingizni ulashing."
          />
        </Card>

        <Button
          type="submit"
          variant="accent"
          size="lg"
          fullWidth
          loading={saving}
          leftIcon={<Save className="h-4 w-4" />}
        >
          Saqlash
        </Button>
        </fieldset>
      </form>
    </div>
  );
}
