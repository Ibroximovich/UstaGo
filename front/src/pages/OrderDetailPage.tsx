import {ArrivalTime,arrival} from '@/components/ArrivalTime';
import {useVisibleRefresh} from '@/utils/useVisibleRefresh';
import {ServicePoint,ChangeTime} from '@/components/ServicePoint';
import { WorkPanel } from '@/components/WorkPanel';
import { OfferPhoneConsent } from '@/components/OfferPhoneConsent';
import { OrderPhotos } from '@/components/OrderPhotos';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  Star,
  Users,
  XCircle,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  OfferStatusBadge,
  OrderStatusBadge,
  Skeleton,
  Textarea,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError } from '@/services/api';
import { createOffer } from '@/services/offers.service';
import { decideDirect, closeOrder, getOrderById } from '@/services/orders.service';
import { createReview } from '@/services/reviews.service';
import { formatDateTime, formatPriceUZS, preferredTimeLabels } from '@/utils/format';
import type { DirectAction, OfferSummary, OrderItem, OrderStatus } from '@/types';

const statusDescriptions: Record<OrderStatus, string> = {
  OPEN: 'E’lon faol. Tasdiqlangan ustalar taklif yuborishlari mumkin.',
  MATCHED: 'Usta tanlangan. Aloqa ma’lumotlari faqat rozilik bilan ko‘rsatiladi.',
  COMPLETED: 'Buyurtma muvaffaqiyatli yakunlangan.',
  EXPIRED: 'E’lonning amal qilish muddati tugagan.',
  CANCELLED: 'E’lon mijoz tomonidan bekor qilingan.',
};

const decisions = {
  DECLINE: ['So‘rovni rad etish', 'Bu shaxsiy so‘rovga keyin taklif bera olmaysiz.'],
  REJECT: ['Taklifni rad etish', 'Rad etilgan taklifni qayta qabul qilib bo‘lmaydi.'],
  BROADCAST: ['Boshqa ustalarni qidirish', 'So‘rovingiz va rasmlaringiz mos ustalarga ko‘rinadi. Avvalgi shaxsiy taklif bekor bo‘ladi.'],
  CANCEL: ['So‘rovni bekor qilish', 'Ushbu so‘rov yopiladi.'],
};

