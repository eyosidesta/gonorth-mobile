import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Switch,
  Alert, ActivityIndicator, KeyboardAvoidingView, Platform, Modal, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Colors, FontSize, Radius, Spacing } from '../../constants/theme';
import { driversApi, CreateVehicleDto, Vehicle } from '../../api/drivers.api';
import { extractError } from '../../lib/error';

export const PROVINCES = [
  { label: 'Ontario', value: 'ON' },
  { label: 'Quebec', value: 'QC' },
  { label: 'British Columbia', value: 'BC' },
  { label: 'Alberta', value: 'AB' },
  { label: 'Manitoba', value: 'MB' },
  { label: 'Saskatchewan', value: 'SK' },
  { label: 'Nova Scotia', value: 'NS' },
  { label: 'New Brunswick', value: 'NB' },
  { label: 'Prince Edward Island', value: 'PE' },
  { label: 'Newfoundland & Labrador', value: 'NL' },
  { label: 'Yukon', value: 'YT' },
  { label: 'Northwest Territories', value: 'NT' },
  { label: 'Nunavut', value: 'NU' },
];

const MAX_YEAR = new Date().getFullYear() + 1;

type Props = NativeStackScreenProps<any, 'VehicleForm'>;

export default function VehicleFormScreen({ navigation, route }: Props) {
  const existing = (route.params as { vehicle?: Vehicle } | undefined)?.vehicle;
  const isEdit = !!existing;

  const [form, setForm] = useState<Omit<CreateVehicleDto, 'year'>>({
    make: existing?.make ?? '',
    model: existing?.model ?? '',
    color: existing?.color ?? '',
    plateNumber: existing?.plateNumber ?? '',
    province: existing?.province ?? 'ON',
    passengerSeatCount: existing?.passengerSeatCount ?? 4,
    hasAc: existing?.hasAc ?? true,
  });
  // Kept as text so the field can be cleared while typing.
  const [year, setYear] = useState(String(existing?.year ?? new Date().getFullYear()));
  const [showProvinces, setShowProvinces] = useState(false);
  const [saving, setSaving] = useState(false);
  // Optional car photo: an uploaded URL, a new local file, or none.
  const [photo, setPhoto] = useState<string | null>(existing?.photoUrl ?? null);
  const photoChanged = photo !== (existing?.photoUrl ?? null);

  const pickPhoto = async (source: 'camera' | 'library') => {
    const opts: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'], allowsEditing: true, aspect: [16, 9], quality: 0.7,
    };
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Camera access needed', 'Allow camera access in Settings, or choose a photo from your library.');
        return;
      }
    }
    const res = source === 'camera'
      ? await ImagePicker.launchCameraAsync(opts)
      : await ImagePicker.launchImageLibraryAsync(opts);
    if (!res.canceled && res.assets[0]) setPhoto(res.assets[0].uri);
  };

  const choosePhoto = () => {
    const buttons: { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }[] = [
      { text: 'Take photo', onPress: () => pickPhoto('camera') },
      { text: 'Choose from library', onPress: () => pickPhoto('library') },
    ];
    if (photo) buttons.push({ text: 'Remove photo', style: 'destructive', onPress: () => setPhoto(null) });
    buttons.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert('Vehicle photo', 'Passengers see this photo on your trips.', buttons);
  };

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm(f => ({ ...f, [key]: value }));

  const validate = (): string | null => {
    const y = parseInt(year, 10);
    if (!form.make.trim()) return 'Make is required (e.g. Toyota)';
    if (!form.model.trim()) return 'Model is required (e.g. Camry)';
    if (!form.color.trim()) return 'Colour is required';
    if (!form.plateNumber.trim()) return 'Licence plate is required';
    if (!y || y < 1990 || y > MAX_YEAR) return `Year must be between 1990 and ${MAX_YEAR}`;
    return null;
  };

  const handleSave = async () => {
    const err = validate();
    if (err) { Alert.alert('Check your details', err); return; }

    const payload: CreateVehicleDto = {
      ...form,
      make: form.make.trim(),
      model: form.model.trim(),
      color: form.color.trim(),
      plateNumber: form.plateNumber.trim(),
      year: parseInt(year, 10),
    };

    setSaving(true);
    let vehicleId: string;
    try {
      if (existing) {
        await driversApi.updateVehicle(existing.id, payload);
        vehicleId = existing.id;
      } else {
        vehicleId = (await driversApi.addVehicle(payload)).data.id;
      }
    } catch (e) {
      setSaving(false);
      Alert.alert('Could not save vehicle', extractError(e, 'Please try again.'));
      return;
    }

    // The vehicle is saved; the photo is a separate, optional step.
    if (photoChanged) {
      try {
        if (photo) await driversApi.uploadPhoto(vehicleId, photo);
        else await driversApi.removePhoto(vehicleId);
      } catch (e) {
        setSaving(false);
        Alert.alert(
          'Vehicle saved, photo not updated',
          extractError(e, 'You can try adding the photo again from My vehicles.'),
          [{ text: 'OK', onPress: () => navigation.goBack() }],
        );
        return;
      }
    }

    setSaving(false);
    navigation.goBack();
  };

  const provinceLabel = PROVINCES.find(p => p.value === form.province)?.label ?? 'Select province';

  return (
    <SafeAreaView style={S.safe} edges={['top']}>
      <View style={S.header}>
        <TouchableOpacity style={S.headerBtn} onPress={() => navigation.goBack()} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={24} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={S.headerTitle}>{isEdit ? 'Edit vehicle' : 'Add vehicle'}</Text>
        <View style={S.headerBtn} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={S.body} keyboardShouldPersistTaps="handled">
          <Field label="Photo (optional)" hint="A clear photo of the outside of your car helps passengers find you.">
            <TouchableOpacity style={[S.photoBox, photo && S.photoBoxFilled]} onPress={choosePhoto}
              accessibilityLabel={photo ? 'Change vehicle photo' : 'Add vehicle photo'}>
              {photo ? (
                <>
                  <Image source={{ uri: photo }} style={S.photoImg} resizeMode="cover" />
                  <View style={S.photoEdit}>
                    <Ionicons name="camera" size={14} color="#fff" />
                    <Text style={S.photoEditTxt}>Change</Text>
                  </View>
                </>
              ) : (
                <View style={S.photoEmpty}>
                  <Ionicons name="camera-outline" size={28} color={Colors.primary} />
                  <Text style={S.photoEmptyTxt}>Add a photo of your car</Text>
                </View>
              )}
            </TouchableOpacity>
          </Field>

          <Field label="Make">
            <TextInput style={S.input} value={form.make} onChangeText={v => set('make', v)}
              placeholder="e.g. Toyota" placeholderTextColor={Colors.textMuted} maxLength={100} />
          </Field>

          <Field label="Model">
            <TextInput style={S.input} value={form.model} onChangeText={v => set('model', v)}
              placeholder="e.g. Camry" placeholderTextColor={Colors.textMuted} maxLength={100} />
          </Field>

          <View style={S.row}>
            <Field label="Year" style={{ flex: 1 }}>
              <TextInput style={S.input} value={year} onChangeText={v => setYear(v.replace(/\D/g, ''))}
                keyboardType="number-pad" maxLength={4} placeholderTextColor={Colors.textMuted} />
            </Field>
            <Field label="Colour" style={{ flex: 1 }}>
              <TextInput style={S.input} value={form.color} onChangeText={v => set('color', v)}
                placeholder="e.g. Silver" placeholderTextColor={Colors.textMuted} maxLength={50} />
            </Field>
          </View>

          <Field label="Licence plate">
            <TextInput style={S.input} value={form.plateNumber}
              onChangeText={v => set('plateNumber', v.toUpperCase())}
              placeholder="e.g. ABCD 123" placeholderTextColor={Colors.textMuted}
              autoCapitalize="characters" maxLength={20} />
          </Field>

          <Field label="Province of registration">
            <TouchableOpacity style={S.select} onPress={() => setShowProvinces(true)}>
              <Text style={S.selectTxt}>{provinceLabel}</Text>
              <Ionicons name="chevron-down" size={16} color={Colors.textMuted} />
            </TouchableOpacity>
          </Field>

          <Field label="Passenger seats" hint="Seats for passengers, not counting the driver">
            <View style={S.stepper}>
              <TouchableOpacity style={S.stepperBtn} accessibilityLabel="Fewer seats"
                onPress={() => set('passengerSeatCount', Math.max(1, form.passengerSeatCount - 1))}>
                <Ionicons name="remove" size={20} color={Colors.textPrimary} />
              </TouchableOpacity>
              <Text style={S.stepperVal}>{form.passengerSeatCount}</Text>
              <TouchableOpacity style={S.stepperBtn} accessibilityLabel="More seats"
                onPress={() => set('passengerSeatCount', Math.min(8, form.passengerSeatCount + 1))}>
                <Ionicons name="add" size={20} color={Colors.textPrimary} />
              </TouchableOpacity>
            </View>
          </Field>

          <View style={S.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={S.label}>Air conditioning</Text>
              <Text style={S.hint}>Does this vehicle have A/C?</Text>
            </View>
            <Switch value={form.hasAc} onValueChange={v => set('hasAc', v)}
              trackColor={{ false: Colors.border, true: Colors.primaryLight }}
              thumbColor={form.hasAc ? Colors.primary : Colors.textMuted} />
          </View>
        </ScrollView>

        <View style={S.footer}>
          <TouchableOpacity style={[S.saveBtn, saving && { opacity: 0.6 }]} onPress={handleSave} disabled={saving}>
            {saving
              ? <ActivityIndicator color="#fff" />
              : <Text style={S.saveTxt}>{isEdit ? 'Save changes' : 'Add vehicle'}</Text>}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <Modal visible={showProvinces} animationType="slide" presentationStyle="pageSheet"
        onRequestClose={() => setShowProvinces(false)}>
        <SafeAreaView style={S.safe}>
          <View style={S.header}>
            <View style={S.headerBtn} />
            <Text style={S.headerTitle}>Province</Text>
            <TouchableOpacity style={S.headerBtn} onPress={() => setShowProvinces(false)} accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={Colors.textPrimary} />
            </TouchableOpacity>
          </View>
          <ScrollView>
            {PROVINCES.map(p => {
              const active = p.value === form.province;
              return (
                <TouchableOpacity key={p.value} style={[S.provRow, active && S.provRowActive]}
                  onPress={() => { set('province', p.value); setShowProvinces(false); }}>
                  <Text style={[S.provTxt, active && S.provTxtActive]}>{p.label}</Text>
                  {active && <Ionicons name="checkmark" size={18} color={Colors.primary} />}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

function Field({ label, hint, style, children }: {
  label: string; hint?: string; style?: object; children: React.ReactNode;
}) {
  return (
    <View style={[S.field, style]}>
      <Text style={S.label}>{label}</Text>
      {children}
      {hint ? <Text style={[S.hint, { marginTop: 4 }]}>{hint}</Text> : null}
    </View>
  );
}

const S = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm, paddingVertical: 10,
    backgroundColor: Colors.surface, borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  headerBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.textPrimary },

  body: { padding: Spacing.md, paddingBottom: Spacing.xl },
  row: { flexDirection: 'row', gap: 12 },
  field: { marginBottom: Spacing.md },
  label: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary, marginBottom: 6 },
  hint: { fontSize: 12, color: Colors.textMuted },
  input: {
    backgroundColor: Colors.surface, borderWidth: 1.5, borderColor: Colors.border, borderRadius: Radius.md,
    paddingHorizontal: Spacing.md, paddingVertical: 12, fontSize: FontSize.md, color: Colors.textPrimary,
  },
  select: {
    backgroundColor: Colors.surface, borderWidth: 1.5, borderColor: Colors.border, borderRadius: Radius.md,
    paddingHorizontal: Spacing.md, paddingVertical: 12,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  selectTxt: { fontSize: FontSize.md, color: Colors.textPrimary },

  photoBox: {
    height: 170, borderRadius: Radius.md, overflow: 'hidden',
    borderWidth: 2, borderStyle: 'dashed', borderColor: Colors.border, backgroundColor: Colors.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  photoBoxFilled: { borderStyle: 'solid', borderColor: Colors.primary },
  photoImg: { width: '100%', height: '100%' },
  photoEmpty: { alignItems: 'center', gap: 8 },
  photoEmptyTxt: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.primary },
  photoEdit: {
    position: 'absolute', right: 10, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: Radius.full, paddingHorizontal: 10, paddingVertical: 5,
  },
  photoEditTxt: { color: '#fff', fontSize: 12, fontWeight: '600' },

  stepper: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start',
    backgroundColor: Colors.surface, borderWidth: 1.5, borderColor: Colors.border, borderRadius: Radius.md,
  },
  stepperBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  stepperVal: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.textPrimary, paddingHorizontal: Spacing.lg },

  switchRow: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.md,
    borderTopWidth: 1, borderTopColor: Colors.border,
  },

  footer: {
    padding: Spacing.md, backgroundColor: Colors.surface,
    borderTopWidth: 1, borderTopColor: Colors.border,
  },
  saveBtn: {
    backgroundColor: Colors.primary, borderRadius: Radius.md, paddingVertical: 14,
    alignItems: 'center', justifyContent: 'center',
  },
  saveTxt: { color: '#fff', fontSize: FontSize.md, fontWeight: '700' },

  provRow: {
    paddingHorizontal: Spacing.md, paddingVertical: 14,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  provRowActive: { backgroundColor: Colors.primaryLight },
  provTxt: { fontSize: FontSize.md, color: Colors.textPrimary },
  provTxtActive: { color: Colors.primary, fontWeight: '600' },
});
