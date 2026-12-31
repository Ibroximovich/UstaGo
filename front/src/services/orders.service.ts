import { imageForm } from './upload.service';
import { api } from './api';
import type {
  CreateOrderRequest,
  DirectAction, WorkAction, ComplaintReason,
  OrderItem,
  OrderStatus,
  PaginatedResult,
} from '@/types';

export async function createOrder(payload: CreateOrderRequest, files: File[] = []): Promise<OrderItem> {
  const body = files.length
    ? imageForm(files, Object.fromEntries(Object.entries(payload).map(([k, v]) => [k, String(v)])))
    : payload;
  const response = await api.post<{ order: OrderItem }>('/orders', body);
  return response.data.order;
}

export async function getOrderPhoto(orderId: string, imageId: string, signal: AbortSignal) {
  const response = await api.get<Blob>(`/orders/${orderId}/images/${imageId}`, {
    signal, headers: { Accept: 'image/webp' }, cache: 'no-store',
  });
  return response.data;
}

export async function getMyOrders(params: {
  status?: OrderStatus;
  page?: number;
  limit?: number;
} = {}): Promise<PaginatedResult<OrderItem>> {
  const sp = new URLSearchParams();
  if (params.status) sp.set('status', params.status);
  if (params.page) sp.set('page', String(params.page));
  if (params.limit) sp.set('limit', String(params.limit));
  const query = sp.toString();
  const response = await api.get<PaginatedResult<OrderItem>>(
    `/orders/my${query ? `?${query}` : ''}`,
  );
  return response.data;
}

export async function getOrdersFeed(params: {
  regionCode?: string;
  districtCode?: string;
  categoryId?: string;
  page?: number;
  limit?: number;
} = {}): Promise<PaginatedResult<OrderItem>> {
  const sp = new URLSearchParams();
  if (params.regionCode) sp.set('regionCode', params.regionCode);
  if (params.districtCode) sp.set('districtCode', params.districtCode);
  if (params.categoryId) sp.set('categoryId', params.categoryId);
  if (params.page) sp.set('page', String(params.page));
  if (params.limit) sp.set('limit', String(params.limit));
  const query = sp.toString();
  const response = await api.get<PaginatedResult<OrderItem>>(
    `/orders/feed${query ? `?${query}` : ''}`,
  );
  return response.data;
}

export async function getOrderById(id: string): Promise<OrderItem> {
  const response = await api.get<{ order: OrderItem }>(`/orders/${id}?preview=1`);
  return response.data.order;
}

export async function decideDirect(id: string, action: DirectAction, offerId?: string) {
  await api.patch(`/orders/${id}/direct`, { action, offerId });
}

export async function workAction(id: string, action: WorkAction) {
  return (await api.patch<{ id: string }>(`/orders/${id}/work`, { action })).data;
}

export async function complain(id: string, reason: ComplaintReason, comment: string) {
  await api.post(`/orders/${id}/complaints`, { reason, comment });
}

export async function closeOrder(
  id: string,
  status: 'CANCELLED' | 'COMPLETED',
  afterObjection = false,
): Promise<OrderItem> {
  const response = await api.patch<{ order: OrderItem }>(`/orders/${id}/close`, { status, afterObjection });
  return response.data.order;
}

export interface ContactChoice {
  locationLat:number;
  locationLng:number;
  address:string;
  landmark:string;
  shareContact:boolean;
  shareLocation:boolean;
  scheduledAt?:string;
}
export async function confirmMatch(id:string, offerId:string, choice:ContactChoice, existing=false) {
  if (existing) await api.patch('/orders/'+id+'/contact',choice);
  else await api.patch('/orders/'+id+'/confirm-match',{offerId,...choice});
}
export async function reschedule(id:string,scheduledAt:string) {
  await api.patch('/orders/'+id+'/schedule',{scheduledAt});
}
