'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  MapPin,
  Navigation,
  Users,
  Package,
  RefreshCw,
  AlertTriangle,
  ShieldCheck,
  Repeat,
  Coins,
  UserPlus,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { validateEgyptianPhone } from '@/lib/validators';
import { saveActiveRideCache } from '@/lib/offline-cache';
import VoiceInputButton from '@/components/order/VoiceInputButton';
import CollapsibleSection from '@/components/ui/CollapsibleSection';

interface VillageData {
  id: string;
  name: string;
  min_fare_egp: number;
  max_fare_egp: number;
  pricing_mode: 'auto' | 'manual';
  manual_base_fare_egp: number;
  landmarks_json: string;
}

function NewOrderContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const repeatRideId = searchParams.get('repeat');

  const [userId, setUserId] = useState<string | null>(null);
  const [villages, setVillages] = useState<VillageData[]>([]);
  const [selectedVillageId, setSelectedVillageId] = useState('');
  const [loading, setLoading] = useState(true);
  const [pulseRefreshing, setPulseRefreshing] = useState(false);

  // مؤشر القرية الحي والتسعير الاسترشادي
  const [onlineDriversCount, setOnlineDriversCount] = useState(0);
  const [suggestedFareEgp, setSuggestedFareEgp] = useState<number>(20);
  const [avgAcceptSeconds, setAvgAcceptSeconds] = useState<number | null>(null);

  // بيانات الطلب
  const [rideType, setRideType] = useState<'passenger' | 'parcel'>('passenger');
  const [pickupAddress, setPickupAddress] = useState('');
  const [dropoffAddress, setDropoffAddress] = useState('');
  const [offeredPrice, setOfferedPrice] = useState<number>(20);
  const [roundTripWait10, setRoundTripWait10] = useState(false);
  const [changeNote, setChangeNote] = useState<
    'exact' | 'bill_100' | 'bill_200'
  >('exact');

  // اطلب لغيرك
  const [forSomeoneElse, setForSomeoneElse] = useState(false);
  const [beneficiaryName, setBeneficiaryName] = useState('');
  const [beneficiaryPhone, setBeneficiaryPhone] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function refreshVillagePulse(village: VillageData) {
    setPulseRefreshing(true);
    try {
      const supabase = createClient();

      const [driversRes, completedRidesRes] = await Promise.all([
        supabase
          .from('drivers')
          .select('id', { count: 'exact', head: true })
          .eq('village_id', village.id)
          .eq('approval_status', 'approved')
          .eq('subscription_active', true)
          .eq('is_available', true),
        supabase
          .from('rides')
          .select('final_price_egp, offered_price_egp, created_at, accepted_at')
          .eq('village_id', village.id)
          .eq('status', 'completed')
          .order('completed_at', { ascending: false })
          .limit(20),
      ]);

      setOnlineDriversCount(driversRes.count || 0);

      const recent = completedRidesRes.data || [];
      if (village.pricing_mode === 'manual') {
        setSuggestedFareEgp(village.manual_base_fare_egp);
        setOfferedPrice(village.manual_base_fare_egp);
      } else if (recent.length > 0) {
        const sum = recent.reduce(
          (acc, r) =>
            acc +
            (r.final_price_egp || r.offered_price_egp || village.min_fare_egp),
          0,
        );
        const avg = Math.round(sum / recent.length);
        const clamped = Math.min(
          Math.max(avg, village.min_fare_egp),
          village.max_fare_egp,
        );
        setSuggestedFareEgp(clamped);
        setOfferedPrice(clamped);
      } else {
        setSuggestedFareEgp(village.min_fare_egp);
        setOfferedPrice(village.min_fare_egp);
      }

      const durations = recent
        .filter((r) => r.created_at && r.accepted_at)
        .map((r) =>
          Math.max(
            5,
            Math.round(
              (new Date(r.accepted_at as string).getTime() -
                new Date(r.created_at).getTime()) /
                1000,
            ),
          ),
        );

      if (durations.length > 0) {
        const avgSec = Math.round(
          durations.reduce((a, b) => a + b, 0) / durations.length,
        );
        setAvgAcceptSeconds(avgSec);
      } else {
        setAvgAcceptSeconds(null);
      }
    } finally {
      setPulseRefreshing(false);
    }
  }

  useEffect(() => {
    async function initOrderPage() {
      setLoading(true);
      const supabase = createClient();

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setUserId(null);
        setLoading(false);
        return;
      }

      setUserId(user.id);

      const [villagesRes, profileRes] = await Promise.all([
        supabase
          .from('villages')
          .select(
            'id, name, min_fare_egp, max_fare_egp, pricing_mode, manual_base_fare_egp, landmarks_json',
          )
          .eq('is_active', true)
          .order('name', { ascending: true }),
        supabase
          .from('profiles')
          .select('village_id')
          .eq('id', user.id)
          .maybeSingle(),
      ]);

      const villageList = (villagesRes.data as VillageData[]) || [];
      setVillages(villageList);

      let initialVillage =
        villageList.find((v) => v.id === profileRes.data?.village_id) ||
        villageList[0] ||
        null;

      // في حالة إعادة طلب رحلة سابقة (?repeat=rideId)
      if (repeatRideId) {
        const { data: oldRide } = await supabase
          .from('rides')
          .select(
            'village_id, ride_type, pickup_address, dropoff_address, offered_price_egp, round_trip_wait10, change_note, beneficiary_name, beneficiary_phone',
          )
          .eq('id', repeatRideId)
          .eq('customer_id', user.id)
          .maybeSingle();

        if (oldRide) {
          const matchedVillage = villageList.find(
            (v) => v.id === oldRide.village_id,
          );
          if (matchedVillage) initialVillage = matchedVillage;
          setRideType(oldRide.ride_type as 'passenger' | 'parcel');
          setPickupAddress(oldRide.pickup_address);
          setDropoffAddress(oldRide.dropoff_address);
          setOfferedPrice(oldRide.offered_price_egp);
          setRoundTripWait10(Boolean(oldRide.round_trip_wait10));
          setChangeNote(
            (oldRide.change_note as 'exact' | 'bill_100' | 'bill_200') ||
              'exact',
          );
          if (oldRide.beneficiary_name || oldRide.beneficiary_phone) {
            setForSomeoneElse(true);
            setBeneficiaryName(oldRide.beneficiary_name || '');
            setBeneficiaryPhone(oldRide.beneficiary_phone || '');
          }
        }
      }

      if (initialVillage) {
        setSelectedVillageId(initialVillage.id);
        await refreshVillagePulse(initialVillage);
      }

      setLoading(false);
    }

    initOrderPage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repeatRideId]);

  const currentVillage =
    villages.find((v) => v.id === selectedVillageId) || null;

  function getVillageLandmarks(village: VillageData | null): string[] {
    if (!village) return [];
    try {
      const parsed = JSON.parse(village.landmarks_json) as string[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function generateTrackingCode(): string {
    const num = Math.floor(100000 + Math.random() * 900000);
    return `WN-${num}`;
  }

  function generateDeliveryPin(): string {
    return String(Math.floor(1000 + Math.random() * 9000));
  }

  async function handleSubmitOrder(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);

    if (!userId || !currentVillage) {
      setErrorMsg('اختر القرية أولاً لإتمام الطلب.');
      return;
    }

    if (pickupAddress.trim().length < 3 || dropoffAddress.trim().length < 3) {
      setErrorMsg('أدخل عنوان الانطلاق وعنوان الوصول بوضوح.');
      return;
    }

    const numericPrice = Number(offeredPrice);
    if (
      Number.isNaN(numericPrice) ||
      numericPrice < currentVillage.min_fare_egp ||
      numericPrice > currentVillage.max_fare_egp
    ) {
      setErrorMsg(
        `السعر يجب أن يكون ضمن النطاق المعتمد للقرية (${currentVillage.min_fare_egp} - ${currentVillage.max_fare_egp} جنيه).`,
      );
      return;
    }

    let cleanBeneficiaryName: string | null = null;
    let cleanBeneficiaryPhone: string | null = null;

    if (forSomeoneElse) {
      if (beneficiaryName.trim().length < 2) {
        setErrorMsg('أدخل اسم الشخص المستفيد من الطلب.');
        return;
      }
      const phoneCheck = validateEgyptianPhone(beneficiaryPhone);
      if (!phoneCheck.isValid || !phoneCheck.normalized) {
        setErrorMsg(phoneCheck.error || 'رقم هاتف المستفيد غير صحيح.');
        return;
      }
      cleanBeneficiaryName = beneficiaryName.trim();
      cleanBeneficiaryPhone = phoneCheck.normalized;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();

      // التحقق من عدم وجود حظر مؤقت (Auto-Strike)
      const { data: profile } = await supabase
        .from('profiles')
        .select('suspended_until')
        .eq('id', userId)
        .maybeSingle();

      if (
        profile?.suspended_until &&
        new Date(profile.suspended_until).getTime() > Date.now()
      ) {
        setErrorMsg(
          'حسابك موقوف مؤقتاً لمدة 24 ساعة بسبب تكرار إلغاء الرحلات بعد القبول.',
        );
        setSubmitting(false);
        return;
      }

      const trackingCode = generateTrackingCode();
      const deliveryPin = rideType === 'parcel' ? generateDeliveryPin() : null;

      const { data: insertedRide, error } = await supabase
        .from('rides')
        .insert({
          tracking_code: trackingCode,
          village_id: currentVillage.id,
          customer_id: userId,
          ride_type: rideType,
          pickup_address: pickupAddress.trim(),
          dropoff_address: dropoffAddress.trim(),
          offered_price_egp: numericPrice,
          round_trip_wait10: roundTripWait10,
          change_note: changeNote,
          beneficiary_name: cleanBeneficiaryName,
          beneficiary_phone: cleanBeneficiaryPhone,
          delivery_pin: deliveryPin,
          status: 'open',
        })
        .select('id')
        .single();

      if (error || !insertedRide) {
        setErrorMsg('تعذر تسجيل الطلب حالياً؛ تأكد من اتصالك وحاول مرة أخرى.');
        setSubmitting(false);
        return;
      }

      // تحديث قرية العميل الافتراضية وحفظ الرحلة الجارية محلياً للطوارئ
      await supabase
        .from('profiles')
        .update({ village_id: currentVillage.id })
        .eq('id', userId);

      saveActiveRideCache({
        rideId: insertedRide.id,
        villageName: currentVillage.name,
        status: 'open',
        pickupText: pickupAddress.trim(),
        dropoffText: dropoffAddress.trim(),
        priceEgp: numericPrice,
        updatedAt: new Date().toISOString(),
      });

      // إرسال إشعار الطلب الجديد إلى بوت تيليجرام الخاص بالقرية (سيُستكمل مسار API في المرحلة 4)
      fetch('/api/dispatch/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rideId: insertedRide.id }),
      }).catch(() => {
        // عدم تعطيل توجيه العميل إذا تأخر إشعار البوت
      });

      router.push(`/orders/${insertedRide.id}`);
    } catch {
      setErrorMsg('حدث خطأ غير متوقع أثناء إرسال الطلب.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className='rounded-2xl glass-panel p-8 text-center text-slate-300 text-sm'>
        Loading Order Form...
      </div>
    );
  }

  if (!userId) {
    return (
      <div className='max-w-md mx-auto rounded-3xl glass-panel p-8 text-center space-y-4'>
        <Navigation className='w-10 h-10 text-blue-400 mx-auto' />
        <h1 className='text-2xl font-extrabold text-white'>Order Now</h1>
        <p className='text-sm text-slate-300'>
          سجّل الدخول بحسابك (Google أو البريد) لطلب مشوارك أو إرسال أمانة
          فوراً.
        </p>
        <Link
          href='/login?next=/order/new'
          className='inline-block px-6 py-3 rounded-xl bg-gradient-to-r from-purple-600 to-blue-600 text-white font-bold text-sm'
        >
          Login to Order
        </Link>
      </div>
    );
  }

  const landmarks = getVillageLandmarks(currentVillage);

  return (
    <div className='max-w-2xl mx-auto space-y-5'>
      {/* رأس الصفحة ومؤشر القرية الحي */}
      <div className='rounded-2xl glass-panel p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3'>
        <div className='space-y-1'>
          <div className='flex items-center gap-2'>
            <span className='w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse' />
            <span className='text-sm font-extrabold text-white'>
              حركة القرية الآن ({currentVillage?.name || 'اختر القرية'})
            </span>
          </div>
          <p className='text-xs text-slate-300'>
            سائقون متاحون حالياً:{' '}
            <strong className='text-emerald-300'>{onlineDriversCount}</strong>
            {avgAcceptSeconds
              ? ` • متوسط سرعة القبول: ~${avgAcceptSeconds} ثانية`
              : ' • جاهزون لاستقبال طلبك'}
          </p>
        </div>

        {currentVillage ? (
          <button
            type='button'
            onClick={() => refreshVillagePulse(currentVillage)}
            className='px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer'
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${pulseRefreshing ? 'animate-spin' : ''}`}
            />
            <span>Refresh</span>
          </button>
        ) : null}
      </div>

      {errorMsg ? (
        <div className='p-4 rounded-2xl bg-rose-500/15 border border-rose-400/30 text-rose-200 text-sm flex items-center gap-2'>
          <AlertTriangle className='w-4 h-4 shrink-0' />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      <form
        onSubmit={handleSubmitOrder}
        className='rounded-3xl glass-panel p-5 sm:p-7 space-y-5'
      >
        {/* اختيار القرية ونوع الطلب */}
        <div className='grid grid-cols-1 sm:grid-cols-2 gap-4'>
          <div className='space-y-1.5'>
            <label className='text-xs font-bold text-slate-200 flex items-center gap-1.5'>
              <MapPin className='w-3.5 h-3.5 text-purple-400' />
              <span>القرية المطلوب منها السائق</span>
            </label>
            <select
              value={selectedVillageId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedVillageId(nextId);
                const found = villages.find((v) => v.id === nextId);
                if (found) refreshVillagePulse(found);
              }}
              required
              className='w-full px-3.5 py-2.5 rounded-xl bg-slate-900/75 border border-slate-400/20 text-white text-sm'
            >
              {villages.length === 0 ? (
                <option value=''>لا توجد قرى مفعّلة بعد</option>
              ) : (
                villages.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className='space-y-1.5'>
            <label className='text-xs font-bold text-slate-200'>
              نوع الطلب
            </label>
            <div className='grid grid-cols-2 gap-2'>
              <button
                type='button'
                onClick={() => setRideType('passenger')}
                className={`py-2.5 px-3 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  rideType === 'passenger'
                    ? 'bg-blue-600 border-blue-400 text-white'
                    : 'bg-slate-900/60 border-slate-400/20 text-slate-300'
                }`}
              >
                <Users className='w-4 h-4' />
                <span>ركاب</span>
              </button>

              <button
                type='button'
                onClick={() => setRideType('parcel')}
                className={`py-2.5 px-3 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  rideType === 'parcel'
                    ? 'bg-emerald-600 border-emerald-400 text-white'
                    : 'bg-slate-900/60 border-slate-400/20 text-slate-300'
                }`}
              >
                <Package className='w-4 h-4' />
                <span>أمانة / طلبات</span>
              </button>
            </div>
          </div>
        </div>

        {/* نقطة الانطلاق + الصوت */}
        <div className='space-y-1.5'>
          <div className='flex items-center justify-between gap-2'>
            <label className='text-xs font-bold text-slate-200'>
              مكان التحرك / الاستلام
            </label>
            <VoiceInputButton
              onTranscript={(txt) =>
                setPickupAddress((prev) => (prev ? `${prev} - ${txt}` : txt))
              }
            />
          </div>
          <input
            type='text'
            required
            value={pickupAddress}
            onChange={(e) => setPickupAddress(e.target.value)}
            placeholder='مثال: بجوار المسجد الكبير أو اسم الشارع'
            className='w-full px-3.5 py-2.5 rounded-xl bg-slate-900/75 border border-slate-400/20 text-white text-sm'
          />

          {/* معالم القرية السريعة */}
          {landmarks.length > 0 ? (
            <div className='flex flex-wrap items-center gap-1.5 pt-1'>
              <span className='text-[11px] text-slate-400'>معالم سريعة:</span>
              {landmarks.map((lm) => (
                <button
                  key={lm}
                  type='button'
                  onClick={() => setPickupAddress(lm)}
                  className='px-2.5 py-1 rounded-lg bg-white/10 hover:bg-purple-500/25 border border-white/10 text-[11px] text-slate-200 cursor-pointer'
                >
                  {lm}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* نقطة الوصول + الصوت */}
        <div className='space-y-1.5'>
          <div className='flex items-center justify-between gap-2'>
            <label className='text-xs font-bold text-slate-200'>
              مكان الوصول / التسليم
            </label>
            <VoiceInputButton
              onTranscript={(txt) =>
                setDropoffAddress((prev) => (prev ? `${prev} - ${txt}` : txt))
              }
            />
          </div>
          <input
            type='text'
            required
            value={dropoffAddress}
            onChange={(e) => setDropoffAddress(e.target.value)}
            placeholder='مثال: موقف المركز أو الوحدة الصحية'
            className='w-full px-3.5 py-2.5 rounded-xl bg-slate-900/75 border border-slate-400/20 text-white text-sm'
          />
        </div>

        {/* السعر المقترح والتسعير الاسترشادي */}
        <div className='space-y-1.5'>
          <div className='flex items-center justify-between gap-2'>
            <label className='text-xs font-bold text-slate-200'>
              السعر المقترح للتوصيل (بالجنيه)
            </label>
            {currentVillage ? (
              <span className='text-xs text-emerald-300 font-bold'>
                الاسترشادي للقرية: {suggestedFareEgp} ج (الحدود:{' '}
                {currentVillage.min_fare_egp} - {currentVillage.max_fare_egp} ج)
              </span>
            ) : null}
          </div>
          <input
            type='number'
            required
            min={currentVillage?.min_fare_egp || 5}
            max={currentVillage?.max_fare_egp || 500}
            value={offeredPrice}
            onChange={(e) => setOfferedPrice(Number(e.target.value))}
            className='w-full px-3.5 py-2.5 rounded-xl bg-slate-900/75 border border-slate-400/20 text-white text-base font-extrabold'
          />
        </div>

        {rideType === 'parcel' ? (
          <div className='p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-400/25 text-xs text-emerald-200 flex items-center gap-2'>
            <ShieldCheck className='w-4 h-4 shrink-0' />
            <span>
              سيتم توليد <strong>كود أمان من 4 أرقام</strong> تلقائياً للأمانة؛
              لن يتمكن السائق من إنهاء التسليم إلا بإدخاله من المستلم.
            </span>
          </div>
        ) : null}

        {/* خيارات إضافية منظمة في قسم قابل للفتح والطي لعدم زحمة الشاشة */}
        <CollapsibleSection
          title='خيارات إضافية (ذهاب وعودة، الفكة، اطلب لغيرك)'
          subtitle='اختياري — افتح لتحديد الفكة أو طلب مشوار لشخص آخر'
          badgeText='Options'
          accentColor='purple'
        >
          <div className='space-y-4 pt-2'>
            <label className='flex items-center gap-2.5 text-xs sm:text-sm text-slate-100 font-bold cursor-pointer'>
              <input
                type='checkbox'
                checked={roundTripWait10}
                onChange={(e) => setRoundTripWait10(e.target.checked)}
                className='w-4 h-4 accent-purple-500'
              />
              <Repeat className='w-4 h-4 text-purple-300' />
              <span>ذهاب وعودة (مع انتظار السائق 10 دقائق)</span>
            </label>

            <div className='space-y-1.5'>
              <label className='text-xs font-bold text-slate-200 flex items-center gap-1.5'>
                <Coins className='w-4 h-4 text-amber-300' />
                <span>توضيح الفكة المسبقة للسائق</span>
              </label>
              <div className='grid grid-cols-3 gap-2 text-xs'>
                {[
                  { id: 'exact', label: 'معايا فكة' },
                  { id: 'bill_100', label: 'ورقة 100 ج' },
                  { id: 'bill_200', label: 'ورقة 200 ج' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type='button'
                    onClick={() =>
                      setChangeNote(opt.id as 'exact' | 'bill_100' | 'bill_200')
                    }
                    className={`py-2 px-2 rounded-xl font-bold border cursor-pointer ${
                      changeNote === opt.id
                        ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                        : 'bg-slate-900/60 border-slate-400/20 text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className='space-y-2 pt-2 border-t border-slate-400/15'>
              <label className='flex items-center gap-2.5 text-xs sm:text-sm text-slate-100 font-bold cursor-pointer'>
                <input
                  type='checkbox'
                  checked={forSomeoneElse}
                  onChange={(e) => setForSomeoneElse(e.target.checked)}
                  className='w-4 h-4 accent-blue-500'
                />
                <UserPlus className='w-4 h-4 text-blue-300' />
                <span>اطلب لغيرك (شخص آخر لا يملك إنترنت)</span>
              </label>

              {forSomeoneElse ? (
                <div className='grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1'>
                  <input
                    type='text'
                    required={forSomeoneElse}
                    value={beneficiaryName}
                    onChange={(e) => setBeneficiaryName(e.target.value)}
                    placeholder='اسم المستفيد'
                    className='px-3 py-2 rounded-xl bg-slate-900/75 border border-slate-400/20 text-white text-xs sm:text-sm'
                  />
                  <input
                    type='tel'
                    dir='ltr'
                    required={forSomeoneElse}
                    maxLength={11}
                    value={beneficiaryPhone}
                    onChange={(e) => setBeneficiaryPhone(e.target.value)}
                    placeholder='010xxxxxxxx'
                    className='px-3 py-2 rounded-xl bg-slate-900/75 border border-slate-400/20 text-white text-xs sm:text-sm text-right'
                  />
                </div>
              ) : null}
            </div>
          </div>
        </CollapsibleSection>

        <button
          type='submit'
          disabled={submitting || villages.length === 0}
          className='w-full py-3.5 rounded-2xl font-extrabold text-white bg-gradient-to-r from-purple-600 via-blue-600 to-emerald-600 hover:opacity-95 disabled:opacity-60 transition-all cursor-pointer text-base'
        >
          {submitting ? 'Sending Request...' : 'Send Order Now'}
        </button>
      </form>
    </div>
  );
}

export default function NewOrderPage() {
  return (
    <Suspense
      fallback={
        <div className='rounded-2xl glass-panel p-8 text-center text-slate-300 text-sm'>
          Loading Order Form...
        </div>
      }
    >
      <NewOrderContent />
    </Suspense>
  );
}
