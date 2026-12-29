import { useEffect, useRef, useState } from 'react';
import { Loader2, Maximize2, RefreshCw } from 'lucide-react';
import { Modal } from '@/components/ui';
import { getOrderPhoto } from '@/services/orders.service';

function Photo({ orderId, id, index }: { orderId: string; id: string; index: number }) {
  const [src, setSrc] = useState('');
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const tile = useRef<HTMLButtonElement>(null);
  const title = `E’lon rasmi ${index + 1}`;

  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;
    const load = async () => {
      try {
        const blob = await getOrderPhoto(orderId, id, controller.signal);
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setSrc(url);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    };
    // Older orders used external links. Never send credentials to those hosts.
    if (/^https?:\/\//i.test(id)) {
      setSrc(id);
      return;
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        void load();
      }
    }, { rootMargin: '160px' });
    if (tile.current) observer.observe(tile.current);
    return () => {
      observer.disconnect();
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [orderId, id, attempt]);

  return <>
    <button type="button" ref={tile} aria-label={failed ? 'Rasmni qayta yuklash' : title + ' ni kattalashtirish'}
      className="relative grid aspect-square min-h-11 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100 text-primary-700"
      disabled={!failed && !src}
      onClick={() => {
        if (failed) { setFailed(false); setSrc(''); setAttempt(attempt + 1); }
        else setOpen(true);
      }}>
      {failed ? <RefreshCw size={20} /> : !src ? <Loader2 className="animate-spin" size={18} /> : <>
        <img className="absolute inset-0 h-full w-full object-cover" referrerPolicy="no-referrer"
          src={src} alt={title} onError={() => setFailed(true)} />
        <Maximize2 size={22} className="absolute bottom-1 right-1 rounded-md bg-black/55 p-1 text-white" />
      </>}
    </button>
    <Modal title={title} open={open} size="lg" onClose={() => setOpen(false)}>
      <img alt={title} src={src} referrerPolicy="no-referrer" className="max-h-[72vh] w-full object-contain" />
    </Modal>
  </>;
}

export function OrderPhotos({ orderId, images, detail = false }: {
  orderId: string; images?: string[]; detail?: boolean;
}) {
  const visible = images?.filter(id => /^[a-f0-9-]{36}$/i.test(id) || (detail && /^https?:\/\//i.test(id)));
  if (!visible?.length) return null;
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
      {visible.map((id, index) => <Photo key={id} orderId={orderId} id={id} index={index} />)}
    </div>
  );
}
