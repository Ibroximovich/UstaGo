import { AreaPicker } from '@/components/AreaPicker';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  ClipboardList,
  FolderPlus,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  UserCheck,
  Users,
} from 'lucide-react';
import { actions, ModerationCard } from '@/components/masters/ModerationCard';
import { ComplaintList } from '@/components/ComplaintList';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  OrderStatusBadge,
  Select,
  Skeleton,
  Textarea,
  VerificationStatusBadge,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
  getAdminMasters,
  getAdminOrders,
  getAdminStats,
  getAdminUsers,
  updateAdminUserStatus,
  verifyAdminMaster,
} from '@/services/admin.service';
import { ApiError } from '@/services/api';
import { createCategory, getCategories } from '@/services/categories.service';
import { getCategoryIcon } from '@/utils/categoryIcon';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/format';
import type {
  AdminMasterItem,
  AdminOrderItem,
  AdminStats,
  Category,
  OrderStatus,
  UserRole, AdminUserItem, PaginatedResult,
  VerificationStatus, Decision,
} from '@/types';

type AdminTab = 'complaints' | 'masters' | 'orders' | 'users' | 'categories';

const userRoles: Record<UserRole, string> = { CLIENT: 'Mijoz', MASTER: 'Usta', ADMIN: 'Admin' };
const initialFilters = { page: 1, search: '', role: '' as '' | UserRole, hasMasterProfile: '', isActive: '' };

