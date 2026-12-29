import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Phone, User as UserIcon, Wrench } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Card, Input } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { BotButton } from '@/components/auth/AccountEntry';
import { ApiError } from '@/services/api';
import { cn } from '@/utils/cn';

type RegisterRole = 'CLIENT' | 'MASTER';

export function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [role, setRole] = useState<RegisterRole>('CLIENT');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('+998');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string;
    phone?: string;
    password?: string;
  }>({});

  const validate = () => {
    const errors: { fullName?: string; phone?: string; password?: string } = {};
    if (fullName.trim().length < 2) {
      errors.fullName = 'Ism va familiya kamida 2 ta belgidan iborat bo‘lishi kerak';
    }
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 9 || digits.length > 15) {
      errors.phone = 'Telefon raqamini to‘g‘ri kiriting (masalan: +998901234567)';
    }
    if (password.length < 6) {
      errors.password = 'Parol kamida 6 ta belgidan iborat bo‘lishi kerak';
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
      const user = await register({
        fullName: fullName.trim(),
        phone: phone.trim(),
        password,
        role,
      });

      if (user.role === 'MASTER') {
        toast.success('Usta hisobi yaratildi! Endi profilingizni qisqacha to‘ldiring.');
        navigate('/master/onboarding', { replace: true });
      } else {
        toast.success('Ro‘yxatdan o‘tish muvaffaqiyatli yakunlandi!');
        navigate('/', { replace: true });
      }
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.details && error.details.length > 0) {
          const nextErrors: { fullName?: string; phone?: string; password?: string } = {};
          for (const detail of error.details) {
            if (detail.path === 'fullName') nextErrors.fullName = 'Kiritilgan qiymatni tekshiring.';
            if (detail.path === 'phone') nextErrors.phone = 'Kiritilgan qiymatni tekshiring.';
            if (detail.path === 'password') nextErrors.password = 'Kiritilgan qiymatni tekshiring.';
          }
          setFieldErrors(nextErrors);
        }
        setFormError(error.code === 'PHONE_ALREADY_EXISTS' ? 'Bu raqam bilan hisob mavjud. Hisobingizga kiring.' :
          'Ro‘yxatdan o‘tib bo‘lmadi. Ma’lumotlarni tekshirib, qayta urinib ko‘ring.');
      } else {
        setFormError('Ro‘yxatdan o‘tishda kutilmagan xatolik yuz berdi.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col justify-center px-4 py-10 sm:py-14">
      <Card padding="lg" className="space-y-6">
        <div className="space-y-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-accent-500 text-slate-950 shadow-sm">
            <Wrench className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Ro‘yxatdan o‘tish
          </h1>
          <p className="text-sm text-slate-500">
            Siz qanday foydalanmoqchisiz? Keyin rejimni almashtira olasiz.
          </p>
        </div>

        <BotButton />
        {/* Role Selector */}
        <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Foydalanuvchi roli">
          <button
            type="button"
            role="radio"
            aria-checked={role === 'CLIENT'}
            onClick={() => setRole('CLIENT')}
            className={cn(
              'flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-card border-2 p-3 text-center transition-all',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
              role === 'CLIENT'
                ? 'border-primary-600 bg-primary-50 text-primary-800 shadow-sm'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50',
            )}
          >
            <UserIcon className="h-5 w-5" />
            <span className="text-sm font-bold">Mijozman</span>
            <span className="text-[11px] leading-tight opacity-80">Usta izlayapman</span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={role === 'MASTER'}
            onClick={() => setRole('MASTER')}
            className={cn(
              'flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-card border-2 p-3 text-center transition-all',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
              role === 'MASTER'
                ? 'border-accent-500 bg-accent-50 text-accent-700 shadow-sm'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50',
            )}
          >
            <Wrench className="h-5 w-5" />
            <span className="text-sm font-bold">Ustaman</span>
            <span className="text-[11px] leading-tight opacity-80">Buyurtma olaman</span>
          </button>
        </div>

        {formError && (
          <div
            role="alert"
            className="rounded-control border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
          >
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Input
            label="Ism va familiya"
            type="text"
            name="fullName"
            autoComplete="name"
            placeholder="Masalan: Sardor Karimov"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            error={fieldErrors.fullName}
            leftAddon={<UserIcon className="h-4 w-4" />}
          />

          <Input
            label="Telefon raqam"
            type="tel"
            name="phone"
            autoComplete="tel"
            placeholder="+998901234567"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            error={fieldErrors.phone}
            leftAddon={<Phone className="h-4 w-4" />}
          />

          <Input
            label="Parol"
            type={showPassword ? 'text' : 'password'}
            name="password"
            autoComplete="new-password"
            placeholder="Kamida 6 ta belgi"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
            helperText="Xavfsiz parol o‘ylab toping (kamida 6 ta belgi)"
            leftAddon={<Lock className="h-4 w-4" />}
            rightAddon={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Parolni yashirish' : 'Parolni ko‘rsatish'}
                className="inline-flex h-11 w-11 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
          />

          <Button type="submit" variant="accent" size="lg" fullWidth loading={submitting}>
            {role === 'MASTER' ? 'Usta sifatida qo‘shilish' : 'Ro‘yxatdan o‘tish'}
          </Button>
        </form>

        <p className="text-center text-sm text-slate-600">
          Allaqachon hisobingiz bormi?{' '}
          <Link
            to="/login"
            className="font-semibold text-primary-600 hover:text-primary-700 hover:underline"
          >
            Kirish
          </Link>
        </p>
      </Card>
    </div>
  );
}
