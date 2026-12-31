import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, Phone, Wrench } from 'lucide-react';
import { Button, Card, Input } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/services/api';
import { botUrl, telegramLaunch } from '@/services/telegram';
import type { AccountMode } from '@/types';

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-10 sm:py-16">
      <Card padding="lg" className="space-y-5">
        <div className="flex items-center gap-2 font-extrabold text-slate-900">
          <span className="rounded-xl bg-primary-600 p-2.5 text-white"><Wrench size={20} /></span>
          UstaTop
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        {children}
      </Card>
    </div>
  );
}

export function BotButton({ verify = false }: { verify?: boolean }) {
  const [help, setHelp] = useState(false);
  function open() {
    const app = window.Telegram?.WebApp;
    if (botUrl) {
      if (app?.openTelegramLink) app.openTelegramLink(botUrl);
      else window.open(botUrl, '_blank', 'noopener,noreferrer');
    } else if (app?.close) app.close();
    else setHelp(true);
  }
  return (
    <div className="space-y-2">
      <Button variant="secondary" fullWidth leftIcon={<Phone size={18} />} onClick={open}>
        {verify ? 'Telefon raqamini tasdiqlash' : 'Telegram orqali kirish'}
      </Button>
      {help && <p role="alert" className="text-sm text-amber-800">
        Bot havolasi sozlanmagan. UstaTop botining shaxsiy chatida /start buyrug‘ini yuboring.
      </p>}
    </div>
  );
}

export function VerifyPhone() {
  const { user, refreshMe, retry } = useAuth();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  async function check() {
    if (!user) return retry();
    setBusy(true);
    const updated = await refreshMe();
    if (!updated?.phoneVerifiedAt) setNotice('Tasdiq hali kelmadi. Botdagi ilovani ochib, hisobni bog‘lashni yakunlang.');
    setBusy(false);
  }
  return (
    <Panel title="Telefon raqamini tasdiqlash">
      <p className="text-slate-700">📱 Davom etish uchun telefon raqamingizni Telegram orqali tasdiqlang.</p>
      <p className="text-sm leading-6 text-slate-600">
        Botda /start tugmasini bosing, o‘z kontaktingizni ulashing va ilovani botdagi tugma orqali oching.
        Mavjud hisobingiz bo‘lsa, uni bog‘lashga rozilik bering.
      </p>
      <BotButton verify />
      <Button fullWidth loading={busy} onClick={check}>Qayta tekshirish</Button>
      {notice && <p role="status" className="text-sm text-amber-800">{notice}</p>}
    </Panel>
  );
}

function LinkAccount() {
  const { link } = useAuth();
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!consent || !password || busy) return;
    setBusy(true);
    try {
      await link(password, consent);
    } catch (e) {
      setError(e instanceof ApiError && e.code === 'INVALID_CREDENTIALS' ? 'Parol noto‘g‘ri. Qayta urinib ko‘ring.' :
        'Bog‘lash amalga oshmadi. Botda kontaktingizni qayta ulashing va ilovani yangidan oching.');
      setPassword('');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel title="Akkauntni bog‘lash">
      <p className="text-sm leading-6 text-slate-600">
        Siz ulashgan raqam bilan hisob mavjud. Eski profilingiz, buyurtmalaringiz va baholaringiz saqlanadi.
        Hisobni bir marta bog‘lash uchun web parolingizni kiriting.
      </p>
      <form className="space-y-4" onSubmit={submit}>
        <Input label="Mavjud hisob paroli" type="password" autoComplete="current-password"
          value={password} onChange={e => setPassword(e.target.value)} required />
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-slate-700">
          <input className="h-5 w-5 shrink-0" type="checkbox" checked={consent}
            onChange={e => setConsent(e.target.checked)} required />
          Hisobimni shu Telegram akkauntiga bog‘lashga roziman.
        </label>
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        <Button type="submit" fullWidth loading={busy} disabled={!consent || !password}>Hisobni bog‘lash</Button>
      </form>
      <BotButton verify />
    </Panel>
  );
}

