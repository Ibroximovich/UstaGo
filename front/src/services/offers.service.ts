import { api } from './api';
import type {
  CreateOfferRequest,
  MyOfferItem,
  OfferStatus,
  OfferSummary,
  PaginatedResult,
} from '@/types';

export async function createOffer(
  orderId: string,
  payload: CreateOfferRequest,
): Promise<OfferSummary> {
  const response = await api.post<{ offer: OfferSummary }>(`/orders/${orderId}/offers`, payload);
  return response.data.offer;
}

export async function getMyOffers(params: {
  status?: OfferStatus;
  page?: number;
  limit?: number;
} = {}): Promise<PaginatedResult<MyOfferItem>> {
  const sp = new URLSearchParams();
  if (params.status) sp.set('status', params.status);
  if (params.page) sp.set('page', String(params.page));
  if (params.limit) sp.set('limit', String(params.limit));
  const query = sp.toString();
  const response = await api.get<PaginatedResult<MyOfferItem>>(
    `/offers/my${query ? `?${query}` : ''}`,
  );
  return response.data;
}

export async function withdrawOffer(offerId: string): Promise<{ id: string }> {
  const response = await api.patch<{ id: string }>(`/offers/${offerId}/withdraw`);
  return response.data;
}
