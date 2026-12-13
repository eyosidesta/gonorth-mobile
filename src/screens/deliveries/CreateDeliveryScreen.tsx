import React, { useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch,
  KeyboardAvoidingView, Platform, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import { Colors, FontSize, Radius, Spacing } from '../../constants/theme';
import Input from '../../components/common/Input';
import Button from '../../components/common/Button';
import { Trip } from '../../api/trips.api';
import { deliveriesApi, PACKAGE_SIZES, PackageSize, toE164CA } from '../../api/deliveries.api';
import { extractError } from '../../lib/error';

type Props = {
  navigation: NativeStackNavigationProp<any>;
  route: RouteProp<{ CreateDelivery: { trip: Trip } }, 'CreateDelivery'>;
};

const SIZE_ORDER: PackageSize[] = ['envelope', 'small', 'medium', 'large'];

function priceFor(trip: Trip, size: PackageSize): number | null {
  const raw = {
    envelope: trip.pkgPriceEnvelope,
    small: trip.pkgPriceSmall,
    medium: trip.pkgPriceMedium,
    large: trip.pkgPriceLarge,
  }[size];
  if (raw == null) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function formatDeparture(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString('en-CA', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export default function CreateDeliveryScreen({ navigation, route }: Props) {
  const { trip } = route.params;

  // Only offer sizes this trip accepts (≤ max) and has priced.
  const sizes = useMemo(() => {
    const maxIdx = trip.maxPackageSize ? SIZE_ORDER.indexOf(trip.maxPackageSize as PackageSize) : SIZE_ORDER.length - 1;
    return PACKAGE_SIZES
      .filter(s => SIZE_ORDER.indexOf(s.key) <= maxIdx)
      .map(s => ({ ...s, price: priceFor(trip, s.key) }))
      .filter(s => s.price != null) as (typeof PACKAGE_SIZES[number] & { price: number })[];
  }, [trip]);

  const [size, setSize] = useState<PackageSize | null>(sizes.length === 1 ? sizes[0].key : null);
  const [description, setDescription] = useState('');
  const [isFragile, setIsFragile] = useState(false);
  const [instructions, setInstructions] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const selected = sizes.find(s => s.key === size);

  const validate = () => {
    const e: Record<string, string> = {};
    if (!size) e.size = 'Choose a package size';
    if (description.trim().length < 3) e.description = 'Describe what you are sending';
    if (!recipientName.trim()) e.recipientName = 'Recipient name is required';
    if (!toE164CA(recipientPhone)) e.recipientPhone = 'Enter a 10-digit Canadian phone number';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async () => {
    if (!validate() || !size) return;
    setSubmitting(true);
    try {
      const { data } = await deliveriesApi.create({
        tripId: trip.id,
        fromWaypointId: trip.originWaypointId,
        toWaypointId: trip.destinationWaypointId,
        packageSize: size,
        packageDescription: description.trim(),
        isFragile,
        specialInstructions: instructions.trim() || undefined,
        recipientName: recipientName.trim(),
        recipientPhone: toE164CA(recipientPhone)!,
      });
      // Leave the trips flow and open the new delivery in the Deliveries tab.
      navigation.popToTop();
      navigation.navigate('Deliveries', {
        screen: 'DeliveryDetail',
        params: { id: data.id, justCreated: true },
        initial: false,
      });
    } catch (e) {
      Alert.alert('Could not send package', extractError(e));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={S.safe} edges={['top']}>
      <View style={S.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={10} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={24} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={S.headerTitle}>Send a package</Text>
        <View style={{ width: 24 }} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={S.content} keyboardShouldPersistTaps="handled">
          {/* Trip summary */}
          <View style={S.card}>
            <Text style={S.route} numberOfLines={2}>{trip.originName} → {trip.destinationName}</Text>
            <Text style={S.muted}>{formatDeparture(trip.departureAt)} · with {trip.firstName}</Text>
          </View>

          {/* Package size */}
          <Text style={S.section}>Package size</Text>
          {sizes.length === 0 ? (
            <Text style={S.errorTxt}>This driver hasn't set package prices for this trip.</Text>
          ) : (
            <View style={{ gap: Spacing.sm }}>
              {sizes.map(s => {
                const active = s.key === size;
                return (
                  <TouchableOpacity
                    key={s.key}
                    style={[S.sizeRow, active && S.sizeRowActive]}
                    onPress={() => setSize(s.key)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                  >
                    <Ionicons name={s.icon as any} size={22} color={active ? Colors.primary : Colors.textSecondary} />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={S.sizeLabel}>{s.label}</Text>
                      <Text style={S.muted}>{s.hint}</Text>
                    </View>
                    <Text style={S.sizePrice}>${s.price.toFixed(2)}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
          {errors.size && <Text style={S.errorTxt}>{errors.size}</Text>}

          {/* Package details */}
          <Text style={S.section}>What are you sending?</Text>
          <Input
            placeholder="e.g. Two books and a phone charger"
            value={description}
            onChangeText={setDescription}
            maxLength={500}
            multiline
            error={errors.description}
          />
          <View style={S.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={S.sizeLabel}>Fragile</Text>
              <Text style={S.muted}>The driver will handle it with extra care</Text>
            </View>
            <Switch
              value={isFragile}
              onValueChange={setIsFragile}
              trackColor={{ true: Colors.primary, false: Colors.border }}
            />
          </View>
          <Input
            label="Instructions for the driver (optional)"
            placeholder="Meeting point, buzzer code, best time…"
            value={instructions}
            onChangeText={setInstructions}
            maxLength={500}
            multiline
          />

          {/* Recipient */}
          <Text style={S.section}>Recipient</Text>
          <Text style={[S.muted, { marginBottom: Spacing.sm }]}>
            They'll get a text with a link to track the package and the code to give the driver at drop-off. No app needed.
          </Text>
          <Input
            label="Full name"
            value={recipientName}
            onChangeText={setRecipientName}
            autoCapitalize="words"
            maxLength={255}
            error={errors.recipientName}
          />
          <Input
            label="Mobile number"
            placeholder="416 555 0123"
            value={recipientPhone}
            onChangeText={setRecipientPhone}
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            error={errors.recipientPhone}
          />
        </ScrollView>

        <View style={S.footer}>
          <View>
            <Text style={S.total}>{selected ? `$${selected.price.toFixed(2)}` : '—'}</Text>
            <Text style={S.muted}>total</Text>
          </View>
          <Button
            title="Send package"
            onPress={submit}
            loading={submitting}
            disabled={sizes.length === 0}
            style={{ flex: 1, marginLeft: Spacing.md }}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const S = StyleSheet.create({
  safe:    { flex: 1, backgroundColor: Colors.background },
  header:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.md, paddingVertical: Spacing.md, backgroundColor: Colors.surface, borderBottomWidth: 1, borderBottomColor: Colors.border },
  headerTitle: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.textPrimary },
  content: { padding: Spacing.md, paddingBottom: Spacing.xl },

  card:  { backgroundColor: Colors.surface, borderRadius: Radius.md, padding: Spacing.md, borderWidth: 1, borderColor: Colors.border },
  route: { fontSize: FontSize.md, fontWeight: '700', color: Colors.secondary, marginBottom: 4 },
  muted: { fontSize: FontSize.sm, color: Colors.textSecondary },

  section: { fontSize: FontSize.md, fontWeight: '700', color: Colors.textPrimary, marginTop: Spacing.lg, marginBottom: Spacing.sm },

  sizeRow:       { flexDirection: 'row', alignItems: 'center', padding: Spacing.md, borderRadius: Radius.md, backgroundColor: Colors.surface, borderWidth: 1.5, borderColor: Colors.border },
  sizeRowActive: { borderColor: Colors.primary, backgroundColor: Colors.primaryLight },
  sizeLabel:     { fontSize: FontSize.md, fontWeight: '600', color: Colors.textPrimary },
  sizePrice:     { fontSize: FontSize.md, fontWeight: '700', color: Colors.secondary },

  switchRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.surface, borderRadius: Radius.md, padding: Spacing.md, borderWidth: 1, borderColor: Colors.border, marginBottom: Spacing.md },

  errorTxt: { fontSize: FontSize.sm, color: Colors.danger, marginTop: Spacing.xs },

  footer: { flexDirection: 'row', alignItems: 'center', padding: Spacing.md, backgroundColor: Colors.surface, borderTopWidth: 1, borderTopColor: Colors.border },
  total:  { fontSize: FontSize.xl, fontWeight: '800', color: Colors.secondary },
});
