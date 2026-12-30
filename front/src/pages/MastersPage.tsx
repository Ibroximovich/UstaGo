import { AreaPicker } from '@/components/AreaPicker';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { MasterCard } from '@/components/masters/MasterCard';
import {
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  Skeleton,
} from '@/components/ui';
import { getCategories } from '@/services/categories.service';
import { getMasters } from '@/services/masters.service';
import type { Category, PaginationMeta, PublicMaster } from '@/types';

const PAGE_LIMIT = 12;

interface FilterDraft {
  search: string;
  categorySlug: string;
  regionCode: string;
  districtCode: string;
  isAvailable: boolean;
  minRating: string;
}

const minRatingOptions = [
  { value: '', label: 'Barcha reytinglar' },
  { value: '4.5', label: '4.5 va undan yuqori' },
  { value: '4', label: '4.0 va undan yuqori' },
  { value: '3', label: '3.0 va undan yuqori' },
];

export function MastersPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const urlFilters = useMemo<FilterDraft>(
    () => ({
      search: searchParams.get('search') ?? '',
      categorySlug: searchParams.get('categorySlug') ?? '',
      regionCode: searchParams.get('regionCode') ?? '',
      districtCode: searchParams.get('districtCode') ?? '',
      isAvailable: searchParams.get('isAvailable') === 'true',
      minRating: searchParams.get('minRating') ?? '',
    }),
    [searchParams],
  );

  const currentPage = Math.max(1, Number(searchParams.get('page') ?? '1') || 1);

  const [draft, setDraft] = useState<FilterDraft>(urlFilters);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [masters, setMasters] = useState<PublicMaster[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Sync draft when URL changes externally (e.g. clicking a category on HomePage)
  useEffect(() => {
    setDraft(urlFilters);
  }, [urlFilters]);

  useEffect(() => {
    let active = true;
    getCategories()
      .then((data) => {
        if (active) setCategories(data);
      })
      .catch(() => {
        // non-blocking for catalog
      });
    return () => {
      active = false;
    };
  }, []);

  const loadMasters = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getMasters({
        search: urlFilters.search || undefined,
        categorySlug: urlFilters.categorySlug || undefined,
        regionCode: urlFilters.regionCode || undefined,
        districtCode: urlFilters.districtCode || undefined,
        isAvailable: urlFilters.isAvailable ? true : undefined,
        minRating: urlFilters.minRating ? Number(urlFilters.minRating) : undefined,
        page: currentPage,
        limit: PAGE_LIMIT,
      });
      setMasters(result.items);
      setPagination(result.pagination);
    } catch {
      setError('Ustalar katalogini yuklab bo‘lmadi. Iltimos, qayta urinib ko‘ring.');
    } finally {
      setLoading(false);
    }
  }, [urlFilters, currentPage]);

  useEffect(() => {
    void loadMasters();
  }, [loadMasters]);

  const applyFilters = (next: FilterDraft, page = 1) => {
    const params = new URLSearchParams();
    if (next.search.trim()) params.set('search', next.search.trim());
    if (next.categorySlug) params.set('categorySlug', next.categorySlug);
    if (next.regionCode.trim()) params.set('regionCode', next.regionCode.trim());
    if (next.districtCode.trim()) params.set('districtCode', next.districtCode.trim());
    if (next.isAvailable) params.set('isAvailable', 'true');
    if (next.minRating) params.set('minRating', next.minRating);
    if (page > 1) params.set('page', String(page));
    setSearchParams(params);
    setMobileFilterOpen(false);
  };

  const resetFilters = () => {
    const cleared: FilterDraft = {
      search: '',
      categorySlug: '',
      regionCode: '',
      districtCode: '',
      isAvailable: false,
      minRating: '',
    };
    setDraft(cleared);
    setSearchParams(new URLSearchParams());
    setMobileFilterOpen(false);
  };

  const activeFiltersCount = [
    urlFilters.categorySlug,
    urlFilters.regionCode,
    urlFilters.districtCode,
    urlFilters.isAvailable ? '1' : '',
    urlFilters.minRating,
  ].filter(Boolean).length;

  const categoryOptions = [
    { value: '', label: 'Barcha kategoriyalar' },
    ...categories.map((c) => ({ value: c.slug, label: c.name })),
  ];

  const renderFilterFields = () => (
    <div className="space-y-4">
      <Select
        label="Kategoriya"
        value={draft.categorySlug}
        onChange={(e) => setDraft((prev) => ({ ...prev, categorySlug: e.target.value }))}
        options={categoryOptions}
      />

      <AreaPicker filter regionCode={draft.regionCode} codes={[draft.districtCode]}
        onChange={(regionCode, codes) => setDraft(prev => ({ ...prev, regionCode, districtCode: codes[0] ?? '' }))} />

      <Select
        label="Minimal reyting"
        value={draft.minRating}
        onChange={(e) => setDraft((prev) => ({ ...prev, minRating: e.target.value }))}
        options={minRatingOptions}
      />

      <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-control border border-slate-200 bg-slate-50 px-3.5 text-sm font-medium text-slate-800 hover:bg-slate-100">
        <input
          type="checkbox"
          checked={draft.isAvailable}
          onChange={(e) => setDraft((prev) => ({ ...prev, isAvailable: e.target.checked }))}
          className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
        />
        <span>Faqat bo‘sh ustalar</span>
      </label>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {/* Header & Search */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Ustalar katalogi
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {loading
              ? 'Yuklanmoqda...'
              : `${pagination.total} ta tasdiqlangan usta topildi`}
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            applyFilters(draft, 1);
          }}
          className="flex w-full gap-2 md:max-w-md"
        >
          <Input
            aria-label="Usta qidirish"
            placeholder="Ism yoki tavsif bo‘yicha qidirish..."
            value={draft.search}
            onChange={(e) => setDraft((prev) => ({ ...prev, search: e.target.value }))}
            leftAddon={<Search className="h-4 w-4" />}
          />
          <Button type="submit" variant="primary" className="shrink-0">
            Qidirish
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="shrink-0 lg:hidden"
            onClick={() => setMobileFilterOpen(true)}
            leftIcon={<SlidersHorizontal className="h-4 w-4" />}
            aria-label="Filtrlarni ochish"
          >
            {activeFiltersCount > 0 ? `(${activeFiltersCount})` : 'Filtr'}
          </Button>
        </form>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        {/* Desktop Sidebar Filters */}
        <aside className="hidden lg:block lg:col-span-1">
          <Card className="sticky top-24 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Filtrlar</h2>
              {(activeFiltersCount > 0 || urlFilters.search) && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-md px-2 text-xs font-semibold text-primary-600 hover:bg-primary-50"
                >
                  <X className="h-3.5 w-3.5" />
                  Tozalash
                </button>
              )}
            </div>

            {renderFilterFields()}

            <Button variant="primary" fullWidth onClick={() => applyFilters(draft, 1)}>
              Qo‘llash
            </Button>
          </Card>
        </aside>

        {/* Results */}
        <div className="lg:col-span-3 space-y-6">
          {loading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <Card key={index} className="space-y-4">
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-12 w-12 rounded-full" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                  </div>
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-11 w-full" />
                </Card>
              ))}
            </div>
          ) : error ? (
            <EmptyState
              title="Ma’lumotlarni yuklab bo‘lmadi"
              description={error}
              action={
                <Button
                  variant="primary"
                  leftIcon={<RefreshCw className="h-4 w-4" />}
                  onClick={() => void loadMasters()}
                >
                  Qayta urinish
                </Button>
              }
            />
          ) : masters.length === 0 ? (
            <EmptyState
              title="Mos ustalar topilmadi"
              description="Filtr shartlarini yumshatib ko‘ring yoki barcha ustalarni ko‘rish uchun filtrlarni tozalang."
              action={
                <Button variant="secondary" onClick={resetFilters}>
                  Filtrlarni tozalash
                </Button>
              }
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {masters.map((master) => (
                  <MasterCard key={master.id} master={master} />
                ))}
              </div>

              {/* Pagination */}
              {pagination.totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5">
                  <p className="text-sm text-slate-600">
                    Sahifa <strong>{pagination.page}</strong> / {pagination.totalPages}
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={pagination.page <= 1}
                      leftIcon={<ChevronLeft className="h-4 w-4" />}
                      onClick={() => applyFilters(urlFilters, pagination.page - 1)}
                    >
                      Oldingi
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={pagination.page >= pagination.totalPages}
                      rightIcon={<ChevronRight className="h-4 w-4" />}
                      onClick={() => applyFilters(urlFilters, pagination.page + 1)}
                    >
                      Keyingi
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Mobile Filter Bottom Sheet */}
      <Modal
        open={mobileFilterOpen}
        onClose={() => setMobileFilterOpen(false)}
        title="Filtrlar"
        description="Ustalarni kategoriya, tuman va reyting bo‘yicha saralang"
        footer={
          <>
            <Button variant="secondary" fullWidth onClick={resetFilters}>
              Tozalash
            </Button>
            <Button variant="primary" fullWidth onClick={() => applyFilters(draft, 1)}>
              Qo‘llash
            </Button>
          </>
        }
      >
        {renderFilterFields()}
      </Modal>
    </div>
  );
}
