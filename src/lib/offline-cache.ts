// import { EmergencyContact, SITE_CONFIG } from "@/config/site";

import { EmergencyContact, SITE_CONFIG } from "@/app/config/site";

const EMERGENCY_STORAGE_KEY = "wasalny_now_emergency_contacts_v1";
const ACTIVE_RIDE_STORAGE_KEY = "wasalny_now_active_ride_v1";

export interface CachedRideState {
  rideId: string;
  villageName: string;
  status: string;
  pickupText: string;
  dropoffText: string;
  priceEgp: number;
  driverName?: string;
  driverPhone?: string;
  updatedAt: string;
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

export function saveActiveRideCache(ride: CachedRideState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ACTIVE_RIDE_STORAGE_KEY, JSON.stringify(ride));
  } catch {
    // تجاهل أخطاء التخزين المحلي
  }
}

export function getActiveRideCache(): CachedRideState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_RIDE_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CachedRideState;
  } catch {
    return null;
  }
}

export function clearActiveRideCache(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(ACTIVE_RIDE_STORAGE_KEY);
  } catch {
    // تجاهل أخطاء التخزين المحلي
  }
}
