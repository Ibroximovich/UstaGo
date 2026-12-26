import { api } from './api';
import type { CreateReviewRequest, MasterReviewsResponse, ReviewItem } from '@/types';

export async function getMasterReviews(
  masterId: string,
  params: { page?: number; limit?: number } = {},
): Promise<MasterReviewsResponse> {
  const searchParams = new URLSearchParams();
  if (params.page) searchParams.set('page', String(params.page));
  if (params.limit) searchParams.set('limit', String(params.limit));

  const query = searchParams.toString();
  const response = await api.get<MasterReviewsResponse>(
    `/reviews/master/${masterId}${query ? `?${query}` : ''}`,
    { skipAuth: true },
  );
  return response.data;
}

export async function createReview(payload: CreateReviewRequest): Promise<{
  review: ReviewItem;
  masterRating: { masterId: string; ratingAvg: number; ratingCount: number };
}> {
  const response = await api.post<{
    review: ReviewItem;
    masterRating: { masterId: string; ratingAvg: number; ratingCount: number };
  }>('/reviews', payload);
  return response.data;
}
