'use client';
import { NiceSelect, type NiceSelectOption } from '@/components/NiceSelect';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  PhoneCall,
  MessageCircle,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Flag,
  ArrowRight,
  Trash2,
  ChevronDown,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  RideWaitingStage,
  type RideOfferItem,
  type WaitingRideData,
} from '@/components/order/RideWaitingStage';
import {
  DriverResponseStage,
  type CustomerTrustSummary,
  type DriverRideViewData,
} from '@/components/order/DriverResponseStage';
import {
  RideActiveStage,
  type ActiveCustomerProfile,
  type ActiveDriverProfile,
  type ActiveRideDetails,
} from '@/components/order/RideActiveStage';
import UnifiedAdBanner from '@/components/ads/UnifiedAdBanner';
// ===========
// ===========
// ===========
// ===========
// ===========
// ===========
const cancelBeforeReasonOptions: NiceSelectOption<string>[] = [
  { value: 'تغيير الموعد أو الخطة', label: 'تغيير الموعد أو الخطة' },
  { value: 'تأخر قبول السائقين', label: 'تأخر قبول السائقين' },
  {
    value: 'إدخال نقطة البداية أو الوصول بالخطأ',
    label: 'إدخال نقطة البداية أو الوصول بالخطأ',
  },
  {
    value: 'تم قضاء المشوار بطريقة أخرى',
    label: 'تم قضاء المشوار بطريقة أخرى',
  },
  { value: 'other', label: 'سبب آخر (أكتبه بنفسي)' },
];
// ===========
// ===========
// ===========
// ===========
// ===========
// ===========
interface FullRideRecord {
  id: string;
  tracking_code: string;
  customer_id: string;
  driver_id: string | null;
  village_id: string | null;
  ride_type: 'passenger' | 'parcel' | 'home_orders';
  pickup_address: string;
  pickup_landmark?: string | null;
  home_order_details?: string | null;
  dropoff_address: string;
  offered_price_egp: number;
  final_price_egp: number | null;
  round_trip_wait10?: boolean;
  wait_minutes?: number | null;
  change_note?: string | null;
  for_other_name?: string | null;
  for_other_phone?: string | null;
  delivery_pin?: string | null;
  status: string;
  cancelled_by_role?: string | null;
  cancel_reason?: string | null;
  created_at: string;
}

interface DriverRecord {
  id: string;
  user_id: string;
  vehicle_type: string;
  rating_avg: number;
  completed_rides?: number | null;
  completed_trips?: number | null;
  village_id?: string | null;
  profiles?: {
    full_name: string | null;
    phone: string | null;
    is_banned?: boolean | null;
  } | null;
}

interface CustomerRecord {
  id: string;
  full_name: string | null;
  phone: string | null;
  is_banned?: boolean | null;
}

function formatEgyptPhone(raw?: string | null): string {
  if (!raw) return '';
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('01') && digits.length === 11) {
    digits = '2' + digits;
  } else if (digits.startsWith('1') && digits.length === 10) {
    digits = '20' + digits;
  }
  return digits;
}

