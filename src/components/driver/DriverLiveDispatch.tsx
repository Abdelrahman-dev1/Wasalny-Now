'use client';
import { NiceSelect, type NiceSelectOption } from '@/components/NiceSelect';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  RefreshCw,
  CheckCircle2,
  MapPin,
  Navigation,
  Banknote,
  PhoneCall,
  MessageCircle,
  ExternalLink,
  Clock,
  User,
  UserPlus,
  Package,
  Users,
  ShieldCheck,
  Check,
  X,
  MessageSquare,
  AlertTriangle,
  Loader2,
  ChevronDown,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import UnifiedAdBanner from '../ads/UnifiedAdBanner';

interface DriverLiveDispatchProps {
  driverId: string;
  villageId: string;
}

interface CustomerProfileSummary {
  id?: string;
  full_name: string | null;
  phone: string | null;
  completed_rides_count?: number | null;
  strikes_count?: number | null;
  cancelled_count?: number;
}

interface VillageSummary {
  name: string | null;
  min_fare_egp?: number | null;
  max_fare_egp?: number | null;
}

interface DriverOfferSummary {
  id: string;
  ride_id: string;
  driver_id: string;
  proposed_price_egp: number;
  counter_price_egp: number | null;
  last_actor: string | null;
  status: string;
}

interface OpenRideCard {
  id: string;
  tracking_code: string;
  customer_id: string | null;
  village_id: string | null;
  ride_type: 'passenger' | 'parcel' | 'home_orders';
  home_order_details?: string | null;
  pickup_address: string;
  pickup_landmark?: string | null;
  dropoff_address: string;
  offered_price_egp: number;
  round_trip_wait10?: boolean;
  wait_minutes?: number | null;
  change_note?: string | null;
  for_other_name?: string | null;
  beneficiary_name?: string | null;
  scheduled_for?: string | null;
  created_at: string;
  profiles?: CustomerProfileSummary | null;
  villages?: VillageSummary | null;
}

interface ActiveAssignedRide {
  id: string;
  tracking_code: string;
  ride_type: 'passenger' | 'parcel' | 'home_orders';
  home_order_details?: string | null;
  pickup_address: string;
  pickup_landmark?: string | null;
  dropoff_address: string;
  final_price_egp: number | null;
  offered_price_egp: number;
  round_trip_wait10?: boolean;
  wait_minutes?: number | null;
  change_note?: string | null;
  for_other_name?: string | null;
  for_other_phone?: string | null;
  beneficiary_name?: string | null;
  beneficiary_phone?: string | null;
  delivery_pin: string | null;
  status: 'accepted' | 'arrived' | 'in_progress' | 'cancelled';
  cancelled_by_role?: 'customer' | 'driver' | 'system' | string | null;
  cancel_reason?: string | null;
  profiles: CustomerProfileSummary | null;
  villages?: VillageSummary | null;
}

function formatWaitLabel(ride: {
  wait_minutes?: number | null;
  round_trip_wait10?: boolean;
}) {
  if ((ride.wait_minutes || 0) > 0) {
    return `ذهاب وعودة (انتظار ${ride.wait_minutes} دقيقة)`;
  }
  if (ride.round_trip_wait10) {
    return 'ذهاب وعودة (انتظار 10 دقائق)';
  }
  return 'ذهاب فقط / بدون انتظار';
}
// =======================
// =======================
// =======================
// =======================
// =======================
// =======================
function toWhatsAppEgyptPhone(rawPhone?: string | null): string | null {
  if (!rawPhone) return null;
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('20') && digits.length >= 11) return digits;
  if (digits.startsWith('0') && digits.length >= 10) return `2${digits}`;
  if (digits.length === 10 && digits.startsWith('1')) return `20${digits}`;
  return digits;
}
// =======================
// =======================
// =======================
// =======================
// =======================
// =======================
// =======================
async function emitOfferUpdated(
  targetRideId: string,
  targetDriverId?: string | null,
) {
  const supabase = createClient();
  const ch = supabase.channel(`order-live-${targetRideId}`);

  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };

    const timer = setTimeout(finish, 1500);
    ch.subscribe((status) => {
      if (
        status === 'SUBSCRIBED' ||
        status === 'CHANNEL_ERROR' ||
        status === 'TIMED_OUT'
      ) {
        clearTimeout(timer);
        finish();
      }
    });
  });

  await ch.send({
    type: 'broadcast',
    event: 'offer_updated',
    payload: {
      rideId: targetRideId,
      driverId: targetDriverId ?? null,
      at: Date.now(),
    },
  });

  void supabase.removeChannel(ch);
}
// =======================
// =======================
// =======================
// =======================
// =======================
// =======================
// =======================
// =======================

