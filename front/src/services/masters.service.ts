import type { LocationFix } from './location';
import { api } from './api';
import type {
  ListMastersParams,
  OwnMasterProfile,
  PaginatedResult,
  PublicMaster,
  PublicMasterDetail,
  UpdateMasterProfileRequest,
} from '@/types';

function buildQueryString(params: ListMastersParams): string {
  const searchParams = new URLSearchParams();

  if (params.categoryId) searchParams.set('categoryId', params.categoryId);
  if (params.categorySlug) searchParams.set('categorySlug', params.categorySlug);
  if (params.regionCode) searchParams.set('regionCode', params.regionCode);
  if (params.districtCode) searchParams.set('districtCode', params.districtCode);
  if (params.isAvailable !== undefined) {
    searchParams.set('isAvailable', String(params.isAvailable));
  }
  if (params.minRating !== undefined) searchParams.set('minRating', String(params.minRating));
  if (params.search) searchParams.set('search', params.search);
  if (params.page) searchParams.set('page', String(params.page));
  if (params.limit) searchParams.set('limit', String(params.limit));

  const query = searchParams.toString();
  return query ? `?${query}` : '';
}

export async function getMasters(
  params: ListMastersParams = {},
): Promise<PaginatedResult<PublicMaster>> {
  const response = await api.get<PaginatedResult<PublicMaster>>(
    `/masters${buildQueryString(params)}`,
    { skipAuth: true },
  );
  return response.data;
}

export async function getMasterById(id: string): Promise<PublicMasterDetail> {
  const response = await api.get<{ master: PublicMasterDetail }>(`/masters/${id}`, {
    skipAuth: true,
  });
  return response.data.master;
}

export async function getMyMasterProfile(): Promise<OwnMasterProfile> {
  const response = await api.get<{ profile: OwnMasterProfile }>('/masters/me/profile');
  return response.data.profile;
}

export async function updateMyMasterProfile(
  payload: UpdateMasterProfileRequest,
): Promise<OwnMasterProfile> {
  const response = await api.patch<{ profile: OwnMasterProfile }>('/masters/me/profile', payload);
  return response.data.profile;
}

export async function submitApplication() {
  await api.post('/masters/me/submit', {});
}

export async function updateMyAvailability(isAvailable: boolean, location?: LocationFix | null): Promise<OwnMasterProfile> {
  const response = await api.patch<{ profile: OwnMasterProfile }>('/masters/me/availability', {
    isAvailable,
    ...location,
  });
  return response.data.profile;
}
