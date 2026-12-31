import {ArrivalTime,arrival} from '@/components/ArrivalTime';
import {useVisibleRefresh} from '@/utils/useVisibleRefresh';
import { AreaPicker } from '@/components/AreaPicker';
import { OfferPhoneConsent } from '@/components/OfferPhoneConsent';
import { OrderPhotos } from '@/components/OrderPhotos';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Clock,
  MapPin,
  Phone,
  Power,
  RefreshCw,
  Ruler,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import { ApplicationStatus } from '@/components/masters/ApplicationStatus';
import { Link } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  OfferStatusBadge,
  OrderStatusBadge,
  Select,
  Skeleton,
  Textarea,
  VerificationStatusBadge,
} from '@/components/ui';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/services/api';
import {
  getMyMasterProfile,
  updateMyAvailability,
} from '@/services/masters.service';
import { createOffer, getMyOffers, withdrawOffer } from '@/services/offers.service';
import { requestLocation } from '@/services/location';
import { getOrdersFeed } from '@/services/orders.service';
import { cn } from '@/utils/cn';
import { formatDateTime, formatPriceUZS, preferredTimeLabels } from '@/utils/format';
import type {
  MyOfferItem,
  OrderItem,
  OwnMasterProfile,
} from '@/types';

type TabKey = 'feed' | 'offers';

