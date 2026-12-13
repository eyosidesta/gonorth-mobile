import { api } from '../lib/api';

export interface Vehicle {
  id: string;
  make: string;
  model: string;
  year: number;
  color: string;
  plateNumber: string;
  province: string;
  passengerSeatCount: number;
  hasAc: boolean;
  isPrimary: boolean;
  photoUrl: string | null;
}

export interface CreateVehicleDto {
  make: string;
  model: string;
  year: number;
  color: string;
  plateNumber: string;
  province: string;
  passengerSeatCount: number;
  hasAc: boolean;
}

export const driversApi = {
  createProfile: (formData: FormData) =>
    api.post('/drivers/profile', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  getProfile: () => api.get('/drivers/profile'),

  listVehicles: () => api.get<Vehicle[]>('/drivers/vehicles'),

  addVehicle: (dto: CreateVehicleDto) =>
    api.post<Vehicle>('/drivers/vehicles', dto),

  updateVehicle: (id: string, dto: Partial<CreateVehicleDto>) =>
    api.patch<Vehicle>(`/drivers/vehicles/${id}`, dto),

  deleteVehicle: (id: string) =>
    api.delete(`/drivers/vehicles/${id}`),

  setPrimary: (id: string) =>
    api.post<Vehicle>(`/drivers/vehicles/${id}/primary`),

  /** Optional car photo, shown to passengers on the trip page. */
  uploadPhoto: (id: string, uri: string) => {
    const name = uri.split('/').pop() || 'vehicle.jpg';
    const ext = name.split('.').pop()?.toLowerCase();
    const type = ext === 'png' ? 'image/png' : ext === 'heic' ? 'image/heic' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
    const form = new FormData();
    form.append('photo', { uri, name, type } as any);
    return api.post<Vehicle>(`/drivers/vehicles/${id}/photo`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  removePhoto: (id: string) =>
    api.delete<Vehicle>(`/drivers/vehicles/${id}/photo`),
};
