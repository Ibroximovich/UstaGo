import {useVisibleRefresh} from '@/utils/useVisibleRefresh';
import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Plus,
  RefreshCw,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  OrderStatusBadge,
  Skeleton,
} from '@/components/ui';
import { getMyOrders } from '@/services/orders.service';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/format';
import type { OrderItem, OrderStatus, PaginationMeta } from '@/types';

const statusTabs: Array<{ value: '' | OrderStatus; label: string }> = [
  { value: '', label: 'Barchasi' },
  { value: 'OPEN', label: 'Ochiq' },
  { value: 'MATCHED', label: 'Tanlangan' },
  { value: 'COMPLETED', label: 'Yakunlangan' },
  { value: 'EXPIRED', label: 'Muddati tugagan' },
  { value: 'CANCELLED', label: 'Bekor qilingan' },
];

export function MyOrdersPage() {
  const [statusFilter, setStatusFilter] = useState<'' | OrderStatus>('');
  const [page, setPage] = useState(1);
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getMyOrders({
        status: statusFilter || undefined,
        page,
        limit: 10,
      });
      setOrders(result.items);
      setPagination(result.pagination);
    } catch {
      setError('Buyurtmalaringizni yuklab bo‘lmadi. Qayta urinib ko‘ring.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);
  useVisibleRefresh(loadOrders);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Mening buyurtmalarim
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            E’lonlaringiz holati va ustalardan kelgan takliflarni kuzating
          </p>
        </div>

        <Link to="/orders/new" className="w-full sm:w-auto">
          <Button variant="accent" fullWidth leftIcon={<Plus className="h-4 w-4" />}>
            Yangi so‘rov
          </Button>
        </Link>
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {statusTabs.map((tab) => (
          <button
            key={tab.value || 'all'}
            type="button"
            onClick={() => {
              setStatusFilter(tab.value);
              setPage(1);
            }}
            className={cn(
              'min-h-[44px] rounded-full border px-4 text-sm font-semibold transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
              statusFilter === tab.value
                ? 'border-primary-600 bg-primary-600 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Skeleton key={idx} className="h-32 w-full rounded-card" />
          ))}
        </div>
      ) : error ? (
        <EmptyState
          title="Xatolik yuz berdi"
          description={error}
          action={
            <Button
              variant="primary"
              leftIcon={<RefreshCw className="h-4 w-4" />}
              onClick={() => void loadOrders()}
            >
              Qayta urinish
            </Button>
          }
        />
      ) : orders.length === 0 ? (
        <EmptyState
          title="Buyurtmalar topilmadi"
          description={
            statusFilter
              ? 'Bu holatda hozircha e’lonlaringiz yo‘q.'
              : 'Hali birorta e’lon yaratmagansiz. Birinchi so‘rovni qoldiring!'
          }
          action={
            <Link to="/orders/new">
              <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />}>
                So‘rov qoldirish
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <Card key={order.id} interactive className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-2 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <OrderStatusBadge status={order.status} />
                  {order.type === 'DIRECT' && <Badge variant="primary">Shaxsiy so‘rov</Badge>}
                  <Badge variant="primary">{order.category.name}</Badge>
                </div>

                <h2 className="text-lg font-bold text-slate-900">{order.title}</h2>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {order.area && order.area.region.name + ', '}{order.district}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                    <Users className="h-3.5 w-3.5 text-primary-500" />
                    Takliflar: {order.offersCount} / {order.maxOffers}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    Muddat: {formatDateTime(order.expiresAt)}
                  </span>
                </div>
              </div>

              <Link to={`/orders/${order.id}`} className="w-full sm:w-auto shrink-0">
                <Button
                  variant="secondary"
                  fullWidth
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Batafsil
                </Button>
              </Link>
            </Card>
          ))}

          {pagination && pagination.totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
              <p className="text-sm text-slate-600">
                Sahifa <strong>{pagination.page}</strong> / {pagination.totalPages}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pagination.page <= 1}
                  leftIcon={<ChevronLeft className="h-4 w-4" />}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Oldingi
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pagination.page >= pagination.totalPages}
                  rightIcon={<ChevronRight className="h-4 w-4" />}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Keyingi
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
