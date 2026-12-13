import { api } from '../lib/api';

export const usersApi = {
  me: () => api.get('/users/me'),

  updateProfile: (data: {
    firstName?: string;
    lastName?: string;
    email?: string;
    preferredLanguage?: 'en' | 'fr';
    dateOfBirth?: string;
    province?: string;
    gender?: 'male' | 'female' | 'other' | 'prefer_not_to_say';
    bio?: string;
    notifPush?: boolean;
    notifSms?: boolean;
    notifEmail?: boolean;
    notifMarketing?: boolean;
    onboardingCompleted?: boolean;
  }) => api.patch('/users/me', data),

  /** Upload or replace the profile photo (stored in DigitalOcean Spaces). */
  uploadAvatar: (uri: string) => {
    const name = uri.split('/').pop() || 'avatar.jpg';
    const ext = name.split('.').pop()?.toLowerCase();
    const type = ext === 'png' ? 'image/png' : ext === 'heic' ? 'image/heic' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
    const form = new FormData();
    form.append('avatar', { uri, name, type } as any);
    return api.post<{ id: string; avatarUrl: string | null }>('/users/me/avatar', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  removeAvatar: () => api.delete<{ id: string; avatarUrl: null }>('/users/me/avatar'),
};