export function ModeButtons({ first = false }: { first?: boolean }) {
  const { user, role, switchMode } = useAuth();
  const navigate = useNavigate();
  const [pending, setPending] = useState<AccountMode | null>(null);
  const [error, setError] = useState('');
  if (!user || user.role === 'ADMIN') return null;
  const blocked = user.masterProfile?.verificationStatus === 'BLOCKED';
  async function choose(mode: AccountMode, edit = false) {
    setPending(mode);
    setError('');
    try {
      const updated = await switchMode(mode);
      navigate(mode === 'CLIENT' ? '/' : edit ? '/master/profile' : updated.masterProfile && updated.masterProfile.verificationStatus !== 'DRAFT'
        ? '/master/dashboard' : '/master/onboarding', { replace: true });
    } catch (e) {
      setError(e instanceof ApiError && e.code === 'MASTER_BLOCKED' ? 'Usta profilingiz bloklangan.' :
        'Rejim o‘zgarmadi. Qayta urinib ko‘ring.');
    } finally {
      setPending(null);
    }
  }
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Ish rejimi">
        {(['CLIENT', 'MASTER'] as const).map(mode => {
          const selected = !first && role === mode;
          return (
            <Button key={mode} aria-pressed={selected} variant={selected ? 'primary' : 'secondary'}
              className="px-2" loading={pending === mode} disabled={selected || !!pending || (blocked && mode === 'MASTER')}
              onClick={() => void choose(mode)}>
              {mode === 'CLIENT' ? (first ? '👤 Mijozman' : '👤 Mijoz rejimi')
                : (first ? '🛠 Ustaman' : '🛠 Usta rejimi')}
            </Button>
          );
        })}
      </div>
      {!first && role === 'CLIENT' && user.masterProfile?.verificationStatus === 'REJECTED' && (
        <div className="space-y-2 break-words rounded-xl bg-rose-50 p-4 text-sm text-rose-900">
          <strong>❌ Arizangiz rad etildi.</strong>
          <p>Sabab: {user.masterProfile.moderationReason}</p>
          <p>Profilingizdagi kamchiliklarni tuzatib, qayta tasdiqlashga yuborishingiz mumkin.</p>
          <Button variant="secondary" loading={!!pending} onClick={() => void choose('MASTER', true)}>Profilni tahrirlash</Button>
        </div>
      )}
      {!first && role === 'CLIENT' && user.masterProfile?.verificationStatus === 'APPROVED' && !user.masterProfile.isAvailable && (
        <div className="space-y-2 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-950">
          <strong>🎉 Tabriklaymiz! Profilingiz tasdiqlandi.</strong>
          <p>Endi UstaTop orqali buyurtmalar olishingiz va mijozlarga o‘z xizmatlaringizni taklif qilishingiz mumkin.</p>
          <p>Ishni boshlash uchun «Bo‘shman» holatini yoqing.</p>
          <Button loading={!!pending} onClick={() => void choose('MASTER')}>🛠 Usta kabinetiga o‘tish</Button>
        </div>
      )}
      {blocked && <p className="text-sm text-amber-800">Usta profilingiz bloklangan. {user.masterProfile?.moderationReason} Mijoz sifatida davom etishingiz mumkin.</p>}
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    </div>
  );
}

export function AccountEntry({ children }: { children: ReactNode }) {
  const { entry, retry, user, logout, switchMode } = useAuth();
  const navigate = useNavigate();
  const adminLaunch = useRef(Boolean(telegramLaunch));
  useEffect(() => {
    if (!adminLaunch.current || entry !== 'ready' || !user) return;
    adminLaunch.current = false;
    if (user.role !== 'ADMIN') return;
    const query = new URLSearchParams(window.location.search);
    const key = query.has('complaint') ? 'complaint' : query.has('orderId') ? 'orderId' : 'application';
    const id = query.get(key);
    const target = id && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id) ? '?'+key+'=' + id : '';
    navigate(key==='orderId' && target ? '/orders/'+id : '/admin' + target, { replace: true });
  }, [entry, user, navigate]);
  const orderLink = useRef(telegramLaunch ? new URLSearchParams(window.location.search).get('orderId') : null);
  useEffect(() => {
    const id = orderLink.current;
    if (user?.role === 'ADMIN' || entry !== 'ready' || !user?.preferredMode || !id ||
        !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) return;
    orderLink.current = null;
    const action = new URLSearchParams(window.location.search).get('directAction');
    const suffix = action && ['BROADCAST','WAIT','CANCEL','REPORT'].includes(action) ? '?directAction=' + action : '';
    navigate('/orders/' + id + suffix, { replace: true });
  }, [entry, user, navigate]);
  const launch = useRef(telegramLaunch ? new URLSearchParams(window.location.search).get('moderation') : null);
  useEffect(() => {
    const target = launch.current;
    if (!user?.masterProfile || !target || !['client','profile','dashboard'].includes(target)) return;
    launch.current = null;
    const client = target === 'client' || user.masterProfile.verificationStatus === 'BLOCKED';
    void switchMode(client ? 'CLIENT' : 'MASTER').then(() =>
      navigate(client ? '/' : target === 'profile' ? '/master/profile' : '/master/dashboard', { replace: true })
    ).catch(() => navigate('/', { replace: true }));
  }, [user, navigate, switchMode]);
  if (entry === 'loading') return (
    <div role="status" className="flex min-h-screen items-center justify-center gap-3 text-sm font-semibold">
      <Loader2 className="animate-spin text-primary-600" />
      {telegramLaunch ? 'Telegram orqali kirilmoqda…' : 'Hisob tekshirilmoqda…'}
    </div>
  );
  if (entry === 'verify') return <VerifyPhone />;
  if (entry === 'link') return <LinkAccount />;
  if (entry === 'blocked' || entry === 'error') return (
    <Panel title={entry === 'blocked' ? 'Hisobga kirish cheklangan' : 'Telegram orqali kirib bo‘lmadi'}>
      <p className="text-sm text-slate-600">{entry === 'blocked' ?
        'Hisobingiz faol emas yoki Telegram orqali kirishga ruxsat berilmagan.' :
        'Internetni tekshiring. Kirish muddati o‘tgan bo‘lsa, ilovani botdan qayta oching.'}</p>
      <Button fullWidth onClick={telegramLaunch ? retry : logout}>
        {telegramLaunch ? 'Qayta urinish' : 'Kirish sahifasiga qaytish'}
      </Button>
      {telegramLaunch && <BotButton />}
    </Panel>
  );
  if (user && user.role !== 'ADMIN' && !user.preferredMode) return (
    <Panel title="Siz qanday foydalanmoqchisiz?">
      <p className="text-sm leading-6 text-slate-600">Ikkala rejim uchun bitta hisob yetarli. Keyin rejimni kabinetingizda almashtira olasiz.</p>
      <ModeButtons first />
      <Button fullWidth variant="ghost" onClick={logout}>Hisobdan chiqish</Button>
    </Panel>
  );
  return <>{children}</>;
}
