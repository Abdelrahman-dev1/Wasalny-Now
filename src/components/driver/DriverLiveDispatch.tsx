'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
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
              id, tracking_code, customer_id, village_id, ride_type,scheduled_for,
              pickup_address, pickup_landmark, dropoff_address,
              offered_price_egp, round_trip_wait10, wait_minutes,home_order_details,
              change_note, for_other_name, beneficiary_name, created_at,
              profiles:customer_id ( id, full_name, phone, completed_rides_count, strikes_count ),
              villages:village_id ( name, min_fare_egp, max_fare_egp )
            `,
            )
            .eq('status', 'open')
            .order('created_at', { ascending: false })
            .limit(20);

          if (!showAllVillages && villageId) {
            query = query.eq('village_id', villageId);
          }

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
      showAllVillages,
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
  const loadDispatchDataRef = useRef(loadDispatchData);
  useEffect(() => {
    loadDispatchDataRef.current = loadDispatchData;
  }, [loadDispatchData]);

  useEffect(() => {
    if (!driverId) return;

    const supabase = createClient();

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
      .channel(`driver-realtime-${villageId ?? 'all'}-${driverId}`)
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
            status?: string;
            driver_id?: string | null;
            tracking_code?: string | null;
            cancel_reason?: string | null;
          };
          const prevRow = (payload.old || {}) as {
            id?: string;
            status?: string;
            tracking_code?: string | null;
          };

          const targetId = nextRow.id || prevRow.id;
          const nextStatus = nextRow.status;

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
              nextRow.driver_id !== driverId)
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
    <div className='rounded-3xl glass-panel p-5 sm:p-6 space-y-5 border border-emerald-400/25'>
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}

      <div className='flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/90 pb-4'>
        {/* بانر إعلانات ورعاة الرحلة الجارية
        <UnifiedAdBanner placement='trip_completed' maxItems={10} /> */}
        <div className='space-y-1'>
          <div className='flex flex-wrap items-center gap-2'>
            <h2 className='text-base sm:text-lg font-extrabold text-white'>
              {activeRide
                ? 'الرحلة الجارية حالياً'
                : 'الطلبات المفتوحة في القرية'}
            </h2>

            {activeRide?.scheduled_for ? (
              <span className='px-2.5 py-0.5 rounded-full bg-blue-500/15 border border-blue-400/30 text-blue-200 text-[11px] font-bold'>
                حجز مسبق:{' '}
                {new Date(activeRide.scheduled_for).toLocaleTimeString(
                  'ar-EG',
                  {
                    hour: 'numeric',
                    minute: '2-digit',
                    hour12: true,
                  },
                )}
              </span>
            ) : null}
          </div>

          <p className='text-xs text-slate-400 leading-relaxed'>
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
        <div className='flex items-center gap-2'>
          {!activeRide ? (
            <button
              type='button'
              onClick={() => setShowAllVillages((prev) => !prev)}
              className='px-3 py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 cursor-pointer transition'
            >
              {showAllVillages ? 'قريتي فقط' : 'كل القرى'}
            </button>
          ) : null}
        </div>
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
      {/* ======================= */}
      {/* ======================= */}
      {statusMessage ? (
        <div className='p-3.5 rounded-xl bg-emerald-950/50 border border-emerald-500/35 text-emerald-200 text-xs font-bold flex items-center justify-between gap-2'>
          <div className='flex items-center gap-2 min-w-0'>
            <CheckCircle2 className='w-4 h-4 text-emerald-400 shrink-0' />
            <span className='truncate'>{statusMessage}</span>
          </div>
          <button
            type='button'
            onClick={() => setStatusMessage(null)}
            className='px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] shrink-0 cursor-pointer'
          >
            إخفاء
          </button>
        </div>
      ) : null}

      {errorMessage ? (
        <div className='p-3.5 rounded-xl bg-rose-950/50 border border-rose-500/35 text-rose-200 text-xs font-bold flex items-center justify-between gap-2'>
          <span>⚠️ {errorMessage}</span>
          <button
            type='button'
            onClick={() => setErrorMessage(null)}
            className='px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] shrink-0 cursor-pointer'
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
          className={`mb-3.5 px-4 py-3.5 rounded-2xl border backdrop-blur-sm shadow-lg flex items-start sm:items-center justify-between gap-3 transition-all duration-300 animate-in fade-in slide-in-from-top-2 ${
            completeFeedback.type === 'success'
              ? 'bg-emerald-950/65 border-emerald-400/40 text-emerald-100 shadow-emerald-950/40'
              : 'bg-rose-950/65 border-rose-400/40 text-rose-100 shadow-rose-950/40'
          }`}
        >
          <div className='flex items-start sm:items-center gap-2.5 min-w-0'>
            <span
              aria-hidden='true'
              className={`mt-0.5 sm:mt-0 w-2.5 h-2.5 rounded-full shrink-0 animate-pulse ${
                completeFeedback.type === 'success'
                  ? 'bg-emerald-400'
                  : 'bg-rose-400'
              }`}
            />
            <p className='text-xs sm:text-sm font-bold leading-relaxed'>
              {completeFeedback.message}
            </p>
          </div>

          <button
            type='button'
            onClick={() => setCompleteFeedback(null)}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 cursor-pointer transition ${
              completeFeedback.type === 'success'
                ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-200'
                : 'bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-200'
            }`}
          >
            إخفاء
          </button>
        </div>
      )}
      {/* =================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {/* ==================== */}
      {loading ? (
        <p className='text-xs text-slate-400 text-center py-6'>
          جاري تحميل البيانات...
        </p>
      ) : activeRide ? (
        <div className='p-4 sm:p-5 rounded-2xl bg-slate-900/90 border border-emerald-400/35 space-y-4'>
          <div className='flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800'>
            <div className='flex flex-wrap items-center gap-2'>
              <span
                dir='ltr'
                className='px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-xs font-extrabold text-emerald-300'
              >
                {activeRide.tracking_code}
              </span>
              <span className='px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 text-xs font-bold inline-flex items-center gap-1'>
                {activeRide.ride_type === 'home_orders' ? (
                  <>
                    <Package className='w-3.5 h-3.5 text-emerald-300' /> طلبات
                    البيت
                  </>
                ) : activeRide.ride_type === 'parcel' ? (
                  <>
                    <Package className='w-3.5 h-3.5 text-amber-300' /> أمانة
                  </>
                ) : (
                  <>
                    <Users className='w-3.5 h-3.5 text-sky-300' /> ركاب
                  </>
                )}
              </span>
              {activeRide.scheduled_for ? (
                <span className='px-2.5 py-1 rounded-lg bg-blue-500/15 border border-blue-400/30 text-blue-200 text-[11px] font-bold'>
                  حجز مسبق:{' '}
                  {new Date(activeRide.scheduled_for).toLocaleTimeString(
                    'ar-EG',
                    {
                      hour: 'numeric',
                      minute: '2-digit',
                      hour12: true,
                    },
                  )}
                </span>
              ) : null}
            </div>
          </div>

          {/* تنبيه إلغاء الطلب للسائق */}
          {activeRide.status === 'cancelled' && (
            <div className='mb-3 p-4 rounded-xl bg-amber-950/55 border border-amber-500/45 text-amber-100 space-y-3'>
              <div className='flex items-start gap-2.5'>
                <AlertTriangle className='w-4 h-4 text-amber-400 shrink-0 mt-0.5' />
                <div className='text-xs space-y-1.5 flex-1'>
                  <p className='font-extrabold text-amber-200'>
                    {activeRide.cancelled_by_role === 'customer'
                      ? 'قام العميل بإلغاء الطلب بعد القبول'
                      : activeRide.cancelled_by_role === 'driver'
                        ? 'تم إلغاء الطلب من جانب السائق'
                        : 'تم إلغاء هذا الطلب'}
                  </p>

                  <p className='text-emerald-200 font-semibold leading-relaxed'>
                    {activeRide.cancelled_by_role === 'customer'
                      ? 'اطمئن يا كابتن: هذا الإلغاء تم بواسطة العميل ولا يترتب عليه أي مخالفة أو تأثير سلبي على حسابك؛ التأثير يخص العميل فقط.'
                      : 'تم إنهاء حالة الطلب والعودة لوضع الاستعداد.'}
                  </p>

                  {activeRide.cancel_reason ? (
                    <p className='text-amber-100/90'>
                      السبب المسجل: <strong>{activeRide.cancel_reason}</strong>
                    </p>
                  ) : null}

                  {(activeRide.profiles?.full_name ||
                    activeRide.profiles?.phone) && (
                    <div className='pt-1 text-slate-200 space-y-1'>
                      <p>
                        العميل:{' '}
                        <strong>
                          {activeRide.profiles?.full_name || 'عميل المنصة'}
                        </strong>
                        {activeRide.profiles?.phone ? (
                          <span
                            dir='ltr'
                            className='mr-2 text-emerald-300 font-bold'
                          >
                            {activeRide.profiles.phone}
                          </span>
                        ) : null}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className='flex flex-wrap items-center justify-between gap-2 pt-1'>
                <div className='flex flex-wrap items-center gap-2'>
                  {activeRide.profiles?.phone ? (
                    <>
                      <a
                        href={`tel:${activeRide.profiles.phone}`}
                        className='px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold inline-flex items-center gap-1 transition'
                      >
                        <PhoneCall className='w-3.5 h-3.5' />
                        <span>اتصال / رن على العميل</span>
                      </a>
                      {toWhatsAppEgyptPhone(activeRide.profiles.phone) ? (
                        <a
                          href={`https://wa.me/${toWhatsAppEgyptPhone(activeRide.profiles.phone)}`}
                          target='_blank'
                          rel='noopener noreferrer'
                          className='px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-extrabold inline-flex items-center gap-1 transition'
                        >
                          <MessageCircle className='w-3.5 h-3.5' />
                          <span>واتساب العميل</span>
                        </a>
                      ) : null}
                    </>
                  ) : null}
                </div>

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
                  className='px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-amber-100 text-[11px] font-bold transition cursor-pointer'
                >
                  العودة للطلبات المتاحة
                </button>
              </div>
            </div>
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

            return (
              <div className='p-3.5 rounded-xl bg-slate-950/80 border border-slate-800/90 flex flex-wrap items-center justify-between gap-3'>
                <div className='space-y-2'>
                  <span className='text-[11px] text-slate-400 flex items-center gap-1 font-medium'>
                    <User className='w-3.5 h-3.5 text-emerald-400' /> صاحب الطلب
                  </span>

                  <p className='text-sm font-extrabold text-white'>
                    {activeRide.profiles?.full_name || 'عميل المنصة'}
                  </p>

                  {(() => {
                    const cancelledRides = Number(
                      activeRide.profiles?.cancelled_count ?? 0,
                    );
                    return (
                      <p className='text-[11px] text-slate-400 tabular-nums'>
                        رحلات مكتملة:{' '}
                        <span className='text-emerald-400 font-bold'>
                          {completedRides}
                        </span>{' '}
                        - إلغاءات العميل:{' '}
                        <span
                          className={
                            cancelledRides >= 3
                              ? 'text-rose-400 font-bold'
                              : 'text-slate-300 font-bold'
                          }
                        >
                          {cancelledRides}
                        </span>{' '}
                        - إنذارات:{' '}
                        <span
                          className={
                            strikesCount > 0
                              ? 'text-rose-400 font-bold'
                              : 'text-slate-300 font-bold'
                          }
                        >
                          {strikesCount}
                        </span>
                      </p>
                    );
                  })()}

                  {rawPhone ? (
                    <p
                      dir='ltr'
                      className='text-xs font-semibold text-slate-200 text-right tabular-nums'
                    >
                      {rawPhone}
                    </p>
                  ) : (
                    <p className='text-[11px] text-amber-300/80'>
                      رقم الهاتف غير مسجل لدى العميل حالياً
                    </p>
                  )}

                  {/* تفاصيل طلبات البيت أو الأمانة/الطرد بعد القبول */}
                  {(activeRide.ride_type === 'home_orders' ||
                    activeRide.ride_type === 'parcel') &&
                  activeRide.home_order_details ? (
                    <div className='mt-2 p-2.5 rounded-xl bg-slate-900/90 border border-slate-700/80 text-xs space-y-1'>
                      <p className='font-bold text-emerald-300'>
                        {activeRide.ride_type === 'home_orders'
                          ? 'تفاصيل طلبات البيت:'
                          : 'تفاصيل الأمانة أو الطرد:'}
                      </p>
                      <p className='whitespace-pre-line text-slate-200 leading-relaxed'>
                        {activeRide.home_order_details}
                      </p>
                    </div>
                  ) : null}
                </div>
                {/* ====================== */}
                {/* ====================== */}
                {/* ====================== */}
                {/* ====================== */}
                {/* ====================== */}
                {/* ====================== */}
                {/* ====================== */}
                {/* ====================== */}
                {/* ====================== */}
                {/* ====================== */}
                {rawPhone ? (
                  <div className='flex items-center gap-2'>
                    <a
                      href={`tel:${rawPhone}`}
                      className='px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition'
                    >
                      <PhoneCall className='w-3.5 h-3.5' />
                      <span>اتصال</span>
                    </a>
                    <a
                      href={`https://wa.me/${normalizedEgyptPhone}`}
                      target='_blank'
                      rel='noopener noreferrer'
                      className='px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition'
                    >
                      <MessageCircle className='w-3.5 h-3.5' />
                      <span>واتساب</span>
                    </a>
                  </div>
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
              <div className='p-3.5 rounded-xl bg-purple-950/30 border border-purple-400/30 flex flex-wrap items-center justify-between gap-3 text-xs'>
                <div className='space-y-0.5'>
                  <span className='text-purple-300 flex items-center gap-1 font-bold'>
                    <UserPlus className='w-3.5 h-3.5' /> بيانات المستفيد /
                    المستلم البديل
                  </span>
                  <p className='text-white font-bold text-sm'>
                    {otherName || 'مستفيد / راكب آخر'}
                  </p>
                  {otherPhone ? (
                    <p dir='ltr' className='text-purple-200 text-right'>
                      {otherPhone}
                    </p>
                  ) : null}
                </div>

                {otherPhone ? (
                  <div className='flex items-center gap-2'>
                    <a
                      href={`tel:${otherPhone}`}
                      className='px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold inline-flex items-center gap-1'
                    >
                      <PhoneCall className='w-3.5 h-3.5' />
                      <span>اتصال بالمستفيد</span>
                    </a>
                    {waOtherPhone ? (
                      <a
                        href={`https://wa.me/${waOtherPhone}`}
                        target='_blank'
                        rel='noopener noreferrer'
                        className='px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1'
                      >
                        <MessageCircle className='w-3.5 h-3.5' />
                        <span>واتساب</span>
                      </a>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })()}

          {/* المسار ونقطة البداية ونقطة النهاية */}
          <div className='grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs'>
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
                <div className='p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5'>
                  <span className='text-slate-400 flex items-center gap-1'>
                    <MapPin className='w-3.5 h-3.5 text-emerald-400' /> نقطة
                    الانطلاق
                  </span>
                  <p className='font-bold text-white leading-relaxed'>
                    {cleanPickupTitle}
                  </p>
                  {mapHref ? (
                    <a
                      href={mapHref}
                      target='_blank'
                      rel='noopener noreferrer'
                      className='inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300 hover:text-emerald-200 underline underline-offset-4 transition'
                    >
                      <span>افتح الخريطة عشان تشوف الموقع</span>
                    </a>
                  ) : null}
                  {activeRide.pickup_landmark ? (
                    <p className='text-amber-300 text-[11px]'>
                      علامة اللقاء: {activeRide.pickup_landmark}
                    </p>
                  ) : null}
                </div>
              );
            })()}

            <div className='p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5'>
              <span className='text-slate-400 flex items-center gap-1'>
                <Navigation className='w-3.5 h-3.5 text-sky-400' /> نقطة النهاية
              </span>
              <p className='font-bold text-white leading-relaxed'>
                {activeRide.dropoff_address}
              </p>
              {activeRide.villages?.name ? (
                <p className='text-slate-400 text-[11px]'>
                  القرية: {activeRide.villages.name}
                </p>
              ) : null}
            </div>

            <div className='p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1'>
              <span className='text-slate-400 flex items-center gap-1'>
                <Clock className='w-3.5 h-3.5 text-amber-300' /> نظام الرحلة
                والانتظار
              </span>
              <p className='font-bold text-slate-200'>
                {formatWaitLabel(activeRide)}
              </p>
              {activeRide.scheduled_for ? (
                <p className='text-[11px] text-blue-300 font-semibold'>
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

            <div className='p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1'>
              <span className='text-slate-400 flex items-center gap-1'>
                <Banknote className='w-3.5 h-3.5 text-emerald-400' /> الأجرة
                والفكة المطلوبة
              </span>
              <p className='font-extrabold text-emerald-300 text-sm'>
                {activeRide.final_price_egp || activeRide.offered_price_egp}{' '}
                جنيه
              </p>
              {activeRide.change_note ? (
                <p className='text-amber-200 text-[11px]'>
                  {activeRide.change_note}
                </p>
              ) : null}
            </div>
          </div>

          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          <div className='grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2'>
            <button
              type='button'
              onClick={() => void handleMarkArrived()}
              className='py-3 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs sm:text-sm font-extrabold cursor-pointer transition'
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
              className='py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold cursor-pointer transition'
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
              className='py-3 px-4 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 disabled:opacity-50 text-rose-200 text-xs sm:text-sm font-extrabold cursor-pointer transition'
            >
              إلغاء بعد القبول
            </button>
          </div>
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {showCodeModal && (
            <div className='mt-3 p-4 rounded-2xl bg-slate-950/90 border border-emerald-500/35 space-y-3 text-xs'>
              <p className='font-extrabold text-emerald-300'>
                أدخل كود التأكيد (4 أرقام) من العميل لإتمام الرحلة
              </p>
              <p className='text-slate-300 leading-relaxed'>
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
                  className='w-32 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-center font-black text-base tracking-[0.3em] focus:outline-none focus:border-emerald-400'
                />

                <button
                  type='button'
                  disabled={completingRide || enteredCode.length !== 4}
                  onClick={() => void handleConfirmCompleteWithCode()}
                  className='px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-extrabold cursor-pointer transition'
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
                  className='px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold cursor-pointer transition'
                >
                  إلغاء
                </button>
              </div>

              <p className='text-[11px] text-amber-300/90'>
                انتظر لحظات قبل إنهاء الرحلة للتأكد من إتمام المشوار
              </p>
            </div>
          )}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {showPostAcceptCancelModal &&
            activeRide &&
            (() => {
              const customerName =
                activeRide.customer_name ||
                activeRide.passenger_name ||
                activeRide.client_name ||
                'العميل';

              const customerPhone = String(
                activeRide.customer_phone ||
                  activeRide.passenger_phone ||
                  activeRide.client_phone ||
                  activeRide.phone ||
                  '',
              ).trim();

              const digitsOnly = customerPhone.replace(/\D/g, '');
              const waPhone = digitsOnly.startsWith('20')
                ? digitsOnly
                : digitsOnly.replace(/^0/, '20');

              return (
                <div className='fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4'>
                  <div className='max-w-md w-full rounded-3xl glass-panel p-5 sm:p-6 border border-rose-500/40 bg-slate-950/95 space-y-4 text-xs sm:text-sm shadow-2xl'>
                    {/* الهيدر */}
                    <div className='flex items-center justify-between gap-2 pb-3 border-b border-slate-800'>
                      <div className='flex items-center gap-2 text-rose-200 font-extrabold text-sm sm:text-base'>
                        <AlertTriangle className='w-5 h-5 text-rose-400 shrink-0' />
                        <span>تنبيه قبل الاعتذار عن الرحلة</span>
                      </div>
                    </div>

                    {/* اسم العميل ورقمه + أزرار الاتصال والواتساب */}
                    {/* <div className='rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-2.5 text-xs'>
                      <div className='space-y-0.5'>
                        <span className='text-[11px] text-slate-400 block'>
                          بيانات العميل
                        </span>
                        <p className='font-bold text-white'>
                          {customerName}{' '}
                          {customerPhone ? (
                            <span
                              dir='ltr'
                              className='text-emerald-300 font-extrabold'
                            >
                              ({customerPhone})
                            </span>
                          ) : (
                            <span className='text-slate-500 font-normal'>
                              — لا يوجد رقم مسجل
                            </span>
                          )}
                        </p>
                      </div>

                      {customerPhone ? (
                        <div className='flex items-center gap-2'>
                          <a
                            href={`tel:${customerPhone}`}
                            className='px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition'
                          >
                            <PhoneCall className='w-3.5 h-3.5' />
                            <span>اتصال</span>
                          </a>
                          {waPhone ? (
                            <a
                              href={`https://wa.me/${waPhone}`}
                              target='_blank'
                              rel='noopener noreferrer'
                              className='px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition'
                            >
                              <MessageCircle className='w-3.5 h-3.5' />
                              <span>واتساب</span>
                            </a>
                          ) : null}
                        </div>
                      ) : null}
                    </div> */}

                    {/* تنبيه المخالفة وإعادة فتح الطلب */}
                    <p className='text-amber-200 bg-amber-950/45 border border-amber-400/35 rounded-2xl p-3.5 text-xs leading-relaxed'>
                      <strong>تنبيه هام:</strong> الاعتذار عن الرحلة بعد قبولها
                      يُسجَّل كمخالفة على حسابك وتكراره قد يعرض حسابك للإيقاف،
                      كما يُعيد فتح الطلب لباقي السائقين. يُفضّل أولاً{' '}
                      <strong>
                        الاتصال أو إرسال رسالة واتساب للعميل ({customerName})
                      </strong>{' '}
                      لتوضيح الموقف قبل التنفيذ.
                    </p>

                    {/* بوكسات أسباب سريعة + تفاصيل إضافية */}
                    <div className='space-y-2.5 text-xs'>
                      <label className='font-bold text-slate-200 block'>
                        سبب الاعتذار (مطلوب):
                      </label>

                      <div className='flex flex-wrap items-center gap-1.5'>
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
                              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition ${
                                isActive
                                  ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700/80 text-slate-300'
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
                        placeholder='تفاصيل إضافية توضح للعميل أو الإدارة (اختياري)...'
                        className='w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-rose-400 text-white text-xs outline-none transition'
                      />
                    </div>

                    {/* أزرار التأكيد والتراجع */}
                    <div className='flex items-center justify-end gap-2 pt-2 border-t border-slate-800/80'>
                      <button
                        type='button'
                        disabled={submittingPostAcceptCancel}
                        onClick={() => {
                          setShowPostAcceptCancelModal(false);
                          setPostAcceptCancelNote('');
                        }}
                        className='px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer transition'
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
                        className='px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-extrabold text-xs cursor-pointer transition'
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
          {/* =================== */}

          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}

          {/* {completeFeedback && (
            <div
              className={`mt-3 p-3 rounded-xl border text-xs font-bold ${
                completeFeedback.type === 'success'
                  ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                  : 'bg-rose-950/50 border-rose-500/40 text-rose-200'
              }`}
            >
              {completeFeedback.message}
            </div>
          )} */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
          {/* =================== */}
        </div>
      ) : openRides.length === 0 ? (
        <p className='text-xs text-slate-400 text-center py-6'>
          لا توجد طلبات مفتوحة في قريتك الآن؛ ستظهر فوراً عند نشر أي طلب جديد.
        </p>
      ) : (
        <div className='space-y-3.5'>
          {/* ========================= */}
          {/* ========================= */}
          {/* ========================= */}
          {/* ========================= */}
          {/* ========================= */}
          {preAcceptCancelledNotice && (
            <div className='mb-3 p-4 rounded-xl bg-amber-950/55 border border-amber-500/45 text-amber-100 space-y-3'>
              <div className='flex items-start gap-2.5'>
                <AlertTriangle className='w-4 h-4 text-amber-400 shrink-0 mt-0.5' />
                <div className='text-xs space-y-1.5 flex-1'>
                  <p className='font-extrabold text-amber-200'>
                    {preAcceptCancelledNotice.type === 'rejected'
                      ? 'قام العميل برفض العرض على الطلب قبل القبول'
                      : `قام العميل بإلغاء الطلب قبل القبول${
                          preAcceptCancelledNotice.trackingCode
                            ? ` #${preAcceptCancelledNotice.trackingCode}`
                            : ''
                        }`}
                  </p>

                  {preAcceptCancelledNotice.customerName && (
                    <p className='text-slate-200'>
                      العميل:{' '}
                      <strong>{preAcceptCancelledNotice.customerName}</strong>
                    </p>
                  )}

                  <p className='text-emerald-200 font-semibold leading-relaxed'>
                    اطمئن يا كابتن: تم إزالة الطلب فوراً من القائمة ولا يترتب
                    عليه أي مخالفة أو تأثير سلبي على حسابك.
                  </p>

                  {preAcceptCancelledNotice.reason ? (
                    <p className='text-amber-100/90'>
                      السبب المسجل:{' '}
                      <strong>{preAcceptCancelledNotice.reason}</strong>
                    </p>
                  ) : null}
                </div>
              </div>

              <div className='flex items-center justify-end pt-1'>
                <button
                  type='button'
                  onClick={() => setPreAcceptCancelledNotice(null)}
                  className='px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-amber-100 text-[11px] font-bold transition cursor-pointer'
                >
                  حسناً / إغلاق التنبيه
                </button>
              </div>
            </div>
          )}
          {/* ========================= */}

          {/* ========================= */}
          {/* ========================= */}
          {/* ========================= */}
          {/* ========================= */}
          {/* ========================= */}
          {/* ========================= */}
          {/* ========================= */}
          {/* ========================= */}
          {/* ========================= */}
          {/* ========================= */}
          {openRides.map((r) => {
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

            return (
              <div
                key={r.id}
                className='p-4 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3.5'
              >
                <div className='flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800/80'>
                  <div className='flex flex-wrap items-center gap-1.5'>
                    <span
                      dir='ltr'
                      className='px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-400/25 text-xs font-extrabold text-sky-300'
                    >
                      {r.tracking_code}
                    </span>

                    <span className='px-2 py-0.5 rounded-md bg-slate-800 text-slate-200 text-[11px] font-bold inline-flex items-center gap-1'>
                      {r.ride_type === 'home_orders' ? (
                        <>
                          <Package className='w-3 h-3 text-emerald-300' /> طلبات
                          البيت
                        </>
                      ) : r.ride_type === 'parcel' ? (
                        <>
                          <Package className='w-3 h-3 text-amber-300' /> أمانة
                        </>
                      ) : (
                        <>
                          <Users className='w-3 h-3 text-emerald-300' /> ركاب
                        </>
                      )}
                    </span>

                    {r.villages?.name ? (
                      <span className='px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 text-[11px]'>
                        {r.villages.name}
                      </span>
                    ) : null}

                    {r.scheduled_for ? (
                      <span className='px-2 py-0.5 rounded-md bg-blue-500/15 border border-blue-400/30 text-blue-200 text-[11px] font-bold'>
                        حجز مسبق:{' '}
                        {new Date(r.scheduled_for).toLocaleTimeString('ar-EG', {
                          hour: 'numeric',
                          minute: '2-digit',
                          hour12: true,
                        })}
                      </span>
                    ) : null}
                  </div>

                  <span className='text-sm font-extrabold text-emerald-300 flex items-center gap-1'>
                    <Banknote className='w-4 h-4' />
                    {r.offered_price_egp} جنيه
                  </span>
                </div>
                {/* ============================ */}
                {/* ============================ */}
                {/* ============================ */}
                {/* ============================ */}
                {/* ============================ */}
                {/* ============================ */}
                {/* بروفايل العميل وسجل التزامه + تفاصيل الطلب في نفس الصف */}
                <div className='p-3 rounded-xl bg-slate-950/70 border border-slate-800/80 text-xs'>
                  <div className='grid grid-cols-1 lg:grid-cols-12 gap-3 items-start'>
                    {/* العمود الأول: بيانات العميل وسجل الالتزام */}
                    <div
                      className={
                        (activeRide &&
                          (activeRide.ride_type === 'home_orders' ||
                            activeRide.ride_type === 'parcel') &&
                          activeRide.home_order_details) ||
                        (r &&
                          (r.ride_type === 'home_orders' ||
                            r.ride_type === 'parcel') &&
                          r.home_order_details)
                          ? 'lg:col-span-7 space-y-2'
                          : 'lg:col-span-12 space-y-2'
                      }
                    >
                      <div className='flex flex-wrap items-center justify-between gap-2'>
                        <span className='text-white font-extrabold flex items-center gap-1.5'>
                          <User className='w-3.5 h-3.5 text-sky-400 shrink-0' />
                          <span>العميل: {customerName}</span>
                        </span>

                        {otherPersonName ? (
                          <span className='text-purple-300 text-[11px] flex items-center gap-1 font-semibold'>
                            <UserPlus className='w-3.5 h-3.5 shrink-0' />
                            <span>نيابة عن: {otherPersonName}</span>
                          </span>
                        ) : null}
                      </div>

                      <div className='flex flex-wrap items-center gap-2 text-[11px] tabular-nums'>
                        <span className='px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-400/20 text-emerald-200 font-bold'>
                          رحلات مكتملة: {completedCount}
                        </span>

                        <span
                          className={`px-2.5 py-1 rounded-lg border font-bold ${
                            cancelledCount >= 3
                              ? 'bg-rose-500/15 border-rose-400/30 text-rose-200'
                              : 'bg-slate-900 border-slate-700 text-slate-300'
                          }`}
                        >
                          إلغاءات العميل: {cancelledCount}
                        </span>

                        <span
                          className={`px-2.5 py-1 rounded-lg border font-bold inline-flex items-center gap-1 ${
                            strikesCount > 0
                              ? 'bg-amber-500/15 border-amber-400/30 text-amber-200'
                              : 'bg-slate-900 border-slate-700 text-slate-300'
                          }`}
                        >
                          {strikesCount > 0 ? (
                            <AlertTriangle className='w-3 h-3 shrink-0' />
                          ) : null}
                          إنذارات: {strikesCount}
                        </span>
                      </div>
                    </div>

                    {/* العمود الثاني: تفاصيل طلبات البيت أو الأمانة/الطرد (من activeRide أو r) */}
                    {activeRide &&
                    (activeRide.ride_type === 'home_orders' ||
                      activeRide.ride_type === 'parcel') &&
                    activeRide.home_order_details ? (
                      <div className='lg:col-span-5 p-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 space-y-1'>
                        <p className='font-bold text-slate-200'>
                          {activeRide.ride_type === 'home_orders'
                            ? 'تفاصيل طلبات البيت:'
                            : 'تفاصيل الأمانة أو الطرد:'}
                        </p>
                        <p className='whitespace-pre-line text-slate-300 leading-relaxed'>
                          {activeRide.home_order_details}
                        </p>
                      </div>
                    ) : r &&
                      (r.ride_type === 'home_orders' ||
                        r.ride_type === 'parcel') &&
                      r.home_order_details ? (
                      <div className='lg:col-span-5 p-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 space-y-1'>
                        <p className='font-bold text-slate-200'>
                          {r.ride_type === 'home_orders'
                            ? 'تفاصيل طلبات البيت:'
                            : 'تفاصيل الأمانة أو الطرد:'}
                        </p>
                        <p className='whitespace-pre-line text-slate-300 leading-relaxed'>
                          {r.home_order_details}
                        </p>
                      </div>
                    ) : null}
                  </div>
                </div>
                {/* ============================ */}
                {/* ============================ */}
                {/* ============================ */}
                {/* ============================ */}
                {/* ============================ */}

                {/* المسار وعلامة اللقاء */}
                <div className='grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs'>
                  <div className='p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/70 space-y-1.5'>
                    <span className='text-slate-400 flex items-center gap-1'>
                      <MapPin className='w-3.5 h-3.5 text-emerald-400 shrink-0' />
                      نقطة البداية{' '}
                    </span>
                    <p className='font-bold text-slate-100 leading-relaxed'>
                      {cleanOpenPickupTitle}
                    </p>
                    {openMapHref ? (
                      <a
                        href={openMapHref}
                        target='_blank'
                        rel='noopener noreferrer'
                        className='inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300 hover:text-emerald-200 underline underline-offset-4 transition'
                      >
                        <span>افتح الخريطة عشان تشوف الموقع</span>
                      </a>
                    ) : null}
                    {r.pickup_landmark ? (
                      <p className='text-amber-300 text-[11px]'>
                        علامة اللقاء: {r.pickup_landmark}
                      </p>
                    ) : null}
                  </div>

                  <div className='p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/70 space-y-1.5'>
                    <span className='text-slate-400 flex items-center gap-1'>
                      <Navigation className='w-3.5 h-3.5 text-sky-400 shrink-0' />
                      نقطة النهاية
                    </span>
                    <p className='font-bold text-slate-100 leading-relaxed'>
                      {r.dropoff_address}
                    </p>
                  </div>
                </div>
                {/* ============================ */}
                {/* ============================ */}
                {/* ============================ */}
                {/* ============================ */}
                {/* الانتظار والفكة والمواعيد */}
                <div className='flex flex-wrap items-center gap-2 text-[11px]'>
                  <span className='px-2.5 py-1 rounded-lg bg-slate-950/80 border border-slate-800 text-slate-200 inline-flex items-center gap-1 font-semibold'>
                    <Clock className='w-3 h-3 text-amber-300' />
                    {formatWaitLabel(r)}
                  </span>

                  {r.scheduled_for ? (
                    <span className='px-2.5 py-1 rounded-lg bg-sky-950/55 border border-sky-400/35 text-sky-200 font-bold'>
                      📅 حجز مسبق —{' '}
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
                    <span className='px-2.5 py-1 rounded-lg bg-emerald-950/45 border border-emerald-400/30 text-emerald-200 font-semibold'>
                      ⚡ تحرك فوري
                    </span>
                  )}

                  {r.change_note ? (
                    <span className='px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-400/25 text-amber-200 font-semibold'>
                      {r.change_note}
                    </span>
                  ) : null}
                </div>
                {/* ============================ */}
                {/* ============================ */}
                {/* ============================ */}
                {/* ============================ */}
                {/* ============================ */}
                {/* ============================ */}
                {/* ============================ */}
                {/* ============================ */}
                {/* ============================ */}
                {/* صندوق حالة التفاوض والفصال المباشر مع العميل */}
                {isOfferActive ? (
                  <div className='p-3 rounded-xl bg-purple-950/25 border border-purple-400/30 space-y-2.5 text-xs'>
                    <div className='flex flex-wrap items-center justify-between gap-2'>
                      <span className='text-purple-200 font-bold flex items-center gap-1.5'>
                        <MessageSquare className='w-3.5 h-3.5 text-purple-300' />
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
                        className='text-[11px] text-rose-300 hover:underline inline-flex items-center gap-1 cursor-pointer'
                      >
                        <X className='w-3 h-3' /> سحب العرض
                      </button>
                    </div>

                    {existingOffer.counter_price_egp ? (
                      <div className='p-2.5 rounded-lg bg-slate-950/80 border border-amber-400/30 flex flex-wrap items-center justify-between gap-2'>
                        <span className='text-amber-200 font-bold'>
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
                            className='px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold inline-flex items-center gap-1 cursor-pointer transition'
                          >
                            <Check className='w-3.5 h-3.5' />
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
                            className='px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-200 font-bold inline-flex items-center gap-1 cursor-pointer transition'
                          >
                            <X className='w-3.5 h-3.5' />
                            <span>رفض الفصال</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className='text-[11px] text-slate-400'>
                        في انتظار رد العميل على عرضك أو إرساله سعراً مضاداً...
                      </p>
                    )}
                  </div>
                ) : existingOffer?.status === 'rejected' ? (
                  <p className='text-[11px] text-rose-300 bg-rose-950/25 border border-rose-400/25 px-3 py-1.5 rounded-lg'>
                    رفض العميل عرضك السابق ({existingOffer.proposed_price_egp}{' '}
                    ج) — يمكنك قبول السعر الأساسي أو إرسال عرض جديد.
                  </p>
                ) : null}

                {/* أزرار القبول أو إرسال/تعديل عرض السعر */}
                <div className='flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-800'>
                  <button
                    type='button'
                    disabled={busyRideId === r.id}
                    onClick={() =>
                      void handleAcceptRide(r.id, r.offered_price_egp)
                    }
                    className='px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold cursor-pointer transition'
                  >
                    {busyRideId === r.id
                      ? 'جاري القبول...'
                      : `قبول بالسعر الأساسي (${r.offered_price_egp} ج)`}
                  </button>

                  <div className='flex items-center gap-1.5'>
                    <input
                      type='number'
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
                      className='w-20 px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold text-center outline-none'
                    />
                    <button
                      type='button'
                      disabled={busyRideId === r.id}
                      onClick={() => void handleSendOffer(r)}
                      className='px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-60 text-white text-xs font-bold cursor-pointer transition'
                    >
                      {isOfferActive ? 'تعديل العرض' : 'عرض سعر'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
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
    </div>
  );
}
