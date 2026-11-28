export interface Offer {
  id: string;
  title: string;
  description: string | null;
  discountPercent: number;
  startsAt: string;
  endsAt: string;
  isEnabled: boolean;
  isLive: boolean;
}

export interface SaveOffer {
  title: string;
  description: string | null;
  discountPercent: number;
  startsAt: string;
  endsAt: string;
  isEnabled: boolean;
}
