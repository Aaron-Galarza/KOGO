import api from './api';
import { Order } from '@/types';

export type FurnitureKind = 'table' | 'bar';
export type Furniture = {
  _id: string;
  zoneId: string;
  kind: FurnitureKind;
  code: string;
  name: string;
  capacity: number;
  shape: 'square' | 'rectangle' | 'circle';
  unavailable: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  status: 'free' | 'occupied' | 'unavailable' | 'reserved';
  activeOrders: number;
  activeTotal: number;
  nextReservation?: { start: string; people: number; status: string } | null;
  presentReservation?: boolean;
};
export type TableZone = { _id: string; name: string; order: number };
export type FurnitureInput = Omit<
  Furniture,
  '_id' | 'status' | 'activeOrders' | 'activeTotal'
>;
export type LayoutItem = Omit<FurnitureInput, 'zoneId'> & { id?: string };
const data = <T>(response: { data: { data: T } }) => response.data.data;
export const tablesService = {
  zones: () => api.get('/tables/zones').then(data<TableZone[]>),
  createZone: (body: { name: string; order?: number }) =>
    api.post('/tables/zones', body).then(data<TableZone>),
  updateZone: (id: string, body: { name: string }) =>
    api.put(`/tables/zones/${id}`, body).then(data<TableZone>),
  removeZone: (id: string) => api.delete(`/tables/zones/${id}`).then(data),
  furniture: (zoneId: string) =>
    api.get(`/tables/zones/${zoneId}/furniture`).then(data<Furniture[]>),
  saveLayout: (zoneId: string, items: LayoutItem[]) =>
    api
      .put(`/tables/zones/${zoneId}/layout`, { items })
      .then(data<Furniture[]>),
  createFurniture: (body: FurnitureInput) =>
    api.post('/tables/furniture', body).then(data<Furniture>),
  updateFurniture: (id: string, body: Partial<FurnitureInput>) =>
    api.put(`/tables/furniture/${id}`, body).then(data<Furniture>),
  removeFurniture: (id: string) =>
    api.delete(`/tables/furniture/${id}`).then(data),
  orders: (id: string) =>
    api.get(`/tables/furniture/${id}/orders`).then(data<Order[]>),
};
