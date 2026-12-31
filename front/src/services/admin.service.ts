import { api } from './api';
import type {
  AdminMasterItem,
  AdminOrderItem, ComplaintItem,
  AdminStats,
  AdminUserStatusResponse,
  AdminUserItem,
  OrderStatus,
  PaginatedResult,
  VerificationStatus, Decision,
} from '@/types';

export async function getAdminStats(): Promise<AdminStats> {
  const response = await api.get<{ stats: AdminStats }>('/admin/stats');
  return response.data.stats;
}

export async function getAdminMasters(params: {
  profileId?: string;
  status?: VerificationStatus | 'OVERDUE';
  search?: string;
  page?: number;
  limit?: number;
} = {}): Promise<PaginatedResult<AdminMasterItem>> {
  const sp = new URLSearchParams();
  if (params.profileId) sp.set('profileId', params.profileId);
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
  payload: { status: Decision; revision: number; reason?: string },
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

export async function getComplaints(page: number,id?:string) {
  return (await api.get<PaginatedResult<ComplaintItem>>('/admin/complaints?page=' + page + (id?'&id='+encodeURIComponent(id):''))).data;
}

export async function resolveComplaint(id: string, adminNote: string) {
  await api.patch('/admin/complaints/' + id + '/resolve', { adminNote });
}

export async function getAdminOrders(params: {
  status?: OrderStatus;
  categoryId?: string;
  regionCode?: string;
  districtCode?: string;
  unansweredOnly?: boolean;
  attentionOnly?: boolean;
  page?: number;
  limit?: number;
} = {}): Promise<PaginatedResult<AdminOrderItem>> {
  const sp = new URLSearchParams();
  if (params.status) sp.set('status', params.status);
  if (params.categoryId) sp.set('categoryId', params.categoryId);
  if (params.regionCode) sp.set('regionCode', params.regionCode);
  if (params.districtCode) sp.set('districtCode', params.districtCode);
  if (params.attentionOnly) sp.set('attentionOnly','true');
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

export async function getAdminUsers(params: {
  role?: AdminUserItem['role'];
  search?: string;
  hasMasterProfile?: boolean;
  isActive?: boolean;
  page: number;
  limit: number;
}): Promise<PaginatedResult<AdminUserItem>> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value));
  }
  const response = await api.get<PaginatedResult<AdminUserItem>>(`/admin/users?${query}`);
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
