export type ReservationStatus = 'Requested' | 'Confirmed' | 'Seated' | 'Completed' | 'Cancelled' | 'NoShow';

export interface Reservation {
  id: string;
  guestName: string;
  phone: string;
  email: string | null;
  partySize: number;
  reservedFor: string;
  notes: string | null;
  status: ReservationStatus;
  tableId: string | null;
  tableLabel: string | null;
  createdAt: string;
}

export interface CreateReservation {
  guestName: string;
  phone: string;
  email: string | null;
  partySize: number;
  reservedFor: string;
  notes: string | null;
}
