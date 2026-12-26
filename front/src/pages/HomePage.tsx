import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Lock,
  MessageSquare,
  RefreshCw,
  Search,
  Star,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, EmptyState, Skeleton } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { getCategories } from '@/services/categories.service';
import { getCategoryIcon } from '@/utils/categoryIcon';
import type { Category } from '@/types';

const howItWorksSteps = [
  {
    step: '01',
    icon: Search,
    title: 'So‘rov qoldiring yoki usta tanlang',
    description:
      'Muammoingizni qisqa yozib tezkor e’lon yarating yoki katalogdan o‘zingizga mos ustani tanlang.',
  },
  {
    step: '02',
    icon: MessageSquare,
    title: 'Narx va vaqtni solishtiring',
    description:
      'Tasdiqlangan ustalardan kelgan takliflar ichidan eng qulay narx va kelish vaqtini tanlang.',
  },
  {
    step: '03',
    icon: Star,
    title: 'Ish bitgach baholang',
    description:
      'Ish sifatli yakunlangach, ustaga 1–5 yulduzli baho va izoh qoldirib boshqalarga yordam bering.',
  },
];

const trustFeatures = [
  {
    icon: Lock,
    title: 'Raqam maxfiyligi',
    description:
      'Telefon raqamingiz umumiy lentada ko‘rinmaydi — faqat siz tanlagan ustaga ochiladi.',
    color: 'bg-primary-50 text-primary-700',
  },
  {
    icon: Users,
    title: 'Maksimal 5 ta taklif',
    description:
      'Har bir e’longa ko‘pi bilan 5 ta usta taklif yuboradi — ortiqcha bezovtalik va spam yo‘q.',
    color: 'bg-amber-50 text-amber-700',
  },
  {
    icon: Clock,
    title: 'Avtomatik yopilish (TTL)',
    description:
      'Muddati o‘tgan e’lonlar tizim tomonidan avtomatik yopiladi, lenta doim dolzarb qoladi.',
    color: 'bg-emerald-50 text-emerald-700',
  },
];

export function HomePage() {
  const { isAuthenticated } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getCategories();
      setCategories(data);
    } catch {
      setError('Kategoriyalarni yuklab bo‘lmadi. Internet yoki server holatini tekshiring.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8 space-y-14 sm:space-y-20">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-card bg-gradient-to-br from-primary-900 via-primary-800 to-primary-700 px-6 py-12 text-white shadow-card sm:px-12 sm:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-amber-400/15 blur-3xl"
        />
        <div className="relative max-w-2xl space-y-5">
          <Badge className="border-white/20 bg-white/10 text-amber-200">
            Tez • Ishonchli • Tasdiqlangan
          </Badge>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl leading-tight">
            Uyingiz uchun ishonchli ustalarni{' '}
            <span className="text-amber-400">bir necha daqiqada</span> toping
          </h1>
          <p className="text-sm text-indigo-100 sm:text-base leading-relaxed">
            Tezkor so‘rov qoldirib 5 tagacha taklif oling yoki tasdiqlangan ustalar katalogidan
            o‘zingizga mos mutaxassisni bepul ko‘rib tanlang.
          </p>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <Link
              to={isAuthenticated ? '/orders/new' : '/login'}
              state={!isAuthenticated ? { from: { pathname: '/orders/new' } } : undefined}
              className="w-full sm:w-auto"
            >
              <Button
                variant="accent"
                size="lg"
                fullWidth
                rightIcon={<ArrowRight className="h-4 w-4" />}
              >
                Usta chaqirish (So‘rov)
              </Button>
            </Link>
            <Link to="/masters" className="w-full sm:w-auto">
              <Button
                variant="secondary"
                size="lg"
                fullWidth
                className="border-white/25 bg-white/10 text-white hover:bg-white/20"
              >
                Ustalarni ko‘rish
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Categories Section */}
      <section className="space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Xizmat kategoriyalari
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Kerakli yo‘nalishni tanlang va tasdiqlangan ustalarni ko‘ring
            </p>
          </div>
          <Link to="/masters" className="self-start sm:self-auto">
            <Button variant="ghost" size="sm" rightIcon={<ArrowRight className="h-4 w-4" />}>
              Barchasini ko‘rish
            </Button>
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} className="h-24 w-full rounded-card" />
            ))}
          </div>
        ) : error ? (
          <EmptyState
            title="Xatolik yuz berdi"
            description={error}
            action={
              <Button
                variant="secondary"
                leftIcon={<RefreshCw className="h-4 w-4" />}
                onClick={() => void loadCategories()}
              >
                Qayta urinish
              </Button>
            }
          />
        ) : categories.length === 0 ? (
          <EmptyState
            title="Hozircha kategoriyalar mavjud emas"
            description="Tez orada yangi xizmat yo‘nalishlari qo‘shiladi."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((category) => {
              const Icon = getCategoryIcon(category.icon);
              return (
                <Link
                  key={category.id}
                  to={`/masters?categorySlug=${encodeURIComponent(category.slug)}`}
                  className="group rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                >
                  <Card
                    interactive
                    className="flex min-h-[88px] items-center justify-between gap-4 group-hover:border-primary-200"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600 transition-colors group-hover:bg-primary-600 group-hover:text-white">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-bold text-slate-900">
                          {category.name}
                        </h3>
                        <p className="text-xs text-slate-500">Ustalarni ko‘rish</p>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-primary-600" />
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* How It Works Section */}
      <section className="space-y-6">
        <div className="max-w-xl">
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
            UstaTop qanday ishlaydi?
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            3 ta sodda qadamda muammoingizni tez va ishonchli hal qiling
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {howItWorksSteps.map((item) => (
            <Card key={item.step} className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent-50 text-accent-600">
                  <item.icon className="h-5 w-5" />
                </div>
                <span className="text-2xl font-extrabold text-slate-200">{item.step}</span>
              </div>
              <h3 className="text-base font-bold text-slate-900">{item.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{item.description}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Trust Features */}
      <section className="space-y-6">
        <div className="max-w-xl">
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Nega aynan UstaTop?
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Mijoz va ustalar xavfsizligi hamda qulayligi birinchi o‘rinda
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {trustFeatures.map((feature) => (
            <Card key={feature.title} className="space-y-3">
              <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${feature.color}`}>
                <feature.icon className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">{feature.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{feature.description}</p>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
