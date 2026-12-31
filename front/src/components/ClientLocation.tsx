import { MapPin, Navigation } from 'lucide-react';
import { Button } from '@/components/ui';
import { useToast } from '@/context/ToastContext';
import { telegramLaunch } from '@/services/telegram';
import { yandexMaps } from '@/utils/yandexMaps';

export function ClientLocation({ lat, lon }: { lat?: number | null; lon?: number | null }) {
  const links = yandexMaps(lat, lon);
  const toast = useToast();

  // Only a user gesture can pass the point to the external application.
  function open(url: string) {
    try {
      const app = window.Telegram?.WebApp;
      if (telegramLaunch && app?.openLink) app.openLink(url);
      else window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      toast.error('Xaritani ochib bo‘lmadi. Qayta urinib ko‘ring.');
    }
  }

  return (
    <section className="space-y-3 rounded-card border border-primary-100 bg-primary-50 p-4">
      <h2 className="font-bold text-primary-800">Mijoz lokatsiyasi</h2>
      {links ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <Button variant="secondary" leftIcon={<MapPin size={18} />} onClick={() => open(links.pin)}>
            Xaritada ochish
          </Button>
          <Button leftIcon={<Navigation size={18} />} onClick={() => open(links.route)}>
            Yo‘nalish olish
          </Button>
        </div>
      ) : (
        <p className="text-sm text-slate-700">Aniq lokatsiya mavjud emas. Manzilni mijoz bilan aniqlashtiring.</p>
      )}
    </section>
  );
}
