import React, { useCallback, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  RefreshControl, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Colors, FontSize, Spacing, Radius } from '../../constants/theme';
import { notificationsApi, AppNotification, NotificationType } from '../../api/notifications.api';
import { extractError } from '../../lib/error';

// ─── Type → icon / colour / destination ───────────────────────────────────────

type IconName = keyof typeof Ionicons.glyphMap;

const TYPE_META: Record<NotificationType, {
  icon: IconName;
  color: string;
  bg: string;
  target?: { tab: string; screen?: string };
}> = {
  booking_confirmed: { icon: 'checkmark-circle-outline', color: Colors.primary,   bg: Colors.primaryLight,   target: { tab: 'Trips', screen: 'MyBookings' } },
  booking_requested: { icon: 'person-add-outline',       color: Colors.secondary, bg: Colors.secondaryLight, target: { tab: 'Trips', screen: 'MyTrips' } },
  trip_reminder:     { icon: 'alarm-outline',            color: Colors.warning,   bg: Colors.warningLight,   target: { tab: 'Trips', screen: 'MyBookings' } },
  pkg_pickup:        { icon: 'cube-outline',             color: Colors.secondary, bg: Colors.secondaryLight, target: { tab: 'Deliveries', screen: 'DeliveryList' } },
  pkg_nearby:        { icon: 'navigate-outline',         color: Colors.warning,   bg: Colors.warningLight,   target: { tab: 'Deliveries', screen: 'DeliveryList' } },
  pkg_delivered:     { icon: 'checkmark-done-outline',   color: Colors.primary,   bg: Colors.primaryLight,   target: { tab: 'Deliveries', screen: 'DeliveryList' } },
  review_prompt:     { icon: 'star-outline',             color: Colors.warning,   bg: Colors.warningLight,   target: { tab: 'Trips', screen: 'MyBookings' } },
  dispute_update:    { icon: 'shield-outline',           color: Colors.danger,    bg: Colors.dangerLight },
  payout_processed:  { icon: 'cash-outline',             color: Colors.primary,   bg: Colors.primaryLight },
};

const FALLBACK_META = { icon: 'notifications-outline' as IconName, color: Colors.textSecondary, bg: Colors.surfaceVariant };

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d`;
  const date = new Date(iso);
  return `${date.getDate()}/${date.getMonth() + 1}`;
}

// ─── Row ──────────────────────────────────────────────────────────────────────

function NotificationRow({ item, onPress }: { item: AppNotification; onPress: () => void }) {
  const meta = TYPE_META[item.type] ?? FALLBACK_META;
  return (
    <TouchableOpacity
      style={[S.row, !item.isRead && S.rowUnread]}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${item.isRead ? '' : 'Unread. '}${item.title}. ${item.body}`}
    >
      <View style={[S.iconWrap, { backgroundColor: meta.bg }]}>
        <Ionicons name={meta.icon} size={22} color={meta.color} />
      </View>
      <View style={S.rowBody}>
        <View style={S.rowTop}>
          <Text style={[S.rowTitle, !item.isRead && S.bold]} numberOfLines={1}>{item.title}</Text>
          <Text style={S.rowTime}>{timeAgo(item.createdAt)}</Text>
        </View>
        <Text style={S.rowText} numberOfLines={2}>{item.body}</Text>
      </View>
      {!item.isRead && <View style={S.unreadDot} />}
    </TouchableOpacity>
  );
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function NotificationsScreen() {
  const navigation = useNavigation<any>();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const { data } = await notificationsApi.list();
      setItems(Array.isArray(data) ? data : []);
      setError(null);
    } catch (e) {
      setError(extractError(e, 'Could not load notifications'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Reload every time the tab is focused so new notifications show up.
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = () => { setRefreshing(true); load(); };

  const unreadCount = items.filter(n => !n.isRead).length;

  const markAllRead = async () => {
    const prev = items;
    setItems(items.map(n => ({ ...n, isRead: true })));
    try {
      await notificationsApi.markAllRead();
    } catch {
      setItems(prev);
    }
  };

  const openNotification = (item: AppNotification) => {
    if (!item.isRead) {
      setItems(cur => cur.map(n => (n.id === item.id ? { ...n, isRead: true } : n)));
      notificationsApi.markRead(item.id).catch(() => {});
    }
    const target = TYPE_META[item.type]?.target;
    // pop: go back to the screen if it's already in that tab's stack instead of stacking a duplicate.
    if (target) navigation.navigate(target.tab, target.screen ? { screen: target.screen, pop: true } : undefined);
  };

  return (
    <SafeAreaView style={S.safe} edges={['top']}>
      <View style={S.header}>
        <Text style={S.headerTitle}>Notifications</Text>
        {unreadCount > 0 && (
          <TouchableOpacity onPress={markAllRead} hitSlop={8} accessibilityRole="button">
            <Text style={S.markAll}>Mark all read</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={S.center}>
          <ActivityIndicator color={Colors.primary} />
        </View>
      ) : error && items.length === 0 ? (
        <View style={S.center}>
          <Ionicons name="cloud-offline-outline" size={56} color={Colors.textMuted} />
          <Text style={S.emptyTitle}>{error}</Text>
          <TouchableOpacity style={S.retryBtn} onPress={() => { setLoading(true); load(); }}>
            <Text style={S.retryTxt}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={n => n.id}
          renderItem={({ item }) => <NotificationRow item={item} onPress={() => openNotification(item)} />}
          ItemSeparatorComponent={() => <View style={S.sep} />}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
          contentContainerStyle={items.length === 0 ? { flexGrow: 1 } : undefined}
          ListEmptyComponent={
            <View style={S.empty}>
              <Ionicons name="notifications-off-outline" size={64} color={Colors.textMuted} />
              <Text style={S.emptyTitle}>You're all caught up</Text>
              <Text style={S.emptyBody}>
                Booking updates, trip reminders and package milestones will appear here.
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const S = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: Colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.xl },

  header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.md, paddingVertical: Spacing.md, backgroundColor: Colors.surface, borderBottomWidth: 1, borderBottomColor: Colors.border },
  headerTitle: { fontSize: FontSize.xl, fontWeight: '700', color: Colors.textPrimary },
  markAll:     { fontSize: FontSize.sm, fontWeight: '600', color: Colors.primary },

  row:       { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.md, paddingVertical: 14, backgroundColor: Colors.surface },
  rowUnread: { backgroundColor: Colors.primaryLight },
  iconWrap:  { width: 44, height: 44, borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center' },
  rowBody:   { flex: 1, marginLeft: 12 },
  rowTop:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 },
  rowTitle:  { flex: 1, fontSize: FontSize.md, color: Colors.textPrimary, marginRight: Spacing.sm },
  bold:      { fontWeight: '700' },
  rowTime:   { fontSize: FontSize.xs, color: Colors.textMuted },
  rowText:   { fontSize: FontSize.sm, color: Colors.textSecondary, lineHeight: 18 },
  unreadDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.primary, marginLeft: Spacing.sm },

  sep: { height: 1, backgroundColor: Colors.border, marginLeft: 72 },

  empty:      { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.xl },
  emptyTitle: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.textPrimary, marginTop: Spacing.md, textAlign: 'center' },
  emptyBody:  { fontSize: FontSize.md, color: Colors.textSecondary, textAlign: 'center', marginTop: Spacing.xs },
  retryBtn:   { marginTop: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, borderRadius: Radius.full, backgroundColor: Colors.primary },
  retryTxt:   { color: Colors.white, fontWeight: '600', fontSize: FontSize.md },
});
