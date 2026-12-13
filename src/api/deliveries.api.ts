import { api } from '../lib/api';

export type PackageSize = 'envelope' | 'small' | 'medium' | 'large';

export type DeliveryStatus =
  | 'confirmed'
  | 'pickup_pending'
  | 'in_transit'
  | 'arrived'
  | 'delivered'
  | 'delivered_with_proof'
  | 'cancelled'
  | 'disputed';

export type MilestoneType =
  | 'driver_departed'
  | 'arrived_at_pickup'
  | 'package_picked_up'
  | 'in_transit'
  | 'driver_nearby'
  | 'arrived_at_destination'
  | 'delivered'
  | 'delivered_with_proof';

export interface DeliveryMilestone {
  id: string;
  milestone: MilestoneType;
  occurredAt: string;
}

export interface Delivery {
  id: string;
  tripId: string;
  senderId: string;
  fromWaypointId: string;
  toWaypointId: string;
  packageSize: PackageSize;
  packageWeightKg: string | number | null;
  packageDescription: string;
  isFragile: boolean;
  specialInstructions: string | null;
  price: string | number;
  platformFee: string | number;
  status: DeliveryStatus;
  /** Only meaningful to the sender: they show it to the driver at handoff. */
  pickupOtp?: string;
  pickupConfirmedAt: string | null;
  dropoffConfirmedAt: string | null;
  arrivedAt: string | null;
  recipientName: string;
  recipientPhone: string;
  createdAt: string;
  fromWaypoint: { name: string };
  toWaypoint: { name: string };
  trip: {
    id: string;
    departureAt: string;
    driverId?: string;
    driver?: { firstName: string; lastName: string };
  };
  sender?: { id?: string; firstName: string; lastName: string; phone: string | null };
  milestones?: DeliveryMilestone[];
}

export interface CreateDeliveryPayload {
  tripId: string;
  fromWaypointId: string;
  toWaypointId: string;
  packageSize: PackageSize;
  packageWeightKg?: number;
  packageDescription: string;
  isFragile: boolean;
  specialInstructions?: string;
  recipientName: string;
  recipientPhone: string; // E.164, e.g. +14161234567
}

export const deliveriesApi = {
  create: (data: CreateDeliveryPayload) => api.post<Delivery>('/deliveries', data),

  /** Deliveries I am sending. */
  listMine: () => api.get<Delivery[]>('/deliveries'),

  /** Deliveries carried on my trips (driver). */
  listForDriver: () => api.get<Delivery[]>('/deliveries/driver'),

  findOne: (id: string) => api.get<Delivery>(`/deliveries/${id}`),

  cancel: (id: string) => api.delete<void>(`/deliveries/${id}`),

  confirmPickup: (id: string, otp: string) =>
    api.patch<Delivery>(`/deliveries/${id}/confirm-pickup`, { otp }),

  markArrived: (id: string) => api.patch<Delivery>(`/deliveries/${id}/mark-arrived`),

  confirmDropoff: (id: string, otp: string) =>
    api.patch<Delivery>(`/deliveries/${id}/confirm-dropoff`, { otp }),

  /** Fallback when the recipient can't give the drop-off code: upload a photo (unlocks 10 min after arrival). */
  completeWithProof: (id: string, photoUri: string, note?: string) => {
    const form = new FormData();
    form.append('photo', { uri: photoUri, name: 'proof.jpg', type: 'image/jpeg' } as any);
    if (note) form.append('note', note);
    return api.post<Delivery>(`/deliveries/${id}/proof`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
};

/** Minutes the driver must wait after arriving before photo proof unlocks (mirrors backend). */
export const PROOF_WINDOW_MIN = 10;

// ─── Display helpers shared by the delivery screens ──────────────────────────

export const PACKAGE_SIZES: { key: PackageSize; label: string; hint: string; icon: string }[] = [
  { key: 'envelope', label: 'Envelope',  hint: 'Documents, letters',       icon: 'mail-outline' },
  { key: 'small',    label: 'Small',     hint: 'Shoebox size, up to 5 kg', icon: 'cube-outline' },
  { key: 'medium',   label: 'Medium',    hint: 'Carry-on size, up to 15 kg', icon: 'briefcase-outline' },
  { key: 'large',    label: 'Large',     hint: 'Suitcase size, up to 30 kg', icon: 'archive-outline' },
];

export const STATUS_META: Record<DeliveryStatus, { label: string; tone: 'info' | 'warn' | 'ok' | 'muted' | 'danger' }> = {
  confirmed:            { label: 'Awaiting pickup', tone: 'info' },
  pickup_pending:       { label: 'Awaiting pickup', tone: 'info' },
  in_transit:           { label: 'In transit',      tone: 'warn' },
  arrived:              { label: 'Arrived',         tone: 'warn' },
  delivered:            { label: 'Delivered',       tone: 'ok' },
  delivered_with_proof: { label: 'Delivered',       tone: 'ok' },
  cancelled:            { label: 'Cancelled',       tone: 'muted' },
  disputed:             { label: 'Disputed',        tone: 'danger' },
};

/** Normalise a Canadian phone number typed by the user to E.164 (+1XXXXXXXXXX). */
export function toE164CA(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return null;
}
