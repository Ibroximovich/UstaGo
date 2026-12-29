import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Phone, Wrench } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button, Card, Input } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { BotButton } from '@/components/auth/AccountEntry';
import { ApiError } from '@/services/api';

interface LocationState {
  from?: { pathname?: string };
}

export function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [phone, setPhone] = useState('+998');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ phone?: string; password?: string }>({});

  const validate = () => {
    const errors: { phone?: string; password?: string } = {};
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 9 || digits.length > 15) {
      errors.phone = 'Telefon raqamini to‘g‘ri kiriting (masalan: +998901234567)';
    }
    if (!password) {
      errors.password = 'Parol kiritilishi shart';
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
      const user = await login({ phone: phone.trim(), password });
      toast.success(`Xush kelibsiz, ${user.fullName}!`);
      const redirectTo = (location.state as LocationState | null)?.from?.pathname || '/';
      navigate(redirectTo, { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.code === 'ACCOUNT_DISABLED' ? 'Hisobingiz faol emas. Kirish cheklangan.' :
          error.code === 'INVALID_CREDENTIALS' ? 'Telefon raqami yoki parol noto‘g‘ri.' :
          'Kirish amalga oshmadi. Birozdan so‘ng qayta urinib ko‘ring.');
      } else {
        setFormError('Tizimga kirishda kutilmagan xatolik yuz berdi.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-col justify-center px-4 py-10 sm:py-16">
      <Card padding="lg" className="space-y-6">
        <div className="space-y-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary-600 text-white shadow-sm">
            <Wrench className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Tizimga kirish
          </h1>
          <p className="text-sm text-slate-500">
            Telefon raqamingiz va parolingiz bilan hisobingizga kiring
          </p>
        </div>

        <BotButton />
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
            autoComplete="current-password"
            placeholder="Parolingizni kiriting"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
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

          <Button type="submit" variant="primary" size="lg" fullWidth loading={submitting}>
            Kirish
          </Button>
        </form>

        <p className="text-center text-sm text-slate-600">
          Hisobingiz yo‘qmi?{' '}
          <Link
            to="/register"
            className="font-semibold text-primary-600 hover:text-primary-700 hover:underline"
          >
            Ro‘yxatdan o‘ting
          </Link>
        </p>
      </Card>
    </div>
  );
}