export function OrderDetailPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { user, role } = useAuth();
  const toast = useToast();

  const [order, setOrder] = useState<OrderItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Confirm dialogs
  const [decision, setDecision] = useState<DirectAction | null>(() => {
    const action = new URLSearchParams(window.location.search).get('directAction');
    return action === 'BROADCAST' || action === 'CANCEL' ? action : null;
  });

  const [matchCandidate, setMatchCandidate] = useState<OfferSummary | null>(null);
  const [closeAction, setCloseAction] = useState<'CANCELLED' | 'COMPLETED' | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Master offer form
  const [proposedPrice, setProposedPrice] = useState('');
  const [estimatedArrival, setEstimatedArrival] = useState('');
  const [offerComment, setOfferComment] = useState('');
  const [submittingOffer, setSubmittingOffer] = useState(false);

  // Client review form
  const [rating, setRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);

  const serial=React.useRef(0);
  const loadOrder = useCallback(async (quiet=false) => {
    if (!id) return;
    const ticket=++serial.current;
    if(!quiet)setLoading(true);
    try {
      const data=await getOrderById(id);
      if (ticket!==serial.current)return;
      setOrder(data);
      setError(null);
      setMatchCandidate(old=>old && data.offers?.some(o=>o.id===old.id &&
        (o.status==='PENDING' && data.status==='OPEN' || o.status==='ACCEPTED' && data.status==='MATCHED'
          && !data.workStop && !data.shareLocation))?old:null);
    } catch (err) {
      if (ticket!==serial.current)return;
      setOrder(null);
      setError(err instanceof ApiError ? err.message : 'Buyurtma ma’lumotlarini yuklab bo‘lmadi.');
    } finally { if(ticket===serial.current)setLoading(false); }
  },[id]);
  useEffect(()=>{setMatchCandidate(null);setCloseAction(null);void loadOrder();return ()=>{serial.current++;};},[loadOrder]);
  const refresh=useCallback(()=>{void loadOrder(true);},[loadOrder]);
  useVisibleRefresh(refresh,15000);

  const handleCloseOrder = async () => {
    if (!order || !closeAction || actionLoading) return;
    setActionLoading(true);
    try {
      await closeOrder(order.id, closeAction, !!order.objectedAt);
      if (closeAction === 'COMPLETED') setReviewOpen(true);
      toast.success(
        closeAction === 'COMPLETED'
          ? 'Buyurtma yakunlandi! Endi ustaga baho berishingiz mumkin.'
          : 'Buyurtma bekor qilindi.',
      );
      setCloseAction(null);
      await loadOrder();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Holatni o‘zgartirishda xatolik.');
      if (err instanceof ApiError && err.status === 409) { setCloseAction(null); await loadOrder(); }
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateOffer = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!order || submittingOffer) return;
    const priceNum = Number(proposedPrice);
    if (!priceNum || priceNum <= 0) {
      toast.error('To‘g‘ri narx kiriting (0 dan katta).');
      return;
    }
    const time=arrival(order,estimatedArrival);
    if (!time) {
      toast.error('Kelajakdagi kelish vaqtini kiriting.');
      return;
    }

    setSubmittingOffer(true);
    try {
      await createOffer(order.id, {
        sharePhone: new FormData(event.currentTarget).has('sharePhone'),
        proposedPrice: priceNum,
        ...time,
        ...(offerComment.trim() ? { comment: offerComment.trim() } : {}),
      });
      toast.success('Taklifingiz yuborildi!');
      setProposedPrice('');
      setEstimatedArrival('');
      setOfferComment('');
      await loadOrder();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Taklif yuborishda xatolik.');
    } finally {
      setSubmittingOffer(false);
    }
  };

  const handleCreateReview = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!order || submittingReview) return;
    setSubmittingReview(true);
    try {
      await createReview({
        orderId: order.id,
        rating,
        ...(reviewComment.trim() ? { comment: reviewComment.trim() } : {}),
      });
      toast.success('Bahoyingiz uchun rahmat!');
      setReviewSubmitted(true);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'REVIEW_ALREADY_EXISTS') {
        setReviewSubmitted(true);
        toast.info('Bu buyurtma uchun baho allaqachon qoldirilgan.');
      } else {
        toast.error(err instanceof ApiError ? err.message : 'Baho yuborishda xatolik.');
      }
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 lg:px-8 space-y-5">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-52 w-full rounded-card" />
        <Skeleton className="h-44 w-full rounded-card" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="mx-auto w-full max-w-xl px-4 py-16">
        <EmptyState
          title="Buyurtma topilmadi"
          description={error ?? 'Ushbu buyurtma mavjud emas yoki ko‘rishga ruxsatingiz yo‘q.'}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link to={role === 'MASTER' ? '/master/dashboard' : '/orders/my'}>
                <Button variant="secondary" leftIcon={<ArrowLeft className="h-4 w-4" />}>
                  Orqaga
                </Button>
              </Link>
              <Button
                variant="primary"
                leftIcon={<RefreshCw className="h-4 w-4" />}
                onClick={() => void loadOrder()}
              >
                Qayta urinish
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  const isClientOwner = !!user && user.role !== 'ADMIN' && order.clientId === user.id;
  const isMaster = !!user?.masterProfile && !isClientOwner && role !== 'ADMIN';
  const myMasterOffer = isMaster ? order.offers?.[0] ?? null : null;
  const direct = order.type === 'DIRECT';
  const openDirect = direct && order.status === 'OPEN';
  const pending = order.offers?.find(offer => offer.status === 'PENDING');
  const result = order.directResult === 'MASTER_DECLINED' ? 'Usta so‘rovni rad etdi.' :
    order.directResult === 'CLIENT_DECLINED' ? 'Mijoz taklifni rad etdi.' :
    order.directResult === 'WITHDRAWN' ? 'Usta taklifini qaytarib oldi.' : '';
  const submitDecision = async () => {
    if (!decision || !order || actionLoading) return;
    setActionLoading(true);
    try {
      await decideDirect(order.id, decision, decision === 'REJECT' ? pending?.id : undefined);
      toast.success(decision === 'BROADCAST' ? 'Umumiy qidiruv boshlandi.' :
        decision === 'CANCEL' ? 'So‘rov bekor qilindi.' : 'Rad etildi.');
      setDecision(null);
      if (decision === 'DECLINE') navigate(role === 'MASTER' ? '/master/dashboard' : '/', { replace: true });
      else await loadOrder();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Qarorni saqlab bo‘lmadi.');
      setDecision(null);
      await loadOrder();
    } finally {
      setActionLoading(false);
    }
  };
  const backPath =
    role === 'MASTER' ? '/master/dashboard' : role === 'ADMIN' ? '/admin' : '/orders/my';

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <Link to={backPath} className="inline-block">
        <Button variant="ghost" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />}>
          Orqaga qaytish
        </Button>
      </Link>

      {/* Order Summary Card */}
      <Card padding="lg" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <OrderStatusBadge status={order.status} />
            {direct && <Badge variant="primary">Shaxsiy so‘rov</Badge>}
            <Badge variant="primary">{order.category.name}</Badge>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
            <Users className="h-3.5 w-3.5 text-primary-600" />
            {order.offersCount} / {order.maxOffers} taklif
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            {order.title}
          </h1>
          <p className="text-xs font-medium text-slate-500">
            {openDirect ? result || (pending ? 'Usta taklif yubordi.' : (isMaster ? 'Mijoz aynan sizni tanladi.' : 'So‘rov faqat tanlangan ustaga yuborildi.')) : statusDescriptions[order.status]}
          </p>
        </div>

        {order.description && (
          <p className="whitespace-pre-line break-words text-sm text-slate-700 leading-relaxed">
            {order.description}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-4 w-4 text-slate-400" />
            {order.area && order.area.region.name + ', '}{order.district}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-4 w-4 text-slate-400" />
            {order.requestedAt ? formatDateTime(order.requestedAt) : preferredTimeLabels[order.preferredTime]}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-4 w-4 text-amber-500" />
            Muddat: {formatDateTime(order.expiresAt)}
          </span>
        </div>

        {order.scheduledAt && order.selectedOffer && <p className="font-bold text-primary-800">
            Kelish · {formatDateTime(order.scheduledAt)} (Toshkent) · {formatPriceUZS(order.selectedOffer.proposedPrice)}
          </p>}
          {order.landmark && <p className="break-words text-sm">Mo‘ljal va izoh · {order.landmark}</p>}
          {isClientOwner && order.status==='MATCHED' && order.selectedOffer && !order.workStop &&
            <div className="flex flex-wrap gap-2">
              {(!order.shareContact || !order.shareLocation) &&
                <Button onClick={()=>setMatchCandidate(order.selectedOffer!)}>Telefon va lokatsiyani ulashish</Button>}
              {!order.hasOpenComplaint && !order.objectedAt && !order.finishRequestedAt && <ChangeTime order={order} reload={loadOrder}/>}
            </div>}
          {order.address && <p className="break-words text-sm text-slate-700">Manzil: {order.address}</p>}
        {/* Client phone visibility (ONLY when backend sends phone) */}
        {isMaster && order.client?.phone && (
          <div className="flex flex-col gap-3 rounded-card border border-emerald-200 bg-emerald-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                Mijoz bilan bog‘lanish
              </p>
              <p className="mt-0.5 text-base font-bold text-emerald-950">
                {order.client.fullName} — <a href={'tel:'+order.client.phone}>{order.client.phone}</a>
              </p>
            </div>
            <a href={`tel:${order.client.phone}`} className="w-full sm:w-auto">
              <Button variant="primary" fullWidth leftIcon={<Phone className="h-4 w-4" />}>
                Qo‘ng‘iroq qilish
              </Button>
            </a>
          </div>
        )}

        {isMaster && order.client?.phone && order.locationLat != null && order.locationLng != null && (
          <p className="break-words text-sm font-medium text-slate-700">
            Mijoz lokatsiyasi · {order.locationLat}, {order.locationLng}
              <span className="mt-2 flex flex-wrap gap-4 font-bold text-primary-700">
                <a target="_blank" rel="noreferrer" href={'https://www.openstreetmap.org/?mlat='+order.locationLat+'&mlon='+order.locationLng+'#map=18/'+order.locationLat+'/'+order.locationLng}>📍 Xaritada ochish</a>
                <a target="_blank" rel="noreferrer" href={'https://www.google.com/maps/dir/?api=1&destination='+order.locationLat+','+order.locationLng}>🧭 Yo‘nalish olish</a>
              </span>
          </p>
        )}
        {isClientOwner && order.selectedMasterPhone && (
          <a className="flex min-h-11 flex-wrap items-center gap-2 rounded-xl bg-emerald-50 p-3 font-semibold text-emerald-900"
            href={`tel:${order.selectedMasterPhone}`}>
            <Phone size={18} /> Usta bilan bog‘lanish · {order.selectedMasterPhone}
          </a>
        )}

        <OrderPhotos orderId={order.id} images={order.images} detail />

        {/* Client lifecycle buttons */}
        {isClientOwner && openDirect && (
          <div className="space-y-3 border-t border-slate-100 pt-4">
            {!result && !pending && new URLSearchParams(window.location.search).get('directAction') === 'WAIT' &&
              <p role="status" className="text-sm font-semibold text-primary-700">Kutish davom etadi. So‘rov boshqa ustalarga yuborilmaydi.</p>}
            <p className="text-sm text-slate-600">{result ? 'Boshqa ustalarni ham qidiramizmi?' :
              pending ? 'Taklifni quyida ko‘rib chiqing yoki boshqa ustalarni qidiring.' : 'Usta javobini kutyapmiz. Xohlasangiz, umumiy qidiruvni boshlashingiz mumkin.'}</p>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Button variant="secondary" onClick={() => setDecision('BROADCAST')}>Boshqa ustalarni qidirish</Button>
              <Button variant="danger" onClick={() => setDecision('CANCEL')}>Bekor qilish</Button>
            </div>
          </div>
        )}
        {order.selectedOffer?.status === 'ACCEPTED' && (isClientOwner || isMaster) && (
          <WorkPanel key={[order.id,order.workRevision,order.status,order.hasOpenComplaint,order.finishRequestedAt,order.objectedAt,order.workStop].join('/')} order={order} owner={isClientOwner} reload={loadOrder} close={setCloseAction} />
        )}
        {isClientOwner && !direct && order.status === 'OPEN' && (
          <div className="flex flex-col gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <Button
              variant="danger"
              leftIcon={<XCircle className="h-4 w-4" />}
              onClick={() => setCloseAction('CANCELLED')}
            >
              Bekor qilish
            </Button>
          </div>
        )}
      </Card>

      {/* CLIENT: Offers List */}
      {(isClientOwner || role === 'ADMIN') && (
        <Card padding="lg" className="space-y-4">
          <h2 className="text-lg font-bold text-slate-900">
            Kelgan takliflar ({order.offers?.length ?? 0})
          </h2>

          {!order.offers || order.offers.length === 0 ? (
            <EmptyState
              title="Hozircha takliflar yo‘q"
              description={openDirect ? result || 'Usta javobini kutyapmiz.' : 'Tasdiqlangan ustalar e’loningizni ko‘rib, tez orada narx va vaqt taklif qilishadi.'}
              className="py-8"
            />
          ) : (
            <div className="space-y-3">
              {order.offers.map((offer) => (
                <div
                  key={offer.id}
                  className="flex flex-col gap-4 rounded-card border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-base font-bold text-slate-900">
                        {offer.master?.user.fullName ?? 'Usta'}
                        <ShieldCheck className="h-4 w-4 text-primary-600" />
                      </span>
                      <OfferStatusBadge status={offer.status} />
                      {offer.master && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                          {offer.master.ratingCount > 0
                            ? `${offer.master.ratingAvg.toFixed(1)} (${offer.master.ratingCount})`
                            : 'Yangi'}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                      <span className="font-extrabold text-primary-700">
                        {formatPriceUZS(offer.proposedPrice)}
                      </span>
                      <span className="text-slate-600">
                        Kelish vaqti: <strong>{offer.status==='ACCEPTED' && order.scheduledAt ? formatDateTime(order.scheduledAt) : offer.scheduledAt ? formatDateTime(offer.scheduledAt) : offer.estimatedArrival}</strong>
                      </span>
                    </div>

                    {offer.comment && (
                      <p className="text-sm text-slate-600">{offer.comment}</p>
                    )}
                  </div>

                  {isClientOwner && order.status === 'OPEN' && offer.status === 'PENDING' && (
                    <Button
                      variant="accent"
                      className="shrink-0 w-full sm:w-auto"
                      onClick={() => { setMatchCandidate(offer); }}
                    >
                      {direct ? 'Qabul qilish' : 'Shu ustani tanlash'}
                    </Button>
                  )}
                  {isClientOwner && openDirect && offer.status === 'PENDING' && (
                    <Button variant="danger" onClick={() => setDecision('REJECT')}>Rad etish</Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* CLIENT: Review Form after COMPLETED */}
      {isClientOwner && order.status === 'COMPLETED' && !reviewSubmitted && !order.review && (
        <div>
          <Button fullWidth onClick={() => setReviewOpen(true)}>Ustani baholash</Button>
          <Modal open={reviewOpen} onClose={() => { if (!submittingReview) setReviewOpen(false); }}
            title="Ustani baholang" description="Ish sifatiga 1 dan 5 gacha baho bering.">
          <form onSubmit={handleCreateReview} className="space-y-4">
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setRating(value)}
                  aria-pressed={value === rating}
                  aria-label={`${value} yulduz`}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-control border border-slate-200 bg-white hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                >
                  <Star
                    className={
                      value <= rating
                        ? 'h-6 w-6 fill-amber-400 text-amber-400'
                        : 'h-6 w-6 text-slate-300'
                    }
                  />
                </button>
              ))}
            </div>

            <Textarea
              label="Izoh (ixtiyoriy)"
              placeholder="Ish sifati va ustalarning muomalasi haqida yozing..."
              maxLength={1000}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
            />

            <div className="grid gap-2 sm:grid-cols-2">
              <Button type="submit" variant="primary" loading={submittingReview}>Baholash</Button>
              <Button type="button" variant="secondary" disabled={submittingReview} onClick={() => setReviewOpen(false)}>Keyinroq</Button>
            </div>
          </form>
          </Modal>
        </div>
      )}

      {/* MASTER: My Offer or Submit Offer Form */}
      {isMaster && (
        <Card padding="lg" className="space-y-4">
          <h2 className="text-lg font-bold text-slate-900">
            {myMasterOffer ? 'Sizning taklifingiz' : 'Taklif yuborish'}
          </h2>

          {myMasterOffer ? (
            <div className="space-y-2 rounded-card border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-lg font-extrabold text-primary-700">
                  {formatPriceUZS(myMasterOffer.proposedPrice)}
                </span>
                <OfferStatusBadge status={myMasterOffer.status} />
              </div>
              <p className="text-sm text-slate-700">
                Kelish vaqti: <strong>{order.scheduledAt ? formatDateTime(order.scheduledAt) : myMasterOffer.scheduledAt ? formatDateTime(myMasterOffer.scheduledAt) : myMasterOffer.estimatedArrival}</strong>
              </p>
              {myMasterOffer.comment && (
                <p className="text-sm text-slate-600">{myMasterOffer.comment}</p>
              )}
            </div>
          ) : user?.phoneVerifiedAt && user.masterProfile?.isAvailable && order.status === 'OPEN' && order.offersCount < order.maxOffers ? (
            <form onSubmit={handleCreateOffer} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Taklif narxi (so‘m)"
                  type="number"
                  min={1}
                  placeholder="Masalan: 150000"
                  value={proposedPrice}
                  onChange={(e) => setProposedPrice(e.target.value)}
                />
                {order && <ArrivalTime order={order} value={estimatedArrival} change={setEstimatedArrival} />}
              </div>
              <Textarea
                label="Izoh (ixtiyoriy)"
                placeholder="Mijozga qo‘shimcha ma’lumot yozing..."
                value={offerComment}
                onChange={(e) => setOfferComment(e.target.value)}
                rows={3}
              />
              <OfferPhoneConsent />
              <Button type="submit" variant="accent" size="lg" fullWidth loading={submittingOffer}>
                Taklif yuborish
              </Button>
              {openDirect && <Button type="button" variant="secondary" fullWidth
                onClick={() => setDecision('DECLINE')}>Rad etish</Button>}
            </form>
          ) : (
            <EmptyState
              title="Taklif yuborib bo‘lmaydi"
              description="E’lon yopilgan, muddati tugagan yoki maksimal takliflar soniga yetgan."
              className="py-6"
            />
          )}
        </Card>
      )}

      {openDirect && decision && (decision === 'DECLINE' ? isMaster : isClientOwner) && (
        <Modal open onClose={() => { if (!actionLoading) setDecision(null); }}
          title={decisions[decision][0]} description={decisions[decision][1]}
          footer={<>
            <Button fullWidth variant="secondary" disabled={actionLoading} onClick={() => setDecision(null)}>Ortga</Button>
            <Button fullWidth variant={decision === 'BROADCAST' ? 'accent' : 'danger'}
              loading={actionLoading} onClick={() => void submitDecision()}>Tasdiqlash</Button>
          </>}>
          <p className="text-sm font-semibold">{order.title}</p>
        </Modal>
      )}

      {matchCandidate && isClientOwner && <ServicePoint order={order} offer={matchCandidate}
        close={()=>setMatchCandidate(null)} reload={loadOrder} />}

      {/* Close Order Confirmation Modal */}
      <Modal
        open={Boolean(closeAction)}
        onClose={() => setCloseAction(null)}
        title={closeAction === 'COMPLETED' ? 'Ishni yakunlash' : 'E’lonni bekor qilish'}
        description={
          closeAction === 'COMPLETED'
            ? 'Ish sifatli bitganini tasdiqlaysizmi? Shundan so‘ng ustaga baho berishingiz mumkin.'
            : 'Haqiqatan ham ushbu e’lonni bekor qilmoqchimisiz?'
        }
        footer={
          <>
            <Button variant="secondary" fullWidth onClick={() => setCloseAction(null)}>
              Ortga
            </Button>
            <Button
              variant={closeAction === 'COMPLETED' ? 'primary' : 'danger'}
              fullWidth
              loading={actionLoading}
              onClick={() => void handleCloseOrder()}
            >
              Tasdiqlash
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          E’lon: <strong>{order.title}</strong>
        </p>
      </Modal>
    </div>
  );
}
