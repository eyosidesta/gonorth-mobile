import React, { useCallback, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  RefreshControl, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, FontSize, Radius, Spacing } from '../../constants/theme';
import { deliveriesApi, Delivery, PACKAGE_SIZES, STATUS_META } from '../../api/deliveries.api';
import { useAuthStore } from '../../store/auth.store';
import { extractError } from '../../lib/error';

type Mode = 'sending' | 'driving';

const TONE: Record<string, { fg: string; bg: string }> = {
  info:   { fg: Colors.secondary,     bg: Colors.secondaryLight },
  warn:   { fg: Colors.warning,       bg: Colors.warningLight },
  ok:     { fg: Colors.primary,       bg: Colors.primaryLight },
  muted:  { fg: Colors.textSecondary, bg: Colors.surfaceVariant },
  danger: { fg: Colors.danger,        bg: Colors.dangerLight },
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('en-CA', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function StatusPill({ status }: { status: Delivery['status'] }) {
  const meta = STATUS_META[status] ?? { label: status, tone: 'muted' as const };
  const c = TONE[meta.tone];
  return (
    <View style={[S.pill, { backgroundColor: c.bg }]}>
      <Text style={[S.pillTxt, { color: c.fg }]}>{meta.label}</Text>
    </View>
  );
}

function DeliveryCard({ d, mode, onPress }: { d: Delivery; mode: Mode; onPress: () => void }) {
  const size = PACKAGE_SIZES.find(s => s.key === d.packageSize);
  const who = mode === 'sending'
    ? `To ${d.recipientName}`
    : d.sender ? `From ${d.sender.firstName} ${d.sender.lastName}` : '';
  return (
    <TouchableOpacity style={S.card} onPress={onPress} activeOpacity={0.8} accessibilityRole="button">
      <View style={S.cardTop}>
        <View style={S.sizeIcon}>
          <Ionicons name={(size?.icon ?? 'cube-outline') as any} size={20} color={Colors.secondary} />
        </View>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={S.route} numberOfLines={1}>{d.fromWaypoint.name} → {d.toWaypoint.name}</Text>
          <Text style={S.muted}>{formatDate(d.trip.departureAt)} · {size?.label ?? d.packageSize}</Text>
        </View>
        <StatusPill status={d.status} />
      </View>
      <View style={S.cardBottom}>
        <Text style={S.muted} numberOfLines={1}>{who}</Text>
        <Text style={S.price}>${Number(d.price).toFixed(2)}</Text>
      </View>
    </TouchableOpacity>
  );
}

export default function DeliveryListScreen({ navigation }: { navigation: NativeStackNavigationProp<any> }) {
  const user = useAuthStore(s => s.user);
  const isDriver = !!user?.isDriver;
  const [mode, setMode] = useState<Mode>('sending');
  const [data, setData] = useState<Record<Mode, Delivery[]>>({ sending: [], driving: [] });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [mine, driving] = await Promise.all([
        deliveriesApi.listMine(),
        isDriver ? deliveriesApi.listForDriver() : Promise.resolve({ data: [] as Delivery[] }),
      ]);
      setData({ sending: mine.data ?? [], driving: driving.data ?? [] });
      setError(null);
    } catch (e) {
      setError(extractError(e, 'Could not load deliveries'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isDriver]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const list = data[mode];

  return (
    <SafeAreaView style={S.safe} edges={['top']}>
      <View style={S.header}>
        <Text style={S.headerTitle}>Deliveries</Text>
      </View>

      {isDriver && (
        <View style={S.segment}>
          {(['sending', 'driving'] as Mode[]).map(m => (
            <TouchableOpacity
              key={m}
              style={[S.segBtn, mode === m && S.segBtnActive]}
              onPress={() => setMode(m)}
              accessibilityRole="tab"
              accessibilityState={{ selected: mode === m }}
            >
              <Text style={[S.segTxt, mode === m && S.segTxtActive]}>
                {m === 'sending' ? 'Sending' : 'On my trips'}
                {data[m].length > 0 ? ` (${data[m].length})` : ''}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {loading ? (
        <View style={S.center}><ActivityIndicator color={Colors.primary} /></View>
      ) : error && list.length === 0 ? (
        <View style={S.center}>
          <Ionicons name="cloud-offline-outline" size={56} color={Colors.textMuted} />
          <Text style={S.emptyTitle}>{error}</Text>
          <TouchableOpacity style={S.cta} onPress={() => { setLoading(true); load(); }}>
            <Text style={S.ctaTxt}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={list}
          keyExtractor={d => d.id}
          renderItem={({ item }) => (
            <DeliveryCard d={item} mode={mode} onPress={() => navigation.navigate('DeliveryDetail', { id: item.id })} />
          )}
          contentContainerStyle={{ padding: Spacing.md, gap: Spacing.md, flexGrow: 1 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={Colors.primary} />}
          ListEmptyComponent={
            mode === 'sending' ? (
              <View style={S.center}>
                <Ionicons name="cube-outline" size={64} color={Colors.textMuted} />
                <Text style={S.emptyTitle}>No packages yet</Text>
                <Text style={S.emptyBody}>
                  Find a trip going your way that accepts packages, then tap "Send a package".
                </Text>
                <TouchableOpacity style={S.cta} onPress={() => navigation.getParent()?.navigate('Trips', { screen: 'TripSearch', pop: true })}>
                  <Text style={S.ctaTxt}>Find a trip</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={S.center}>
                <Ionicons name="car-outline" size={64} color={Colors.textMuted} />
                <Text style={S.emptyTitle}>No packages on your trips</Text>
                <Text style={S.emptyBody}>
                  Turn on package delivery when you post a trip to earn more on the way.
                </Text>
              </View>
            )
          }
        />
      )}
    </SafeAreaView>
  );
}

const S = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: Colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.xl },
  header: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.md, backgroundColor: Colors.surface, borderBottomWidth: 1, borderBottomColor: Colors.border },
  headerTitle: { fontSize: FontSize.xl, fontWeight: '700', color: Colors.textPrimary },

  segment:      { flexDirection: 'row', margin: Spacing.md, marginBottom: 0, padding: 4, borderRadius: Radius.full, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  segBtn:       { flex: 1, paddingVertical: Spacing.sm, borderRadius: Radius.full, alignItems: 'center' },
  segBtnActive: { backgroundColor: Colors.secondary },
  segTxt:       { fontSize: FontSize.sm, fontWeight: '600', color: Colors.textSecondary },
  segTxtActive: { color: Colors.white },

  card:       { backgroundColor: Colors.surface, borderRadius: Radius.md, padding: Spacing.md, borderWidth: 1, borderColor: Colors.border },
  cardTop:    { flexDirection: 'row', alignItems: 'center' },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: Spacing.sm, paddingTop: Spacing.sm, borderTopWidth: 1, borderTopColor: Colors.border },
  sizeIcon:   { width: 40, height: 40, borderRadius: Radius.full, backgroundColor: Colors.secondaryLight, alignItems: 'center', justifyContent: 'center' },
  route:      { fontSize: FontSize.md, fontWeight: '700', color: Colors.textPrimary },
  muted:      { fontSize: FontSize.sm, color: Colors.textSecondary, flexShrink: 1 },
  price:      { fontSize: FontSize.md, fontWeight: '700', color: Colors.secondary },

  pill:    { paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.full, marginLeft: Spacing.sm },
  pillTxt: { fontSize: FontSize.xs, fontWeight: '700' },

  emptyTitle: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.textPrimary, marginTop: Spacing.md, textAlign: 'center' },
  emptyBody:  { fontSize: FontSize.md, color: Colors.textSecondary, textAlign: 'center', marginTop: Spacing.xs },
  cta:        { marginTop: Spacing.lg, paddingHorizontal: Spacing.lg, paddingVertical: 12, borderRadius: Radius.full, backgroundColor: Colors.primary },
  ctaTxt:     { color: Colors.white, fontWeight: '700', fontSize: FontSize.md },
});
