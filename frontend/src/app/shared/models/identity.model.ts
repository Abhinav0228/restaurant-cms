export type StaffRole = 'PlatformAdmin' | 'Admin' | 'Manager' | 'Waiter' | 'Kitchen';

/** Roles that work inside a restaurant (everyone except the platform operator). */
export const RESTAURANT_ROLES: StaffRole[] = ['Admin', 'Manager', 'Waiter', 'Kitchen'];

export interface StaffUser {
  id: string;
  email: string;
  fullName: string;
  role: StaffRole;
  isActive: boolean;
}

export interface CreateStaffUser {
  email: string;
  fullName: string;
  role: StaffRole;
  password: string;
}

/** The restaurant a staff member belongs to. Null for platform administrators. */
export interface TenantSummary {
  id: string;
  slug: string;
  name: string;
}

export interface LoginResponse {
  token: string;
  expiresAt: string;
  user: StaffUser;
  tenant: TenantSummary | null;
}
