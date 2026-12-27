import { api } from './api';
import type { User } from '@/types';

export interface UpdateMyUserRequest {
  fullName?: string;
  avatarUrl?: string | null;
}

export async function updateMyProfile(payload: UpdateMyUserRequest): Promise<User> {
  const response = await api.patch<{ user: User }>('/users/me', payload);
  return response.data.user;
}
