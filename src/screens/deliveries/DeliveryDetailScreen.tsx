import React, { useCallback, useEffect, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert,
  ActivityIndicator, RefreshControl, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import { Colors, FontSize, Radius, Spacing } from '../../constants/theme';
import Input from '../../components/common/Input';
import Button from '../../components/common/Button';
import { deliveriesApi, Delivery, PACKAGE_SIZES, PROOF_WINDOW_MIN } from '../../api/deliveries.api';
import { messagingApi } from '../../api/messaging.api';
import { useAuthStore } from '../../store/auth.store';
import { extractError } from '../../lib/error';
import { StatusPill } from './DeliveryListScreen';

type Props = {
  navigation: NativeStackNavigationProp<any>;
  route: RouteProp<{ DeliveryDetail: { id: string; justCreated?: boolean } }, 'DeliveryDetail'>;
};

function fmt(iso: string | null | undefined) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-CA', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

const DONE_STATUSES = ['delivered', 'delivered_with_proof'];

// ─── Timeline ─────────────────────────────────────────────────────────────────

function Timeline({ d }: { d: Delivery }) {
  const delivered = DONE_STATUSES.includes(d.status);
  const steps = [
    { label: 'Package booked',        at: d.createdAt,          done: true },
    { label: 'Picked up by driver',   at: d.pickupConfirmedAt,  done: !!d.pickupConfirmedAt },
    { label: 'Arrived at drop-off',   at: d.arrivedAt,          done: !!d.arrivedAt },
    { label: d.status === 'delivered_with_proof' ? 'Delivered (photo proof)' : 'Delivered',
      at: d.dropoffConfirmedAt, done: delivered },
  ];
  return (
    <View style={S.card}>
      <Text style={S.cardTitle}>Progress</Text>
      {steps.map((s, i) => (
        <View key={s.label} style={S.stepRow}>
          <View style={S.stepRail}>
            <View style={[S.stepDot, s.done && S.stepDotDone]}>
              {s.done && <Ionicons name="checkmark" size={12} color={Colors.white} />}
            </View>
            {i < steps.length - 1 && <View style={[S.stepLine, steps[i + 1].done && S.stepLineDone]} />}
          </View>
          <View style={{ flex: 1, paddingBottom: i < steps.length - 1 ? Spacing.md : 0 }}>
            <Text style={[S.stepLabel, !s.done && S.stepLabelTodo]}>{s.label}</Text>
            {s.done && !!s.at && <Text style={S.muted}>{fmt(s.at)}</Text>}
          </View>
        </View>
      ))}
    </View>
  );
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function DeliveryDetailScreen({ navigation, route }: Props) {
  const { id, justCreated } = route.params;
  const me = useAuthStore(s => s.user);
  const [d, setD] = useState<Delivery | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await deliveriesApi.findOne(id);
      setD(data);
      setError(null);
    } catch (e) {
      setError(extractError(e, 'Could not load this delivery'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const isSender = !!d && d.senderId === me?.id;
  const isDriver = !!d && d.trip.driverId === me?.id;

  // While the driver waits at the drop-off, tick every 15 s so the photo-proof
  // option unlocks on time without a manual refresh.
  const [now, setNow] = useState(Date.now());
  const waitingAtDropoff = isDriver && d?.status === 'arrived';
  useEffect(() => {
    if (!waitingAtDropoff) return;
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, [waitingAtDropoff]);
  const proofUnlocksAt = d?.arrivedAt ? new Date(d.arrivedAt).getTime() + PROOF_WINDOW_MIN * 60000 : null;
  const proofMinutesLeft = proofUnlocksAt ? Math.max(0, Math.ceil((proofUnlocksAt - now) / 60000)) : PROOF_WINDOW_MIN;

  const completeWithPhoto = async () => {
    // Prefer a live photo; fall back to the library where there's no camera (e.g. simulator).
    let result: ImagePicker.ImagePickerResult | null = null;
    const cam = await ImagePicker.requestCameraPermissionsAsync();
    if (cam.granted) {
      try {
        result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 });
      } catch {
        result = null;
      }
    }
    if (!result) {
      result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    }
    if (result.canceled || !result.assets?.[0]) return;
    const uri = result.assets[0].uri;
    run(() => deliveriesApi.completeWithProof(id, uri), 'Delivery completed with photo proof.');
  };

  const run = async (fn: () => Promise<unknown>, okMsg?: string) => {
    setBusy(true);
    try {
      await fn();
      setOtp('');
      if (okMsg) Alert.alert('Done', okMsg);
      await load();
    } catch (e) {
      Alert.alert('Something went wrong', extractError(e));
    } finally {
      setBusy(false);
    }
  };

  const confirmCancel = () => {
    Alert.alert('Cancel this delivery?', 'You can only cancel before the driver picks up the package.', [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Cancel delivery', style: 'destructive', onPress: () => run(() => deliveriesApi.cancel(id), 'Your delivery was cancelled.') },
    ]);
  };

  const openChat = async () => {
    if (!d) return;
    const other = isSender
      ? { id: d.trip.driverId!, firstName: d.trip.driver?.firstName ?? 'Driver', lastName: d.trip.driver?.lastName ?? '', avatarUrl: null }
      : { id: d.sender?.id ?? d.senderId, firstName: d.sender?.firstName ?? 'Sender', lastName: d.sender?.lastName ?? '', avatarUrl: null };
    if (!other.id) return;
    try {
      const { data: thread } = await messagingApi.getOrCreateThread(other.id, 'DELIVERY', d.id);
      navigation.getParent()?.navigate('Messages', {
        screen: 'Chat',
        params: { threadId: thread.id, otherUser: other, tripRoute: `${d.fromWaypoint.name} → ${d.toWaypoint.name}` },
        initial: false,
      });
    } catch {
      Alert.alert('Error', 'Could not open chat. Please try again.');
    }
  };

  const header = (
    <View style={S.header}>
      <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={10} accessibilityLabel="Back">
        <Ionicons name="arrow-back" size={24} color={Colors.textPrimary} />
      </TouchableOpacity>
      <Text style={S.headerTitle}>Delivery</Text>
      <View style={{ width: 24 }} />
    </View>
  );

  if (loading) {
    return <SafeAreaView style={S.safe} edges={['top']}>{header}<View style={S.center}><ActivityIndicator color={Colors.primary} /></View></SafeAreaView>;
  }
  if (!d) {
    return (
      <SafeAreaView style={S.safe} edges={['top']}>
        {header}
        <View style={S.center}>
          <Text style={S.cardTitle}>{error ?? 'Delivery not found'}</Text>
          <Button title="Try again" onPress={() => { setLoading(true); load(); }} style={{ marginTop: Spacing.md }} />
        </View>
      </SafeAreaView>
    );
  }

  const size = PACKAGE_SIZES.find(s => s.key === d.packageSize);
  const awaitingPickup = d.status === 'confirmed' || d.status === 'pickup_pending';

  return (
    <SafeAreaView style={S.safe} edges={['top']}>
      {header}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={S.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={Colors.primary} />}
        >
          {justCreated && isSender && awaitingPickup && (
            <View style={S.banner}>
              <Ionicons name="checkmark-circle" size={20} color={Colors.primary} />
              <Text style={S.bannerTxt}>Package booked! We've texted {d.recipientName} a tracking link.</Text>
            </View>
          )}

          {/* Summary */}
          <View style={S.card}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={[S.route, { flex: 1 }]}>{d.fromWaypoint.name} → {d.toWaypoint.name}</Text>
              <StatusPill status={d.status} />
            </View>
            <Text style={S.muted}>Departs {fmt(d.trip.departureAt)}</Text>
          </View>

          {/* Sender: pickup code to show the driver */}
          {isSender && awaitingPickup && !!d.pickupOtp && (
            <View style={[S.card, S.codeCard]}>
              <Text style={S.codeLabel}>Pickup code</Text>
              <Text style={S.code} accessibilityLabel={`Pickup code ${d.pickupOtp.split('').join(' ')}`}>{d.pickupOtp}</Text>
              <Text style={S.codeHint}>Show this code to the driver when you hand over the package.</Text>
            </View>
          )}

          {/* Driver actions */}
          {isDriver && awaitingPickup && (
            <View style={S.card}>
              <Text style={S.cardTitle}>Confirm pickup</Text>
              <Text style={[S.muted, { marginBottom: Spacing.sm }]}>Ask the sender for their 4-digit pickup code.</Text>
              <Input placeholder="0000" value={otp} onChangeText={t => setOtp(t.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" maxLength={4} style={S.otpInput} />
              <Button title="Confirm pickup" loading={busy} disabled={otp.length !== 4}
                onPress={() => run(() => deliveriesApi.confirmPickup(id, otp), 'Package picked up. Safe travels!')} />
            </View>
          )}
          {isDriver && d.status === 'in_transit' && (
            <View style={S.card}>
              <Text style={S.cardTitle}>At the drop-off?</Text>
              <Text style={[S.muted, { marginBottom: Spacing.sm }]}>Let {d.recipientName} know you've arrived. They'll get a text.</Text>
              <Button title="I've arrived" loading={busy} onPress={() => run(() => deliveriesApi.markArrived(id))} />
            </View>
          )}
          {isDriver && d.status === 'arrived' && (
            <View style={S.card}>
              <Text style={S.cardTitle}>Confirm delivery</Text>
              <Text style={[S.muted, { marginBottom: Spacing.sm }]}>
                Ask {d.recipientName} for the 4-digit drop-off code from their text message.
              </Text>
              <Input placeholder="0000" value={otp} onChangeText={t => setOtp(t.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" maxLength={4} style={S.otpInput} />
              <Button title="Confirm delivery" loading={busy} disabled={otp.length !== 4}
                onPress={() => run(() => deliveriesApi.confirmDropoff(id, otp), 'Package delivered. Thank you!')} />

              <View style={S.proofBox}>
                <Text style={S.proofTitle}>Recipient not answering?</Text>
                {proofMinutesLeft > 0 ? (
                  <Text style={S.muted}>
                    If you can't reach {d.recipientName}, you can complete the delivery with a photo in {proofMinutesLeft} min.
                  </Text>
                ) : (
                  <>
                    <Text style={[S.muted, { marginBottom: Spacing.sm }]}>
                      Leave the package somewhere safe and take a clear photo of it at the drop-off.
                    </Text>
                    <Button title="Complete with photo" variant="outline" loading={busy} onPress={completeWithPhoto} />
                  </>
                )}
              </View>
            </View>
          )}

          <Timeline d={d} />

          {/* Package */}
          <View style={S.card}>
            <Text style={S.cardTitle}>Package</Text>
            <Row icon={(size?.icon ?? 'cube-outline') as any} label={size?.label ?? d.packageSize} value={`$${Number(d.price).toFixed(2)}`} />
            <Text style={S.body}>{d.packageDescription}</Text>
            {d.isFragile && <Text style={S.fragile}>⚠️ Fragile — handle with care</Text>}
            {!!d.specialInstructions && <Text style={[S.muted, { marginTop: Spacing.xs }]}>Note: {d.specialInstructions}</Text>}
          </View>

          {/* People */}
          <View style={S.card}>
            <Text style={S.cardTitle}>People</Text>
            {isDriver && d.sender && <Row icon="person-outline" label="Sender" value={`${d.sender.firstName} ${d.sender.lastName}`} />}
            {isSender && d.trip.driver && <Row icon="car-outline" label="Driver" value={`${d.trip.driver.firstName} ${d.trip.driver.lastName}`} />}
            <Row icon="person-circle-outline" label="Recipient" value={d.recipientName} />
            <TouchableOpacity style={S.msgBtn} onPress={openChat} accessibilityRole="button">
              <Ionicons name="chatbubble-ellipses-outline" size={18} color={Colors.primary} />
              <Text style={S.msgTxt}>Message {isSender ? 'driver' : 'sender'}</Text>
            </TouchableOpacity>
          </View>

          {isSender && awaitingPickup && (
            <Button title="Cancel delivery" variant="ghost" onPress={confirmCancel} loading={busy} />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Row({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  return (
    <View style={S.row}>
      <Ionicons name={icon} size={18} color={Colors.textSecondary} />
      <Text style={S.rowLabel}>{label}</Text>
      <Text style={S.rowValue} numberOfLines={1}>{value}</Text>
    </View>
  );
}

const S = StyleSheet.create({
  safe:    { flex: 1, backgroundColor: Colors.background },
  center:  { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl },
  header:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.md, paddingVertical: Spacing.md, backgroundColor: Colors.surface, borderBottomWidth: 1, borderBottomColor: Colors.border },
  headerTitle: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.textPrimary },
  content: { padding: Spacing.md, gap: Spacing.md, paddingBottom: Spacing.xl },

  banner:    { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.md, borderRadius: Radius.md, backgroundColor: Colors.primaryLight },
  bannerTxt: { flex: 1, fontSize: FontSize.sm, color: Colors.primaryDark, fontWeight: '600' },

  card:      { backgroundColor: Colors.surface, borderRadius: Radius.md, padding: Spacing.md, borderWidth: 1, borderColor: Colors.border },
  cardTitle: { fontSize: FontSize.md, fontWeight: '700', color: Colors.textPrimary, marginBottom: Spacing.sm },
  route:     { fontSize: FontSize.md, fontWeight: '700', color: Colors.secondary, marginBottom: 4 },
  muted:     { fontSize: FontSize.sm, color: Colors.textSecondary },
  body:      { fontSize: FontSize.md, color: Colors.textPrimary, marginTop: Spacing.sm },
  fragile:   { fontSize: FontSize.sm, color: Colors.warning, fontWeight: '600', marginTop: Spacing.xs },

  codeCard:  { alignItems: 'center', backgroundColor: Colors.secondary, borderColor: Colors.secondary },
  codeLabel: { fontSize: FontSize.sm, color: Colors.secondaryLight, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 },
  code:      { fontSize: 44, fontWeight: '800', color: Colors.white, letterSpacing: 12, marginVertical: Spacing.sm },
  codeHint:  { fontSize: FontSize.sm, color: Colors.secondaryLight, textAlign: 'center' },

  otpInput:  { fontSize: 24, letterSpacing: 10, textAlign: 'center', fontWeight: '700' },
  proofBox:   { marginTop: Spacing.md, paddingTop: Spacing.md, borderTopWidth: 1, borderTopColor: Colors.border },
  proofTitle: { fontSize: FontSize.sm, fontWeight: '700', color: Colors.textPrimary, marginBottom: 4 },

  stepRow:       { flexDirection: 'row' },
  stepRail:      { width: 22, alignItems: 'center', marginRight: Spacing.sm },
  stepDot:       { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: Colors.border, backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center' },
  stepDotDone:   { backgroundColor: Colors.primary, borderColor: Colors.primary },
  stepLine:      { flex: 1, width: 2, backgroundColor: Colors.border, marginVertical: 2 },
  stepLineDone:  { backgroundColor: Colors.primary },
  stepLabel:     { fontSize: FontSize.md, fontWeight: '600', color: Colors.textPrimary },
  stepLabelTodo: { color: Colors.textMuted, fontWeight: '500' },

  row:      { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  rowLabel: { fontSize: FontSize.sm, color: Colors.textSecondary, marginLeft: Spacing.sm, width: 80 },
  rowValue: { flex: 1, fontSize: FontSize.md, color: Colors.textPrimary, fontWeight: '600', textAlign: 'right' },

  msgBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: Spacing.sm, paddingVertical: 10, borderRadius: Radius.full, borderWidth: 1.5, borderColor: Colors.primary },
  msgTxt: { color: Colors.primary, fontWeight: '700', fontSize: FontSize.md },
});
