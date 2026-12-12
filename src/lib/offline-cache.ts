// import { EmergencyContact, SITE_CONFIG } from "@/config/site";

import { EmergencyContact, SITE_CONFIG } from "@/app/config/site";

const EMERGENCY_STORAGE_KEY = "wasalny_now_emergency_contacts_v1";

export interface CachedRideState {
  rideId: string;
  userId?: string;
  villageName: string;
  status: string;
  pickupText: string;
  dropoffText: string;
  priceEgp: number;
  driverName?: string;
  driverPhone?: string;
  updatedAt: string;
}

function buildActiveRideKey(userId: string): string {
  return `wasalny_active_ride_${userId}`;
}

export function getEmergencyContacts(): EmergencyContact[] {
  if (typeof window === "undefined") {
    return SITE_CONFIG.defaultEmergencyContacts;
  }

  try {
    const raw = window.localStorage.getItem(EMERGENCY_STORAGE_KEY);
    if (!raw) return SITE_CONFIG.defaultEmergencyContacts;
    const parsed = JSON.parse(raw) as EmergencyContact[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return SITE_CONFIG.defaultEmergencyContacts;
    }
    return parsed;
  } catch {
    return SITE_CONFIG.defaultEmergencyContacts;
  }
}

export function saveEmergencyContacts(contacts: EmergencyContact[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(EMERGENCY_STORAGE_KEY, JSON.stringify(contacts));
  } catch {
    // تجاهل أخطاء مساحة التخزين المحلية بصمت
  }
}

export function saveActiveRideCache(userId: string, ride: CachedRideState): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.setItem(
      buildActiveRideKey(userId),
      JSON.stringify({ ...ride, userId }),
    );
  } catch {
    // تجاهل أخطاء التخزين المحلي
  }
}

export function getActiveRideCache(userId: string): CachedRideState | null {
  if (typeof window === "undefined" || !userId) return null;
  try {
    const raw = window.localStorage.getItem(buildActiveRideKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedRideState;
    if (!parsed?.rideId || parsed.userId !== userId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearActiveRideCache(userId?: string): void {
  if (typeof window === "undefined") return;
  try {
    if (userId) {
      window.localStorage.removeItem(buildActiveRideKey(userId));
    }
  } catch {
    // تجاهل أخطاء التخزين المحلي
  }
}