function toKebabSlug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[’‘'`]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

type Filter = '' | VerificationStatus | 'OVERDUE';
const masterStatusOptions = [
  { value: '', label: 'Barcha arizalar' },
  { value: 'PENDING', label: 'Tekshirilmoqda' },
  { value: 'OVERDUE', label: '48 soatdan oshgan' },
  { value: 'APPROVED', label: 'Tasdiqlangan' },
  { value: 'REJECTED', label: 'Rad etilgan' },
  { value: 'BLOCKED', label: 'Bloklangan' },
];

const orderStatusOptions = [
  { value: '', label: 'Barcha holatlar' },
  { value: 'OPEN', label: 'Ochiq (OPEN)' },
  { value: 'MATCHED', label: 'Tanlangan (MATCHED)' },
  { value: 'COMPLETED', label: 'Yakunlangan (COMPLETED)' },
  { value: 'EXPIRED', label: 'Muddati tugagan (EXPIRED)' },
  { value: 'CANCELLED', label: 'Bekor qilingan (CANCELLED)' },
];

export function AdminDashboardPage() {
  const { user: currentAdmin } = useAuth();
  const toast = useToast();

  const [tab, setTab] = useState<AdminTab>(new URLSearchParams(window.location.search).has('complaint')?'complaints':'masters');

  // Stats
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);

  // Categories
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(false);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [catIcon, setCatIcon] = useState('');
  const [creatingCat, setCreatingCat] = useState(false);

  const [params, setParams] = useSearchParams();
  const profileId = params.get('application') || undefined;
  // Masters moderation
  const [masterStatus, setMasterStatus] = useState<Filter>('');
  const [page,setPage] = useState(1);
  const [pages,setPages] = useState(1);
  const masterRequest = React.useRef(0);
  const [masterSearch, setMasterSearch] = useState('');
  const [masters, setMasters] = useState<AdminMasterItem[]>([]);
  const [loadingMasters, setLoadingMasters] = useState(false);
  const [mastersError, setMastersError] = useState<string | null>(null);

  // Verify modal
  const [verifyModal, setVerifyModal] = useState<{
    master: AdminMasterItem;
    status: Decision;
  } | null>(null);
  const [verifyReason, setVerifyReason] = useState('');
  const [verifyReasonError, setVerifyReasonError] = useState<string | undefined>();
  const [verifying, setVerifying] = useState(false);

  // Orders supervision
  const [orderStatus, setOrderStatus] = useState<'' | OrderStatus>('');
  const [orderCategoryId, setOrderCategoryId] = useState('');
  const [orderRegion, setOrderRegion] = useState('');
  const [orderDistrict, setOrderDistrict] = useState('');
  const [attentionOnly,setAttentionOnly]=useState(false);
  const [unansweredOnly, setUnansweredOnly] = useState(false);
  const [orders, setOrders] = useState<AdminOrderItem[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  // User status modal
  const [userActionTarget, setUserActionTarget] = useState<AdminUserItem | null>(null);
  const [updatingUser, setUpdatingUser] = useState(false);

  const loadStats = useCallback(async () => {
    setLoadingStats(true);
    setStatsError(null);
    try {
      const data = await getAdminStats();
      setStats(data);
    } catch (err) {
      setStatsError(err instanceof ApiError ? err.message : 'Statistikani yuklab bo‘lmadi.');
    } finally {
      setLoadingStats(false);
    }
  }, []);

  const loadCategories = useCallback(async () => {
    setLoadingCategories(true);
    setCategoriesError(null);
    try {
      const data = await getCategories();
      setCategories(data);
    } catch (err) {
      setCategoriesError(
        err instanceof ApiError ? err.message : 'Kategoriyalarni yuklab bo‘lmadi.',
      );
      toast.error('Kategoriyalarni yuklab bo‘lmadi.');
    } finally {
      setLoadingCategories(false);
    }
  }, [toast]);

  const loadMasters = useCallback(async () => {
    const request = ++masterRequest.current;
    setLoadingMasters(true);
    setMastersError(null);
    try {
      const result = await getAdminMasters({
        profileId,
        status: profileId ? undefined : masterStatus || undefined,
        search: profileId ? undefined : masterSearch.trim() || undefined,
        page,
        limit: 12,
      });
      if (request !== masterRequest.current) return;
      setPages(result.pagination.totalPages);
      if (page > Math.max(1,result.pagination.totalPages)) setPage(Math.max(1,result.pagination.totalPages));
      setMasters(result.items);
    } catch (err) {
      if (request !== masterRequest.current) return;
      setMastersError(err instanceof ApiError ? err.message : 'Ustalarni yuklab bo‘lmadi.');
    } finally {
      if (request === masterRequest.current) setLoadingMasters(false);
    }
  }, [masterStatus, masterSearch, page, profileId]);

  const loadOrders = useCallback(async () => {
    setLoadingOrders(true);
    setOrdersError(null);
    try {
      const result = await getAdminOrders({
        status: orderStatus || undefined,
        categoryId: orderCategoryId || undefined,
        regionCode: orderRegion || undefined,
        districtCode: orderDistrict || undefined,
        attentionOnly,
        unansweredOnly: unansweredOnly ? true : undefined,
        page: 1,
        limit: 50,
      });
      setOrders(result.items);
    } catch (err) {
      setOrdersError(err instanceof ApiError ? err.message : 'Buyurtmalarni yuklab bo‘lmadi.');
    } finally {
      setLoadingOrders(false);
    }
  }, [orderStatus, orderCategoryId, orderRegion, orderDistrict, unansweredOnly, attentionOnly]);

  useEffect(() => {
    void loadStats();
    void loadCategories();
    void loadOrders();
  }, [loadStats, loadCategories, loadOrders]);

  useEffect(() => {
    void loadMasters();
    const timer = setInterval(() => {
      if (!document.hidden && tab === 'masters') void loadMasters();
    }, 60000);
    return () => clearInterval(timer);
  }, [loadMasters, tab]);

  const [filters, setFilters] = useState(initialFilters);
  const [users, setUsers] = useState<PaginatedResult<AdminUserItem> | null>(null);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [usersError, setUsersError] = useState(false);
  const userRequest = React.useRef(0);
  const loadUsers = useCallback(async () => {
    const request = ++userRequest.current;
    setLoadingUsers(true);
    setUsersError(false);
    try {
      const result = await getAdminUsers({
        page: filters.page, limit: 10, search: filters.search.trim(), role: filters.role || undefined,
        hasMasterProfile: filters.hasMasterProfile ? filters.hasMasterProfile === 'true' : undefined,
        isActive: filters.isActive ? filters.isActive === 'true' : undefined,
      });
      if (request !== userRequest.current) return;
      const last = Math.max(result.pagination.totalPages, 1);
      if (filters.page > last) setFilters(previous => ({ ...previous, page: last }));
      setUsers(result);
    } catch {
      if (request === userRequest.current) setUsersError(true);
    } finally {
      if (request === userRequest.current) setLoadingUsers(false);
    }
  }, [filters]);

  useEffect(() => {
    if (tab !== 'users') return;
    const timer = window.setTimeout(() => void loadUsers(), 180);
    return () => { clearTimeout(timer); userRequest.current++; };
  }, [tab, loadUsers]);

  const filterBy = (patch: Partial<typeof filters>) => setFilters(previous => ({ ...previous, ...patch, page: 1 }));

  const handleConfirmVerify = async () => {
    if (!verifyModal) return;
    if (['BLOCKED','REJECTED'].includes(verifyModal.status) && !verifyReason.trim()) {
      setVerifyReasonError('Qaror sababini kiriting.');
      return;
    }
    setVerifying(true);
    try {
      await verifyAdminMaster(verifyModal.master.id, {
        status: verifyModal.status,
        revision: verifyModal.master.revision,
        ...(verifyReason.trim() ? { reason: verifyReason.trim() } : {}),
      });
      toast.success(
        'Qaror saqlandi.',
      );
      setVerifyModal(null);
      setVerifyReason('');
      await Promise.all([loadMasters(), loadStats()]);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'STALE_DECISION') {
        setVerifyModal(null);
        await loadMasters();
      }
      toast.error(err instanceof ApiError ? err.message : 'Holatni o‘zgartirishda xatolik.');
    } finally {
      setVerifying(false);
    }
  };

  const handleConfirmUserStatus = async () => {
    if (!userActionTarget) return;
    setUpdatingUser(true);
    try {
      const nextActive = !userActionTarget.isActive;
      await updateAdminUserStatus(userActionTarget.id, { isActive: nextActive });
      toast.success(
        nextActive ? 'Foydalanuvchi faollashtirildi.' : 'Foydalanuvchi bloklandi.',
      );
      setUserActionTarget(null);
      await Promise.all([loadUsers(), loadMasters(), loadOrders(), loadStats()]);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Foydalanuvchi holatini o‘zgartirib bo‘lmadi.');
    } finally {
      setUpdatingUser(false);
    }
  };

  const handleCreateCategory = async (event: React.FormEvent) => {
    event.preventDefault();
    if (catName.trim().length < 2) {
      toast.error('Kategoriya nomi kamida 2 ta belgi bo‘lsin.');
      return;
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(catSlug.trim())) {
      toast.error('Slug faqat kichik lotin harflari, raqam va chiziqcha (-) dan iborat bo‘lsin.');
      return;
    }

    setCreatingCat(true);
    try {
      await createCategory({
        name: catName.trim(),
        slug: catSlug.trim(),
        icon: catIcon.trim() || null,
      });
      toast.success('Yangi kategoriya qo‘shildi!');
      setCatName('');
      setCatSlug('');
      setSlugTouched(false);
      setCatIcon('');
      await loadCategories();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Kategoriya yaratishda xatolik.');
    } finally {
      setCreatingCat(false);
    }
  };

  const tabs: Array<{ key: AdminTab; label: string; icon: typeof Users }> = [
    { key: 'masters', label: 'Ustalar', icon: UserCheck },
    { key: 'orders', label: 'Buyurtmalar', icon: ClipboardList },
    { key: 'complaints', label: 'Shikoyatlar', icon: ClipboardList },
    { key: 'users', label: 'Foydalanuvchilar', icon: Users },
    { key: 'categories', label: 'Kategoriyalar', icon: FolderPlus },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-primary-600" />
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Admin boshqaruv paneli
            </h1>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Ustalarni tasdiqlash, buyurtmalarni nazorat qilish va kategoriyalarni boshqarish
          </p>
        </div>

        <Button
          variant="secondary"
          leftIcon={<RefreshCw className="h-4 w-4" />}
          onClick={() => {
            if (tab === 'users') void loadUsers();
            void loadStats();
            void loadMasters();
            void loadOrders();
            void loadCategories();
          }}
        >
          Yangilash
        </Button>
      </div>

      {/* KPI Metrics */}
      {loadingStats ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-card" />
          ))}
        </div>
      ) : statsError ? (
        <EmptyState
          title="Statistikani yuklab bo‘lmadi"
          description={statsError}
          action={<Button onClick={() => void loadStats()}>Qayta urinish</Button>}
        />
      ) : stats ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Foydalanuvchilar
            </p>
            <p className="text-3xl font-extrabold text-slate-900">{stats.usersCount}</p>
            <p className="text-xs text-slate-500">Jami ro‘yxatdan o‘tganlar</p>
          </Card>

          <Card className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Reviewlar
            </p>
            <p className="flex items-center gap-1.5 text-3xl font-extrabold text-amber-600">
              {stats.reviewsCount}
              <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
            </p>
            <p className="text-xs text-slate-500">Qoldirilgan baholar</p>
          </Card>

          <Card className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Ustalar holati
            </p>
            <div className="flex flex-wrap gap-1.5 text-xs">
              <Badge variant="warning">Kutilmoqda: {stats.mastersByStatus.PENDING}</Badge>
              <Badge variant="success">Tasdiq: {stats.mastersByStatus.APPROVED}</Badge>
              <Badge variant="danger">Rad: {stats.mastersByStatus.REJECTED}</Badge>
              <Badge variant="danger">Blok: {stats.mastersByStatus.BLOCKED}</Badge>
            </div>
          </Card>

          <Card className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Buyurtmalar holati
            </p>
            <div className="flex flex-wrap gap-1.5 text-xs">
              <Badge variant="primary">Ochiq: {stats.ordersByStatus.OPEN}</Badge>
              <Badge variant="warning">Match: {stats.ordersByStatus.MATCHED}</Badge>
              <Badge variant="success">Yakun: {stats.ordersByStatus.COMPLETED}</Badge>
              <Badge variant="neutral">TTL: {stats.ordersByStatus.EXPIRED}</Badge>
              <Badge variant="danger">Bekor: {stats.ordersByStatus.CANCELLED}</Badge>
            </div>
          </Card>
        </div>
      ) : null}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={cn(
              'inline-flex min-h-[44px] items-center gap-2 rounded-control px-4 text-sm font-bold transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
              tab === item.key
                ? 'bg-primary-600 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
            )}
          >
            <item.icon className="h-4 w-4" />
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {tab === 'complaints' && <ComplaintList id={params.get('complaint') || undefined} />}
      {/* TAB 1: MASTERS */}
      {tab === 'masters' && (
        <div className="space-y-4">
          {profileId ? (
            <Button variant="secondary" onClick={() => { setPage(1); setParams({}); }}>Barcha arizalar</Button>
          ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select
              aria-label="Usta holati bo‘yicha filtr"
              value={masterStatus}
              onChange={(e) => { setPage(1); setMasterStatus(e.target.value as Filter); }}
              options={masterStatusOptions}
            />
            <Input
              aria-label="Usta qidirish"
              placeholder="Ism yoki telefon..."
              value={masterSearch}
              onChange={(e) => { setPage(1); setMasterSearch(e.target.value); }}
              leftAddon={<Search className="h-4 w-4" />}
            />
            <Button variant="primary" onClick={() => void loadMasters()}>
              Qidirish
            </Button>
          </div>)}

          {loadingMasters ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-28 w-full rounded-card" />
              ))}
            </div>
          ) : mastersError ? (
            <EmptyState
              title="Ustalarni yuklab bo‘lmadi"
              description={mastersError}
              action={<Button onClick={() => void loadMasters()}>Qayta urinish</Button>}
            />
          ) : masters.length === 0 ? (
            <EmptyState title="Mos ustalar topilmadi" />
          ) : (
            <div className="space-y-3">
              {masters.map(master => <ModerationCard key={master.id} master={master} decide={status=>{
                setVerifyReason('');
                setVerifyReasonError(undefined);
                setVerifyModal({master,status});
              }} />)}
              {pages > 1 && <div className="flex items-center justify-between gap-2">
                <Button variant="secondary" disabled={page<=1} onClick={()=>setPage(page-1)}>Oldingi</Button>
                <span>{page} / {pages}</span>
                <Button variant="secondary" disabled={page>=pages} onClick={()=>setPage(page+1)}>Keyingi</Button>
              </div>}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ORDERS */}
      {tab === 'orders' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select
              aria-label="Buyurtma holati"
              value={orderStatus}
              onChange={(e) => setOrderStatus(e.target.value as '' | OrderStatus)}
              options={orderStatusOptions}
            />
            <Select
              aria-label="Kategoriya"
              value={orderCategoryId}
              onChange={(e) => setOrderCategoryId(e.target.value)}
              options={[
                { value: '', label: 'Barcha kategoriyalar' },
                ...categories.map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
            <AreaPicker filter regionCode={orderRegion} codes={[orderDistrict]}
              onChange={(region, codes) => { setOrderRegion(region); setOrderDistrict(codes[0] ?? ''); }} />
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-control border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={unansweredOnly}
                onChange={(e) => setUnansweredOnly(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
              />
              <span>Faqat javobsizlar</span>
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={attentionOnly} onChange={e=>setAttentionOnly(e.target.checked)} />
                Admin e’tibori kerak
              </label>
          </div>

          {loadingOrders ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-28 w-full rounded-card" />
              ))}
            </div>
          ) : ordersError ? (
            <EmptyState
              title="Buyurtmalarni yuklab bo‘lmadi"
              description={ordersError}
              action={<Button onClick={() => void loadOrders()}>Qayta urinish</Button>}
            />
          ) : orders.length === 0 ? (
            <EmptyState title="Mos buyurtmalar topilmadi" />
          ) : (
            <div className="space-y-3">
              {orders.map((order) => (
                <Card
                  key={order.id}
                  className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <OrderStatusBadge status={order.status} />
                      {order.attention && <Badge variant="warning">{order.attention==='DELIVERY'
                        ? 'Telegram xabari yetkazilmadi' : '48 soat · Mijoz tasdig‘i kutilmoqda'}</Badge>}
                      <Badge variant="primary">{order.type === 'DIRECT' ? 'Shaxsiy so‘rov · DIRECT' : 'Umumiy · BROADCAST'}</Badge>
                      <Badge variant="primary">{order.category.name}</Badge>
                      <Badge variant={order.offersCount === 0 ? 'warning' : 'neutral'}>
                        Takliflar: {order.offersCount} / {order.maxOffers}
                      </Badge>
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{order.title}</h3>
                    <p className="text-xs text-slate-500">
                      Mijoz: {order.client.fullName} ({order.client.phone}) • {order.area && order.area.region.name + ', '}{order.district} •{' '}
                      Muddat: {formatDateTime(order.expiresAt)}
                    </p>
                  </div>

                  <Link to={`/orders/${order.id}`} className="w-full sm:w-auto shrink-0">
                    <Button
                      variant="secondary"
                      size="sm"
                      fullWidth
                      rightIcon={<ArrowRight className="h-4 w-4" />}
                    >
                      Ko‘rish
                    </Button>
                  </Link>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: USERS */}
      {tab === 'users' && (
        <div className="space-y-4">
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold">Foydalanuvchilar {users && !usersError && <Badge variant="neutral">{users.pagination.total}</Badge>}</h2>
              <Button variant="ghost" onClick={()=>setFilters(initialFilters)}>Filtrlarni tozalash</Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Input label="Ism yoki telefon" type="search" placeholder="Qidirish" maxLength={120}
                leftAddon={<Search size={16} />} value={filters.search}
                onChange={e=>filterBy({search:e.target.value})} />
              <Select label="Hisob roli" value={filters.role} onChange={e=>filterBy({role:e.target.value as UserRole | ''})}
                options={[{value:'',label:'Barcha rollar'}, ...Object.entries(userRoles).map(([value,label])=>({value,label}))]} />
              <Select label="Usta profili" value={filters.hasMasterProfile} onChange={e=>filterBy({hasMasterProfile:e.target.value})}
                options={[{value:'',label:'Barchasi'},{value:'true',label:'Bor'},{value:'false',label:'Yo‘q'}]} />
              <Select label="Hisob holati" value={filters.isActive} onChange={e=>filterBy({isActive:e.target.value})}
                options={[{value:'',label:'Barcha holatlar'},{value:'true',label:'Faol'},{value:'false',label:'Bloklangan'}]} />
            </div>
          </Card>
          {usersError ? (
            <EmptyState title="Ro‘yxatni yuklab bo‘lmadi" action={<Button onClick={()=>void loadUsers()}>Qayta urinish</Button>} />
          ) : loadingUsers || !users ? (
            <Skeleton className="h-32 w-full rounded-card" />
          ) : users.items.length === 0 ? (
            <EmptyState title="Foydalanuvchilar topilmadi" />
          ) : (
            <div className="space-y-3">
              {users.items.map((u) => {
                const isSelf = currentAdmin?.id === u.id;
                return (
                  <Card
                    key={u.id}
                    className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="break-words text-base font-bold text-slate-900">{u.fullName}</span>
                        <Badge
                          variant={
                            u.role === 'ADMIN'
                              ? 'danger'
                              : u.role === 'MASTER'
                                ? 'warning'
                                : 'primary'
                          }
                        >
                          {userRoles[u.role]}
                        </Badge>
                        <Badge variant={u.isActive ? 'success' : 'danger'}>
                          {u.isActive ? 'Faol' : 'Bloklangan'}
                        </Badge>
                      </div>
                      <p className="text-sm text-slate-700">{u.phone} · {u.phoneVerified ? 'Raqam tasdiqlangan' : 'Raqam tasdiqlanmagan'}</p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <span>Usta profili</span>
                        {u.masterProfile ? <VerificationStatusBadge status={u.masterProfile.verificationStatus} /> : <span>Yo‘q</span>}
                        <span>· {u.ordersCount} ta buyurtma</span>
                      </div>
                      <p className="text-xs text-slate-500">Ro‘yxatdan o‘tgan — {formatDateTime(u.createdAt)}</p>
                    </div>

                    {isSelf ? (
                      <Badge variant="neutral">O‘zingizni bloklay olmaysiz</Badge>
                    ) : (
                      <Button
                        variant={u.isActive ? 'danger' : 'primary'}
                        size="sm"
                        onClick={() => setUserActionTarget(u)}
                      >
                        {u.isActive ? 'Bloklash' : 'Faollashtirish'}
                      </Button>
                    )}
                  </Card>
                );
              })}
              {users.pagination.totalPages > 1 && (
                <nav aria-label="Foydalanuvchilar sahifalari" className="flex items-center justify-between gap-2">
                  <Button variant="secondary" disabled={filters.page <= 1} onClick={()=>setFilters({...filters,page:filters.page-1})}>Oldingi</Button>
                  <span>{filters.page} / {users.pagination.totalPages}</span>
                  <Button variant="secondary" disabled={filters.page >= users.pagination.totalPages} onClick={()=>setFilters({...filters,page:filters.page+1})}>Keyingi</Button>
                </nav>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: CATEGORIES */}
      {tab === 'categories' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="space-y-4 lg:col-span-1">
            <h2 className="text-lg font-bold text-slate-900">Yangi kategoriya qo‘shish</h2>
            <form onSubmit={handleCreateCategory} className="space-y-4">
              <Input
                label="Nomi"
                placeholder="Masalan: Konditsioner ustasi"
                value={catName}
                onChange={(e) => {
                  const val = e.target.value;
                  setCatName(val);
                  if (!slugTouched) {
                    setCatSlug(toKebabSlug(val));
                  }
                }}
              />
              <Input
                label="Slug (URL)"
                placeholder="konditsioner-ustasi"
                value={catSlug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setCatSlug(e.target.value.toLowerCase());
                }}
                helperText="Kichik lotin harflari va chiziqcha (-)"
              />
              <Input
                label="Icon nomi (ixtiyoriy)"
                placeholder="zap, droplet, hammer, wrench, wind..."
                value={catIcon}
                onChange={(e) => setCatIcon(e.target.value)}
              />
              <Button type="submit" variant="accent" fullWidth loading={creatingCat}>
                Qo‘shish
              </Button>
            </form>
          </Card>

          <div className="lg:col-span-2 space-y-3">
            {loadingCategories ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-16 w-full rounded-card" />
                ))}
              </div>
            ) : categoriesError ? (
              <EmptyState
                title="Kategoriyalarni yuklab bo‘lmadi"
                description={categoriesError}
                action={<Button onClick={() => void loadCategories()}>Qayta urinish</Button>}
              />
            ) : categories.length === 0 ? (
              <EmptyState title="Kategoriyalar yo‘q" />
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {categories.map((cat) => {
                  const Icon = getCategoryIcon(cat.icon);
                  return (
                    <Card key={cat.id} className="flex items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-bold text-slate-900">{cat.name}</p>
                        <p className="truncate text-xs text-slate-500">/{cat.slug}</p>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Master Verification Modal */}
      <Modal
        open={Boolean(verifyModal)}
        onClose={() => setVerifyModal(null)}
        title="Usta holatini o‘zgartirish"
        description={
          verifyModal
            ? `${verifyModal.master.user.fullName} — ${actions[verifyModal.status]}`
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" fullWidth onClick={() => setVerifyModal(null)}>
              Bekor qilish
            </Button>
            <Button
              variant={verifyModal?.status === 'APPROVED' ? 'primary' : 'danger'}
              fullWidth
              loading={verifying}
              onClick={() => void handleConfirmVerify()}
            >
              Tasdiqlash
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {verifyModal?.status === 'UNBLOCKED' && <p>Usta qayta tekshiruvga yuboriladi.</p>}
          {verifyModal?.status === 'BLOCKED' && (
            <p className="rounded-control border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              Usta bloklanganda uning "Bo‘shman" holati avtomatik ravishda o‘chiriladi.
            </p>
          )}
          <Textarea
            maxLength={500}
            label={verifyModal?.status === 'BLOCKED' || verifyModal?.status === 'REJECTED' ? 'Sabab (majburiy)' : 'Sabab (ixtiyoriy)'}
            placeholder={
              verifyModal?.status === 'BLOCKED'
                ? 'Bloklash sababini yozing...'
                : 'Izoh yoki sabab yozishingiz mumkin...'
            }
            value={verifyReason}
            onChange={(e) => {
              setVerifyReason(e.target.value);
              if (e.target.value.trim()) setVerifyReasonError(undefined);
            }}
            error={verifyReasonError}
            required={verifyModal?.status === 'BLOCKED' || verifyModal?.status === 'REJECTED'}
            rows={3}
          />
        </div>
      </Modal>

      {/* User Status Confirm Modal */}
      <Modal
        open={Boolean(userActionTarget)}
        onClose={() => setUserActionTarget(null)}
        title={
          userActionTarget?.isActive
            ? 'Foydalanuvchini bloklash'
            : 'Foydalanuvchini faollashtirish'
        }
        description={
          userActionTarget
            ? `${userActionTarget.fullName} (${userActionTarget.phone})`
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" fullWidth onClick={() => setUserActionTarget(null)}>
              Bekor qilish
            </Button>
            <Button
              variant={userActionTarget?.isActive ? 'danger' : 'primary'}
              fullWidth
              loading={updatingUser}
              onClick={() => void handleConfirmUserStatus()}
            >
              Ha, tasdiqlayman
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          {userActionTarget?.isActive
            ? 'Bloklangan foydalanuvchi tizimga kira olmaydi.'
            : 'Foydalanuvchi yana tizimga kira oladi.'}
        </p>
      </Modal>
    </div>
  );
}