// =======================
// =======================
// =======================
// =======================
// =======================
// =======================
// =======================
// =======================
// =======================
export default function DriverLiveDispatch({
  driverId,
  villageId,
}: DriverLiveDispatchProps) {
  const [openRides, setOpenRides] = useState<OpenRideCard[]>([]);
  const [myOffersMap, setMyOffersMap] = useState<
    Record<string, DriverOfferSummary>
  >({});
  const [activeRide, setActiveRide] = useState<ActiveAssignedRide | null>(null);
  const [showAllVillages, setShowAllVillages] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyRideId, setBusyRideId] = useState<string | null>(null);
  const [offerPriceMap, setOfferPriceMap] = useState<Record<string, string>>(
    {},
  );
  const [pinInput, setPinInput] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  const [preAcceptCancelledNotice, setPreAcceptCancelledNotice] = useState<{
    rideId: string;
    trackingCode?: string | null;
    reason?: string | null;
    customerName?: string | null;
    customerPhone?: string | null;
    type: 'cancelled' | 'rejected';
  } | null>(null);
  // =======================
  // =======================
  // =======================
  // =======================

  const [highlightedRideId, setHighlightedRideId] = useState<string | null>(
    null,
  );
  const hasScrolledToRideRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const targetId = new URLSearchParams(window.location.search).get('rideId');
    if (!targetId) return;

    setHighlightedRideId(targetId);

    const tryScroll = (attempts = 0) => {
      if (hasScrolledToRideRef.current) return;

      const el = document.getElementById(`ride-card-${targetId}`);
      if (el) {
        hasScrolledToRideRef.current = true;
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }

      if (attempts < 12) {
        setTimeout(() => tryScroll(attempts + 1), 250);
      }
    };

    const startTimer = setTimeout(() => tryScroll(0), 200);
    const clearHighlightTimer = setTimeout(() => {
      setHighlightedRideId(null);
    }, 6000);

    return () => {
      clearTimeout(startTimer);
      clearTimeout(clearHighlightTimer);
    };
  }, []);
  // =======================
  // =======================
  // =======================
  // =======================
  type VillageFilterMode = 'my_village' | 'custom' | 'all';

  const [villageFilterMode, setVillageFilterMode] =
    useState<VillageFilterMode>('my_village');
  const [selectedFilterVillageId, setSelectedFilterVillageId] =
    useState<string>('');
  const [availableVillages, setAvailableVillages] = useState<
    Array<{ id: string; name: string }>
  >([]);

  const villageFilterModeRef = useRef(villageFilterMode);


  const selectedFilterVillageIdRef = useRef(selectedFilterVillageId);



  useEffect(() => {
    villageFilterModeRef.current = villageFilterMode;
    selectedFilterVillageIdRef.current = selectedFilterVillageId;
  }, [villageFilterMode, selectedFilterVillageId]);
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  const DISMISSED_RIDE_STORAGE_KEY = 'wasalny_dismissed_cancelled_ride_id';

  const [dismissedCancelledRideId, setDismissedCancelledRideIdState] = useState<
    string | null
  >(() => {
    if (typeof window === 'undefined') return null;
    try {
      return window.localStorage.getItem(DISMISSED_RIDE_STORAGE_KEY);
    } catch {
      return null;
    }
  });

  const setDismissedCancelledRideId = (id: string | null) => {
    setDismissedCancelledRideIdState(id);
    if (typeof window === 'undefined') return;
    try {
      if (id) {
        window.localStorage.setItem(DISMISSED_RIDE_STORAGE_KEY, id);
      } else {
        window.localStorage.removeItem(DISMISSED_RIDE_STORAGE_KEY);
      }
    } catch {
      // تجاهل أي خطأ في التخزين المحلي
    }
  };
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  const [dispatchNotice, setDispatchNotice] = useState<string | null>(null);
  // =======================
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [enteredCode, setEnteredCode] = useState('');
  const [completingRide, setCompletingRide] = useState(false);
  const [completeFeedback, setCompleteFeedback] = useState<{
    type: 'error' | 'success';
    message: string;
  } | null>(null);
  // =======================
  // =======================
  const [showPostAcceptCancelModal, setShowPostAcceptCancelModal] =
    useState(false);
  const [postAcceptCancelReason, setPostAcceptCancelReason] = useState(
    'العميل لم يرد / تعذر التواصل',
  );
  const [postAcceptCancelNote, setPostAcceptCancelNote] = useState('');
  const [submittingPostAcceptCancel, setSubmittingPostAcceptCancel] =
    useState(false);
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================

  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  const loadDispatchData = useCallback(
    async (isManual = false, preserveNotice = false) => {
      if (isManual) setRefreshing(true);
      else setLoading(true);

      if (!preserveNotice) {
        setErrorMessage(null);
      }

      try {
        const supabase = createClient();

        // 1. جلب الرحلة النشطة للسائق أو الملغاة حديثاً (قبل إغلاق التنبيه)
        const { data: latestDriverRide, error: latestRideError } =
          await supabase
            .from('rides')
            .select(
              `
            id, tracking_code, customer_id, ride_type, scheduled_for,
            pickup_address, pickup_landmark, dropoff_address,
            final_price_egp, offered_price_egp,
            round_trip_wait10, wait_minutes, change_note,home_order_details,
            for_other_name, for_other_phone,
            beneficiary_name, beneficiary_phone,
            delivery_pin, status, cancelled_by_role, cancel_reason,
            profiles:customer_id ( id, full_name, phone, completed_rides_count, strikes_count ),
            villages:village_id ( name, min_fare_egp, max_fare_egp )
          `,
            )
            .eq('driver_id', driverId)
            .in('status', ['accepted', 'arrived', 'in_progress', 'cancelled'])
            .order('updated_at', { ascending: false })
            .limit(1)
            .maybeSingle();

        if (latestRideError) {
          console.error('latestRideError:', latestRideError);
        }
        // ========================
        // ========================
        // ========================
        // ========================
        // ========================
        // ========================
        const typedLatestRide =
          (latestDriverRide as unknown as ActiveAssignedRide | null) || null;

        let resolvedLatestRide = typedLatestRide;

        const activeCustomerId =
          typedLatestRide?.customer_id || typedLatestRide?.profiles?.id || null;

        if (typedLatestRide && activeCustomerId) {
          const { count: customerCancelledCount } = await supabase
            .from('rides')
            .select('id', { count: 'exact', head: true })
            .eq('customer_id', activeCustomerId)
            .eq('status', 'cancelled')
            .eq('cancelled_by_role', 'customer');

          resolvedLatestRide = {
            ...typedLatestRide,
            profiles: typedLatestRide.profiles
              ? {
                  ...typedLatestRide.profiles,
                  cancelled_count: customerCancelledCount ?? 0,
                }
              : null,
          };
        }

        const savedDismissedId =
          typeof window !== 'undefined'
            ? window.localStorage.getItem(DISMISSED_RIDE_STORAGE_KEY) ||
              dismissedCancelledRideId
            : dismissedCancelledRideId;

        let currentActive =
          resolvedLatestRide &&
          resolvedLatestRide.status === 'cancelled' &&
          resolvedLatestRide.id === savedDismissedId
            ? null
            : resolvedLatestRide;

        // حماية الرحلة النشطة عند الريفرش: لو لم ترجع من الاستعلام الأول مؤقتاً، نتحقق من حالتها الفعلية قبل إسقاطها
        if (!currentActive && activeRide?.id) {
          const prevActiveStatus = activeRide.status;
          if (
            prevActiveStatus === 'accepted' ||
            prevActiveStatus === 'arrived' ||
            prevActiveStatus === 'in_progress'
          ) {
            const { data: existingRide } = await supabase
              .from('rides')
              .select('status, driver_id')
              .eq('id', activeRide.id)
              .maybeSingle();

            if (
              existingRide &&
              existingRide.driver_id === driverId &&
              (existingRide.status === 'accepted' ||
                existingRide.status === 'arrived' ||
                existingRide.status === 'in_progress')
            ) {
              currentActive = activeRide;
            }
          }
        }

        setActiveRide(currentActive);
        // ========================
        // ========================
        // ========================
        // ========================
        // ========================
        // ========================
        // ========================
        // ========================
        // ========================
        // ========================
        // ========================
        // 2. جلب الطلبات المفتوحة مع بروفايل العميل الحقيقي وإحصائيات الإلغاءات
        if (!currentActive) {
          let query = supabase
            .from('rides')
            .select(
              `
              id, tracking_code, customer_id, village_id, ride_type, scheduled_for,
              pickup_address, pickup_landmark, dropoff_address,
              offered_price_egp, round_trip_wait10, wait_minutes, home_order_details,
              change_note, for_other_name, beneficiary_name, created_at,
              profiles:customer_id ( id, full_name, phone, completed_rides_count, strikes_count ),
              villages:village_id ( name, min_fare_egp, max_fare_egp )
            `,
            )
            .eq('status', 'open')
            .order('created_at', { ascending: false })
            .limit(20);

          const activeMode = villageFilterModeRef.current;
          const activeVillageId = selectedFilterVillageIdRef.current;

          if (activeMode === 'my_village' && villageId) {
            query = query.eq('village_id', villageId);
          } else if (activeMode === 'custom') {
            if (!activeVillageId) {
              setOpenRides([]);
              setMyOffersMap({});
              return;
            }
            query = query.eq('village_id', activeVillageId);
          }
          // في حالة 'all' لا نضيف eq('village_id', ...) لجلب كل القرى المفتوحة

          const { data: availableList, error: listError } = await query;
          if (listError) {
            setErrorMessage(listError.message || 'تعذر جلب الطلبات المفتوحة.');
            return;
          }

          const rawRides = (availableList as unknown as OpenRideCard[]) || [];

          const customerIds = Array.from(
            new Set(
              rawRides
                .map((item) => item.customer_id || item.profiles?.id)
                .filter((id): id is string => Boolean(id)),
            ),
          );

          const cancelCountMap: Record<string, number> = {};
          if (customerIds.length > 0) {
            const { data: cancelledRides } = await supabase
              .from('rides')
              .select('customer_id')
              .in('customer_id', customerIds)
              .eq('status', 'cancelled')
              .eq('cancelled_by_role', 'customer');

            (cancelledRides as { customer_id: string }[] | null)?.forEach(
              (row) => {
                cancelCountMap[row.customer_id] =
                  (cancelCountMap[row.customer_id] || 0) + 1;
              },
            );
          }

          const enrichedRides = rawRides.map((item) => {
            const cId = item.customer_id || item.profiles?.id || '';
            return {
              ...item,
              profiles: item.profiles
                ? {
                    ...item.profiles,
                    cancelled_count: cancelCountMap[cId] ?? 0,
                  }
                : null,
            };
          });

          setOpenRides(enrichedRides);

          if (enrichedRides.length > 0) {
            const rideIds = enrichedRides.map((item) => item.id);
            const { data: myOffers } = await supabase
              .from('ride_offers')
              .select(
                'id, ride_id, driver_id, proposed_price_egp, counter_price_egp, last_actor, status',
              )
              .eq('driver_id', driverId)
              .in('ride_id', rideIds);

            const mapped: Record<string, DriverOfferSummary> = {};
            (myOffers as DriverOfferSummary[] | null)?.forEach((off) => {
              mapped[off.ride_id] = off;
            });
            setMyOffersMap(mapped);
          } else {
            setMyOffersMap({});
          }
        } else {
          setOpenRides([]);
          setMyOffersMap({});
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [
      driverId,
      villageId,
      villageFilterMode,


      selectedFilterVillageId,


      dismissedCancelledRideId,
      activeRide,
    ],
  );
  // =========================
  // =========================
  // =========================
  // =========================
  // =========================
  // =========================
  // =========================
  // =========================
  // =========================
  // =========================
  // =========================

  // =========================
  // =========================
  // =========================
  // =========================
  // =========================
  // =========================
  // =========================
  // =========================
  // =========================
  const filterVillageOptions: NiceSelectOption<string>[] = useMemo(
    () => availableVillages.map((v) => ({ value: v.id, label: v.name })),
    [availableVillages],
  );

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    const loadVillages = async () => {
      const { data, error } = await supabase
        .from('villages')
        .select('id, name')
        .order('name', { ascending: true });

      if (!active || error || !data) return;
      setAvailableVillages(data);
    };

    void loadVillages();
    return () => {
      active = false;
    };
  }, []);

  const loadDispatchDataRef = useRef(loadDispatchData);
  useEffect(() => {
    loadDispatchDataRef.current = loadDispatchData;
  }, [loadDispatchData]);

  // const villageFilterModeRef = useRef(villageFilterMode);
  // const selectedFilterVillageIdRef = useRef(selectedFilterVillageId);
  useEffect(() => {
    villageFilterModeRef.current = villageFilterMode;
    selectedFilterVillageIdRef.current = selectedFilterVillageId;
  }, [villageFilterMode, selectedFilterVillageId]);

  useEffect(() => {
    if (!driverId) return;
    void loadDispatchDataRef.current(true);
  }, [driverId, villageFilterMode, selectedFilterVillageId]);

  useEffect(() => {
    if (!driverId) return;

    const supabase = createClient();

    const getActiveFilterVillageId = () => {
      const mode = villageFilterModeRef.current;
      if (mode === 'my_village') return villageId ?? null;
      if (mode === 'custom') return selectedFilterVillageIdRef.current || null;
      return null; // 'all'
    };

    const removePreAcceptRide = (
      rideId: string,
      notice?: {
        trackingCode?: string | null;
        reason?: string | null;
        customerName?: string | null;
        customerPhone?: string | null;
        type: 'cancelled' | 'rejected';
      },
    ) => {
      setOpenRides((prev) => {
        const matched = prev.find((r) => r.id === rideId);
        if (notice) {
          setPreAcceptCancelledNotice({
            rideId,
            trackingCode: notice.trackingCode ?? matched?.tracking_code ?? null,
            reason: notice.reason ?? matched?.change_note ?? null,
            customerName:
              notice.customerName ?? matched?.profiles?.full_name ?? null,
            customerPhone:
              notice.customerPhone ?? matched?.profiles?.phone ?? null,
            type: notice.type,
          });
        }
        return prev.filter((r) => r.id !== rideId);
      });

      setMyOffersMap((prev) => {
        if (!prev[rideId]) return prev;
        const next = { ...prev };
        delete next[rideId];
        return next;
      });

      setBusyRideId((prev) => (prev === rideId ? null : prev));
    };

    const channel = supabase
      .channel(`driver-realtime-${driverId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rides' },
        (payload) => {
          console.log(
            '[DRIVER REALTIME RIDES]',
            payload.eventType,
            payload.new,
            payload.old,
          );
          const nextRow = (payload.new || {}) as {
            id?: string;
            village_id?: string | null;
            status?: string;
            driver_id?: string | null;
            tracking_code?: string | null;
            cancel_reason?: string | null;
          };
          const prevRow = (payload.old || {}) as {
            id?: string;
            village_id?: string | null;
            status?: string;
            tracking_code?: string | null;
          };

          const targetId = nextRow.id || prevRow.id;
          const nextStatus = nextRow.status;
          const rowVillageId = nextRow.village_id ?? prevRow.village_id ?? null;
          const activeFilterVillageId = getActiveFilterVillageId();

          // تجاهل أحداث الرحلات خارج القرية المختارة (إلا لو الرحلة تخص السائق أو في وضع 'all')
          const isMyDriverRide = nextRow.driver_id === driverId;
          if (
            activeFilterVillageId &&
            rowVillageId &&
            rowVillageId !== activeFilterVillageId &&
            !isMyDriverRide
          ) {
            return;
          }

          if (!targetId) {
            void loadDispatchDataRef.current(true);
            return;
          }

          if (
            payload.eventType === 'DELETE' ||
            nextStatus === 'cancelled' ||
            nextStatus === 'expired' ||
            nextStatus === 'completed' ||
            (nextStatus !== undefined &&
              nextStatus !== 'open' &&
              !isMyDriverRide)
          ) {
            removePreAcceptRide(targetId, {
              trackingCode: nextRow.tracking_code ?? prevRow.tracking_code,
              reason: nextRow.cancel_reason,
              type: 'cancelled',
            });
            void loadDispatchDataRef.current(true, true);
            return;
          }

          void loadDispatchDataRef.current(true);
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'ride_offers' },
        (payload) => {
          console.log(
            '[DRIVER REALTIME OFFERS]',
            payload.eventType,
            payload.new,
            payload.old,
          );
          const nextOffer = (payload.new || {}) as {
            ride_id?: string;
            driver_id?: string;
            status?: string;
          };
          const prevOffer = (payload.old || {}) as {
            ride_id?: string;
            driver_id?: string;
          };

          const offerRideId = nextOffer.ride_id || prevOffer.ride_id;
          const offerDriverId = nextOffer.driver_id || prevOffer.driver_id;

          if (
            offerRideId &&
            (!offerDriverId || offerDriverId === driverId) &&
            (payload.eventType === 'DELETE' ||
              nextOffer.status === 'rejected' ||
              nextOffer.status === 'cancelled' ||
              nextOffer.status === 'withdrawn')
          ) {
            removePreAcceptRide(offerRideId, {
              type: 'rejected',
            });
            void loadDispatchDataRef.current(true, true);
            return;
          }

          void loadDispatchDataRef.current(true);
        },
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          void loadDispatchDataRef.current(false);
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [villageId, driverId]);
  // =========================
  // =========================
  // =========================
  // =========================
  const [pendingAcceptRide, setPendingAcceptRide] = useState<{
    id: string;
    price: number | null | undefined;
  } | null>(null);
  // =========================
  // =========================
  // =========================
  // =========================
  // =========================
  // =========================
  // استقبال إشعار إلغاء الطلب قبل القبول لحظياً عبر Broadcast وإزالة الطلب فوراً
  useEffect(() => {
    if (!driverId) return;

    const supabase = createClient();
    const targetChannelName = showAllVillages
      ? 'dispatch-pre-cancel-all'
      : `dispatch-pre-cancel-${villageId ?? 'all'}`;

    const handlePreAcceptCancelled = (payload: {
      rideId?: string;
      trackingCode?: string | null;
      reason?: string | null;
      customerName?: string | null;
      customerPhone?: string | null;
    }) => {
      const rideId = payload?.rideId;
      if (!rideId) return;

      setOpenRides((prev) => {
        const matched = prev.find((item) => item.id === rideId);
        setPreAcceptCancelledNotice({
          rideId,
          trackingCode: payload.trackingCode ?? matched?.tracking_code ?? null,
          reason: payload.reason ?? matched?.change_note ?? null,
          customerName:
            payload.customerName ?? matched?.profiles?.full_name ?? null,
          customerPhone:
            payload.customerPhone ?? matched?.profiles?.phone ?? null,
          type: 'cancelled',
        });
        return prev.filter((item) => item.id !== rideId);
      });

      setMyOffersMap((prev) => {
        if (!prev[rideId]) return prev;
        const next = { ...prev };
        delete next[rideId];
        return next;
      });

      setBusyRideId((prev) => (prev === rideId ? null : prev));
      void loadDispatchDataRef.current(true, true);
    };

    const broadcastChannel = supabase
      .channel(targetChannelName)
      .on(
        'broadcast',
        { event: 'ride_cancelled_before_accept' },
        ({ payload }) => {
          console.log(
            '[driver-broadcast] ride_cancelled_before_accept:',
            payload,
          );
          handlePreAcceptCancelled(
            (payload || {}) as {
              rideId?: string;
              trackingCode?: string | null;
              reason?: string | null;
              customerName?: string | null;
              customerPhone?: string | null;
            },
          );
        },
      )
      .on('broadcast', { event: 'offer_updated' }, ({ payload }) => {
        console.log('[driver-broadcast] offer_updated:', payload);
        void loadDispatchData(true);
      })
      .subscribe((status, err) => {
        console.log(
          '[driver-broadcast] status:',
          targetChannelName,
          status,
          err ?? '',
        );
      });

    return () => {
      void supabase.removeChannel(broadcastChannel);
    };
  }, [driverId, villageId, showAllVillages]);
  // =========================
  // =========================
  // =========================
  // =========================
  // =========================
  // =========================
  // =========================
  // =========================
  // =========================
  // =========================
  // =========================
  // =========================

  async function checkRideAvailability(rideId: string): Promise<string | null> {
    const supabase = createClient();
    const { data: rideRow } = await supabase
      .from('rides')
      .select('id, status, driver_id')
      .eq('id', rideId)
      .maybeSingle();

    if (!rideRow) {
      return 'تم إلغاء الطلب أو لم يعد متاحاً؛ تم تحديث القائمة.';
    }
    if (rideRow.status === 'cancelled') {
      return 'قام العميل بإلغاء هذا الطلب؛ تم إزالته من قائمة الطلبات.';
    }
    if (rideRow.status === 'expired') {
      return 'انتهت صلاحية هذا الطلب؛ تم تحديث القائمة.';
    }
    if (rideRow.status !== 'open' && rideRow.driver_id !== driverId) {
      return 'تم إسناد هذا الطلب لسائق آخر للتو.';
    }
    return null;
  }

  function clearUnavailableRide(rideId: string, notice: string) {
    setOpenRides((prev) => prev.filter((r) => r.id !== rideId));
    setMyOffersMap((prev) => {
      if (!prev[rideId]) return prev;
      const next = { ...prev };
      delete next[rideId];
      return next;
    });
    setActiveRide((prev) => (prev?.id === rideId ? null : prev));
    setBusyRideId(null);
    setErrorMessage(notice);
    void loadDispatchData(true);
  }
  // ==================
  // ==================
  // ==================
  // ==================
  // ==================
  // ==================
  // ==================
  async function handleAcceptRide(
    rideId: string,
    agreedPrice: number | null = null,
  ) {
    if (!driverId) {
      setErrorMessage(
        'تعذر تحديد بيانات السائق؛ أعد تحميل الصفحة وحاول مرة أخرى.',
      );
      return;
    }

    setBusyRideId(rideId);
    setStatusMessage(null);
    setErrorMessage(null);

    const rideFromList = openRides.find((r) => r.id === rideId) || null;

    try {
      const preReason = await checkRideAvailability(rideId);
      if (preReason) {
        clearUnavailableRide(rideId, preReason);
        setErrorMessage(preReason);
        return;
      }

      const supabase = createClient();

      const { data, error } = await supabase.rpc('accept_ride', {
        p_ride_id: rideId,
        p_driver_id: driverId,
        p_agreed_price_egp: agreedPrice,
      });

      const result = data as { ok?: boolean; message?: string } | null;

      if (error || result?.ok === false) {
        const updatePayload: Record<string, unknown> = {
          driver_id: driverId,
          status: 'accepted',
          accepted_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        if (agreedPrice && agreedPrice > 0) {
          updatePayload.final_price_egp = agreedPrice;
        }

        const { data: updatedRows, error: directErr } = await supabase
          .from('rides')
          .update(updatePayload)
          .eq('id', rideId)
          .eq('status', 'open')
          .select('id, status, driver_id');

        if (directErr || !updatedRows || updatedRows.length === 0) {
          const reason =
            (await checkRideAvailability(rideId)) ||
            result?.message ||
            directErr?.message ||
            'هذا الطلب لم يعد متاحاً؛ قد يكون تم إلغاؤه أو إسناده لسائق آخر للتو.';
          clearUnavailableRide(rideId, reason);
          setErrorMessage(reason);
          return;
        }
      }

      const { error: offerErr } = await supabase
        .from('ride_offers')
        .update({ status: 'accepted', last_actor: 'driver' })
        .eq('ride_id', rideId)
        .eq('driver_id', driverId)
        .select('id, status');

      if (!offerErr) {
        void emitOfferUpdated(rideId, driverId);
      }

      // إشعار العميل لحظياً على تليجرام (السيرفر سيجلب بيانات السائق والرحلة كاملة تلقائياً)
      void fetch('/api/notify-accepted', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rideId }),
      }).catch((err) => {
        console.error('[notify-accepted] fetch error:', err);
      });

      setErrorMessage(null);
      setStatusMessage(result?.message || 'تم حجز الطلب بنجاح.');

      if (rideFromList) {
        setActiveRide((prev) => ({
          ...(prev ?? ({} as ActiveAssignedRide)),
          ...(rideFromList as unknown as Partial<ActiveAssignedRide>),
          id: rideId,
          driver_id: driverId,
          final_price_egp:
            agreedPrice && agreedPrice > 0
              ? agreedPrice
              : rideFromList.offered_price_egp,
          status: 'accepted',
        }));
      }

      await loadDispatchData(true);
    } catch (err) {
      console.error('handleAcceptRide unexpected error:', err);
      setErrorMessage('حدث خطأ غير متوقع أثناء قبول الطلب.');
    } finally {
      setBusyRideId(null);
    }
  }
  // ==================
  // ==================
  // ==================
  // ==================
  // ==================
  // ==================
  // ==================
  async function handleSendOffer(ride: OpenRideCard) {
    const rawVal = offerPriceMap[ride.id];
    const proposed = Number(
      rawVal !== undefined && rawVal !== ''
        ? rawVal
        : ride.offered_price_egp + 5,
    );

    if (Number.isNaN(proposed) || proposed <= 0) {
      setErrorMessage('يرجى إدخال سعر صحيح.');
      return;
    }

    const minFare = ride.villages?.min_fare_egp ?? 5;
    const maxFare = ride.villages?.max_fare_egp ?? 1000;

    if (proposed < minFare || proposed > maxFare) {
      setErrorMessage(
        `السعر المقترح يجب أن يكون ضمن حدود القرية (${minFare} ج إلى ${maxFare} ج).`,
      );
      return;
    }

    setBusyRideId(ride.id);
    setStatusMessage(null);
    setErrorMessage(null);

    const preReason = await checkRideAvailability(ride.id);
    if (preReason) {
      clearUnavailableRide(ride.id, preReason);
      return;
    }

    const supabase = createClient();
    const { data: savedOffer, error } = await supabase
      .from('ride_offers')
      .upsert(
        {
          ride_id: ride.id,
          driver_id: driverId,
          proposed_price_egp: Math.round(proposed),
          last_actor: 'driver',
          status: 'pending',
        },
        { onConflict: 'ride_id,driver_id' },
      )
      .select('id')
      .maybeSingle();

    setBusyRideId(null);
    if (error || !savedOffer) {
      const reason =
        (await checkRideAvailability(ride.id)) ||
        error?.message ||
        'تعذر إرسال عرض السعر؛ قد يكون تم إلغاء الطلب أو إغلاقه.';
      if (
        reason.includes('إلغاء') ||
        reason.includes('متاحاً') ||
        reason.includes('صلاحية') ||
        reason.includes('سائق آخر')
      ) {
        clearUnavailableRide(ride.id, reason);
      } else {
        setErrorMessage(reason);
        void loadDispatchData(true);
      }
    } else {
      setStatusMessage(
        `تم إرسال عرض السعر (${Math.round(proposed)} جنيه) للعميل.`,
      );
      void loadDispatchData(true);
    }
  }

  async function handleWithdrawOffer(offerId: string, rideId: string) {
    setBusyRideId(rideId);
    setStatusMessage(null);
    setErrorMessage(null);

    const supabase = createClient();
    const { data: updatedOffer, error } = await supabase
      .from('ride_offers')
      .update({ status: 'superseded', last_actor: 'driver' })
      .eq('id', offerId)
      .eq('driver_id', driverId)
      .select('id')
      .maybeSingle();

    setBusyRideId(null);
    if (error || !updatedOffer) {
      const reason =
        (await checkRideAvailability(rideId)) ||
        'تعذر سحب عرض التفاوض؛ قد يكون تم إلغاء الطلب أو إغلاقه.';
      clearUnavailableRide(rideId, reason);
      return;
    }

    setStatusMessage('تم سحب عرض التفاوض.');
    void loadDispatchData(true);
    void emitOfferUpdated(rideId, driverId);
  }

  async function handleRejectCounter(offerId: string, rideId: string) {
    setBusyRideId(rideId);
    setStatusMessage(null);
    setErrorMessage(null);

    const supabase = createClient();
    const { data: updatedOffer, error } = await supabase
      .from('ride_offers')
      .update({
        counter_price_egp: null,
        last_actor: 'driver',
        status: 'pending',
      })
      .eq('id', offerId)
      .eq('driver_id', driverId)
      .select('id')
      .maybeSingle();

    setBusyRideId(null);
    if (error || !updatedOffer) {
      const reason =
        (await checkRideAvailability(rideId)) ||
        'تعذر رفض سعر الفصال؛ قد يكون تم إلغاء الطلب أو إغلاقه.';
      clearUnavailableRide(rideId, reason);
      return;
    }

    setStatusMessage('تم رفض سعر الفصال وإبلاغ العميل.');
    void loadDispatchData(true);
    void emitOfferUpdated(rideId, driverId);
  }

  async function handleMarkArrived() {
    if (!activeRide) return;
    setBusyRideId(activeRide.id);
    setStatusMessage(null);
    setErrorMessage(null);

    const supabase = createClient();
    const { data: updatedRide, error } = await supabase
      .from('rides')
      .update({
        status: 'arrived',
        driver_arrived_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', activeRide.id)
      .eq('driver_id', driverId)
      .select('id')
      .maybeSingle();

    setBusyRideId(null);
    if (error || !updatedRide) {
      const reason =
        (await checkRideAvailability(activeRide.id)) ||
        'لم تعد الرحلة نشطة باسمك؛ تم تحديث البيانات.';
      clearUnavailableRide(activeRide.id, reason);
      return;
    }

    setStatusMessage('تم إرسال تنبيه للعميل: أنا وصلت عندك بره.');
    void loadDispatchData(true);
    if (activeRide?.id) {
      void emitOfferUpdated(activeRide.id, driverId);
    }
  }
  // ================
  // ================
  // ================
  // ================
  // ================
  // ================
  // ================
  // ================
  // ================
  // ================

  const handleConfirmCompleteWithCode = async () => {
    const rideId = activeRide?.id;
    const cleanCode = enteredCode.replace(/\D/g, '').trim();

    if (!rideId) {
      const msg = 'لا توجد رحلة نشطة حالياً لإتمامها.';
      setCompleteFeedback({ type: 'error', message: msg });
      setErrorMessage(msg);
      return;
    }

    if (cleanCode.length !== 4) {
      const msg =
        'من فضلك أدخل كود التأكيد المكون من 4 أرقام كما يظهر لدى العميل.';
      setCompleteFeedback({ type: 'error', message: msg });
      setErrorMessage(msg);
      return;
    }

    try {
      setCompletingRide(true);
      setCompleteFeedback(null);
      setErrorMessage(null);

      const supabase = createClient();
      const { data, error } = await supabase.rpc('complete_ride_with_code', {
        p_ride_id: rideId,
        p_code: cleanCode,
      });

      if (error) {
        const msg = error.message || 'تعذر إتمام الرحلة حالياً، حاول مرة أخرى.';
        setCompleteFeedback({ type: 'error', message: msg });
        setErrorMessage(msg);
        return;
      }

      const result = data as { ok?: boolean; error?: string } | null;
      if (!result?.ok) {
        const msg =
          result?.error ||
          'كود التأكيد غير صحيح. اطلب الكود الصحيح من العميل عند الوصول.';
        setCompleteFeedback({ type: 'error', message: msg });
        setErrorMessage(msg);
        return;
      }

      const successMsg =
        'تم إنهاء الرحلة وتأكيد الاستلام بنجاح، وتم تحديث عداد الرحلات المكتملة تلقائياً والعودة إلى قائمة الطلبات.';

      setCompleteFeedback({
        type: 'success',
        message: successMsg,
      });
      // setStatusMessage(successMsg);
      setErrorMessage(null);
      setShowCodeModal(false);
      setEnteredCode('');
      setActiveRide(null);

      void loadDispatchData(true);
    } finally {
      setCompletingRide(false);
    }
  };

  // ================
  // ================
  // ================
  // ================
  // ================
  // ================
  // ================
  // ================
  // ================
  // ================
  // ================
  // ================
  const handleDriverCancelAfterAccept = async () => {
    if (!activeRide?.id || submittingPostAcceptCancel) return;

    setSubmittingPostAcceptCancel(true);
    try {
      const supabase = createClient();
      const finalReason = postAcceptCancelNote.trim()
        ? `${postAcceptCancelReason} — ${postAcceptCancelNote.trim()}`
        : postAcceptCancelReason;

      const { data, error } = await supabase.rpc(
        'driver_cancel_ride_after_accept',
        {
          p_ride_id: activeRide.id,
          p_reason: finalReason,
        },
      );

      if (error) {
        setCompleteFeedback({
          type: 'error',
          message: error.message || 'تعذر إلغاء الرحلة حالياً.',
        });
        return;
      }

      const result = data as { ok?: boolean; error?: string } | null;
      if (!result?.ok) {
        setCompleteFeedback({
          type: 'error',
          message: result?.error || 'تعذر إلغاء الرحلة حالياً.',
        });
        return;
      }

      setShowPostAcceptCancelModal(false);
      setPostAcceptCancelNote('');
      setActiveRide(null);
      setCompleteFeedback({
        type: 'success',
        message:
          'تم إلغاء الرحلة بعد القبول وإرجاع الطلب مفتوحاً لباقي السائقين بنجاح.',
      });

      void loadDispatchData(true);
    } finally {
      setSubmittingPostAcceptCancel(false);
    }
  };
  // ================
  // ================
  // ================
  // ================
  // ================
  // ================
  // ================
  // ================
  return (
    // <div className='rounded-3xl glass-panel p-5 sm:p-6 space-y-5 border border-emerald-400/25'>
    // ===
    // ===
    // ===
    <div className='w-full max-w-full min-w-0 overflow-x-clip rounded-2xl border border-emerald-400/25 bg-slate-900/90 p-2.5 sm:p-4 space-y-2.5'>
      <div className='flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5'>
        {/* ==================== */}
        {/* ==================== */}
        {/* ==================== */}
        <div className='w-full max-w-full min-w-0 space-y-1.5'>
          {/* == */}
          {/* == */}
          {/* == */}
          {/* == */}
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <div className='flex min-w-0 flex-wrap items-center gap-2'>
              <h2
                className={`min-w-0 truncate text-sm sm:text-lg font-extrabold tracking-tight ${
                  activeRide ? 'text-emerald-50' : 'text-sky-50'
                }`}
              >
                {activeRide
                  ? 'الرحلة الجارية حالياً'
                  : 'الطلبات المفتوحة في القرية'}
              </h2>

              {/* {!activeRide ? (
                <span className='inline-flex items-center rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200'>
                  مباشر
                </span>
              ) : null} */}

              <span
                className={`inline-flex h-6 w-6 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-lg border ${
                  activeRide
                    ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                    : 'border-sky-400/35 bg-sky-500/15 text-sky-300'
                }`}
              >
                {activeRide ? (
                  <Loader2 className='h-3.5 w-3.5 animate-spin [animation-duration:1.8s]' />
                ) : (
                  <Loader2 className='h-3.5 w-3.5 animate-spin [animation-duration:1.8s]' />
                )}
              </span>
            </div>

            {activeRide?.scheduled_for ? (
              <span className='inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-200 tabular-nums'>
                <Clock className='h-3 w-3 shrink-0 text-amber-300' />
                <span>حجز مسبق:</span>
                <span>
                  {new Date(activeRide.scheduled_for).toLocaleTimeString(
                    'ar-EG',
                    {
                      hour: 'numeric',
                      minute: '2-digit',
                      hour12: true,
                    },
                  )}
                </span>
              </span>
            ) : null}
          </div>

          <p
            className={`rounded-r-lg border-r-2 py-0.5 pr-2.5 text-[11px] sm:text-xs leading-relaxed break-words ${
              activeRide
                ? 'border-emerald-400/60 bg-emerald-950/20 text-emerald-100/90'
                : 'border-sky-400/60 bg-sky-950/20 text-slate-200'
            }`}
          >
            {activeRide
              ? 'بيانات العميل الكاملة، موعد الحجز أو التسليم، وتفاصيل التنفيذ.'
              : 'تحديث فوري لحظي — راجع نوع المشوار، ميعاد الحجز إن وُجد، وسجل العميل قبل القبول.'}
          </p>
        </div>
        {/* ======================= */}
        {/* ======================= */}
        {/* ======================= */}
        {/* ======================= */}
        {/* ======================= */}
        {/* ======================= */}
        {/* ======================= */}
        {/* ======================= */}
        {/* ======================= */}
        {/* ======================= */}
        <div className='flex flex-wrap items-center gap-2'>
          {!activeRide ? (
            <>
              <div className='inline-flex items-center gap-1 p-1 rounded-xl bg-slate-900/90 border border-slate-700/80'>
                {[
                  { key: 'my_village' as const, label: 'قريتي فقط' },
                  { key: 'custom' as const, label: 'قرية أخرى' },
                  { key: 'all' as const, label: 'كل القرى' },
                ].map((item) => {
                  const isActive = villageFilterMode === item.key;
                  return (
                    <button
                      key={item.key}
                      type='button'
                      onClick={() => {
                        setVillageFilterMode(item.key);
                        if (item.key !== 'custom') {
                          setSelectedFilterVillageId('');
                        }
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition whitespace-nowrap ${
                        isActive
                          ? 'bg-gradient-to-r from-emerald-500/25 via-cyan-500/25 to-blue-500/25 border border-cyan-400/40 text-white'
                          : 'border border-transparent text-slate-300 hover:bg-slate-800/80 hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {villageFilterMode === 'custom' ? (
                <div className='w-full sm:w-56 min-w-0'>
                  <NiceSelect<string>
                    value={selectedFilterVillageId}
                    onChange={(val) => setSelectedFilterVillageId(val)}
                    options={filterVillageOptions}
                    title='اختر القرية لعرض رحلاتها'
                    placeholder='اختر القرية...'
                    searchable={true}
                    searchPlaceholder='ابحث باسم القرية...'
                    disabled={availableVillages.length === 0}
                    className='block w-full'
                    buttonClassName='w-full px-3 py-1.5 rounded-xl bg-slate-900/90 border-slate-700/80 text-xs'
                    align='right'
                  />
                </div>
              ) : null}
            </>
          ) : null}
        </div>
        {/* ======================= */}
        {/* ======================= */}
        {/* ======================= */}
        {/* ======================= */}
        {/* ======================= */}
        {/* ======================= */}
        {/* ======================= */}
        {/* ======================= */}
        {/* ======================= */}
      </div>
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {statusMessage ? (
        <div className='w-full max-w-full min-w-0 rounded-lg border border-emerald-500/35 bg-emerald-950/50 px-2.5 py-2 text-[11px] sm:text-xs font-bold text-emerald-200 flex items-start justify-between gap-2'>
          <div className='flex min-w-0 flex-1 items-start gap-1.5'>
            <CheckCircle2 className='mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400' />
            <span className='min-w-0 break-words leading-snug'>
              {statusMessage}
            </span>
          </div>
          <button
            type='button'
            onClick={() => setStatusMessage(null)}
            className='shrink-0 cursor-pointer rounded-md bg-white/10 px-2 py-0.5 text-[10px] hover:bg-white/20 active:scale-95 transition-transform'
          >
            إخفاء
          </button>
        </div>
      ) : null}
      {errorMessage ? (
        <div className='w-full max-w-full min-w-0 rounded-lg border border-rose-500/35 bg-rose-950/50 px-2.5 py-2 text-[11px] sm:text-xs font-bold text-rose-200 flex items-start justify-between gap-2'>
          <div className='flex min-w-0 flex-1 items-start gap-1.5'>
            <span aria-hidden='true' className='mt-0.5 shrink-0 leading-none'>
              ⚠️
            </span>
            <span className='min-w-0 break-words leading-snug'>
              {errorMessage}
            </span>
          </div>
          <button
            type='button'
            onClick={() => setErrorMessage(null)}
            className='shrink-0 cursor-pointer rounded-md bg-white/10 px-2 py-0.5 text-[10px] hover:bg-white/20 active:scale-95 transition-transform'
          >
            حسناً
          </button>
        </div>
      ) : null}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* =================== */}
      {completeFeedback && (
        <div
          role='status'
          className={`mb-2 w-full max-w-full min-w-0 rounded-lg border px-2.5 py-2 shadow-sm flex items-start justify-between gap-2 transition-all duration-200 animate-in fade-in slide-in-from-top-1 ${
            completeFeedback.type === 'success'
              ? 'border-emerald-400/35 bg-emerald-950/60 text-emerald-100'
              : 'border-rose-400/35 bg-rose-950/60 text-rose-100'
          }`}
        >
          <div className='flex min-w-0 flex-1 items-start gap-1.5'>
            <span
              aria-hidden='true'
              className={`mt-1 h-2 w-2 shrink-0 rounded-full animate-pulse ${
                completeFeedback.type === 'success'
                  ? 'bg-emerald-400'
                  : 'bg-rose-400'
              }`}
            />
            <p className='min-w-0 break-words text-[11px] sm:text-xs font-bold leading-snug'>
              {completeFeedback.message}
            </p>
          </div>

          <button
            type='button'
            onClick={() => setCompleteFeedback(null)}
            className={`shrink-0 cursor-pointer rounded-md border px-2 py-0.5 text-[10px] font-bold transition active:scale-95 ${
              completeFeedback.type === 'success'
                ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                : 'border-rose-400/30 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
            }`}
          >
            إخفاء
          </button>
        </div>
      )}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {loading ? (
        <p className='py-6 text-center text-xs text-slate-300'>
          جاري تحميل البيانات...
        </p>
      ) : activeRide ? (
        <div className='w-full max-w-full min-w-0 space-y-2.5 rounded-2xl border border-emerald-500/30 bg-slate-900/95 p-3 sm:p-4'>
          {/* شريط الكود ونوع الرحلة */}
          <div className='flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-800 pb-2'>
            <div className='flex min-w-0 flex-wrap items-center gap-1.5'>
              <span
                dir='ltr'
                className='rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-xs font-extrabold text-emerald-300 tabular-nums'
              >
                {activeRide.tracking_code}
              </span>
              <span className='inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-0.5 text-xs font-bold text-slate-100'>
                {activeRide.ride_type === 'home_orders' ? (
                  <>
                    <Package className='h-3.5 w-3.5 shrink-0 text-emerald-300' />
                    <span>طلبات البيت</span>
                  </>
                ) : activeRide.ride_type === 'parcel' ? (
                  <>
                    <Package className='h-3.5 w-3.5 shrink-0 text-amber-300' />
                    <span>أمانة</span>
                  </>
                ) : (
                  <>
                    <Users className='h-3.5 w-3.5 shrink-0 text-sky-300' />
                    <span>ركاب</span>
                  </>
                )}
              </span>
              {activeRide.scheduled_for ? (
                <span className='inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-200 tabular-nums'>
                  <Clock className='h-3 w-3 shrink-0 text-amber-300' />
                  <span>حجز مسبق:</span>
                  <span>
                    {new Date(activeRide.scheduled_for).toLocaleTimeString(
                      'ar-EG',
                      {
                        hour: 'numeric',
                        minute: '2-digit',
                        hour12: true,
                      },
                    )}
                  </span>
                </span>
              ) : null}
            </div>
          </div>
          {/* تنبيه إلغاء الطلب للسائق */}
          {activeRide.status === 'cancelled' && (
            // ============
            // ============
            // ============
            // ============
            // ============
            // ============
            <details className='group w-full max-w-full min-w-0 rounded-xl border border-amber-500/45 bg-amber-950/60 text-amber-100 overflow-hidden'>
              <summary className='flex cursor-pointer list-none items-center justify-between gap-2 px-2.5 py-2 sm:px-3 sm:py-2.5 text-xs select-none transition-colors hover:bg-amber-950/80'>
                <span className='flex min-w-0 items-center gap-1.5 font-extrabold leading-snug text-amber-200'>
                  <AlertTriangle className='h-4 w-4 shrink-0 text-amber-400' />
                  <span className='truncate'>
                    {activeRide.cancelled_by_role === 'customer'
                      ? 'قام العميل بإلغاء الطلب بعد القبول'
                      : activeRide.cancelled_by_role === 'driver'
                        ? 'تم إلغاء الطلب من جانب السائق'
                        : 'تم إلغاء هذا الطلب'}
                  </span>
                </span>

                <span className='inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-400/35 bg-amber-900/50 px-1.5 py-0.5 text-[10px] font-bold text-amber-200'>
                  <span>التفاصيل</span>
                  <ChevronDown className='h-3 w-3 text-amber-300 transition-transform duration-200 group-open:rotate-180' />
                </span>
              </summary>

              <div className='space-y-2 border-t border-amber-400/20 px-2.5 py-2.5 sm:px-3 text-xs'>
                <p className='break-words font-semibold leading-snug text-emerald-200'>
                  {activeRide.cancelled_by_role === 'customer'
                    ? 'اطمئن يا كابتن: الإلغاء من العميل ولا يؤثر على حسابك.'
                    : 'تم إنهاء حالة الطلب والعودة لوضع الاستعداد.'}
                </p>

                {activeRide.cancel_reason ? (
                  <p className='break-words text-[11px] leading-snug text-amber-100/90'>
                    السبب:{' '}
                    <strong className='font-bold'>
                      {activeRide.cancel_reason}
                    </strong>
                  </p>
                ) : null}

                {(activeRide.profiles?.full_name ||
                  activeRide.profiles?.phone) && (
                  <div className='flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-200'>
                    <span className='min-w-0 break-words'>
                      العميل:{' '}
                      <strong className='font-bold'>
                        {activeRide.profiles?.full_name || 'عميل المنصة'}
                      </strong>
                    </span>
                    {activeRide.profiles?.phone ? (
                      <span
                        dir='ltr'
                        className='font-bold text-emerald-300 tabular-nums'
                      >
                        {activeRide.profiles.phone}
                      </span>
                    ) : null}
                  </div>
                )}

                {activeRide.profiles?.phone ? (
                  <div className='flex flex-wrap items-center gap-1.5 pt-0.5'>
                    <a
                      href={`tel:${activeRide.profiles.phone}`}
                      className='inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-extrabold text-white transition hover:bg-emerald-500 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300'
                    >
                      <PhoneCall className='h-3.5 w-3.5 shrink-0' />
                      <span>اتصال</span>
                    </a>
                    {toWhatsAppEgyptPhone(activeRide.profiles.phone) ? (
                      <a
                        href={`https://wa.me/${toWhatsAppEgyptPhone(activeRide.profiles.phone)}`}
                        target='_blank'
                        rel='noopener noreferrer'
                        className='inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-extrabold text-white transition hover:bg-blue-500 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300'
                      >
                        <MessageCircle className='h-3.5 w-3.5 shrink-0' />
                        <span>واتساب</span>
                      </a>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className='flex items-center justify-end border-t border-amber-400/15 px-2.5 py-2 sm:px-3'>
                <button
                  type='button'
                  onClick={() => {
                    if (activeRide?.id) {
                      setDismissedCancelledRideId(activeRide.id);
                    }
                    setActiveRide(null);
                    setShowCodeModal(false);
                    setCompleteFeedback(null);
                    setDispatchNotice(null);

                    void loadDispatchData(true);
                  }}
                  className='inline-flex shrink-0 cursor-pointer items-center rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-bold text-amber-100 transition hover:bg-white/15 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300'
                >
                  العودة للطلبات
                </button>
              </div>
            </details>
            // ===========
            // ===========
            // ===========
            // ===========
            // ===========
            // ===========
            // ===========
            // ===========
          )}
          {/* بيانات صاحب الطلب بعد القبول */}
          {(() => {
            const rawPhone = (activeRide.profiles?.phone || '').replace(
              /\D/g,
              '',
            );
            const normalizedEgyptPhone = rawPhone.startsWith('20')
              ? rawPhone
              : rawPhone.startsWith('0')
                ? `2${rawPhone}`
                : rawPhone
                  ? `20${rawPhone}`
                  : '';

            const completedRides = Number(
              activeRide.profiles?.completed_rides_count ?? 0,
            );
            const strikesCount = Number(
              activeRide.profiles?.strikes_count ?? 0,
            );
            const cancelledRides = Number(
              activeRide.profiles?.cancelled_count ?? 0,
            );

            return (
              <div className='w-full max-w-full min-w-0 space-y-2 rounded-xl border border-slate-800 bg-slate-950/85 p-2.5 sm:p-3'>
                <div className='flex items-start justify-between gap-2'>
                  <div className='min-w-0 flex-1 space-y-1'>
                    <div className='flex flex-wrap items-center gap-1.5'>
                      <span className='inline-flex items-center gap-1 rounded-md bg-slate-800/90 px-1.5 py-0.5 text-[11px] font-bold text-slate-300'>
                        <User className='h-3 w-3 shrink-0 text-emerald-400' />
                        صاحب الطلب
                      </span>
                      <p className='min-w-0 break-words text-sm font-extrabold text-white'>
                        {activeRide.profiles?.full_name || 'عميل المنصة'}
                      </p>
                    </div>

                    <div className='flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums'>
                      <span className='rounded-md border border-emerald-500/25 bg-emerald-950/50 px-1.5 py-0.5 font-bold text-emerald-300'>
                        مكتملة: {completedRides}
                      </span>
                      <span
                        className={
                          cancelledRides >= 3
                            ? 'rounded-md border border-rose-500/40 bg-rose-950/60 px-1.5 py-0.5 font-bold text-rose-300'
                            : 'rounded-md border border-slate-700/80 bg-slate-900 px-1.5 py-0.5 font-semibold text-slate-300'
                        }
                      >
                        إلغاءات: {cancelledRides}
                      </span>
                      <span
                        className={
                          strikesCount > 0
                            ? 'rounded-md border border-rose-500/40 bg-rose-950/60 px-1.5 py-0.5 font-bold text-rose-300'
                            : 'rounded-md border border-slate-700/80 bg-slate-900 px-1.5 py-0.5 font-semibold text-slate-300'
                        }
                      >
                        إنذارات: {strikesCount}
                      </span>
                    </div>

                    {rawPhone ? (
                      <p
                        dir='ltr'
                        className='text-right text-xs font-semibold text-slate-200 tabular-nums'
                      >
                        {rawPhone}
                      </p>
                    ) : (
                      <p className='text-[11px] text-amber-300/85'>
                        رقم الهاتف غير مسجل لدى العميل حالياً
                      </p>
                    )}
                  </div>

                  {rawPhone ? (
                    <div className='flex shrink-0 flex-col sm:flex-row items-center gap-1.5'>
                      <a
                        href={`tel:${rawPhone}`}
                        className='inline-flex w-full sm:w-auto items-center justify-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-sky-500 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300'
                      >
                        <PhoneCall className='h-3.5 w-3.5 shrink-0' />
                        <span>اتصال</span>
                      </a>
                      <a
                        href={`https://wa.me/${normalizedEgyptPhone}`}
                        target='_blank'
                        rel='noopener noreferrer'
                        className='inline-flex w-full sm:w-auto items-center justify-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-500 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300'
                      >
                        <MessageCircle className='h-3.5 w-3.5 shrink-0' />
                        <span>واتساب</span>
                      </a>
                    </div>
                  ) : null}
                </div>

                {(activeRide.ride_type === 'home_orders' ||
                  activeRide.ride_type === 'parcel') &&
                activeRide.home_order_details ? (
                  <details className='group rounded-lg border border-slate-700/80 bg-slate-900/90 text-xs'>
                    <summary className='flex cursor-pointer list-none items-center justify-between gap-2 px-2.5 py-2 font-bold text-emerald-300 select-none'>
                      <span>
                        {activeRide.ride_type === 'home_orders'
                          ? 'تفاصيل طلبات البيت'
                          : 'تفاصيل الأمانة أو الطرد'}
                      </span>
                      <span className='text-[11px] text-slate-400 transition-transform group-open:rotate-180'>
                        ▾
                      </span>
                    </summary>
                    <p className='whitespace-pre-line break-words border-t border-slate-800 px-2.5 py-2 leading-relaxed text-slate-200'>
                      {activeRide.home_order_details}
                    </p>
                  </details>
                ) : null}
              </div>
            );
          })()}
          {/* بيانات المستفيد / المستلم / الراكب البديل */}
          {(() => {
            const otherName =
              activeRide.for_other_name || activeRide.beneficiary_name;
            const otherPhone =
              activeRide.for_other_phone || activeRide.beneficiary_phone;
            if (!otherName && !otherPhone) return null;

            const cleanOtherPhone = String(otherPhone || '').replace(/\D/g, '');
            const waOtherPhone = cleanOtherPhone.startsWith('20')
              ? cleanOtherPhone
              : cleanOtherPhone.startsWith('0')
                ? `2${cleanOtherPhone}`
                : cleanOtherPhone
                  ? `20${cleanOtherPhone}`
                  : '';

            return (
              <div className='flex w-full max-w-full min-w-0 items-start justify-between gap-2 rounded-xl border border-purple-400/25 bg-slate-950/85 p-2.5 sm:p-3 text-xs'>
                <div className='min-w-0 flex-1 space-y-0.5'>
                  <span className='inline-flex items-center gap-1 rounded-md bg-purple-500/15 px-1.5 py-0.5 text-[11px] font-bold text-purple-300'>
                    <UserPlus className='h-3 w-3 shrink-0' />
                    <span>بيانات المستفيد / المستلم البديل</span>
                  </span>
                  <p className='break-words text-sm font-bold text-white'>
                    {otherName || 'مستفيد / راكب آخر'}
                  </p>
                  {otherPhone ? (
                    <p
                      dir='ltr'
                      className='text-right text-xs text-purple-200 tabular-nums'
                    >
                      {otherPhone}
                    </p>
                  ) : null}
                </div>

                {otherPhone ? (
                  <div className='flex shrink-0 flex-col sm:flex-row items-center gap-1.5'>
                    <a
                      href={`tel:${otherPhone}`}
                      className='inline-flex w-full sm:w-auto items-center justify-center gap-1 rounded-lg bg-purple-600 px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-purple-500 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-300'
                    >
                      <PhoneCall className='h-3.5 w-3.5 shrink-0' />
                      <span>اتصال</span>
                    </a>
                    {waOtherPhone ? (
                      <a
                        href={`https://wa.me/${waOtherPhone}`}
                        target='_blank'
                        rel='noopener noreferrer'
                        className='inline-flex w-full sm:w-auto items-center justify-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-500 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300'
                      >
                        <MessageCircle className='h-3.5 w-3.5 shrink-0' />
                        <span>واتساب</span>
                      </a>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })()}
          {/* المسار ونقطة البداية ونقطة النهاية */}
          <div className='grid grid-cols-1 gap-2 text-xs sm:grid-cols-2'>
            {(() => {
              const rawPickup = String(activeRide.pickup_address || '');
              const urlMatch = rawPickup.match(/https?:\/\/\S+/i);
              const mapHref = urlMatch ? urlMatch[0] : null;
              const cleanPickupTitle =
                rawPickup
                  .replace(/https?:\/\/\S+/gi, '')
                  .replace(/📍/g, '')
                  .replace(/\|/g, ' ')
                  .replace(/\s+/g, ' ')
                  .trim() || 'نقطة البداية';

              return (
                <div className='min-w-0 space-y-1 rounded-xl border border-slate-800 bg-slate-950/80 p-2.5 sm:p-3'>
                  <span className='inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400'>
                    <MapPin className='h-3.5 w-3.5 shrink-0 text-emerald-400' />
                    <span>نقطة الانطلاق</span>
                  </span>
                  <p className='break-words text-xs sm:text-sm font-bold leading-snug text-white'>
                    {cleanPickupTitle}
                  </p>
                  {mapHref ? (
                    <a
                      href={mapHref}
                      target='_blank'
                      rel='noopener noreferrer'
                      className='inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-300 underline underline-offset-2 transition hover:bg-emerald-500/25 hover:text-emerald-200'
                    >
                      <span>افتح الخريطة</span>
                    </a>
                  ) : null}
                  {activeRide.pickup_landmark ? (
                    <p className='break-words text-[11px] text-amber-300'>
                      علامة اللقاء: {activeRide.pickup_landmark}
                    </p>
                  ) : null}
                </div>
              );
            })()}

            <div className='min-w-0 space-y-1 rounded-xl border border-slate-800 bg-slate-950/80 p-2.5 sm:p-3'>
              <span className='inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400'>
                <Navigation className='h-3.5 w-3.5 shrink-0 text-sky-400' />
                <span>نقطة النهاية</span>
              </span>
              <p className='break-words text-xs sm:text-sm font-bold leading-snug text-white'>
                {activeRide.dropoff_address}
              </p>
              {activeRide.villages?.name ? (
                <p className='break-words text-[11px] text-slate-400'>
                  القرية: {activeRide.villages.name}
                </p>
              ) : null}
            </div>

            <div className='min-w-0 space-y-1 rounded-xl border border-slate-800 bg-slate-950/80 p-2.5 sm:p-3'>
              <span className='inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400'>
                <Clock className='h-3.5 w-3.5 shrink-0 text-amber-300' />
                <span>نظام الرحلة والانتظار</span>
              </span>
              <p className='break-words text-xs sm:text-sm font-bold leading-snug text-slate-100'>
                {formatWaitLabel(activeRide)}
              </p>
              {activeRide.scheduled_for ? (
                <p className='text-[11px] font-semibold text-blue-300 tabular-nums'>
                  ميعاد التحرك:{' '}
                  {new Date(activeRide.scheduled_for).toLocaleTimeString(
                    'ar-EG',
                    {
                      hour: 'numeric',
                      minute: '2-digit',
                      hour12: true,
                    },
                  )}
                </p>
              ) : null}
            </div>

            <div className='min-w-0 space-y-1 rounded-xl border border-emerald-500/25 bg-slate-950/85 p-2.5 sm:p-3'>
              <span className='inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400'>
                <Banknote className='h-3.5 w-3.5 shrink-0 text-emerald-400' />
                <span>الأجرة والفكة المطلوبة</span>
              </span>
              <p className='text-base sm:text-lg font-extrabold text-emerald-300 tabular-nums leading-tight'>
                {activeRide.final_price_egp || activeRide.offered_price_egp}{' '}
                جنيه
              </p>
              {activeRide.change_note ? (
                <p className='break-words text-[11px] leading-snug text-amber-200'>
                  {activeRide.change_note}
                </p>
              ) : null}
            </div>
          </div>
          {/* أزرار التحكم بالرحلة */}
          <div className='grid grid-cols-2 gap-2 pt-0.5 sm:grid-cols-3'>
            <button
              type='button'
              disabled={completingRide || submittingPostAcceptCancel}
              onClick={() => void handleMarkArrived()}
              className='cursor-pointer rounded-xl bg-sky-600 px-3 py-2.5 text-xs font-extrabold text-white transition hover:bg-sky-500 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 disabled:opacity-50 sm:text-sm'
            >
              أنا وصلت عندك بره
            </button>

            <button
              type='button'
              disabled={completingRide || submittingPostAcceptCancel}
              onClick={() => {
                setCompleteFeedback(null);
                setShowPostAcceptCancelModal(false);
                setShowCodeModal((prev) => !prev);
              }}
              className='cursor-pointer rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-extrabold text-white transition hover:bg-emerald-500 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 disabled:opacity-50 sm:text-sm'
            >
              إنهاء الرحلة وتأكيد الاستلام
            </button>

            <button
              type='button'
              disabled={completingRide || submittingPostAcceptCancel}
              onClick={() => {
                setCompleteFeedback(null);
                setShowCodeModal(false);
                setShowPostAcceptCancelModal((prev) => !prev);
              }}
              className='col-span-2 sm:col-span-1 cursor-pointer rounded-xl border border-rose-500/35 bg-rose-950/45 px-3 py-2 text-xs font-bold text-rose-200 transition hover:bg-rose-900/55 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 disabled:opacity-50 sm:py-2.5 sm:text-sm'
            >
              إلغاء بعد القبول
            </button>
          </div>
          {/* مودال إدخال كود التأكيد */}
          {showCodeModal && (
            <div
              className={`space-y-2 rounded-xl border p-3 text-xs ${
                completeFeedback
                  ? 'border-rose-500/50 bg-slate-950/95'
                  : 'border-emerald-500/35 bg-slate-950/90'
              }`}
            >
              <p className='font-extrabold text-emerald-300'>
                أدخل كود التأكيد (4 أرقام) من العميل لإتمام الرحلة
              </p>
              <p className='leading-relaxed text-slate-300'>
                لا يمكن إنهاء الرحلة إلا بالكود الظاهر لدى العميل؛ هذا يحفظ حقك
                وحق العميل ويمنع أي إنهاء غير مؤكد.
              </p>

              <div className='flex flex-wrap items-center gap-2'>
                <input
                  type='text'
                  inputMode='numeric'
                  maxLength={4}
                  dir='ltr'
                  placeholder='0000'
                  value={enteredCode}
                  onChange={(e) =>
                    setEnteredCode(
                      e.target.value.replace(/\D/g, '').slice(0, 4),
                    )
                  }
                  className='w-32 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-center text-base font-black tracking-[0.28em] text-white tabular-nums focus:border-emerald-400 focus:outline-none'
                />

                <button
                  type='button'
                  disabled={completingRide || enteredCode.length !== 4}
                  onClick={() => void handleConfirmCompleteWithCode()}
                  className='cursor-pointer rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white transition hover:bg-emerald-500 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 disabled:opacity-50'
                >
                  {completingRide ? 'جاري التحقق...' : 'تأكيد وإنهاء الرحلة'}
                </button>

                <button
                  type='button'
                  disabled={completingRide}
                  onClick={() => {
                    setShowCodeModal(false);
                    setEnteredCode('');
                    setCompleteFeedback(null);
                  }}
                  className='cursor-pointer rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300 transition hover:bg-slate-700 active:scale-95'
                >
                  إلغاء
                </button>
              </div>

              <p className='text-[11px] text-amber-300/90'>
                انتظر لحظات قبل إنهاء الرحلة للتأكد من إتمام المشوار
              </p>
            </div>
          )}
          {/* ========== */}
          {/* ========== */}
          {/* ========== */}
          {/* ========== */}
          {/* ========== */}
          {/* ========== */}
          {/* ========== */}
          {/* ========== */}
          {/* ========== */}
          {/* ========== */}
          {/* ========== */}
          {/* ========== */}
          {/* مودال الاعتذار بعد القبول */}
          {showPostAcceptCancelModal &&
            activeRide &&
            (() => {
              const customerName =
                activeRide.customer_name ||
                activeRide.passenger_name ||
                activeRide.client_name ||
                'العميل';

              return (
                <div className='fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm'>
                  <div className='w-full max-w-md space-y-3 rounded-2xl border border-slate-700/80 bg-slate-900/95 p-3.5 sm:p-4 text-xs shadow-2xl'>
                    <div className='flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5'>
                      <div className='flex items-center gap-2 text-sm font-extrabold text-rose-200'>
                        <AlertTriangle className='h-4 w-4 shrink-0 text-rose-400' />
                        <span>تنبيه قبل الاعتذار عن الرحلة</span>
                      </div>
                    </div>

                    <p className='rounded-xl border border-amber-500/40 bg-amber-950/50 px-3 py-2 text-[11px] leading-snug text-amber-200'>
                      <strong className='text-amber-100'>تنبيه هام:</strong>{' '}
                      الاعتذار بعد القبول يُسجَّل كمخالفة وتكراره قد يعرض حسابك
                      للإيقاف، كما يُعيد فتح الطلب لباقي السائقين. يُفضّل أولاً
                      التواصل مع{' '}
                      <strong className='text-white'>{customerName}</strong>.
                    </p>

                    <div className='space-y-2'>
                      <label className='block text-[11px] sm:text-xs font-bold text-slate-200'>
                        سبب الاعتذار (مطلوب):
                      </label>

                      <div className='grid grid-cols-1 gap-1.5 sm:grid-cols-2'>
                        {[
                          'العميل لم يرد / تعذر التواصل',
                          'ظرف طارئ أو عطل مفاجئ في المركبة',
                          'بُعد المسافة أو اختلاف نقطة الوصول',
                          'العميل طلب الإلغاء هاتفياً',
                        ].map((reason) => {
                          const isActive = postAcceptCancelReason === reason;
                          return (
                            <button
                              key={reason}
                              type='button'
                              onClick={() => setPostAcceptCancelReason(reason)}
                              className={`cursor-pointer rounded-xl border px-2.5 py-2 text-right text-[11px] font-bold leading-snug transition active:scale-[0.98] ${
                                isActive
                                  ? 'border-rose-400/60 bg-rose-950/60 text-rose-100'
                                  : 'border-slate-700/80 bg-slate-950/70 text-slate-300 hover:bg-slate-800/80'
                              }`}
                            >
                              {reason}
                            </button>
                          );
                        })}
                      </div>

                      <input
                        type='text'
                        value={postAcceptCancelNote}
                        onChange={(e) =>
                          setPostAcceptCancelNote(e.target.value)
                        }
                        placeholder='تفاصيل إضافية للعميل أو الإدارة (اختياري)...'
                        className='w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none transition focus:border-rose-400'
                      />
                    </div>

                    <div className='grid grid-cols-3 gap-2 border-t border-slate-800 pt-2.5'>
                      <button
                        type='button'
                        disabled={submittingPostAcceptCancel}
                        onClick={() => {
                          setShowPostAcceptCancelModal(false);
                          setPostAcceptCancelNote('');
                        }}
                        className='col-span-1 cursor-pointer rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 transition hover:bg-slate-700 active:scale-95 disabled:opacity-50'
                      >
                        تراجع
                      </button>

                      <button
                        type='button'
                        disabled={
                          submittingPostAcceptCancel ||
                          !postAcceptCancelReason.trim()
                        }
                        onClick={() => void handleDriverCancelAfterAccept()}
                        className='col-span-2 cursor-pointer rounded-xl bg-rose-600 px-3 py-2 text-xs font-extrabold text-white transition hover:bg-rose-500 active:scale-95 disabled:opacity-50'
                      >
                        {submittingPostAcceptCancel
                          ? 'جاري التنفيذ...'
                          : 'تأكيد الاعتذار وإرجاع الطلب'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}
          {/* ========= */}
          {/* ========= */}
          {/* ========= */}
          {/* ========= */}
          {/* ========= */}
          {/* ========= */}
          {/* ========= */}
        </div>
      ) : // ===
      // ===
      // ===
      // ===
      // ===
      // ===
      // ===
      // ===
      openRides.length === 0 ? (
        <p className='py-6 text-center text-xs text-slate-400'>
          لا توجد طلبات مفتوحة في قريتك الآن؛ ستظهر فوراً عند نشر أي طلب جديد.
        </p>
      ) : (
        <div className='w-full max-w-full min-w-0 space-y-3'>
          {preAcceptCancelledNotice && (
            <div className='w-full max-w-full min-w-0 space-y-2 rounded-xl border border-amber-500/45 bg-amber-950/55 p-3 text-amber-100'>
              <div className='flex min-w-0 items-start justify-between gap-2'>
                <div className='flex min-w-0 flex-1 items-start gap-2'>
                  <AlertTriangle className='mt-0.5 h-4 w-4 shrink-0 text-amber-400' />
                  <div className='min-w-0 flex-1 space-y-1 text-xs'>
                    <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
                      <p className='break-words font-extrabold leading-snug text-amber-200'>
                        {preAcceptCancelledNotice.type === 'rejected'
                          ? 'قام العميل برفض العرض على الطلب قبل القبول'
                          : 'قام العميل بإلغاء الطلب قبل القبول'}
                      </p>
                      {preAcceptCancelledNotice.type !== 'rejected' &&
                      preAcceptCancelledNotice.trackingCode ? (
                        <span
                          dir='ltr'
                          className='rounded-md border border-amber-400/30 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-200 tabular-nums'
                        >
                          #{preAcceptCancelledNotice.trackingCode}
                        </span>
                      ) : null}
                    </div>

                    {preAcceptCancelledNotice.customerName ? (
                      <p className='break-words text-[11px] text-slate-200'>
                        العميل:{' '}
                        <strong className='font-bold text-white'>
                          {preAcceptCancelledNotice.customerName}
                        </strong>
                      </p>
                    ) : null}

                    <p className='break-words text-[11px] font-semibold leading-snug text-emerald-200'>
                      اطمئن يا كابتن: تم إزالة الطلب فوراً ولا توجد أي مخالفة
                      على حسابك.
                    </p>

                    {preAcceptCancelledNotice.reason ? (
                      <p className='break-words text-[11px] leading-snug text-amber-100/90'>
                        السبب:{' '}
                        <strong className='font-bold'>
                          {preAcceptCancelledNotice.reason}
                        </strong>
                      </p>
                    ) : null}
                  </div>
                </div>

                <button
                  type='button'
                  onClick={() => setPreAcceptCancelledNotice(null)}
                  className='shrink-0 cursor-pointer rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-amber-100 transition hover:bg-white/15 active:scale-95'
                >
                  إغلاق
                </button>
              </div>
            </div>
          )}
          {/* ============= */}
          {/* ============= */}
          {/* ============= */}
          {/* ============= */}
          {/* ============= */}
          {/* ============= */}
          {/* ============= */}
          {/* بوكسات تحليل صغيرة مبنية على أرقام حقيقية متاحة في openRides */}
          {(() => {
            const totalOpenCount = openRides.length;
            const myVillageOpenCount = villageId
              ? openRides.filter((item) => item.village_id === villageId).length
              : totalOpenCount;
            const scheduledCount = openRides.filter((item) =>
              Boolean(item.scheduled_for),
            ).length;

            return (
              <div className='grid grid-cols-3 gap-1.5 text-[11px]'>
                <div className='flex items-center justify-between gap-1 rounded-lg border border-slate-700/70 bg-slate-900/75 px-2 py-1'>
                  <span className='truncate font-semibold text-slate-300'>
                    المفتوحة
                  </span>
                  <span className='font-extrabold text-white tabular-nums'>
                    {totalOpenCount}
                  </span>
                </div>

                <div className='flex items-center justify-between gap-1 rounded-lg border border-sky-500/25 bg-sky-950/35 px-2 py-1'>
                  <span className='truncate font-semibold text-sky-200'>
                    قريتي
                  </span>
                  <span className='font-extrabold text-sky-300 tabular-nums'>
                    {myVillageOpenCount}
                  </span>
                </div>

                <div className='flex items-center justify-between gap-1 rounded-lg border border-amber-500/25 bg-amber-950/30 px-2 py-1'>
                  <span className='truncate font-semibold text-amber-200'>
                    حجز مسبق
                  </span>
                  <span className='font-extrabold text-amber-300 tabular-nums'>
                    {scheduledCount}
                  </span>
                </div>
              </div>
            );
          })()}
          {/* ================= */}
          {/* ================= */}
          {/* ================= */}
          {/* ================= */}
          {/* ================= */}
          {/* ================= */}
          {/* ================= */}
          {/* ================= */}
          {/* ================= */}
          {openRides.map((r, index) => {
            const existingOffer = myOffersMap[r.id];
            const isOfferActive =
              existingOffer &&
              existingOffer.status !== 'rejected' &&
              existingOffer.status !== 'superseded';

            const currentOfferVal =
              offerPriceMap[r.id] ??
              String(
                existingOffer?.proposed_price_egp ?? r.offered_price_egp + 5,
              );

            const customerName = r.profiles?.full_name || 'عميل المنصة';
            const completedCount = r.profiles?.completed_rides_count ?? 0;
            const cancelledCount = r.profiles?.cancelled_count ?? 0;
            const strikesCount = r.profiles?.strikes_count ?? 0;
            const otherPersonName = r.for_other_name || r.beneficiary_name;
            const minFare = r.villages?.min_fare_egp ?? 5;
            const maxFare = r.villages?.max_fare_egp ?? 1000;

            const rawOpenPickup = String(r.pickup_address || '');
            const openUrlMatch = rawOpenPickup.match(/https?:\/\/\S+/i);
            const openMapHref = openUrlMatch ? openUrlMatch[0] : null;
            const cleanOpenPickupTitle =
              rawOpenPickup
                .replace(/https?:\/\/\S+/gi, '')
                .replace(/📍/g, '')
                .replace(/\|/g, ' ')
                .replace(/\s+/g, ' ')
                .trim() || 'نقطة البداية';

            const hasOrderDetails =
              (r.ride_type === 'home_orders' || r.ride_type === 'parcel') &&
              Boolean(r.home_order_details);

            // تناوب لونين هادئين بين الأوردرات لمنع التداخل البصري
            const isEvenCard = index % 2 === 0;
            const cardSurfaceClass = isEvenCard
              ? 'border-slate-700/80 bg-slate-900/90'
              : 'border-teal-500/25 bg-[#0f2229]/90';
            const cardAccentBorder = isEvenCard
              ? 'border-r-[3px] border-r-sky-400/70'
              : 'border-r-[3px] border-r-emerald-400/70';

            const offerDelta =
              Number(currentOfferVal) - Number(r.offered_price_egp);
            const isHighlighted = String(r.id) === String(highlightedRideId);

            return (
              <div
                key={r.id}
                id={`ride-card-${r.id}`}
                className={`w-full max-w-full min-w-0 space-y-2.5 rounded-2xl border p-3 sm:p-4 transition-all duration-300 ${
                  isHighlighted
                    ? 'border-emerald-400 bg-emerald-950/40 ring-2 ring-emerald-400/60 shadow-[0_0_24px_rgba(52,211,153,0.22)] border-r-[3px] border-r-emerald-300'
                    : `${cardSurfaceClass} ${cardAccentBorder}`
                }`}
              >
                {/* الرأس: كود الطلب + النوع + القرية + السعر */}
                {/* الرأس: كود الطلب + النوع + القرية + السعر */}
                {/* ========= */}
                {/* ========= */}
                {/* ========= */}
                {/* ========= */}
                {/* ========= */}
                {/* ========= */}
                {/* ========= */}
                {/* ========= */}
                {/* ========= */}
                <div className='flex flex-col gap-2 border-b border-slate-700/50 pb-2.5'>
                  {/* السطر 1: كود التتبع + السعر المميز */}
                  <div className='flex items-center justify-between gap-2 min-w-0'>
                    <span
                      dir='ltr'
                      className='truncate rounded-lg border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 text-xs font-extrabold text-sky-200 tabular-nums'
                    >
                      {r.tracking_code}
                    </span>

                    <span className='inline-flex shrink-0 items-baseline gap-1 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 text-sm sm:text-base font-black text-emerald-200 tabular-nums shadow-sm shadow-emerald-950/40'>
                      <Banknote className='h-4 w-4 shrink-0 self-center text-emerald-300' />
                      <span>{r.offered_price_egp}</span>
                      <span className='text-[11px] sm:text-xs font-bold text-emerald-300/85'>
                        جنيه
                      </span>
                    </span>
                  </div>

                  {/* السطر 2: النوع + القرية + حجز مسبق */}
                  <div className='flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0'>
                    <span className='inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-800/90 px-2 py-0.5 text-[11px] font-bold text-slate-100 whitespace-nowrap'>
                      {r.ride_type === 'home_orders' ? (
                        <>
                          <Package className='h-3 w-3 shrink-0 text-emerald-300' />
                          <span>طلبات البيت</span>
                        </>
                      ) : r.ride_type === 'parcel' ? (
                        <>
                          <Package className='h-3 w-3 shrink-0 text-amber-300' />
                          <span>أمانة</span>
                        </>
                      ) : (
                        <>
                          <Users className='h-3 w-3 shrink-0 text-emerald-300' />
                          <span>ركاب</span>
                        </>
                      )}
                    </span>

                    {r.villages?.name ? (
                      <span className='shrink-0 rounded-lg bg-slate-800/70 px-2 py-0.5 text-[11px] text-slate-300 whitespace-nowrap'>
                        {r.villages.name}
                      </span>
                    ) : null}

                    {r.scheduled_for ? (
                      <span className='shrink-0 rounded-lg border border-blue-400/30 bg-blue-500/15 px-2 py-0.5 text-[11px] font-bold text-blue-200 tabular-nums whitespace-nowrap'>
                        حجز مسبق:{' '}
                        {new Date(r.scheduled_for).toLocaleTimeString('ar-EG', {
                          hour: 'numeric',
                          minute: '2-digit',
                          hour12: true,
                        })}
                      </span>
                    ) : null}
                  </div>
                </div>
                {/* ====== */}
                {/* ====== */}
                {/* ====== */}
                {/* ====== */}
                {/* ====== */}
                {/* ====== */}
                {/* ====== */}
                {/* العميل وسجل الالتزام + تفاصيل الطلب (بدون صناديق متداخلة ثقيلة) */}
                <div className='rounded-xl bg-slate-950/55 px-3 py-2.5 text-xs space-y-2'>
                  <div className='flex flex-wrap items-center justify-between gap-2'>
                    <span className='inline-flex min-w-0 items-center gap-1.5 font-extrabold text-white'>
                      <User className='h-3.5 w-3.5 shrink-0 text-sky-400' />
                      <span className='break-words'>
                        العميل: {customerName}
                      </span>
                    </span>

                    {otherPersonName ? (
                      <span className='inline-flex items-center gap-1 text-[11px] font-semibold text-purple-300'>
                        <UserPlus className='h-3.5 w-3.5 shrink-0' />
                        <span className='break-words'>
                          نيابة عن: {otherPersonName}
                        </span>
                      </span>
                    ) : null}
                  </div>

                  <div className='flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums'>
                    <span className='rounded-md bg-emerald-500/12 px-2 py-0.5 font-bold text-emerald-200'>
                      مكتملة: {completedCount}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 font-bold ${
                        cancelledCount >= 3
                          ? 'bg-rose-500/20 text-rose-200'
                          : 'bg-slate-800/80 text-slate-300'
                      }`}
                    >
                      إلغاءات: {cancelledCount}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-bold ${
                        strikesCount > 0
                          ? 'bg-amber-500/20 text-amber-200'
                          : 'bg-slate-800/80 text-slate-300'
                      }`}
                    >
                      {strikesCount > 0 ? (
                        <AlertTriangle className='h-3 w-3 shrink-0' />
                      ) : null}
                      إنذارات: {strikesCount}
                    </span>
                  </div>

                  {hasOrderDetails ? (
                    <div className='border-t border-slate-800/80 pt-2 space-y-0.5'>
                      <p className='text-[11px] font-bold text-emerald-300'>
                        {r.ride_type === 'home_orders'
                          ? 'تفاصيل طلبات البيت:'
                          : 'تفاصيل الأمانة أو الطرد:'}
                      </p>
                      <p className='whitespace-pre-line break-words text-xs leading-relaxed text-slate-200'>
                        {r.home_order_details}
                      </p>
                    </div>
                  ) : null}
                </div>

                {/* المسار في صفين نظيفين بفواصل خفيفة */}
                <div className='grid grid-cols-1 gap-2 text-xs sm:grid-cols-2'>
                  <div className='min-w-0 rounded-xl bg-slate-950/45 px-3 py-2 space-y-1'>
                    <span className='inline-flex items-center gap-1 text-[11px] text-slate-400'>
                      <MapPin className='h-3.5 w-3.5 shrink-0 text-emerald-400' />
                      نقطة البداية
                    </span>
                    <p className='break-words font-bold leading-snug text-slate-100'>
                      {cleanOpenPickupTitle}
                    </p>
                    <div className='flex flex-wrap items-center gap-2'>
                      {openMapHref ? (
                        <a
                          href={openMapHref}
                          target='_blank'
                          rel='noopener noreferrer'
                          className='inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25'
                        >
                          افتح الخريطة
                        </a>
                      ) : null}
                      {r.pickup_landmark ? (
                        <span className='break-words text-[11px] text-amber-300'>
                          علامة اللقاء: {r.pickup_landmark}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className='min-w-0 rounded-xl bg-slate-950/45 px-3 py-2 space-y-1'>
                    <span className='inline-flex items-center gap-1 text-[11px] text-slate-400'>
                      <Navigation className='h-3.5 w-3.5 shrink-0 text-sky-400' />
                      نقطة النهاية
                    </span>
                    <p className='break-words font-bold leading-snug text-slate-100'>
                      {r.dropoff_address}
                    </p>
                  </div>
                </div>

                {/* الانتظار ونوع التحرك والملاحظات */}
                <div className='flex flex-wrap items-center gap-1.5 text-[11px]'>
                  <span className='inline-flex items-center gap-1 rounded-md bg-slate-950/60 px-2 py-1 font-semibold text-slate-200'>
                    <Clock className='h-3 w-3 shrink-0 text-amber-300' />
                    {formatWaitLabel(r)}
                  </span>

                  {r.scheduled_for ? (
                    <span className='rounded-md bg-sky-500/15 px-2 py-1 font-bold text-sky-200 tabular-nums'>
                      حجز مسبق —{' '}
                      {new Date(r.scheduled_for).toLocaleString('ar-EG', {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                        hour: 'numeric',
                        minute: '2-digit',
                        hour12: true,
                      })}
                    </span>
                  ) : (
                    <span className='rounded-md bg-emerald-500/15 px-2 py-1 font-semibold text-emerald-200'>
                      تحرك فوري
                    </span>
                  )}

                  {r.change_note ? (
                    <span className='break-words rounded-md bg-amber-500/15 px-2 py-1 font-semibold text-amber-200'>
                      {r.change_note}
                    </span>
                  ) : null}
                </div>

                {/* حالة التفاوض */}
                {isOfferActive ? (
                  <div className='space-y-2 rounded-xl border border-purple-400/30 bg-purple-950/30 p-2.5 text-xs'>
                    <div className='flex flex-wrap items-center justify-between gap-2'>
                      <span className='inline-flex items-center gap-1.5 font-bold text-purple-200 tabular-nums'>
                        <MessageSquare className='h-3.5 w-3.5 shrink-0 text-purple-300' />
                        <span>
                          عرضك الحالي: {existingOffer.proposed_price_egp} جنيه
                        </span>
                      </span>

                      <button
                        type='button'
                        disabled={busyRideId === r.id}
                        onClick={() =>
                          void handleWithdrawOffer(existingOffer.id, r.id)
                        }
                        className='inline-flex cursor-pointer items-center gap-1 text-[11px] font-bold text-rose-300 hover:underline active:scale-95'
                      >
                        <X className='h-3 w-3' /> سحب العرض
                      </button>
                    </div>

                    {existingOffer.counter_price_egp ? (
                      <div className='flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-950/75 p-2'>
                        <span className='font-bold text-amber-200 tabular-nums'>
                          العميل فاصل بسعر:{' '}
                          <strong className='text-sm text-amber-300'>
                            {existingOffer.counter_price_egp} جنيه
                          </strong>
                        </span>

                        <div className='flex flex-wrap items-center gap-2'>
                          <button
                            type='button'
                            disabled={busyRideId === r.id}
                            onClick={() =>
                              void handleAcceptRide(
                                r.id,
                                Number(existingOffer.counter_price_egp),
                              )
                            }
                            className='inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-extrabold text-white hover:bg-emerald-500 active:scale-95'
                          >
                            <Check className='h-3.5 w-3.5' />
                            <span>
                              قبول فصال العميل (
                              {existingOffer.counter_price_egp} ج)
                            </span>
                          </button>

                          <button
                            type='button'
                            disabled={busyRideId === r.id}
                            onClick={() =>
                              void handleRejectCounter(existingOffer.id, r.id)
                            }
                            className='inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-400/30 bg-rose-500/15 px-3 py-1.5 font-bold text-rose-200 hover:bg-rose-500/25 active:scale-95'
                          >
                            <X className='h-3.5 w-3.5' />
                            <span>رفض الفصال</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className='text-[11px] text-slate-300'>
                        في انتظار رد العميل على عرضك أو إرساله سعراً مضاداً...
                      </p>
                    )}
                  </div>
                ) : existingOffer?.status === 'rejected' ? (
                  <p className='rounded-lg border border-rose-400/25 bg-rose-950/25 px-3 py-1.5 text-[11px] text-rose-200 tabular-nums'>
                    رفض العميل عرضك السابق ({existingOffer.proposed_price_egp}{' '}
                    ج) — يمكنك قبول السعر الأساسي أو إرسال عرض جديد.
                  </p>
                ) : null}

                {/* أزرار القبول وعرض السعر + مؤشر فرق السعر */}
                <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-t border-slate-700/50 pt-2.5'>
                  {/* ==== */}
                  {/* ==== */}
                  {/* ==== */}
                  {/* ==== */}
                  {/* ==== */}
                  {/* ==== */}
                  {/* ==== */}
                  {/* ==== */}
                  {/* ==== */}
                  {/* ==== */}
                  {/* ==== */}
                  {/* ==== */}
                  {/* ==== */}
                  {/* ==== */}
                  {/* ==== */}
                  {/* ==== */}
                  <button
                    type='button'
                    disabled={busyRideId === r.id}
                    onClick={() =>
                      setPendingAcceptRide({
                        id: r.id,
                        price: r.offered_price_egp,
                      })
                    }
                    className='cursor-pointer rounded-xl bg-emerald-600 px-3.5 py-2 text-xs sm:text-sm font-extrabold text-white transition hover:bg-emerald-500 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 disabled:opacity-60'
                  >
                    {busyRideId === r.id
                      ? 'جاري القبول...'
                      : `قبول بالسعر الأساسي (${r.offered_price_egp} ج)`}
                  </button>
                  {/* ============ */}
                  {/* ============ */}
                  {/* ============ */}
                  {/* ============ */}
                  {/* ============ */}
                  {/* ============ */}
                  {/* ============ */}
                  {/* ============ */}
                  {/* ============ */}
                  {/* ============ */}
                  {/* ============ */}
                  {/* ============ */}
                  <div className='flex items-center gap-2'>
                    <input
                      type='number'
                      inputMode='numeric'
                      min={minFare}
                      max={maxFare}
                      value={currentOfferVal}
                      onChange={(e) =>
                        setOfferPriceMap((prev) => ({
                          ...prev,
                          [r.id]: e.target.value,
                        }))
                      }
                      title={`حدود القرية: ${minFare} إلى ${maxFare} جنيه`}
                      className='w-20 rounded-xl border border-slate-600/80 bg-slate-950 px-2.5 py-2 text-center text-xs font-bold text-white tabular-nums outline-none focus:border-sky-400'
                    />
                    <button
                      type='button'
                      disabled={busyRideId === r.id}
                      onClick={() => void handleSendOffer(r)}
                      className='cursor-pointer rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-sky-500 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 disabled:opacity-60'
                    >
                      {isOfferActive ? 'تعديل العرض' : 'عرض سعر'}
                    </button>
                    {!Number.isNaN(offerDelta) && offerDelta !== 0 ? (
                      <span
                        className={`text-[11px] font-bold tabular-nums ${
                          offerDelta > 0 ? 'text-amber-300' : 'text-emerald-300'
                        }`}
                      >
                        {offerDelta > 0 ? `+${offerDelta}` : offerDelta}
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
          {/* =============== */}
          {/* =============== */}
          {/* =============== */}
          {/* =============== */}
          {/* =============== */}
          {/* =============== */}
        </div>
      )}
      {/* </div> */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {pendingAcceptRide ? (
        <div
          dir='rtl'
          role='dialog'
          aria-modal='true'
          aria-labelledby='confirm-accept-title'
          className='fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-[2px]'
          onClick={() => {
            if (busyRideId !== pendingAcceptRide.id) {
              setPendingAcceptRide(null);
            }
          }}
        >
          <div
            className='w-full max-w-xs rounded-2xl border border-slate-700/80 bg-slate-900 p-4 text-slate-100 shadow-2xl'
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id='confirm-accept-title'
              className='text-sm font-extrabold text-white'
            >
              تأكيد قبول الطلب
            </h3>
            <p className='mt-1.5 text-xs leading-relaxed text-slate-300'>
              هل أنت متأكد من قبول الطلب بالسعر الأساسي (
              <span className='font-bold text-emerald-300 tabular-nums'>
                {pendingAcceptRide.price} ج
              </span>
              )؟
            </p>

            <div className='mt-4 flex items-center gap-2'>
              <button
                type='button'
                disabled={busyRideId === pendingAcceptRide.id}
                onClick={() => {
                  const target = pendingAcceptRide;
                  setPendingAcceptRide(null);
                  void handleAcceptRide(target.id, target.price);
                }}
                className='flex-1 cursor-pointer rounded-xl bg-emerald-600 px-3 py-2 text-xs font-extrabold text-white transition hover:bg-emerald-500 active:scale-95 disabled:opacity-60'
              >
                {busyRideId === pendingAcceptRide.id
                  ? 'جاري القبول...'
                  : 'تأكيد القبول'}
              </button>

              <button
                type='button'
                disabled={busyRideId === pendingAcceptRide.id}
                onClick={() => setPendingAcceptRide(null)}
                className='cursor-pointer rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-bold text-slate-200 transition hover:bg-slate-700 disabled:opacity-60'
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
    </div>
  );
}
