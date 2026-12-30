import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Image as ImageIcon,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Card, EmptyState, Modal, Skeleton } from '@/components/ui';
import { resolveMediaUrl } from '@/config/env';
import { useAuth } from '@/context/AuthContext';
import { getMasterById } from '@/services/masters.service';
import { getMasterReviews } from '@/services/reviews.service';
import type { PaginationMeta, PublicMasterDetail, ReviewItem } from '@/types';

const REVIEWS_LIMIT = 5;

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('uz-UZ', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

function getInitials(fullName: string): string {
  return fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function MasterDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { isAuthenticated } = useAuth();

  const [master, setMaster] = useState<PublicMasterDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [reviewsPagination, setReviewsPagination] = useState<PaginationMeta | null>(null);
  const [loadingReviews, setLoadingReviews] = useState(false);

  const [previewImage, setPreviewImage] = useState<string | null>(null);

  const loadMaster = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getMasterById(id);
      setMaster(data);
    } catch {
      setError('Usta profilini yuklab bo‘lmadi yoki bunday usta mavjud emas.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  const loadReviews = useCallback(
    async (page: number, append: boolean) => {
      if (!id) return;
      setLoadingReviews(true);
      try {
        const result = await getMasterReviews(id, { page, limit: REVIEWS_LIMIT });
        setReviews((prev) => (append ? [...prev, ...result.items] : result.items));
        setReviewsPagination(result.pagination);
      } catch {
        // leave current reviews intact
      } finally {
        setLoadingReviews(false);
      }
    },
    [id],
  );

  useEffect(() => {
    void loadMaster();
    void loadReviews(1, false);
  }, [loadMaster, loadReviews]);

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <Skeleton className="h-10 w-36" />
        <Skeleton className="h-56 w-full rounded-card" />
        <Skeleton className="h-40 w-full rounded-card" />
      </div>
    );
  }

  if (error || !master) {
    return (
      <div className="mx-auto w-full max-w-xl px-4 py-16">
        <EmptyState
          title="Usta topilmadi"
          description={error ?? 'Ushbu usta profili mavjud emas.'}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link to="/masters">
                <Button variant="secondary" leftIcon={<ArrowLeft className="h-4 w-4" />}>
                  Katalogga qaytish
                </Button>
              </Link>
              <Button
                variant="primary"
                leftIcon={<RefreshCw className="h-4 w-4" />}
                onClick={() => void loadMaster()}
              >
                Qayta urinish
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  const firstCategoryId = master.categories[0]?.id;
  const general = firstCategoryId ? '/orders/new?categoryId=' + firstCategoryId : '/orders/new';
  const orderTarget = '/orders/new?targetMasterId=' + master.id + (firstCategoryId ? '&categoryId=' + firstCategoryId : '');

  const hasMoreReviews =
    reviewsPagination !== null && reviewsPagination.page < reviewsPagination.totalPages;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <Link to="/masters" className="inline-block">
        <Button variant="ghost" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />}>
          Ustalar katalogiga qaytish
        </Button>
      </Link>

      {/* Profile Header Card */}
      <Card padding="lg" className="space-y-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4 min-w-0">
            {resolveMediaUrl(master.user.avatarUrl) ? (
              <img
                src={resolveMediaUrl(master.user.avatarUrl) ?? undefined}
                alt={master.user.fullName}
                className="h-16 w-16 shrink-0 rounded-2xl border border-slate-200 object-cover sm:h-20 sm:w-20"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-primary-100 text-xl font-extrabold text-primary-700 sm:h-20 sm:w-20 sm:text-2xl">
                {getInitials(master.user.fullName) || 'U'}
              </div>
            )}

            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
                  {master.user.fullName}
                </h1>
                <Badge variant="primary" className="gap-1">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Tasdiqlangan
                </Badge>
                <Badge variant={master.isAvailable ? 'success' : 'neutral'} dot>
                  {master.isAvailable ? 'Bo‘sh' : 'Band'}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-slate-600">
                <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                  {master.ratingCount > 0 ? master.ratingAvg.toFixed(1) : 'Yangi'}
                  <span className="font-normal text-slate-500">
                    ({master.ratingCount} ta baho)
                  </span>
                </span>

                <span className="inline-flex items-center gap-1.5">
                  <Briefcase className="h-4 w-4 text-slate-400" />
                  {master.experienceYears} yil tajriba · {master.completedCount} ta bajarilgan buyurtma
                </span>
              </div>

              {master.categories.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {master.categories.map((category) => (
                    <Badge key={category.id} variant="primary">
                      {category.name}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          </div>

          {!master.isAvailable ? (
            <div className="space-y-2 text-sm">
              <p className="font-bold text-amber-800">Usta hozir band.</p>
              <Link className="block py-2 font-semibold text-primary-700" to="/masters">Boshqa ustalarni ko‘rish</Link>
              <Link className="block py-2 font-semibold text-primary-700" to={general}>Umumiy so‘rov qoldirish</Link>
            </div>
          ) : <Link
            to={isAuthenticated ? orderTarget : '/login'}
            state={!isAuthenticated ? { from: { pathname: orderTarget } } : undefined}
            className="w-full sm:w-auto shrink-0"
          >
            <Button
              variant="accent"
              size="lg"
              fullWidth
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              Ustaga murojaat qilish
            </Button>
          </Link>}
        </div>

        {/* Bio */}
        <div className="border-t border-slate-100 pt-5 space-y-2">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
            Usta haqida
          </h2>
          <p className="whitespace-pre-line text-sm text-slate-700 leading-relaxed">
            {master.bio || 'Bu usta hali o‘zi haqida batafsil ma’lumot qo‘shmagan.'}
          </p>
        </div>

        {/* Districts */}
        <div className="border-t border-slate-100 pt-5 space-y-2.5">
          <h2 className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-slate-500">
            <MapPin className="h-4 w-4" />
            Xizmat ko‘rsatadigan tumanlar
          </h2>
          {master.region && <p className="mb-2 text-sm text-slate-700">{master.region.name}</p>}
          {master.districts.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {master.districts.map((district) => (
                <Badge key={district} variant="neutral">
                  {district}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">Tumanlar ko‘rsatilmagan.</p>
          )}
        </div>
      </Card>

      {/* Portfolio */}
      <Card padding="lg" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <ImageIcon className="h-5 w-5 text-primary-600" />
            Portfolio
          </h2>
          <span className="text-xs font-semibold text-slate-500">
            {master.portfolioImages.length} ta rasm
          </span>
        </div>

        {master.portfolioImages.length === 0 ? (
          <EmptyState
            title="Portfolio rasmlari yo‘q"
            description="Usta hali bajarilgan ishlar rasmlarini yuklamagan."
            className="py-8"
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {master.portfolioImages.map((imgUrl, index) => (
              <button
                key={`${imgUrl}-${index}`}
                type="button"
                onClick={() => setPreviewImage(imgUrl)}
                className="group relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              >
                <img
                  src={resolveMediaUrl(imgUrl) ?? imgUrl}
                  alt={`${master.user.fullName} — ish namunasi ${index + 1}`}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                />
              </button>
            ))}
          </div>
        )}
      </Card>

      {/* Reviews */}
      <Card padding="lg" className="space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">
            Mijozlar baholari
          </h2>
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-sm font-bold text-amber-800">
            <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
            {master.ratingCount > 0 ? master.ratingAvg.toFixed(1) : '—'} ({master.ratingCount})
          </span>
        </div>

        {reviews.length === 0 && !loadingReviews ? (
          <EmptyState
            title="Hozircha baholar yo‘q"
            description="Buyurtma yakunlangach birinchi bahoni siz qoldirishingiz mumkin."
            className="py-8"
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {reviews.map((review) => (
              <article key={review.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="text-sm font-bold text-slate-900">
                      {review.client.fullName}
                    </span>
                    <div
                      className="flex items-center gap-0.5"
                      aria-label={`${review.rating} / 5 yulduz`}
                    >
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={
                            i < review.rating
                              ? 'h-3.5 w-3.5 fill-amber-400 text-amber-400'
                              : 'h-3.5 w-3.5 text-slate-200'
                          }
                        />
                      ))}
                    </div>
                  </div>
                  <span className="text-xs text-slate-500">{formatDate(review.createdAt)}</span>
                </div>

                {review.comment && (
                  <p className="text-sm text-slate-700 leading-relaxed">{review.comment}</p>
                )}
              </article>
            ))}
          </div>
        )}

        {hasMoreReviews && reviewsPagination && (
          <div className="flex justify-center pt-2">
            <Button
              variant="secondary"
              loading={loadingReviews}
              onClick={() => void loadReviews(reviewsPagination.page + 1, true)}
            >
              Yana yuklash
            </Button>
          </div>
        )}
      </Card>

      {/* Portfolio Image Preview Modal */}
      <Modal
        open={Boolean(previewImage)}
        onClose={() => setPreviewImage(null)}
        title="Ish namunasi"
        size="lg"
      >
        {previewImage && (
          <div className="flex items-center justify-center">
            <img
              src={resolveMediaUrl(previewImage) ?? previewImage}
              alt="Portfolio kattalashtirilgan rasm"
              className="max-h-[70vh] w-auto rounded-xl object-contain"
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
