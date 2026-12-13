import { api } from '../lib/api';

export type NotificationType =
  | 'booking_confirmed'
  | 'booking_requested'
  | 'trip_reminder'
  | 'pkg_pickup'
  | 'pkg_nearby'
  | 'pkg_delivered'
  | 'review_prompt'
  | 'dispute_update'
  | 'payout_processed';

export interface AppNotification {
  id: string;
  type: NotificationType;
  channel: 'push' | 'sms' | 'email';
  title: string;
  body: string;
  deepLinkData: Record<string, unknown> | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export const notificationsApi = {
  list: (limit = 50) =>
    api.get<AppNotification[]>('/notifications', { params: { limit } }),

  unreadCount: () =>
    api.get<number>('/notifications/unread-count'),

  markRead: (id: string) =>
    api.patch<void>(`/notifications/${id}/read`),

  markAllRead: () =>
    api.patch<void>('/notifications/read-all'),
};
