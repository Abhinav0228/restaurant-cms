export interface Settings {
  name: string;
  tagline: string | null;
  currency: string;
  taxPercent: number;
  serviceChargePercent: number;
  timeZoneId: string;
  address: string | null;
  phone: string | null;
  openingHours: string | null;
  qrOrderingEnabled: boolean;
  delayBufferMinutes: number;
  palette: string | null;
}
