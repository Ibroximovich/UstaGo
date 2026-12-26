import { api } from './api';
import type {
  AdminMasterItem,
  AdminOrderItem,
  AdminStats,
  AdminUserStatusResponse,
  OrderStatus,
  PaginatedResult,
  VerificationStatus,
} from '@/types';

export async function getAdminStats(): Promise<AdminStats> {
  const response = await api.get<{ stats: AdminStats }>('/admin/stats');
  return response.data.stats;
}

export async function getAdminMasters(params: {
  status?: VerificationStatus;
  search?: string;
  page?: number;
  limit?: number;
} = {}): Promise<PaginatedResult<AdminMasterItem>> {
  const sp = new URLSearchParams();
  if (params.status) sp.set('status', params.status);
  if (params.search) sp.set('search', params.search);
  if (params.page) sp.set('page', String(params.page));
  if (params.limit) sp.set('limit', String(params.limit));
  const query = sp.toString();
  const response = await api.get<PaginatedResult<AdminMasterItem>>(
    `/admin/masters${query ? `?${query}` : ''}`,
  );
  return response.data;
}

export async function verifyAdminMaster(
  masterId: string,
  payload: { status: 'APPROVED' | 'REJECTED' | 'BLOCKED'; reason?: string },
): Promise<{
  master: Pick<
    AdminMasterItem,
    'id' | 'userId' | 'isAvailable' | 'verificationStatus' | 'ratingAvg' | 'ratingCount' | 'updatedAt'
  >;
  previousStatus: VerificationStatus;
  reason?: string;
}> {
  const response = await api.patch<{
    master: Pick<
      AdminMasterItem,
      'id' | 'userId' | 'isAvailable' | 'verificationStatus' | 'ratingAvg' | 'ratingCount' | 'updatedAt'
    >;
    previousStatus: VerificationStatus;
    reason?: string;
  }>(`/admin/masters/${masterId}/verify`, payload);
  return response.data;
}

export async function getAdminOrders(params: {
  status?: OrderStatus;
  categoryId?: string;
  district?: string;
  unansweredOnly?: boolean;
  page?: number;
  limit?: number;
} = {}): Promise<PaginatedResult<AdminOrderItem>> {
  const sp = new URLSearchParams();
  if (params.status) sp.set('status', params.status);
  if (params.categoryId) sp.set('categoryId', params.categoryId);
  if (params.district) sp.set('district', params.district);
  if (params.unansweredOnly !== undefined) {
    sp.set('unansweredOnly', String(params.unansweredOnly));
  }
  if (params.page) sp.set('page', String(params.page));
  if (params.limit) sp.set('limit', String(params.limit));
  const query = sp.toString();
  const response = await api.get<PaginatedResult<AdminOrderItem>>(
    `/admin/orders${query ? `?${query}` : ''}`,
  );
  return response.data;
}

export async function updateAdminUserStatus(
  userId: string,
  payload: { isActive: boolean },
): Promise<AdminUserStatusResponse> {
  const response = await api.patch<{ user: AdminUserStatusResponse }>(
    `/admin/users/${userId}/status`,
    payload,
  );
  return response.data.user;
}
