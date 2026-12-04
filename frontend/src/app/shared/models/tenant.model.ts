export type TenantPlan = 'Starter' | 'Growth' | 'Enterprise';
export type TenantStatus = 'Active' | 'Suspended';

export const PLANS: { value: TenantPlan; label: string; tables: string; staff: string }[] = [
  { value: 'Starter', label: 'Starter', tables: 'Up to 15 tables', staff: '5 staff accounts' },
  { value: 'Growth', label: 'Growth', tables: 'Up to 60 tables', staff: '25 staff accounts' },
  { value: 'Enterprise', label: 'Enterprise', tables: 'Unlimited tables', staff: 'Unlimited staff' },
];

/** A restaurant on the platform. */
export interface Tenant {
  id: string;
  slug: string;
  name: string;
  plan: TenantPlan;
  status: TenantStatus;
  createdAt: string;
}

export interface CreateTenant {
  slug: string;
  name: string;
  plan: TenantPlan;
  ownerEmail: string;
  ownerName: string;
  ownerPassword: string;
  timeZoneId: string;
  currency: string;
  withSampleData: boolean;
}

export interface UpdateSubscription {
  plan: TenantPlan;
  status: TenantStatus;
}
