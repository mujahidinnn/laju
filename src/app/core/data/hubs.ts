import { Hub, HubId } from '../models/types';

export const HUBS: Hub[] = [
  { id: 'JKT', city: 'Jakarta', province: 'DKI Jakarta', lat: -6.2088, lng: 106.8456 },
  { id: 'BDG', city: 'Bandung', province: 'Jawa Barat', lat: -6.9175, lng: 107.6191 },
  { id: 'SMG', city: 'Semarang', province: 'Jawa Tengah', lat: -6.9667, lng: 110.4167 },
  { id: 'YOG', city: 'Yogyakarta', province: 'DI Yogyakarta', lat: -7.7956, lng: 110.3695 },
  { id: 'SUB', city: 'Surabaya', province: 'Jawa Timur', lat: -7.2575, lng: 112.7521 },
  { id: 'MLG', city: 'Malang', province: 'Jawa Timur', lat: -7.9666, lng: 112.6326 },
  { id: 'DPS', city: 'Denpasar', province: 'Bali', lat: -8.65, lng: 115.2167 },
  { id: 'MDN', city: 'Medan', province: 'Sumatera Utara', lat: 3.5952, lng: 98.6722 },
  { id: 'PLM', city: 'Palembang', province: 'Sumatera Selatan', lat: -2.9761, lng: 104.7754 },
  { id: 'UPG', city: 'Makassar', province: 'Sulawesi Selatan', lat: -5.1477, lng: 119.4327 },
];

export const HUB_BY_ID = Object.fromEntries(HUBS.map((h) => [h.id, h])) as Record<HubId, Hub>;
export const hubCity = (id: HubId) => HUB_BY_ID[id].city;
