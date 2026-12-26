import { api } from './api';
import type {
  CreateOrderRequest,
  OrderItem,
  OrderStatus,
  PaginatedResult,
} from '@/types';

export async function createOrder(payload: CreateOrderRequest): Promise<OrderItem> {
  const response = await api.post<{ order: OrderItem }>('/orders', payload);
  return response.data.order;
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
  district?: string;
  categoryId?: string;
  page?: number;
  limit?: number;
} = {}): Promise<PaginatedResult<OrderItem>> {
  const sp = new URLSearchParams();
  if (params.district) sp.set('district', params.district);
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
  const response = await api.get<{ order: OrderItem }>(`/orders/${id}`);
  return response.data.order;
}

export async function closeOrder(
  id: string,
  status: 'CANCELLED' | 'COMPLETED',
): Promise<OrderItem> {
  const response = await api.patch<{ order: OrderItem }>(`/orders/${id}/close`, { status });
  return response.data.order;
}

export async function confirmMatch(id: string, offerId: string): Promise<OrderItem> {
  const response = await api.patch<{ order: OrderItem }>(`/orders/${id}/confirm-match`, {
    offerId,
  });
  return response.data.order;
}
