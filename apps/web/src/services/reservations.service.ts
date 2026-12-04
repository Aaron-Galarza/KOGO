import api from "./api";

export type ReservationStatus =
  | "pending"
  | "confirmed"
  | "present"
  | "finished"
  | "cancelled"
  | "rejected"
  | "no_show"
  | "expired";
export const RESERVATION_STATUS_LABEL: Record<ReservationStatus, string> = {
  pending: "Pendiente",
  confirmed: "Confirmada",
  present: "Presente",
  finished: "Finalizada",
  cancelled: "Cancelada",
  rejected: "Rechazada",
  no_show: "No asistió",
  expired: "Vencida",
};
export type ReservationTable = {
  _id: string;
  zoneId: string;
  zoneName: string;
  kind: "table" | "bar";
  name: string;
  capacity: number;
  shape: "square" | "rectangle" | "circle";
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  available: boolean;
};
export type ReservationZone = {
  _id: string;
  name: string;
  tables: ReservationTable[];
};
export type Availability = {
  enabled: boolean;
  times: string[];
  zones: ReservationZone[];
  maxPeople?: number;
  maxAdvanceDays?: number;
};
export type ReservationCalendarData = {
  enabled: boolean;
  dates: string[];
  maxPeople: number;
  maxAdvanceDays: number;
};
export type ReservationInput = {
  date: string;
  time: string;
  people: number;
  tableId?: string;
  zoneId?: string;
  customer: { name: string; phone: string; email?: string; notes?: string };
};
export type Reservation = {
  _id: string;
  code: string;
  status: ReservationStatus;
  source: "admin" | "public";
  tableId: string;
  tableSnapshot: {
    zoneName: string;
    furnitureName: string;
    furnitureCode: string;
  };
  start: string;
  end: string;
  people: number;
  customer: { name: string; phone: string; email?: string; notes?: string };
};
export type ReservationConfig = {
  enabled: boolean;
  autoConfirm: boolean;
  durationMinutes: number;
  intervalMinutes: number;
  minNoticeHours: number;
  maxAdvanceDays: number;
  maxPeople: number;
  arrivalToleranceMinutes: number;
  pendingMinutes: number;
  days: number[];
  ranges: { open: string; close: string }[];
  blockedDates: string[];
  specialDates: {
    date: string;
    closed: boolean;
    ranges: { open: string; close: string }[];
  }[];
  enabledZoneIds: string[];
  enabledTableIds: string[];
};
const data = <T>(response: { data: { data: T } }) => response.data.data;

export const reservationsService = {
  calendar: (month: string, people: number) =>
    api
      .get("/reservations/calendar", { params: { month, people } })
      .then(data<ReservationCalendarData>),
  availability: (date: string, people: number, time?: string) =>
    api
      .get("/reservations/availability", { params: { date, people, time } })
      .then(data<Availability>),
  adminAvailability: (date: string, people: number, time?: string) =>
    api
      .get("/reservations/admin/availability", {
        params: { date, people, time },
      })
      .then(data<Availability>),
  create: (body: ReservationInput) =>
    api.post("/reservations", body).then(
      data<{
        code: string;
        status: ReservationStatus;
        table: string;
        zone: string;
        start: string;
      }>,
    ),
  config: () =>
    api.get("/reservations/admin/config").then(data<ReservationConfig>),
  saveConfig: (body: ReservationConfig) =>
    api.put("/reservations/admin/config", body).then(data<ReservationConfig>),
  list: (params: {
    date?: string;
    status?: string;
    zoneId?: string;
    tableId?: string;
    search?: string;
  }) => api.get("/reservations/admin", { params }).then(data<Reservation[]>),
  createAdmin: (body: ReservationInput) =>
    api.post("/reservations/admin", body).then(data<Reservation>),
  edit: (
    id: string,
    body: Partial<
      Pick<ReservationInput, "date" | "time" | "people" | "zoneId" | "tableId">
    >,
  ) => api.put(`/reservations/admin/${id}`, body).then(data<Reservation>),
  status: (id: string, status: ReservationStatus) =>
    api
      .patch(`/reservations/admin/${id}/status`, { status })
      .then(data<Reservation>),
  table: (id: string) =>
    api.get(`/reservations/admin/table/${id}`).then(data<Reservation[]>),
};