export function MasterDashboardPage() {
  const { user, refreshMe } = useAuth();
  const toast = useToast();

  const [tab, setTab] = useState<TabKey>('feed');
  const [profile, setProfile] = useState<OwnMasterProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [togglingAvailability, setTogglingAvailability] = useState(false);

  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');

  // Feed state
  const [feedRegion, setFeedRegion] = useState('');
  const [feedDistrict, setFeedDistrict] = useState('');
  const [feedCategoryId, setFeedCategoryId] = useState('');
  const [feedOrders, setFeedOrders] = useState<OrderItem[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);

  // My offers state
  const [myOffers, setMyOffers] = useState<MyOfferItem[]>([]);
  const [loadingOffers, setLoadingOffers] = useState(false);
  const [offersError, setOffersError] = useState<string | null>(null);

  // Modals
  const [offerOrder, setOfferOrder] = useState<OrderItem | null>(null);
  const [proposedPrice, setProposedPrice] = useState('');
  const [estimatedArrival, setEstimatedArrival] = useState('');
  const [offerComment, setOfferComment] = useState('');
  const [submittingOffer, setSubmittingOffer] = useState(false);

  const [withdrawTarget, setWithdrawTarget] = useState<MyOfferItem | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoadingProfile(true);
    try {
      const p = await getMyMasterProfile();
      setProfile(p);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Profilni yuklab bo‘lmadi.');
    } finally {
      setLoadingProfile(false);
    }
  }, [toast]);

  const loadFeed = useCallback(async () => {
    if (!profile?.isAvailable || profile.verificationStatus !== 'APPROVED') { setFeedOrders([]); return; }
    setLoadingFeed(true);
    setFeedError(null);
    try {
      const result = await getOrdersFeed({
        regionCode: feedRegion || undefined,
        districtCode: feedDistrict || undefined,
        categoryId: feedCategoryId || undefined,
        page: 1,
        limit: 20,
      });
      setFeedOrders(result.items);
    } catch (err) {
      setFeedError(err instanceof ApiError ? err.message : 'Lentani yuklab bo‘lmadi.');
    } finally {
      setLoadingFeed(false);
    }
  }, [profile, feedRegion, feedDistrict, feedCategoryId]);

  const loadMyOffers = useCallback(async () => {
    setLoadingOffers(true);
    setOffersError(null);
    try {
      const result = await getMyOffers({ page: 1, limit: 20 });
      setMyOffers(result.items);
    } catch (err) {
      setOffersError(err instanceof ApiError ? err.message : 'Takliflarni yuklab bo‘lmadi.');
    } finally {
      setLoadingOffers(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    if (!profile) return;
    if (tab === 'feed') {
      void loadFeed();
    } else {
      void loadMyOffers();
    }
  }, [profile, tab, loadFeed, loadMyOffers]);

  useEffect(() => {
    if (profile?.verificationStatus !== 'PENDING') return;
    const refresh = () => {
      if (document.hidden) return;
      void getMyMasterProfile().then(current => {
        if (current.revision !== profile.revision) { setProfile(current); void refreshMe(); }
      }).catch(() => {});
    };
    const interval = window.setInterval(refresh, 60000);
    window.addEventListener('focus', refresh);
    return () => { window.clearInterval(interval); window.removeEventListener('focus', refresh); };
  }, [profile, refreshMe]);

  useVisibleRefresh(useCallback(()=>{
    if(profile) void (tab==='feed'?loadFeed():loadMyOffers());
  },[profile,tab,loadFeed,loadMyOffers]));
  const updateLocation = async () => {
    if (!profile?.isAvailable || locating || togglingAvailability) return;
    setLocating(true);
    try {
      const point = await requestLocation();
      const updated = await updateMyAvailability(true, point);
      setProfile(updated);
      setLocationMessage(point ? 'Lokatsiya yangilandi' : 'Lokatsiya olinmadi. Xizmat tumanlaringiz ishlatiladi.');
    } catch {
      setLocationMessage('Lokatsiya saqlanmadi. Qayta urinib ko‘ring.');
    } finally {
      setLocating(false);
    }
  };

  const handleToggleAvailability = async () => {
    if (!profile || profile.verificationStatus !== 'APPROVED') return;
    setTogglingAvailability(true);
    try {
      const updated = await updateMyAvailability(!profile.isAvailable);
      setProfile(updated);
      setLocationMessage(updated.isAvailable
        ? 'Xizmat hududingizda 50 km ichidagi e’lonlarni saralash uchun lokatsiyangizni yuboring. GPS ixtiyoriy.'
        : '');
      await refreshMe();
      toast.success(
        updated.isAvailable ? 'Holatingiz: Bo‘sh (buyurtma qabul qilasiz)' : 'Holatingiz: Band',
      );
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Holatni o‘zgartirib bo‘lmadi.');
    } finally {
      setTogglingAvailability(false);
    }
  };

  const handleSubmitOffer = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!offerOrder) return;
    const priceNum = Number(proposedPrice);
    if (!priceNum || priceNum <= 0) {
      toast.error('To‘g‘ri narx kiriting (0 dan katta).');
      return;
    }
    const time=arrival(offerOrder,estimatedArrival);
    if (!time) {
      toast.error('Kelajakdagi kelish vaqtini kiriting.');
      return;
    }

    setSubmittingOffer(true);
    try {
      await createOffer(offerOrder.id, {
        sharePhone: new FormData(event.currentTarget).has('sharePhone'),
        proposedPrice: priceNum,
        ...time,
        ...(offerComment.trim() ? { comment: offerComment.trim() } : {}),
      });
      toast.success('Taklifingiz muvaffaqiyatli yuborildi!');
      setOfferOrder(null);
      setProposedPrice('');
      setEstimatedArrival('');
      setOfferComment('');
      await loadFeed();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Taklif yuborishda xatolik.');
    } finally {
      setSubmittingOffer(false);
    }
  };

  const handleWithdrawOffer = async () => {
    if (!withdrawTarget) return;
    setWithdrawing(true);
    try {
      await withdrawOffer(withdrawTarget.id);
      toast.info('Taklifingiz bekor qilindi.');
      setWithdrawTarget(null);
      await loadMyOffers();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Taklifni bekor qilib bo‘lmadi.');
    } finally {
      setWithdrawing(false);
    }
  };

  if (loadingProfile) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-5">
        <Skeleton className="h-24 w-full rounded-card" />
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-40 w-full rounded-card" />
      </div>
    );
  }

  const isApproved = profile?.verificationStatus === 'APPROVED';

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {/* Header + Availability Toggle */}
      <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Usta kabineti
            </h1>
            {profile && <VerificationStatusBadge status={profile.verificationStatus} />}
            {isApproved && <span className="text-sm">{profile?.isAvailable ? 'Hozir bo‘sh' : 'Hozir band'}</span>}
          </div>
          <p className="text-sm text-slate-600">
            Yangi e’lonlarga taklif yuboring va holatingizni boshqaring
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={profile?.isAvailable ? 'primary' : 'secondary'}
            disabled={!isApproved || locating}
            loading={togglingAvailability}
            leftIcon={<Power className="h-4 w-4" />}
            onClick={() => void handleToggleAvailability()}
          >
            {profile?.isAvailable ? 'Bandman' : 'Bo‘shman'}
          </Button>
          <Link to="/master/profile">
            <Button variant="secondary">Profilni tahrirlash</Button>
          </Link>
        </div>
      </Card>

      {isApproved && profile?.isAvailable && (
        <Card padding="sm" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p role="status" className="text-sm text-slate-600">
            {locationMessage || 'Yaqin atrofdagi e’lonlar uchun lokatsiyangizni yangilang.'}
          </p>
          <Button variant="secondary" className="shrink-0" leftIcon={<MapPin size={17} />}
            loading={locating} disabled={togglingAvailability} onClick={() => void updateLocation()}>
            Lokatsiyani yangilash
          </Button>
        </Card>
      )}

      {profile && <>
        <ApplicationStatus profile={profile} />
        <Card className="space-y-3">
          <h2 className="font-bold">Ish natijalari</h2>
          <div className="grid grid-cols-3 gap-2 text-sm">
            {[[profile.ratingAvg.toFixed(1), 'Reyting'], [profile.ratingCount, 'Baholar'], [profile.completedCount, 'Bajarilgan ishlar']].map(([value,label]) =>
              <div key={label} className="rounded-xl bg-slate-50 p-2"><strong className="block text-xl">{value}</strong>{label}</div>)}
          </div>
          <details><summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">Mijozlar izohlari</summary>
            {(profile.reviews ?? []).filter(r => r.comment).map(r => <p key={r.id} className="break-words py-2 text-sm">{r.client.fullName} · {r.rating}/5 — {r.comment}</p>)}
            {!profile.reviews?.some(r=>r.comment) && <p className="text-sm text-slate-500">Hozircha izohlar yo‘q.</p>}
          </details>
        </Card>
      </>}

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setTab('feed')}
          className={cn(
            'min-h-[44px] rounded-control px-4 text-sm font-bold transition-colors',
            tab === 'feed'
              ? 'bg-primary-600 text-white'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50',
          )}
        >
          Yangi e’lonlar
        </button>
        <button
          type="button"
          onClick={() => setTab('offers')}
          className={cn(
            'min-h-[44px] rounded-control px-4 text-sm font-bold transition-colors',
            tab === 'offers'
              ? 'bg-primary-600 text-white'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50',
          )}
        >
          Mening takliflarim
        </button>
      </div>

      {/* Feed Tab */}
      {tab === 'feed' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select
              aria-label="Kategoriya bo‘yicha filtr"
              value={feedCategoryId}
              onChange={(e) => setFeedCategoryId(e.target.value)}
              options={[
                { value: '', label: 'Barcha kategoriyalarim' },
                ...(profile?.categories ?? []).filter(c => c.isActive !== false).map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
            <AreaPicker filter regionCode={feedRegion} codes={[feedDistrict]}
              onChange={(region, codes) => { setFeedRegion(region); setFeedDistrict(codes[0] ?? ''); }} />
            <Button
              variant="secondary"
              disabled={!isApproved}
              leftIcon={<RefreshCw className="h-4 w-4" />}
              onClick={() => void loadFeed()}
            >
              Yangilash
            </Button>
          </div>

          {!isApproved ? (
            <EmptyState
              title="Lenta hozircha yopiq"
              description="Profilingiz tasdiqlangach, kategoriyalaringizga mos yangi buyurtmalar shu yerda ko‘rinadi."
            />
          ) : !profile?.isAvailable ? (
            <EmptyState title="Hozir band holatidasiz" description="Yangi buyurtmalarni ko‘rish uchun «Bo‘shman» tugmasini bosing." />
          ) : loadingFeed ? (
            <div className="space-y-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-36 w-full rounded-card" />
              ))}
            </div>
          ) : feedError ? (
            <EmptyState
              title="Lentani yuklab bo‘lmadi"
              description={feedError}
              action={
                <Button variant="primary" onClick={() => void loadFeed()}>
                  Qayta urinish
                </Button>
              }
            />
          ) : feedOrders.length === 0 ? (
            <EmptyState
              title="Mos yangi e’lonlar yo‘q"
              description="Profilingizda kategoriyalar tanlanganligini tekshiring yoki birozdan so‘ng yangilang."
              action={
                <Link to="/master/profile">
                  <Button variant="secondary">Kategoriyalarni sozlash</Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-4">
              {feedOrders.map((order) => {
                const isFull = order.offersCount >= order.maxOffers;
                return (
                  <Card key={order.id} className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <OrderStatusBadge status={order.status} />
                        {order.type === 'DIRECT' && <Badge variant="primary">Shaxsiy so‘rov</Badge>}
                        <Badge variant="primary">{order.category.name}</Badge>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-700">
                        <Users className="h-3.5 w-3.5 text-primary-600" />
                        {order.offersCount} / {order.maxOffers}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-lg font-bold text-slate-900">{order.title}</h3>
                      {order.description && (
                        <p className="mt-1 whitespace-pre-line break-words text-sm text-slate-600">
                          {order.description}
                        </p>
                      )}
                    </div>

                    <OrderPhotos orderId={order.id} images={order.images} />
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {order.area && order.area.region.name + ', '}{order.district}
                      </span>
                      {order.distanceKm != null && (
                        <span className="inline-flex items-center gap-1 font-semibold text-primary-700">
                          <Ruler className="h-3.5 w-3.5" />
                          Sizdan taxminan {String(order.distanceKm).replace('.', ',')} km
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {order.requestedAt ? formatDateTime(order.requestedAt) : preferredTimeLabels[order.preferredTime]}
                      </span>
                      <span>Muddat: {formatDateTime(order.expiresAt)}</span>
                    </div>

                    <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
                      {order.myOffer ? (
                        <div className="flex items-center gap-2 text-sm">
                          <OfferStatusBadge status={order.myOffer.status} />
                          <span className="font-semibold text-slate-700">
                            {formatPriceUZS(order.myOffer.proposedPrice)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">
                          Mijoz raqami faqat siz tanlanganingizda ochiladi
                        </span>
                      )}

                      <div className="flex flex-wrap gap-2">
                        {!order.myOffer && !isFull && (
                          <Button
                            variant="accent"
                            size="sm"
                            leftIcon={<Send className="h-4 w-4" />}
                            onClick={() => {setEstimatedArrival('');setOfferOrder(order);}}
                              disabled={!user?.phoneVerifiedAt || !profile?.isAvailable}
                          >
                            {order.type === 'DIRECT' ? 'Taklif yuborish' : 'Taklif berish'}
                          </Button>
                        )}
                        {(order.myOffer || order.type === 'DIRECT') && (
                          <Link to={`/orders/${order.id}`}>
                            <Button
                              variant="secondary"
                              size="sm"
                              rightIcon={<ArrowRight className="h-4 w-4" />}
                            >
                              Batafsil
                            </Button>
                          </Link>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* My Offers Tab */}
      {tab === 'offers' && (
        <div className="space-y-4">
          {loadingOffers ? (
            <div className="space-y-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-32 w-full rounded-card" />
              ))}
            </div>
          ) : offersError ? (
            <EmptyState
              title="Takliflarni yuklab bo‘lmadi"
              description={offersError}
              action={
                <Button variant="primary" onClick={() => void loadMyOffers()}>
                  Qayta urinish
                </Button>
              }
            />
          ) : myOffers.length === 0 ? (
            <EmptyState
              title="Hali taklif yubormagansiz"
              description="Yangi e’lonlar bo‘limiga o‘tib birinchi taklifingizni yuboring."
              action={
                <Button variant="primary" onClick={() => setTab('feed')}>
                  Lentaga o‘tish
                </Button>
              }
            />
          ) : (
            myOffers.map((offer) => (
              <Card key={offer.id} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <OfferStatusBadge status={offer.status} />
                    <OrderStatusBadge status={offer.order.status} />
                    {offer.order.type === 'DIRECT' && <Badge variant="primary">Shaxsiy so‘rov</Badge>}
                    <Badge variant="primary">{offer.order.category.name}</Badge>
                  </div>
                  <span className="text-base font-extrabold text-primary-700">
                    {formatPriceUZS(offer.proposedPrice)}
                  </span>
                </div>

                <div>
                  <h3 className="text-base font-bold text-slate-900">{offer.order.title}</h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {offer.order.district} • Kelish vaqti: {offer.scheduledAt ? formatDateTime(offer.scheduledAt) : offer.estimatedArrival}
                  </p>
                </div>

                {offer.order.client.phone && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm">
                    <span className="font-semibold text-emerald-900">
                      {offer.order.client.fullName}: {offer.order.client.phone}
                    </span>
                    <a href={`tel:${offer.order.client.phone}`}>
                      <Button variant="primary" size="sm" leftIcon={<Phone className="h-3.5 w-3.5" />}>
                        Qo‘ng‘iroq
                      </Button>
                    </a>
                  </div>
                )}

                <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
                  {offer.status === 'PENDING' && (
                    <Button
                      variant="danger"
                      size="sm"
                      leftIcon={<Trash2 className="h-4 w-4" />}
                      onClick={() => setWithdrawTarget(offer)}
                    >
                      Bekor qilish
                    </Button>
                  )}
                  <Link to={`/orders/${offer.orderId}`}>
                    <Button variant="secondary" size="sm">
                      Buyurtmani ko‘rish
                    </Button>
                  </Link>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {/* Submit Offer Modal */}
      <Modal
        open={Boolean(offerOrder)}
        onClose={() => setOfferOrder(null)}
        title="Taklif yuborish"
        description={offerOrder?.title}
        footer={
          <>
            <Button variant="secondary" fullWidth onClick={() => setOfferOrder(null)}>
              Bekor qilish
            </Button>
            <Button
              type="submit"
              form="feed-offer-form"
              variant="accent"
              fullWidth
              loading={submittingOffer}
            >
              Yuborish
            </Button>
          </>
        }
      >
        <form id="feed-offer-form" onSubmit={handleSubmitOffer} className="space-y-4">
          <Input
            label="Taklif narxi (so‘m)"
            type="number"
            min={1}
            placeholder="Masalan: 120000"
            value={proposedPrice}
            onChange={(e) => setProposedPrice(e.target.value)}
          />
          {offerOrder && <ArrivalTime order={offerOrder} value={estimatedArrival} change={setEstimatedArrival} />}
          <Textarea
            label="Izoh (ixtiyoriy)"
            placeholder="Ish haqida qisqa izoh..."
            value={offerComment}
            onChange={(e) => setOfferComment(e.target.value)}
            rows={3}
          />
          <OfferPhoneConsent />
        </form>
      </Modal>

      {/* Withdraw Offer Confirm Modal */}
      <Modal
        open={Boolean(withdrawTarget)}
        onClose={() => setWithdrawTarget(null)}
        title="Taklifni bekor qilish"
        description="Haqiqatan ham ushbu taklifni bekor qilmoqchimisiz?"
        footer={
          <>
            <Button variant="secondary" fullWidth onClick={() => setWithdrawTarget(null)}>
              Ortga
            </Button>
            <Button
              variant="danger"
              fullWidth
              loading={withdrawing}
              onClick={() => void handleWithdrawOffer()}
            >
              Ha, bekor qilaman
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          E’lon: <strong>{withdrawTarget?.order.title}</strong>
        </p>
      </Modal>
    </div>
  );
}