export default function OrderDetailsPage() {
  const params = useParams<{ id: string }>();
  const rideId = params?.id || '';
  const [villageFareLimits, setVillageFareLimits] = useState<{
    minFare: number;
    maxFare: number;
  }>({ minFare: 5, maxFare: 1000 });
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [myDriverRow, setMyDriverRow] = useState<DriverRecord | null>(null);

  const [ride, setRide] = useState<FullRideRecord | null>(null);
  const [villageName, setVillageName] = useState<string>('غير محدد');
  const [customerProfile, setCustomerProfile] = useState<CustomerRecord | null>(
    null,
  );
  const [driverProfile, setDriverProfile] =
    useState<ActiveDriverProfile | null>(null);
  const [trustSummary, setTrustSummary] = useState<CustomerTrustSummary | null>(
    null,
  );
  const [offers, setOffers] = useState<RideOfferItem[]>([]);

  const [dismissedForDriver, setDismissedForDriver] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // مودال الإلغاء أو الاعتذار بعد القبول
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReasonInput, setCancelReasonInput] = useState('');

  // مودال الإبلاغ عن مشكلة
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportText, setReportText] = useState('');

  // تقييم بعد الإتمام
  const [ratingStars, setRatingStars] = useState<number>(5);
  const [ratingComment, setRatingComment] = useState('');
  const [ratingSubmitted, setRatingSubmitted] = useState(false);
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  const [reopeningAfterDriverCancel, setReopeningAfterDriverCancel] =
    useState(false);
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================

  const loadOrderData = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!rideId) return;
      const silent = Boolean(options?.silent);
      if (!silent) {
        setLoading(true);
        setErrorMsg(null);
      }

      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        const currentUid = user?.id || null;
        setCurrentUserId(currentUid);

        if (user) {
          const { data: drv } = await supabase
            .from('drivers')
            .select(
              'id, user_id, vehicle_type, rating_avg, completed_rides, village_id',
            )
            .eq('user_id', user.id)
            .maybeSingle();

          if (drv) {
            const { data: drvProf } = await supabase
              .from('profiles')
              .select('full_name, phone, is_banned')
              .eq('id', drv.user_id)
              .maybeSingle();
            setMyDriverRow({
              ...(drv as DriverRecord),
              profiles: (drvProf as DriverRecord['profiles']) || null,
            });
          } else {
            setMyDriverRow(null);
          }
        }

        const { data: rideRow, error: rideErr } = await supabase
          .from('rides')
          .select('*')
          .eq('id', rideId)
          .maybeSingle();

        if (rideErr || !rideRow) {
          setErrorMsg('تعذر العثور على هذا الطلب.');
          setRide(null);
          setLoading(false);
          return;
        }

        const typedRide = rideRow as FullRideRecord;
        setRide(typedRide);

        let resolvedVillageName = '';
        if (typedRide.village_id) {
          const { data: vRow } = await supabase
            .from('villages')
            .select('name, min_fare_egp, max_fare_egp')
            .eq('id', typedRide.village_id)
            .maybeSingle();

          resolvedVillageName = vRow?.name || '';
          if (vRow?.name) setVillageName(vRow.name);
          setVillageFareLimits({
            minFare: Number(vRow?.min_fare_egp ?? 5),
            maxFare: Number(vRow?.max_fare_egp ?? 1000),
          });
        }

        if (typedRide.customer_id) {
          const { data: custRow } = await supabase
            .from('profiles')
            .select('id, full_name, phone, is_banned')
            .eq('id', typedRide.customer_id)
            .maybeSingle();
          setCustomerProfile((custRow as CustomerRecord | null) || null);

          const { data: trustData } = await supabase.rpc(
            'get_customer_trust_summary',
            { p_customer_id: typedRide.customer_id },
          );
          if (trustData && typeof trustData === 'object') {
            setTrustSummary(trustData as CustomerTrustSummary);
          }
        }

        // فحص هل العميل قيّم هذه الرحلة مسبقاً من قاعدة البيانات
        const targetCustomerId = currentUid || typedRide.customer_id || null;
        if (
          typedRide.id &&
          typedRide.status === 'completed' &&
          targetCustomerId
        ) {
          const { data: existingRating } = await supabase
            .from('ratings')
            .select('id, stars, comment')
            .eq('ride_id', typedRide.id)
            .eq('customer_id', targetCustomerId)
            .maybeSingle();

          if (existingRating) {
            setRatingSubmitted(true);
            setRatingStars(existingRating.stars || 5);
            setRatingComment(existingRating.comment || '');
          } else {
            setRatingSubmitted(false);
          }
        } else {
          setRatingSubmitted(false);
        }

        if (typedRide.driver_id) {
          const { data: assignedDrv } = await supabase
            .from('drivers')
            .select(
              'id, user_id, vehicle_type, rating_avg, completed_rides, completed_trips, village_id',
            )
            .eq('id', typedRide.driver_id)
            .maybeSingle();

          if (assignedDrv) {
            const { data: assignedProf } = await supabase
              .from('profiles')
              .select('full_name, phone')
              .eq('id', assignedDrv.user_id)
              .maybeSingle();

            setDriverProfile({
              id: assignedDrv.id,
              user_id: assignedDrv.user_id,
              full_name: assignedProf?.full_name || 'سائق المنصة',
              phone: assignedProf?.phone || null,
              vehicle_type: assignedDrv.vehicle_type,
              rating_avg: Number(assignedDrv.rating_avg || 5),
              completed_rides: assignedDrv.completed_rides ?? 0,
              village_name: resolvedVillageName,
            });
          }
        } else {
          setDriverProfile(null);
        }

        const { data: offerRows } = await supabase
          .from('ride_offers')
          .select('*')
          .eq('ride_id', typedRide.id)
          .order('created_at', { ascending: false });

        const rawOffers = (offerRows as RideOfferItem[]) || [];
        const driverIds = Array.from(
          new Set(rawOffers.map((o) => o.driver_id).filter(Boolean)),
        );

        const driversMap: Record<
          string,
          {
            id: string;
            vehicle_type: string;
            rating_avg: number;
            completed_rides?: number | null;
            profiles?: {
              full_name: string | null;
              phone: string | null;
            } | null;
          }
        > = {};

        if (driverIds.length > 0) {
          const { data: drvsList } = await supabase
            .from('drivers')
            .select(
              'id, user_id, vehicle_type, rating_avg, completed_rides, completed_trips',
            )
            .in('id', driverIds);

          const userIds = Array.from(
            new Set(
              ((drvsList as { user_id: string }[]) || []).map((d) => d.user_id),
            ),
          );
          const profsMap: Record<
            string,
            { full_name: string | null; phone: string | null }
          > = {};

          if (userIds.length > 0) {
            const { data: profsList } = await supabase
              .from('profiles')
              .select('id, full_name, phone')
              .in('id', userIds);

            for (const p of (profsList as {
              id: string;
              full_name: string | null;
              phone: string | null;
            }[]) || []) {
              profsMap[p.id] = { full_name: p.full_name, phone: p.phone };
            }
          }

          for (const d of (drvsList as Array<{
            id: string;
            user_id: string;
            vehicle_type: string;
            rating_avg: number;
            completed_rides?: number | null;
            completed_trips?: number | null;
          }>) || []) {
            const tripsCount = Number(
              d.completed_rides ?? d.completed_trips ?? 0,
            );
            driversMap[d.id] = {
              id: d.id,
              vehicle_type: d.vehicle_type,
              rating_avg: Number(d.rating_avg || 5),
              completed_rides: tripsCount,
              profiles: profsMap[d.user_id] || null,
            };
          }
        }

        setOffers(
          rawOffers.map((o) => ({
            ...o,
            driver: driversMap[o.driver_id] || null,
          })),
        );
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [rideId],
  );

  useEffect(() => {
    let active = true;
    const syncOrder = async () => {
      if (!active) return;
      await loadOrderData();
    };
    void syncOrder();
    return () => {
      active = false;
    };
  }, [loadOrderData]);
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  const [cancelBeforeReasonChoice, setCancelBeforeReasonChoice] =
    useState<string>('تغيير الموعد أو الخطة');
  const [customCancelReason, setCustomCancelReason] = useState<string>('');
  const [showCancelBeforeConfirm, setShowCancelBeforeConfirm] =
    useState<boolean>(false);
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  useEffect(() => {
    if (!rideId) return;
    let cancelled = false;
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;

    void (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session?.access_token) {
        await supabase.realtime.setAuth(session.access_token);
      }

      if (cancelled) return;

      channel = supabase
        .channel(`order-live-${rideId}`)
        .on('broadcast', { event: 'offer_updated' }, (payload) => {
          console.log('[order-live] broadcast offer_updated:', payload);
          void loadOrderData({ silent: true });
        })
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'rides',
            filter: `id=eq.${rideId}`,
          },
          (payload) => {
            console.log(
              '[order-live] rides event:',
              payload.eventType,
              payload.new,
            );
            if (payload.new && typeof payload.new === 'object') {
              setRide((prev) =>
                prev
                  ? {
                      ...prev,
                      ...(payload.new as Partial<FullRideRecord>),
                    }
                  : prev,
              );
            }
            void loadOrderData({ silent: true });
          },
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'ride_offers',
            filter: `ride_id=eq.${rideId}`,
          },
          (payload) => {
            console.log(
              '[order-live] ride_offers event:',
              payload.eventType,
              payload.new,
            );
            void loadOrderData({ silent: true });
          },
        )
        .subscribe((status, err) => {
          console.log('[order-live] status:', rideId, status, err ?? '');
        });
    })();

    return () => {
      cancelled = true;
      if (channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [rideId, loadOrderData]);
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================
  // ===================

  const isCustomer = Boolean(
    currentUserId && ride && currentUserId === ride.customer_id,
  );
  const isAssignedDriver = Boolean(
    myDriverRow && ride && ride.driver_id === myDriverRow.id,
  );
  const viewerRole: 'customer' | 'driver' = isAssignedDriver
    ? 'driver'
    : 'customer';

  async function handleAcceptOffer(offer: RideOfferItem) {
    if (!ride) return;
    setBusyAction(true);
    setErrorMsg(null);
    setFeedbackMsg(null);

    const agreed = offer.counter_price_egp || offer.proposed_price_egp;
    const supabase = createClient();

    await supabase
      .from('ride_offers')
      .update({ status: 'accepted' })
      .eq('id', offer.id);

    const { error } = await supabase
      .from('rides')
      .update({
        driver_id: offer.driver_id,
        final_price_egp: agreed,
        status: 'accepted',
        updated_at: new Date().toISOString(),
      })
      .eq('id', ride.id)
      .eq('status', 'open');

    setBusyAction(false);
    if (error) {
      setErrorMsg(error.message || 'تعذر قبول العرض، ربما تم قبوله بالفعل.');
      return;
    }
    setFeedbackMsg(`تم قبول العرض وربط السائق بالرحلة بسعر ${agreed} جنيه.`);
    await loadOrderData();
  }

  async function handleRejectOffer(offer: RideOfferItem) {
    setBusyAction(true);
    setErrorMsg(null);
    setFeedbackMsg(null);

    const supabase = createClient();
    const { error } = await supabase
      .from('ride_offers')
      .update({ status: 'rejected', last_actor: 'customer' })
      .eq('id', offer.id);

    setBusyAction(false);
    if (error) {
      setErrorMsg(error.message || 'تعذر رفض العرض.');
      return;
    }
    setFeedbackMsg('تم رفض العرض وإشعار السائق.');
    await loadOrderData();
  }

  async function handleCounterOffer(
    offer: RideOfferItem,
    counterPrice: number,
  ) {
    const cleanPrice = Math.round(Number(counterPrice));
    if (!cleanPrice || cleanPrice <= 0 || Number.isNaN(cleanPrice)) {
      setErrorMsg('يرجى إدخال سعر فصال صحيح.');
      return;
    }

    const { minFare, maxFare } = villageFareLimits;

    if (cleanPrice < minFare || cleanPrice > maxFare) {
      setErrorMsg(
        `سعر الفصال يجب أن يكون ضمن حدود القرية (${minFare} ج إلى ${maxFare} ج).`,
      );
      return;
    }

    setBusyAction(true);
    setErrorMsg(null);
    setFeedbackMsg(null);

    const supabase = createClient();
    const { error } = await supabase
      .from('ride_offers')
      .update({
        counter_price_egp: cleanPrice,
        last_actor: 'customer',
        status: 'pending',
      })
      .eq('id', offer.id);

    setBusyAction(false);
    if (error) {
      setErrorMsg(error.message || 'تعذر إرسال الفصال.');
      return;
    }

    setFeedbackMsg(`تم إرسال سعرك للفصال (${cleanPrice} جنيه) للسائق.`);
    await loadOrderData();
  }

  async function handleBumpPrice(amount: number) {
    if (!ride) return;
    setBusyAction(true);
    setErrorMsg(null);
    const nextPrice = Number(ride.offered_price_egp) + amount;
    const supabase = createClient();
    const { error } = await supabase
      .from('rides')
      .update({ offered_price_egp: nextPrice })
      .eq('id', ride.id)
      .eq('status', 'open');

    setBusyAction(false);
    if (!error) {
      setFeedbackMsg(`تم رفع السعر المقترح إلى ${nextPrice} جنيه.`);
      await loadOrderData();
    }
  }

  async function handleCancelBeforeAccept() {
    if (!ride) return;

    const finalReason =
      cancelBeforeReasonChoice === 'other'
        ? customCancelReason.trim()
        : cancelBeforeReasonChoice.trim();

    if (!finalReason) {
      setErrorMsg('يرجى اختيار سبب الإلغاء أو كتابته أولاً.');
      return;
    }

    setBusyAction(true);
    setErrorMsg(null);

    const supabase = createClient();
    const { error } = await supabase
      .from('rides')
      .update({
        status: 'cancelled',
        cancelled_by_role: 'customer',
        cancel_reason: finalReason,
        updated_at: new Date().toISOString(),
      })
      .eq('id', ride.id)
      .eq('status', 'open');

    setBusyAction(false);
    if (error) {
      setErrorMsg(error.message || 'تعذر إلغاء الطلب.');
      return;
    }

    // محاولة تحديث العروض المعلقة لهذا الطلب إلى ملغاة بأمان دون تعطيل الإلغاء
    try {
      await supabase
        .from('ride_offers')
        .update({ status: 'cancelled' })
        .eq('ride_id', ride.id)
        .in('status', ['pending', 'countered']);
    } catch {
      // تجاهل أي خطأ هنا حتى لا يؤثر على نجاح إلغاء الطلب
    }

    // بث تنبيه فوري للسواقين على قناة الإلغاء قبل القبول
    try {
      const channelName = `dispatch-pre-cancel-${ride.village_id ?? 'all'}`;
      const broadcastChannel = supabase.channel(channelName);
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => resolve(), 400);
        broadcastChannel.subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            void broadcastChannel
              .send({
                type: 'broadcast',
                event: 'ride_cancelled_before_accept',
                payload: {
                  rideId: ride.id,
                  trackingCode: ride.tracking_code ?? null,
                  reason: finalReason,
                  customerName: ride.profiles?.full_name ?? null,
                  customerPhone: ride.profiles?.phone ?? null,
                },
              })
              .finally(() => {
                clearTimeout(timer);
                void supabase.removeChannel(broadcastChannel);
                resolve();
              });
          }
        });
      });
    } catch {
      // تجاهل أي خطأ في البث اللحظي
    }

    setShowCancelBeforeConfirm(false);
    setCustomCancelReason('');
    setFeedbackMsg('تم إلغاء الطلب قبل القبول بنجاح.');
    await loadOrderData();
  }

  // إجراءات السائق قبل القبول
  async function handleDriverDirectAccept() {
    if (!ride || !myDriverRow) return;
    if (myDriverRow.profiles?.is_banned) {
      setErrorMsg('حسابك موقوف من قبول الرحلات.');
      return;
    }
    setBusyAction(true);
    setErrorMsg(null);

    const supabase = createClient();
    const { error } = await supabase.rpc('accept_ride', {
      p_ride_id: ride.id,
      p_driver_id: myDriverRow.id,
    });

    if (error) {
      await supabase
        .from('rides')
        .update({
          driver_id: myDriverRow.id,
          final_price_egp: ride.offered_price_egp,
          status: 'accepted',
          updated_at: new Date().toISOString(),
        })
        .eq('id', ride.id)
        .eq('status', 'open');
    }

    setBusyAction(false);
    setFeedbackMsg('تم قبول الطلب وربطه بحسابك بنجاح.');
    await loadOrderData();
  }

  async function handleDriverSendOffer(proposedPrice: number) {
    if (!ride || !myDriverRow) return;
    setBusyAction(true);
    setErrorMsg(null);

    const supabase = createClient();
    const existing = offers.find((o) => o.driver_id === myDriverRow.id);

    if (existing) {
      await supabase
        .from('ride_offers')
        .update({
          proposed_price_egp: proposedPrice,
          last_actor: 'driver',
          status: 'pending',
        })
        .eq('id', existing.id);
    } else {
      await supabase.from('ride_offers').insert({
        ride_id: ride.id,
        driver_id: myDriverRow.id,
        proposed_price_egp: proposedPrice,
        last_actor: 'driver',
        status: 'pending',
      });
    }

    setBusyAction(false);
    setFeedbackMsg(`تم إرسال عرضك (${proposedPrice} جنيه) للعميل.`);
    await loadOrderData();
  }

  async function handleDriverAcceptCustomerCounter(offer: RideOfferItem) {
    if (!ride || !myDriverRow || !offer.counter_price_egp) return;
    setBusyAction(true);
    const supabase = createClient();

    await supabase
      .from('ride_offers')
      .update({ status: 'accepted' })
      .eq('id', offer.id);

    await supabase
      .from('rides')
      .update({
        driver_id: myDriverRow.id,
        final_price_egp: offer.counter_price_egp,
        status: 'accepted',
        updated_at: new Date().toISOString(),
      })
      .eq('id', ride.id)
      .eq('status', 'open');

    setBusyAction(false);
    setFeedbackMsg(
      `تم قبول سعر الفصال (${offer.counter_price_egp} جنيه) وبدء الرحلة.`,
    );
    await loadOrderData();
  }

  // إجراءات الرحلة النشطة
  async function handleMarkArrived() {
    if (!ride) return;
    setBusyAction(true);
    const supabase = createClient();
    await supabase
      .from('rides')
      .update({ status: 'arrived', updated_at: new Date().toISOString() })
      .eq('id', ride.id);
    setBusyAction(false);
    setFeedbackMsg('تم إشعار العميل بوصولك إلى نقطة اللقاء.');
    await loadOrderData();
  }

  async function handleCompleteRide(pinInput?: string) {
    if (!ride) return;
    setBusyAction(true);
    setErrorMsg(null);
    const supabase = createClient();

    const { error } = await supabase
      .from('rides')
      .update({
        status: 'completed',
        final_price_egp: ride.final_price_egp || ride.offered_price_egp,
        updated_at: new Date().toISOString(),
      })
      .eq('id', ride.id);

    setBusyAction(false);
    if (!error) {
      setFeedbackMsg(
        pinInput
          ? `تم تأكيد التسليم بالكود (${pinInput}) وإتمام الأمانة بنجاح.`
          : 'تم إتمام الرحلة بنجاح.',
      );
      await loadOrderData();
    }
  }

  // تأكيد الإلغاء أو الاعتذار بعد القبول (مع تسجيل السبب وتأثير السمعة)
  async function handleConfirmCancelOrApologize() {
    if (!ride) return;
    const reason =
      cancelReasonInput.trim() ||
      (viewerRole === 'driver'
        ? 'اعتذار السائق بعد القبول'
        : 'إلغاء من العميل بعد القبول');

    setBusyAction(true);
    setErrorMsg(null);
    const supabase = createClient();

    if (viewerRole === 'driver') {
      // اعتذار السائق بعد القبول: يرجع الطلب مفتوحاً لباقي السائقين مع تسجيل السبب
      await supabase
        .from('rides')
        .update({
          status: 'open',
          driver_id: null,
          cancelled_by_role: 'driver',
          cancel_reason: reason,
          driver_note: `اعتذار السائق: ${reason}`,
          updated_at: new Date().toISOString(),
        })
        .eq('id', ride.id);

      await supabase.from('audit_logs').insert({
        action_type: 'DRIVER_APOLOGIZED_AFTER_ACCEPT',
        payload: {
          ride_id: ride.id,
          tracking_code: ride.tracking_code,
          driver_id: myDriverRow?.id,
          reason,
        },
      });

      setBusyAction(false);
      setCancelModalOpen(false);
      setCancelReasonInput('');
      setFeedbackMsg('تم تسجيل اعتذارك وإعادة فتح الطلب لسائقين آخرين.');
      await loadOrderData();
      return;
    }

    // إلغاء العميل بعد القبول: يغلق الرحلة كملغاة ويظهر إشعار واضح للسائق
    await supabase
      .from('rides')
      .update({
        status: 'cancelled',
        cancelled_by_role: 'customer',
        cancel_reason: reason,
        updated_at: new Date().toISOString(),
      })
      .eq('id', ride.id);

    await supabase.from('audit_logs').insert({
      action_type: 'CUSTOMER_CANCELLED_AFTER_ACCEPT',
      payload: {
        ride_id: ride.id,
        tracking_code: ride.tracking_code,
        customer_id: ride.customer_id,
        driver_id: ride.driver_id,
        reason,
      },
    });

    setBusyAction(false);
    setCancelModalOpen(false);
    setCancelReasonInput('');
    setFeedbackMsg('تم إلغاء الطلب وتسجيله في سجل الحساب.');
    await loadOrderData();
  }

  // إرسال بلاغ مشكلة أثناء الرحلة
  async function handleSubmitReport() {
    if (!ride || !reportText.trim()) return;
    setBusyAction(true);
    const supabase = createClient();

    await supabase.from('disputes').insert({
      ride_id: ride.id,
      reporter_id: currentUserId,
      category: 'complaint',
      details_text: `[${ride.tracking_code}] ${reportText.trim()}`,
      status: 'open',
    });

    setBusyAction(false);
    setReportModalOpen(false);
    setReportText('');
    setFeedbackMsg('تم إرسال بلاغك للإدارة لمتابعته فوراً.');
  }

  // طوارئ SOS مفصلة للإدارة وواتساب الطوارئ
  async function handleTriggerSos(coords: {
    lat: number | null;
    lng: number | null;
  }) {
    if (!ride) return;
    const supabase = createClient();

    const details = [
      `[طوارئ SOS - ${ride.tracking_code}]`,
      `القرية: ${villageName}`,
      `من: ${ride.pickup_address} إلى ${ride.dropoff_address}`,
      `العميل: ${customerProfile?.full_name || '—'} (${customerProfile?.phone || '—'})`,
      `السائق: ${driverProfile?.full_name || '—'} (${driverProfile?.phone || '—'}) - ${
        driverProfile?.vehicle_type || ''
      }`,
      coords.lat !== null && coords.lng !== null
        ? `الموقع: https://www.google.com/maps?q=${coords.lat},${coords.lng}`
        : 'الموقع: غير متاح',
    ].join(' | ');

    await supabase.from('disputes').insert({
      ride_id: ride.id,
      reporter_id: currentUserId,
      category: 'sos',
      details_text: details,
      last_lat: coords.lat,
      last_lng: coords.lng,
      status: 'open',
    });

    setFeedbackMsg(
      'تم تسجيل تنبيه الطوارئ SOS في لوحة الإدارة وإرفاق بيانات الرحلة والموقع.',
    );
  }
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  async function handleSubmitRating() {
    if (!ride || busyAction || ratingSubmitted) return;

    const activeCustomerId = currentUserId || ride.customer_id;
    if (!activeCustomerId) {
      setFeedbackMsg('تعذر التحقق من هوية العميل لحفظ التقييم.');
      return;
    }

    setBusyAction(true);
    setFeedbackMsg(null);

    try {
      const supabase = createClient();

      const { data: alreadyRated } = await supabase
        .from('ratings')
        .select('id')
        .eq('ride_id', ride.id)
        .eq('customer_id', activeCustomerId)
        .maybeSingle();

      if (alreadyRated) {
        setRatingSubmitted(true);
        setFeedbackMsg('تم تسجيل تقييمك لهذه الرحلة مسبقاً.');
        return;
      }

      const { error } = await supabase.from('ratings').insert({
        ride_id: ride.id,
        customer_id: activeCustomerId,
        driver_id: ride.driver_id,
        stars: ratingStars,
        comment: ratingComment.trim() || null,
      });

      if (error) {
        if (error.code === '23505') {
          setRatingSubmitted(true);
          setFeedbackMsg('تم تسجيل تقييمك لهذه الرحلة مسبقاً.');
          return;
        }
        setFeedbackMsg(
          error.message || 'تعذر حفظ التقييم حالياً، حاول مرة أخرى.',
        );
        return;
      }

      setRatingSubmitted(true);
      setFeedbackMsg('شكراً لتقييمك؛ تم حفظ ملاحظتك بنجاح.');
    } finally {
      setBusyAction(false);
    }
  }
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  const handleReopenRideAfterDriverCancel = async () => {
    if (!ride?.id || reopeningAfterDriverCancel) return;

    setReopeningAfterDriverCancel(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('rides')
        .update({
          status: 'open',
          driver_id: null,
          cancelled_by_role: null,
          cancel_reason: null,
          driver_note: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', ride.id);

      if (!error) {
        await loadOrderData();
      }
    } finally {
      setReopeningAfterDriverCancel(false);
    }
  };
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================

  if (loading) {
    return (
      <div className='max-w-3xl mx-auto rounded-3xl glass-panel p-8 text-center text-xs text-slate-300'>
        جاري تحميل تفاصيل الرحلة...
      </div>
    );
  }

  if (!ride) {
    return (
      <div className='max-w-3xl mx-auto rounded-3xl glass-panel p-8 text-center space-y-3 text-xs'>
        <p className='text-rose-300 font-bold'>
          {errorMsg || 'الطلب غير موجود.'}
        </p>
        <Link
          href='/track'
          className='inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white font-bold'
        >
          <span>العودة للبروفايل والرحلات</span>
          <ArrowRight className='w-3.5 h-3.5' />
        </Link>
      </div>
    );
  }

  const counterpartPhone =
    viewerRole === 'driver'
      ? customerProfile?.phone || ''
      : driverProfile?.phone || '';
  const counterpartName =
    viewerRole === 'driver'
      ? customerProfile?.full_name || 'العميل'
      : driverProfile?.full_name || 'السائق';
  const counterpartWa = formatEgyptPhone(counterpartPhone);

  return (
    <div className='max-w-3xl mx-auto space-y-5'>
      {/* شريط علوي للعودة للبروفايل */}
      <div className='flex items-center justify-between text-xs'>
        <Link
          href='/track'
          className='px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 font-bold inline-flex items-center gap-1.5'
        >
          <ArrowRight className='w-3.5 h-3.5' />
          <span>البروفايل والرحلات</span>
        </Link>

        <span dir='ltr' className='font-extrabold text-blue-300'>
          {ride.tracking_code} • {villageName}
        </span>
      </div>

      {feedbackMsg ? (
        <div className='rounded-2xl bg-emerald-950/45 border border-emerald-400/40 p-3.5 text-xs text-emerald-200 flex items-center gap-2 font-bold'>
          <CheckCircle2 className='w-4 h-4 text-emerald-400 shrink-0' />
          <span>{feedbackMsg}</span>
        </div>
      ) : null}

      {errorMsg ? (
        <div className='rounded-2xl bg-rose-950/45 border border-rose-500/40 p-3.5 text-xs text-rose-200 flex items-center gap-2 font-bold'>
          <XCircle className='w-4 h-4 text-rose-400 shrink-0' />
          <span>{errorMsg}</span>
        </div>
      ) : null}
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
      {/* تنبيه للسائق عند إلغاء العميل للطلب مع طمأنته بعدم وجود تأثير عليه */}
      {viewerRole === 'driver' &&
      ride.status === 'cancelled' &&
      ride.cancelled_by_role === 'customer' ? (
        // ====
        // ====
        // ====
        // ====
        <details className='group rounded-2xl glass-panel border border-rose-500/40 bg-rose-950/30 text-xs sm:text-sm overflow-hidden'>
          <summary className='flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 sm:px-4 sm:py-3 text-rose-200 font-extrabold select-none transition-colors hover:bg-rose-950/45'>
            <span className='flex min-w-0 items-center gap-2'>
              <AlertTriangle className='w-4 h-4 text-rose-400 shrink-0' />
              <span className='truncate'>
                قام العميل بإلغاء الطلب ({ride.tracking_code})
              </span>
            </span>
            <span className='inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-950/60 px-2 py-0.5 text-[10px] sm:text-xs font-bold text-rose-200'>
              <span>التفاصيل</span>
              <ChevronDown className='w-3.5 h-3.5 text-rose-300 transition-transform duration-200 group-open:rotate-180' />
            </span>
          </summary>

          <div className='space-y-3 border-t border-rose-500/25 px-3.5 py-3 sm:px-4 sm:py-3.5'>
            <div className='rounded-xl bg-emerald-950/45 border border-emerald-400/35 p-2.5 sm:p-3 text-[11px] sm:text-xs text-emerald-200 leading-relaxed font-semibold'>
              اطمئن يا كابتن: هذا الإلغاء تم بواسطة العميل ولا يؤثر عليك بأي شكل
              ولا يُسجَّل عليك أي مخالفة أو خصم؛ التأثير يخص العميل فقط ويمكنك
              التوجه فوراً لاستقبال طلبات جديدة.
            </div>

            <div className='space-y-1 text-xs'>
              <p className='text-slate-200'>
                السبب المسجل:{' '}
                <strong>{ride.cancel_reason || 'غير محدد'}</strong>
              </p>
              <p className='text-slate-300'>
                العميل:{' '}
                <strong>{customerProfile?.full_name || 'عميل المنصة'}</strong>{' '}
                {customerProfile?.phone ? (
                  <span dir='ltr' className='text-emerald-300 font-bold'>
                    - {customerProfile.phone}
                  </span>
                ) : null}
              </p>
            </div>

            <div className='flex flex-wrap items-center gap-2 pt-0.5'>
              {customerProfile?.phone ? (
                <>
                  <a
                    href={`tel:${customerProfile.phone}`}
                    className='px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold inline-flex items-center gap-1.5 text-xs'
                  >
                    <PhoneCall className='w-3.5 h-3.5' />
                    <span>اتصال بالعميل</span>
                  </a>
                  {formatEgyptPhone(customerProfile.phone) ? (
                    <a
                      href={`https://wa.me/${formatEgyptPhone(customerProfile.phone)}`}
                      target='_blank'
                      rel='noopener noreferrer'
                      className='px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold inline-flex items-center gap-1.5 text-xs'
                    >
                      <MessageCircle className='w-3.5 h-3.5' />
                      <span>واتساب العميل</span>
                    </a>
                  ) : null}
                </>
              ) : null}
              <Link
                href='/driver'
                className='px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs'
              >
                العودة للطلبات المتاحة
              </Link>
            </div>
          </div>
        </details>
      ) : // ====
      // ====
      // ====
      // ====
      null}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}

      {/* تنبيه للعميل إذا كان الطلب قد أُلغي أو اعتذر السائق عنه مؤخراً */}
      {isCustomer &&
      ride.cancelled_by_role === 'driver' &&
      ride.status === 'open' ? (
        <div className='rounded-2xl bg-amber-950/35 border border-amber-400/40 p-4 text-xs text-amber-200 flex items-center gap-2.5'>
          <AlertTriangle className='w-4 h-4 text-amber-400 shrink-0' />
          <span>
            اعتذر السائق السابق عن الرحلة ({ride.cancel_reason || 'ظرف طارئ'})؛
            تم إعادة فتح الطلب تلقائياً لباقي السائقين.
          </span>
        </div>
      ) : null}

      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* {isCustomer && ride.cancelled_by_role === 'driver' && (
        <div className='p-4 rounded-2xl bg-amber-950/55 border border-amber-400/40 space-y-3 text-xs sm:text-sm'>
          <p className='font-extrabold text-amber-200'>
            تنبيه هام: قام السائق بإلغاء / الاعتذار عن الطلب بعد القبول
          </p>
          <p className='text-slate-200 leading-relaxed'>
            السبب: <strong>{ride.cancel_reason || 'غير محدد'}</strong>
          </p>
          <button
            type='button'
            disabled={reopeningAfterDriverCancel}
            onClick={() => void handleReopenRideAfterDriverCancel()}
            className='px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-extrabold cursor-pointer transition'
          >
            {reopeningAfterDriverCancel
              ? 'جاري إعادة فتح الطلب...'
              : 'إعادة الطلب وانتظار سائقين'}
          </button>
        </div>
      )} */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* المرحلة الأولى: الطلب مفتوح (open) */}
      {ride.status === 'open' ? (
        isCustomer ? (
          <div className='space-y-4'>
            <RideWaitingStage
              ride={
                {
                  ...ride,
                  village_name: villageName,
                } satisfies WaitingRideData
              }
              offers={offers}
              busyAction={busyAction}
              onAcceptOffer={handleAcceptOffer}
              onRejectOffer={handleRejectOffer}
              onCounterOffer={handleCounterOffer}
              onBumpPrice={handleBumpPrice}
              onCancelBeforeAccept={handleCancelBeforeAccept}
            />
            {/* === */}
            {/* === */}
            {/* === */}
            {/* === */}
            {/* === */}
            {/* === */}
            {/* === */}
            <div className='space-y-3 rounded-2xl border border-rose-500/30 bg-rose-950/20 p-4'>
              {!showCancelBeforeConfirm ? (
                <button
                  type='button'
                  disabled={busyAction}
                  onClick={() => setShowCancelBeforeConfirm(true)}
                  className='px-4 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-200 font-extrabold text-xs cursor-pointer'
                >
                  إلغاء الطلب قبل القبول
                </button>
              ) : (
                <div className='space-y-3'>
                  <div className='rounded-xl bg-amber-950/45 border border-amber-400/40 p-3 text-xs text-amber-200 space-y-1'>
                    <p className='font-extrabold'>تنبيه قبل إلغاء الطلب:</p>
                    <p className='leading-relaxed'>
                      إلغاء الطلب الآن سيوقف استقبال العروض عليه فوراً؛ إذا كان
                      هناك تفاوض أو عرض قائم يُفضّل التواصل أو الرن لتوضيح موقفك
                      قبل الإلغاء.
                    </p>
                  </div>

                  <label className='block text-xs font-bold text-slate-200'>
                    اختر أو اكتب سبب الإلغاء:
                  </label>

                  <NiceSelect<string>
                    value={cancelBeforeReasonChoice}
                    onChange={(val) => setCancelBeforeReasonChoice(val)}
                    options={cancelBeforeReasonOptions}
                    title='سبب إلغاء الطلب'
                    placeholder='اختر سبب الإلغاء...'
                    searchable={false}
                    className='block w-full'
                    buttonClassName='w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white'
                    align='right'
                  />

                  {cancelBeforeReasonChoice === 'other' && (
                    <input
                      type='text'
                      value={customCancelReason}
                      onChange={(e) => setCustomCancelReason(e.target.value)}
                      placeholder='اكتب سبب الإلغاء بوضوح...'
                      className='w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white'
                    />
                  )}

                  <div className='flex flex-wrap items-center gap-2 pt-1'>
                    <button
                      type='button'
                      disabled={busyAction}
                      onClick={handleCancelBeforeAccept}
                      className='px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs cursor-pointer'
                    >
                      تأكيد إلغاء الطلب
                    </button>
                    <button
                      type='button'
                      disabled={busyAction}
                      onClick={() => setShowCancelBeforeConfirm(false)}
                      className='px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer'
                    >
                      تراجع
                    </button>
                  </div>
                </div>
              )}
            </div>
            {/* ============== */}
            {/* ============== */}
            {/* ============== */}
            {/* ============== */}
            {/* ============== */}
            {/* ============== */}
            {/* ============== */}
          </div>
        ) : myDriverRow && !dismissedForDriver ? (
          <DriverResponseStage
            ride={
              {
                ...ride,
                village_name: villageName,
                customer_name: customerProfile?.full_name || null,
                customer_phone: customerProfile?.phone || null,
              } satisfies DriverRideViewData
            }
            trustSummary={trustSummary}
            myOffer={offers.find((o) => o.driver_id === myDriverRow.id) || null}
            busyAction={busyAction}
            onDirectAccept={handleDriverDirectAccept}
            onSendOffer={handleDriverSendOffer}
            onAcceptCustomerCounter={handleDriverAcceptCustomerCounter}
            onDismiss={() => setDismissedForDriver(true)}
          />
        ) : (
          <div className='rounded-3xl glass-panel p-6 text-center text-xs text-slate-300 space-y-2'>
            <p className='font-bold text-white'>الطلب متاح في القرية</p>
            <p>
              يمكنك متابعة حالة الطلب من هنا أو العودة لصفحة البروفايل والرحلات.
            </p>
          </div>
        )
      ) : null}

      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ======================= */}
      {/* تنبيه للعميل عند إلغاء / اعتذار السائق بعد القبول */}
      {isCustomer &&
      ride.status === 'cancelled' &&
      ride.cancelled_by_role === 'driver' ? (
        <div className='rounded-3xl glass-panel p-6 border border-amber-400/45 bg-amber-950/30 space-y-4 text-xs sm:text-sm transition-all duration-300'>
          <div className='flex items-center justify-between gap-2 flex-wrap'>
            <div className='flex items-center gap-2 text-amber-200 font-extrabold text-base'>
              <AlertTriangle className='w-5 h-5 text-amber-400 shrink-0' />
              <span>تنبيه هام: اعتذر السائق وألغى الطلب بعد القبول</span>
            </div>
            <span
              dir='ltr'
              className='px-3 py-0.5 rounded-full bg-amber-500/20 text-amber-200 text-xs font-black uppercase'
            >
              {ride.tracking_code}
            </span>
          </div>

          <p className='text-slate-200 leading-relaxed'>
            السبب المسجل:{' '}
            <strong className='text-amber-100'>
              {ride.cancel_reason || 'غير محدد'}
            </strong>
          </p>

          <p className='text-slate-300 text-xs leading-relaxed'>
            يمكنك إعادة نشر الطلب فوراً بنفس التفاصيل والانتظار لاستقبال عروض من
            سائقين آخرين في القرية.
          </p>

          <div className='flex flex-wrap items-center gap-2.5 pt-1'>
            <button
              type='button'
              disabled={reopeningAfterDriverCancel}
              onClick={() => void handleReopenRideAfterDriverCancel()}
              className='px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-extrabold text-xs sm:text-sm cursor-pointer transition'
            >
              {reopeningAfterDriverCancel
                ? 'جاري إعادة نشر الطلب...'
                : 'إعادة الطلب وانتظار سائقين'}
            </button>
          </div>
        </div>
      ) : null}
      {/* ======================= */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* المرحلة الثانية: الرحلة مقبولة أو واصلة */}
      {['accepted', 'arrived', 'in_progress'].includes(ride.status) ? (
        <RideActiveStage
          ride={{
            ...ride,
            village_name: villageName,
          }}
          viewerRole={viewerRole}
          driverProfile={driverProfile}
          customerProfile={
            customerProfile
              ? {
                  id: customerProfile.id,
                  full_name: customerProfile.full_name,
                  phone: customerProfile.phone,
                }
              : null
          }
          busyAction={busyAction}
          onMarkArrived={handleMarkArrived}
          onCompleteRide={handleCompleteRide}
          onRequestCancelOrApologize={() => setCancelModalOpen(true)}
          onOpenReportModal={() => setReportModalOpen(true)}
          onTriggerSos={handleTriggerSos}
        />
      ) : null}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}

      {/* المرحلة الثالثة: الرحلة مكتملة أو ملغاة */}
      {['completed', 'cancelled'].includes(ride.status) ? (
        <div className='rounded-3xl glass-panel p-5 sm:p-6 border border-slate-400/20 bg-slate-950/75 space-y-4 text-xs sm:text-sm'>
          {/* بانر إعلانات ورعاة شاشة إتمام الرحلة */}
          <UnifiedAdBanner placement='trip_completed' maxItems={10} />
          <div className='flex flex-wrap mt-5 items-center justify-between gap-2 pb-3 border-b border-slate-800/90'>
            <div className='inline-flex items-center gap-2.5'>
              <h2 className='text-base sm:text-lg font-extrabold text-white'>
                {ride.status === 'completed'
                  ? 'تم إتمام الرحلة بنجاح'
                  : 'الرحلة ملغاة'}
              </h2>

              {ride.status === 'completed' && (
                <span
                  aria-hidden='true'
                  className='inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 animate-bounce'
                >
                  <svg
                    className='h-3.5 w-3.5'
                    viewBox='0 0 24 24'
                    fill='none'
                    stroke='currentColor'
                    strokeWidth='3'
                    strokeLinecap='round'
                    strokeLinejoin='round'
                  >
                    <polyline points='20 6 9 17 4 12' />
                  </svg>
                </span>
              )}
            </div>

            <span
              dir='ltr'
              className='px-3 py-1 rounded-full bg-slate-800/90 border border-slate-700 text-slate-200 text-xs font-extrabold uppercase'
            >
              {ride.status}
            </span>
          </div>

          {/* ملخص الرحلة مع فصل رابط الخريطة */}
          {(() => {
            const rawPickup = String(ride.pickup_address || '');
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
              <div className='p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800/90 text-xs text-slate-300 space-y-1.5'>
                <p className='leading-relaxed'>
                  من <strong className='text-white'>{cleanPickupTitle}</strong>{' '}
                  إلى{' '}
                  <strong className='text-white'>{ride.dropoff_address}</strong>{' '}
                  • السعر:{' '}
                  <strong className='text-emerald-300'>
                    {ride.final_price_egp || ride.offered_price_egp} جنيه
                  </strong>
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
              </div>
            );
          })()}

          {ride.cancel_reason ? (
            <p className='text-xs text-rose-200 bg-rose-950/35 border border-rose-500/35 rounded-xl p-3'>
              سبب الإلغاء: {ride.cancel_reason}
            </p>
          ) : null}

          {ride.status === 'completed' && !ratingSubmitted ? (
            <div className='pt-3 border-t border-slate-800 space-y-3.5'>
              <p className='font-extrabold text-white text-xs'>
                تقييم التجربة (متاح حتى إذا انقطع الإنترنت مؤقتاً أثناء الرحلة):
              </p>

              <div className='flex flex-wrap items-center gap-2'>
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type='button'
                    onClick={() => setRatingStars(star)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer transition ${
                      ratingStars === star
                        ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                        : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    {star} ★
                  </button>
                ))}
              </div>

              {/* بوكسات تعليقات سريعة تتحط في الإنبوت تلقائي */}
              {(() => {
                const quickTags = [
                  'سريع ومحترم',
                  'ملتزم بالموعد',
                  'سواقة هادية وأمان',
                  'ممتاز ومريح',
                ];

                const handleToggleTag = (tag: string) => {
                  const current = String(ratingComment || '').trim();
                  const parts = current
                    ? current
                        .split('•')
                        .map((p) => p.trim())
                        .filter(Boolean)
                    : [];

                  if (parts.includes(tag)) {
                    const next = parts.filter((p) => p !== tag).join(' • ');
                    setRatingComment(next);
                  } else {
                    const next = [...parts, tag].join(' • ');
                    setRatingComment(next);
                  }
                };

                return (
                  <div className='space-y-2'>
                    <span className='text-[11px] font-semibold text-slate-400 block'>
                      اختيارات سريعة للتعليق (اضغط لإضافتها في الملاحظات):
                    </span>
                    <div className='flex flex-wrap items-center gap-2'>
                      {quickTags.map((tag) => {
                        const isSelected = String(ratingComment || '')
                          .split('•')
                          .map((p) => p.trim())
                          .includes(tag);

                        return (
                          <button
                            key={tag}
                            type='button'
                            onClick={() => handleToggleTag(tag)}
                            className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition ${
                              isSelected
                                ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                                : 'bg-slate-900/90 hover:bg-slate-800 border-slate-700/80 text-slate-300'
                            }`}
                          >
                            {isSelected ? `✓ ${tag}` : tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              <input
                type='text'
                value={ratingComment}
                onChange={(e) => setRatingComment(e.target.value)}
                placeholder='ملاحظتك أو تعليقك (اختياري)...'
                className='w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-emerald-400 text-white text-xs outline-none transition'
              />

              <button
                type='button'
                disabled={busyAction}
                onClick={handleSubmitRating}
                className='px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-extrabold text-xs cursor-pointer transition'
              >
                حفظ التقييم
              </button>
            </div>
          ) : null}

          <div className='flex flex-wrap items-center gap-2.5 pt-2'>
            <Link
              href='/track'
              className='px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-xs inline-flex items-center gap-1.5 transition'
            >
              <Trash2 className='w-3.5 h-3.5' />
              <span>إدارة السجل أو إخفاء الأوردر من البروفايل</span>
            </Link>
          </div>
        </div>
      ) : null}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* مودال الإلغاء أو الاعتذار بعد القبول (مع تنبيه الرن أولاً وتحذير السمعة) */}
      {cancelModalOpen ? (
        <div className='fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4'>
          <div className='max-w-md w-full rounded-3xl glass-panel p-5 sm:p-6 border border-rose-500/40 bg-slate-950/95 space-y-4 text-xs sm:text-sm shadow-2xl'>
            <div className='flex items-center justify-between gap-2 pb-3 border-b border-slate-800'>
              <div className='flex items-center gap-2 text-rose-200 font-extrabold text-sm sm:text-base'>
                <AlertTriangle className='w-5 h-5 text-rose-400 shrink-0' />
                <span>
                  {viewerRole === 'driver'
                    ? 'تنبيه قبل الاعتذار بعد القبول'
                    : 'تنبيه قبل إلغاء الطلب بعد القبول'}
                </span>
              </div>
            </div>

            {viewerRole === 'customer' ? (
              <p className='text-rose-200 bg-rose-950/45 border border-rose-500/35 rounded-2xl p-3.5 text-xs leading-relaxed'>
                <strong>تحذير هام:</strong> إلغاء الطلب بعد قبول السائق يُسجَّل
                كمخالفة على حسابك أنت (العميل)، وتكرار المخالفات لـ 3 مرات يؤدي
                لإيقاف الحساب . يُفضّل أولاً{' '}
                <strong>الرن أو الاتصال بالسائق ({counterpartName})</strong>{' '}
                لتوضيح أي ظرف أو تعديل قبل الإلغاء.
              </p>
            ) : (
              <p className='text-amber-200 bg-amber-950/45 border border-amber-400/35 rounded-2xl p-3.5 text-xs leading-relaxed'>
                <strong>تنبيه قبل الاعتذار:</strong> الاعتذار بعد قبول الطلب
                يُحسب كمخالفة على حساب السائق ويُعيد فتح الطلب لباقي السائقين.
                يُفضّل أولاً{' '}
                <strong>الرن أو التواصل مع العميل ({counterpartName})</strong>{' '}
                قبل التنفيذ.
              </p>
            )}

            {/* بيانات التواصل المباشر مع الطرف الآخر قبل الإلغاء */}
            <div className='rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-2.5 text-xs'>
              <div className='space-y-0.5'>
                <span className='text-[11px] text-slate-400 block'>
                  {viewerRole === 'driver' ? 'العميل' : 'السائق'}
                </span>
                <p className='font-bold text-white'>
                  {counterpartName}{' '}
                  <span dir='ltr' className='text-emerald-300 font-extrabold'>
                    {counterpartPhone ? `(${counterpartPhone})` : '—'}
                  </span>
                </p>
              </div>

              {counterpartPhone ? (
                <div className='flex items-center gap-2'>
                  <a
                    href={`tel:${counterpartPhone}`}
                    className='px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold inline-flex items-center gap-1 transition'
                  >
                    <PhoneCall className='w-3.5 h-3.5' />
                    <span>رن الآن</span>
                  </a>
                  {counterpartWa ? (
                    <a
                      href={`https://wa.me/${counterpartWa}`}
                      target='_blank'
                      rel='noopener noreferrer'
                      className='px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold inline-flex items-center gap-1 transition'
                    >
                      <MessageCircle className='w-3.5 h-3.5' />
                      <span>واتساب</span>
                    </a>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* بوكسات أسباب سريعة + حقل السبب */}
            <div className='space-y-2 text-xs'>
              <label className='font-bold text-slate-200 block'>
                سبب الإلغاء أو الاعتذار (مطلوب):
              </label>

              {(() => {
                const quickReasons =
                  viewerRole === 'driver'
                    ? [
                        'عطل مفاجئ في المركبة',
                        'ظرف طارئ يمنعني من الوصول',
                        'العميل لا يرد على الهاتف',
                        'بُعد المسافة عن موقعي الحالي',
                      ]
                    : [
                        'تأخر السائق عن الموعد',
                        'ظرف طارئ وتأجيل المشوار',
                        'تغيير نقطة النهاية أو خطة الرحلة',
                        'تم تدبير وسيلة مواصلات أخرى',
                      ];

                return (
                  <div className='flex flex-wrap items-center gap-1.5'>
                    {quickReasons.map((reason) => {
                      const isActive = cancelReasonInput.trim() === reason;
                      return (
                        <button
                          key={reason}
                          type='button'
                          onClick={() => setCancelReasonInput(reason)}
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
                );
              })()}

              <input
                type='text'
                value={cancelReasonInput}
                onChange={(e) => setCancelReasonInput(e.target.value)}
                placeholder='أو اكتب السبب بالتفصيل هنا...'
                className='w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-rose-400 text-white text-xs outline-none transition'
              />
            </div>

            <div className='flex items-center justify-end gap-2 pt-2 border-t border-slate-800/80'>
              <button
                type='button'
                disabled={busyAction}
                onClick={() => setCancelModalOpen(false)}
                className='px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer transition'
              >
                تراجع
              </button>
              <button
                type='button'
                disabled={busyAction || !cancelReasonInput.trim()}
                onClick={handleConfirmCancelOrApologize}
                className='px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-extrabold text-xs cursor-pointer transition'
              >
                {busyAction
                  ? 'جاري التنفيذ...'
                  : viewerRole === 'driver'
                    ? 'تأكيد الاعتذار'
                    : 'تأكيد الإلغاء'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}

      {/* مودال الإبلاغ عن مشكلة */}
      {reportModalOpen ? (
        <div className='fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4'>
          <div className='max-w-md w-full rounded-3xl glass-panel p-5 sm:p-6 border border-slate-700/80 bg-slate-950/95 space-y-4 text-xs sm:text-sm shadow-2xl'>
            <div className='flex items-center justify-between gap-2 pb-3 border-b border-slate-800'>
              <div className='flex items-center gap-2 text-emerald-200 font-extrabold text-sm sm:text-base'>
                <Flag className='w-4 h-4 text-emerald-400 shrink-0' />
                <span>إبلاغ عن مشكلة أو سلوك غير لائق</span>
              </div>
            </div>

            {/* بوكسات سريعة للبلاغ تتحط في الـ textarea تلقائي */}
            {(() => {
              const quickIssues = [
                'تأخر عن الموعد المحدد',
                'اختلاف في السعر المتفق عليه',
                'سوء معاملة أو أسلوب غير لائق',
                'مشكلة في تحديد الموقع أو الوصول',
              ];

              const handleToggleIssue = (issue: string) => {
                const current = String(reportText || '').trim();
                const parts = current
                  ? current
                      .split('•')
                      .map((p) => p.trim())
                      .filter(Boolean)
                  : [];

                if (parts.includes(issue)) {
                  setReportText(parts.filter((p) => p !== issue).join(' • '));
                } else {
                  setReportText([...parts, issue].join(' • '));
                }
              };

              return (
                <div className='space-y-2'>
                  <span className='text-[11px] font-semibold text-slate-400 block'>
                    اختر بنداً سريعاً لإضافته أو اكتب التفاصيل بنفسك:
                  </span>
                  <div className='flex flex-wrap items-center gap-1.5'>
                    {quickIssues.map((issue) => {
                      const isSelected = String(reportText || '')
                        .split('•')
                        .map((p) => p.trim())
                        .includes(issue);

                      return (
                        <button
                          key={issue}
                          type='button'
                          onClick={() => handleToggleIssue(issue)}
                          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition ${
                            isSelected
                              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                              : 'bg-slate-900 hover:bg-slate-800 border-slate-700/80 text-slate-300'
                          }`}
                        >
                          {isSelected ? `✓ ${issue}` : issue}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            <textarea
              rows={3}
              value={reportText}
              onChange={(e) => setReportText(e.target.value)}
              placeholder='اكتب تفاصيل المشكلة ليراجعها الأدمن فوراً...'
              className='w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-emerald-400 text-white text-xs leading-relaxed outline-none transition'
            />

            <div className='flex items-center justify-end gap-2 pt-2 border-t border-slate-800/80'>
              <button
                type='button'
                disabled={busyAction}
                onClick={() => setReportModalOpen(false)}
                className='px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer transition'
              >
                إلغاء
              </button>
              <button
                type='button'
                disabled={busyAction || !reportText.trim()}
                onClick={handleSubmitReport}
                className='px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-extrabold text-xs cursor-pointer transition'
              >
                {busyAction ? 'جاري الإرسال...' : 'إرسال البلاغ'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
      {/* ========================== */}
    </div>
  );
}
