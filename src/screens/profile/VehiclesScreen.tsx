import React, { useCallback, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, Alert, ActivityIndicator, RefreshControl, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, FontSize, Radius, Spacing } from '../../constants/theme';
import { driversApi, Vehicle } from '../../api/drivers.api';
import { extractError } from '../../lib/error';

type Props = { navigation: NativeStackNavigationProp<any> };

export default function VehiclesScreen({ navigation }: Props) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const res = await driversApi.listVehicles();
      setVehicles(res.data);
      setError(null);
    } catch (e) {
      setError(extractError(e, 'Could not load your vehicles.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const makePrimary = async (v: Vehicle) => {
    setBusyId(v.id);
    try {
      await driversApi.setPrimary(v.id);
      await load();
    } catch (e) {
      Alert.alert('Could not update', extractError(e, 'Please try again.'));
    } finally {
      setBusyId(null);
    }
  };

  const remove = (v: Vehicle) => {
    Alert.alert('Remove vehicle', `Remove your ${v.year} ${v.make} ${v.model}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove', style: 'destructive', onPress: async () => {
          setBusyId(v.id);
          try {
            await driversApi.deleteVehicle(v.id);
            setVehicles(list => list.filter(x => x.id !== v.id));
          } catch (e) {
            Alert.alert('Could not remove', extractError(e, 'Please try again.'));
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);
  };

  const renderItem = ({ item: v }: { item: Vehicle }) => {
    const busy = busyId === v.id;
    return (
      <View style={[S.card, v.isPrimary && S.cardPrimary]}>
        <View style={S.cardTop}>
          {v.photoUrl ? (
            <Image source={{ uri: v.photoUrl }} style={S.carThumb} accessibilityLabel={`Photo of ${v.make} ${v.model}`} />
          ) : (
            <View style={S.carIcon}>
              <Ionicons name="car-sport" size={24} color={Colors.secondary} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={S.carName} numberOfLines={1}>{v.year} {v.make} {v.model}</Text>
            <Text style={S.carSub}>{v.color} · {v.plateNumber} · {v.province}</Text>
          </View>
          {v.isPrimary && (
            <View style={S.mainBadge}><Text style={S.mainBadgeTxt}>Main</Text></View>
          )}
        </View>

        <View style={S.specs}>
          <Spec icon="people-outline" text={`${v.passengerSeatCount} seat${v.passengerSeatCount !== 1 ? 's' : ''}`} />
          <Spec icon="snow-outline" text={v.hasAc ? 'A/C' : 'No A/C'} />
        </View>

        <View style={S.actions}>
          {busy ? <ActivityIndicator color={Colors.primary} style={{ flex: 1 }} /> : (
            <>
              <Action icon="create-outline" label="Edit" onPress={() => navigation.navigate('VehicleForm', { vehicle: v })} />
              {!v.isPrimary && <Action icon="star-outline" label="Make main" onPress={() => makePrimary(v)} />}
              {!v.isPrimary && <Action icon="trash-outline" label="Remove" danger onPress={() => remove(v)} />}
            </>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={S.safe} edges={['top']}>
      <View style={S.header}>
        <TouchableOpacity style={S.headerBtn} onPress={() => navigation.goBack()} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={24} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={S.headerTitle}>My vehicles</Text>
        <TouchableOpacity style={S.headerBtn} onPress={() => navigation.navigate('VehicleForm')} accessibilityLabel="Add vehicle">
          <Ionicons name="add" size={28} color={Colors.primary} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={S.center}><ActivityIndicator size="large" color={Colors.primary} /></View>
      ) : error ? (
        <View style={S.center}>
          <Ionicons name="cloud-offline-outline" size={48} color={Colors.textMuted} />
          <Text style={S.emptyTitle}>Something went wrong</Text>
          <Text style={S.emptySub}>{error}</Text>
          <TouchableOpacity style={S.primaryBtn} onPress={() => { setLoading(true); load(); }}>
            <Text style={S.primaryBtnTxt}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={vehicles}
          keyExtractor={v => v.id}
          renderItem={renderItem}
          contentContainerStyle={vehicles.length ? S.list : S.listEmpty}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={Colors.primary} />}
          ListHeaderComponent={vehicles.length > 1 ? (
            <Text style={S.tip}>Your main vehicle is used by default when you post a trip.</Text>
          ) : undefined}
          ListEmptyComponent={
            <View style={S.center}>
              <Ionicons name="car-outline" size={56} color={Colors.textMuted} />
              <Text style={S.emptyTitle}>No vehicles yet</Text>
              <Text style={S.emptySub}>Add the car you'll drive so passengers know what to look for.</Text>
              <TouchableOpacity style={S.primaryBtn} onPress={() => navigation.navigate('VehicleForm')}>
                <Text style={S.primaryBtnTxt}>Add a vehicle</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

function Spec({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={S.spec}>
      <Ionicons name={icon} size={14} color={Colors.textSecondary} />
      <Text style={S.specTxt}>{text}</Text>
    </View>
  );
}

function Action({ icon, label, onPress, danger }: {
  icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; danger?: boolean;
}) {
  const color = danger ? Colors.danger : Colors.secondary;
  return (
    <TouchableOpacity style={S.action} onPress={onPress}>
      <Ionicons name={icon} size={16} color={color} />
      <Text style={[S.actionTxt, { color }]}>{label}</Text>
    </TouchableOpacity>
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

  list: { padding: Spacing.md, gap: 12 },
  listEmpty: { flexGrow: 1 },
  tip: { fontSize: 13, color: Colors.textSecondary, marginBottom: 4 },

  card: {
    backgroundColor: Colors.surface, borderRadius: Radius.lg, padding: Spacing.md,
    borderWidth: 1, borderColor: Colors.border,
  },
  cardPrimary: { borderColor: Colors.primary },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  carIcon: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.secondaryLight,
    alignItems: 'center', justifyContent: 'center',
  },
  carThumb: { width: 64, height: 44, borderRadius: 8, backgroundColor: Colors.border },
  carName: { fontSize: FontSize.md, fontWeight: '700', color: Colors.textPrimary },
  carSub: { fontSize: 13, color: Colors.textSecondary, marginTop: 2 },
  mainBadge: { backgroundColor: Colors.primaryLight, borderRadius: Radius.full, paddingHorizontal: 10, paddingVertical: 3 },
  mainBadgeTxt: { fontSize: 12, fontWeight: '700', color: Colors.primary },

  specs: { flexDirection: 'row', gap: 16, marginTop: 12 },
  spec: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  specTxt: { fontSize: 13, color: Colors.textSecondary },

  actions: {
    flexDirection: 'row', marginTop: 12, paddingTop: 10, minHeight: 40,
    borderTopWidth: 1, borderTopColor: Colors.border,
  },
  action: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 6 },
  actionTxt: { fontSize: 14, fontWeight: '600' },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl },
  emptyTitle: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.textPrimary, marginTop: 12 },
  emptySub: { fontSize: FontSize.md, color: Colors.textSecondary, textAlign: 'center', marginTop: 6, lineHeight: 22 },
  primaryBtn: { backgroundColor: Colors.primary, borderRadius: Radius.md, paddingVertical: 12, paddingHorizontal: Spacing.lg, marginTop: Spacing.lg },
  primaryBtnTxt: { color: '#fff', fontSize: FontSize.md, fontWeight: '700' },
});
