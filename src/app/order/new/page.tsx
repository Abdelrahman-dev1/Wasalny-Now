'use client';
import { NiceSelect, type NiceSelectOption } from '@/components/NiceSelect';
import {
  Suspense,
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from 'react';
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
  Contact,
  Coins,
  UserPlus,
  Mic,
  X,
  Clock,
  CalendarClock,
  ShoppingBag,
  MicOff,
  Loader2,
  Send,
  Phone,
  ClipboardPaste,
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
function isAccountTemporarilySuspended(
  suspendedUntil: string | null | undefined,
): boolean {
  if (!suspendedUntil) return false;
  const targetMs = Date.parse(suspendedUntil);
  if (Number.isNaN(targetMs)) return false;
  return targetMs > Date.now();
}
// =========================
// =========================
// =========================
// =========================
// =========================
// =========================
type SavedBeneficiary = {
  name: string;
  phone: string;
};

const RECENT_BENEFICIARIES_KEY = 'wasalny_now_recent_beneficiaries_v1';
// =========================
// =========================
// =========================
function formatAcceptSpeedLabel(
  seconds: number | null | undefined,
): string | null {
  if (!seconds || seconds <= 0) return null;

  if (seconds < 60) {
    return `متوسط سرعة القبول: أقل من دقيقة (~${Math.round(seconds)} ثانية)`;
  }

  const minutes = Math.round(seconds / 60);
  if (minutes === 1) {
    return 'متوسط سرعة القبول: حوالي دقيقة واحدة';
  }
  if (minutes === 2) {
    return 'متوسط سرعة القبول: حوالي دقيقتين';
  }
  if (minutes >= 3 && minutes <= 10) {
    return `متوسط سرعة القبول: حوالي ${minutes} دقائق`;
  }

  return `متوسط سرعة القبول: حوالي ${minutes} دقيقة`;
}
// =========================
// =========================
// =========================
// =========================
// =========================
// =========================
// =========================
function formatShortArabicTime(date: Date): string {
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const period = hours >= 12 ? 'م' : 'ص';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour12}:${String(minutes).padStart(2, '0')} ${period}`;
}

function buildScheduledIsoAndLabel(
  day: 'today' | 'tomorrow',
  timeStr: string,
): {
  iso: string;
  label: string;
  expiryLabel: string;
  bufferMinutes: number;
  isPastOrTooSoon: boolean;
} | null {
  const [hoursStr, minutesStr] = timeStr.split(':');
  const hours = Number(hoursStr);
  const minutes = Number(minutesStr);

  if (Number.isNaN(hours) || Number.isNaN(minutes)) return null;

  const now = new Date();
  const target = new Date(now);
  if (day === 'tomorrow') {
    target.setDate(target.getDate() + 1);
  }
  target.setHours(hours, minutes, 0, 0);

  // الحد الأدنى للحجز المسبق: بعد 30 دقيقة أو أكثر من الآن
  const leadMinutes = (target.getTime() - now.getTime()) / 60000;
  const isPastOrTooSoon = leadMinutes < 30;

  let bufferMinutes = 25;
  if (leadMinutes <= 90) {
    bufferMinutes = 10;
  } else if (leadMinutes <= 360) {
    bufferMinutes = 25;
  } else {
    bufferMinutes = 35;
  }

  const expiryDate = new Date(target.getTime() - bufferMinutes * 60000);
  const dayText = day === 'today' ? 'اليوم' : 'غداً';
  const expiryDayText =
    expiryDate.toDateString() === now.toDateString()
      ? 'اليوم'
      : expiryDate.getDate() === new Date(now.getTime() + 86400000).getDate()
        ? 'غداً'
        : dayText;

  return {
    iso: target.toISOString(),
    label: `${dayText} الساعة ${formatShortArabicTime(target)}`,
    expiryLabel: `${expiryDayText} الساعة ${formatShortArabicTime(expiryDate)}`,
    bufferMinutes,
    isPastOrTooSoon,
  };
}
// =========================
// =========================
// =========================
// =========================
// =========================
export type RideOrderKind = 'passenger' | 'parcel' | 'home_orders';

export function getRideTypeLabel(rideType?: string | null): string {
  if (rideType === 'home_orders') return 'طلبات البيت';
  if (rideType === 'parcel') return 'أمانة';
  return 'ركاب';
}
// =========================
// =========================
// =========================
// =========================
// =========================
// =========================
// =========================
// =========================
function NewOrderContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const repeatRideId = searchParams.get('repeat');
  // ==========
  // ==========
  // ==========
  // ==========
  const [isListeningPrice, setIsListeningPrice] = useState(false);
  // ==========
  // ==========
  const [homeOrderValidationError, setHomeOrderValidationError] = useState<
    string | null
  >(null);
  // ==========
  // ==========
  // ==========
  const [bookingTiming, setBookingTiming] = useState<'now' | 'scheduled'>(
    'now',
  );
  const [scheduledDay, setScheduledDay] = useState<'today' | 'tomorrow'>(
    'today',
  );
  const [scheduledTime, setScheduledTime] = useState<string>('07:00');
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  const [pickupCoords, setPickupCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [isLocatingPickup, setIsLocatingPickup] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  // ==========
  // ==========
  // ==========
  // ==========
  const [nameError, setNameError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [contactNotice, setContactNotice] = useState<string | null>(null);
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  const [externalLocationInput, setExternalLocationInput] = useState('');
  const [externalLocationNotice, setExternalLocationNotice] = useState<
    string | null
  >(null);

  function isValidLatLng(lat: number, lng: number): boolean {
    return (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180 &&
      !(lat === 0 && lng === 0)
    );
  }

  function parseExternalLocation(
    raw: string,
  ): { lat: number; lng: number } | null {
    const text = raw.trim();
    if (!text) return null;

    // 1. صيغة !3dLAT!4dLNG في روابط جوجل مابس التفصيلية
    const dataCoordsMatch = text.match(
      /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/i,
    );
    if (dataCoordsMatch) {
      const lat = Number(dataCoordsMatch[1]);
      const lng = Number(dataCoordsMatch[2]);
      if (isValidLatLng(lat, lng)) return { lat, lng };
    }

    // 2. صيغة @LAT,LNG في روابط الخرائط
    const atCoordsMatch = text.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
    if (atCoordsMatch) {
      const lat = Number(atCoordsMatch[1]);
      const lng = Number(atCoordsMatch[2]);
      if (isValidLatLng(lat, lng)) return { lat, lng };
    }

    // 3. صيغة q=LAT,LNG أو query=LAT,LNG أو ll=LAT,LNG
    const queryCoordsMatch = text.match(
      /(?:[?&](?:q|query|ll|destination|origin)=)(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/i,
    );
    if (queryCoordsMatch) {
      const lat = Number(queryCoordsMatch[1]);
      const lng = Number(queryCoordsMatch[2]);
      if (isValidLatLng(lat, lng)) return { lat, lng };
    }

    // 4. إحداثيات مباشرة مثل: 30.2891, 31.3214
    const directMatch = text.match(
      /^\s*(-?\d+(?:\.\d+)?)\s*[,،\s]\s*(-?\d+(?:\.\d+)?)\s*$/,
    );
    if (directMatch) {
      const lat = Number(directMatch[1]);
      const lng = Number(directMatch[2]);
      if (isValidLatLng(lat, lng)) return { lat, lng };
    }

    return null;
  }
  // =========
  // =========
  // =========
  // =========
  // =========
  // =========

  // =========
  // =========
  // =========
  // =========
  // =========
  // =========
  function handleApplyExternalLocation(valueToParse?: string) {
    const sourceText = (valueToParse ?? externalLocationInput).trim();
    setExternalLocationNotice(null);

    if (!sourceText) {
      setExternalLocationNotice(
        'الصق لينك الموقع من الواتس أو الإحداثيات أولاً.',
      );
      return;
    }

    const parsed = parseExternalLocation(sourceText);
    if (parsed) {
      setPickupCoords(parsed);
      setLocationNotice(null);
      setExternalLocationNotice('تم اعتماد اللوكيشن وربطه بالطلب بنجاح.');
      return;
    }

    if (/goo\.gl|maps\.app/i.test(sourceText)) {
      setExternalLocationNotice(
        'ده لينك مختصر ومفيهوش أرقام إحداثيات جوه النص؛ افتحه أو انسخ الإحداثيات (مثال: 30.2891, 31.3214).',
      );
      return;
    }

    setExternalLocationNotice(
      'مقدرناش نطلع إحداثيات من النص ده؛ الصق لينك فيه إحداثيات أو اكتبها بالشكل (30.2891, 31.3214).',
    );
  }
  // ==========
  // ==========
  // ==========
  function parseTextAddressOrPlusCode(raw: string): {
    cleanAddress: string;
    plusCode: string | null;
    searchUrl: string;
  } | null {
    const text = raw.trim();
    if (!text) return null;

    // استخراج Plus Code مثل: 77JV+246 أو 77JV+246 طحانوب
    const plusMatch = text.match(
      /\b([23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,4})\b/i,
    );
    const plusCode = plusMatch ? plusMatch[1].toUpperCase() : null;

    // إزالة الـ Plus Code من بداية النص وتنظيف الفواصل والمسافات الزائدة
    const withoutPlus = plusCode ? text.replace(plusMatch![0], ' ') : text;

    const cleanedParts = withoutPlus
      .replace(/\bEG\b/gi, ' ')
      .replace(/\b\d{5,7}\b/g, ' ')
      .replace(/[,،]+/g, '،')
      .split('،')
      .map((part) => part.replace(/\s+/g, ' ').trim())
      .filter(Boolean);

    // إزالة التكرارات المتتالية المتطابقة مثل (طحا نوب، طحا نوب)
    const dedupedParts: string[] = [];
    for (const part of cleanedParts) {
      const normalized = part.replace(/\s+/g, '');
      const prevNormalized =
        dedupedParts.length > 0
          ? dedupedParts[dedupedParts.length - 1].replace(/\s+/g, '')
          : '';
      if (normalized && normalized !== prevNormalized) {
        dedupedParts.push(part);
      }
    }

    const cleanAddress = dedupedParts.join('، ').trim();
    if (!cleanAddress && !plusCode) return null;

    const queryForMaps = plusCode
      ? `${plusCode} ${cleanAddress || 'طحانوب شبين القناطر القليوبية'}`.trim()
      : cleanAddress;

    return {
      cleanAddress: cleanAddress || queryForMaps,
      plusCode,
      searchUrl: `https://maps.google.com/?q=${encodeURIComponent(queryForMaps)}`,
    };
  }
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  function resolveExternalLocation(params: {
    rawText?: string;
    currentInput: string;
    setCoords: (coords: { lat: number; lng: number } | null) => void;
    setAddress: (addr: string) => void;
    setNotice: (msg: string | null) => void;
    clearOppositeNotice?: () => void;
    targetLabel: 'التحرك' | 'نقطة النهاية';
  }) {
    const {
      rawText,
      currentInput,
      setCoords,
      setAddress,
      setNotice,
      clearOppositeNotice,
      targetLabel,
    } = params;

    const sourceText = (rawText ?? currentInput).trim();
    setNotice(null);

    if (!sourceText) {
      setNotice('الصق لينك أو نص الموقع من الواتس أولاً.');
      return;
    }

    const parsedCoords = parseExternalLocation(sourceText);
    if (parsedCoords) {
      setCoords(parsedCoords);
      clearOppositeNotice?.();
      setNotice(`تم استخراج الإحداثيات وربطها بـ${targetLabel} بنجاح.`);
      return;
    }

    const parsedText = parseTextAddressOrPlusCode(sourceText);
    if (parsedText) {
      setAddress(parsedText.cleanAddress);
      setNotice(
        parsedText.plusCode
          ? `تم تنسيق العنوان واستخراج كود الخريطة (${parsedText.plusCode})؛ يمكنك فتحه من الخريطة أو الإرسال مباشرة.`
          : `تم تنسيق العنوان من النص الملصوق وإضافته في خانة ${targetLabel}.`,
      );
      return;
    }

    setNotice('تعذر قراءة النص؛ الصق العنوان أو رابط الخريطة أو الإحداثيات.');
  }
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  const [recentBeneficiaries, setRecentBeneficiaries] = useState<
    SavedBeneficiary[]
  >([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(RECENT_BENEFICIARIES_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const cleaned = parsed
          .filter((item): item is SavedBeneficiary =>
            Boolean(
              item && typeof item.phone === 'string' && item.phone.trim(),
            ),
          )
          .slice(0, 5);
        setRecentBeneficiaries(cleaned);
      }
    } catch {
      // تجاهل أخطاء التخزين المحلي
    }
  }, []);

  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  function saveRecentBeneficiary(name: string, phone: string) {
    const cleanPhone = normalizePhoneDigits(phone);
    const cleanName = name.trim() || 'مستفيد سابق';
    if (!cleanPhone) return;

    setRecentBeneficiaries((prev) => {
      const next = [
        { name: cleanName, phone: cleanPhone },
        ...prev.filter((item) => item.phone !== cleanPhone),
      ].slice(0, 5);

      try {
        localStorage.setItem(RECENT_BENEFICIARIES_KEY, JSON.stringify(next));
      } catch {
        // تجاهل أخطاء التخزين المحلي
      }
      return next;
    });
  }

  function removeRecentBeneficiary(phone: string) {
    setRecentBeneficiaries((prev) => {
      const next = prev.filter((item) => item.phone !== phone);
      try {
        localStorage.setItem(RECENT_BENEFICIARIES_KEY, JSON.stringify(next));
      } catch {
        // تجاهل أخطاء التخزين المحلي
      }
      return next;
    });
  }
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  const [dropoffCoords, setDropoffCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [externalDropoffInput, setExternalDropoffInput] = useState('');
  const [externalDropoffNotice, setExternalDropoffNotice] = useState<
    string | null
  >(null);
  // ==========
  // =========
  // ==========
  // ==========
  // ==========
  const [mapModalTarget, setMapModalTarget] = useState<
    'pickup' | 'dropoff' | null
  >(null);
  // ==========
  // ==========
  // ==========
  // ==========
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
  // const [rideType, setRideType] = useState<'passenger' | 'parcel'>('passenger');
  const [rideType, setRideType] = useState<RideOrderKind>('passenger');
  const [pickupAddress, setPickupAddress] = useState('');
  const [dropoffAddress, setDropoffAddress] = useState('');
  const [offeredPrice, setOfferedPrice] = useState<number>(20);
  const [roundTripWait10, setRoundTripWait10] = useState(false);
  const [changeNote, setChangeNote] = useState<
    'exact' | 'bill_100' | 'bill_200'
  >('exact');
  // ===========================
  // ===========================
  // ===========================
  // ===========================
  const [homeOrderDetails, setHomeOrderDetails] = useState('');
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const [voiceErrorMsg, setVoiceErrorMsg] = useState<string | null>(null);

  const handleToggleHomeOrderVoice = () => {
    setVoiceErrorMsg(null);
    if (typeof window === 'undefined') return;

    const SpeechRecognitionAPI =
      (
        window as unknown as {
          SpeechRecognition?: new () => {
            lang: string;
            interimResults: boolean;
            continuous: boolean;
            onstart: (() => void) | null;
            onresult:
              | ((e: {
                  results: ArrayLike<ArrayLike<{ transcript: string }>>;
                }) => void)
              | null;
            onerror: ((e: { error?: string }) => void) | null;
            onend: (() => void) | null;
            start: () => void;
            stop: () => void;
          };
          webkitSpeechRecognition?: new () => {
            lang: string;
            interimResults: boolean;
            continuous: boolean;
            onstart: (() => void) | null;
            onresult:
              | ((e: {
                  results: ArrayLike<ArrayLike<{ transcript: string }>>;
                }) => void)
              | null;
            onerror: ((e: { error?: string }) => void) | null;
            onend: (() => void) | null;
            start: () => void;
            stop: () => void;
          };
        }
      ).SpeechRecognition ||
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => {
            lang: string;
            interimResults: boolean;
            continuous: boolean;
            onstart: (() => void) | null;
            onresult:
              | ((e: {
                  results: ArrayLike<ArrayLike<{ transcript: string }>>;
                }) => void)
              | null;
            onerror: ((e: { error?: string }) => void) | null;
            onend: (() => void) | null;
            start: () => void;
            stop: () => void;
          };
        }
      ).webkitSpeechRecognition;

    if (!SpeechRecognitionAPI) {
      setVoiceErrorMsg(
        'متصفحك لا يدعم الكتابة بالصوت؛ يمكنك كتابة طلباتك يدوياً بكل سهولة.',
      );
      return;
    }

    if (isListeningVoice) {
      setIsListeningVoice(false);
      return;
    }

    try {
      const recognition = new SpeechRecognitionAPI();
      recognition.lang = 'ar-EG';
      recognition.interimResults = false;
      recognition.continuous = false;

      recognition.onstart = () => {
        setIsListeningVoice(true);
      };

      recognition.onresult = (event) => {
        let spokenText = '';
        for (let i = 0; i < event.results.length; i++) {
          spokenText += event.results[i][0]?.transcript || '';
        }
        const cleaned = spokenText.trim();
        if (cleaned) {
          setHomeOrderDetails((prev) =>
            prev.trim() ? `${prev.trim()}، ${cleaned}` : cleaned,
          );
        }
      };

      recognition.onerror = () => {
        setVoiceErrorMsg(
          'تعذر التقاط الصوت؛ تأكد من السماح للميكروفون وحاول مرة أخرى.',
        );
        setIsListeningVoice(false);
      };

      recognition.onend = () => {
        setIsListeningVoice(false);
      };

      recognition.start();
    } catch {
      setIsListeningVoice(false);
      setVoiceErrorMsg('حدث خطأ أثناء تشغيل الميكروفون.');
    }
  };
  // ===========================
  // ===========================
  // ===========================
  // ===========================
  // ===========================
  // ===========================
  // ===========================
  // ===========================
  // ===========================
  // ===========================
  // ===========================
  // ===========================
  // ===========================
  // ===========================
  // ===========================
  // ===========================
  // اطلب لغيرك
  const [forSomeoneElse, setForSomeoneElse] = useState(false);
  const [beneficiaryName, setBeneficiaryName] = useState('');
  const [beneficiaryPhone, setBeneficiaryPhone] = useState('');
  const [isRoundTrip, setIsRoundTrip] = useState(false);
  const [hasWait, setHasWait] = useState(false);
  const [waitMinutes, setWaitMinutes] = useState<number>(10);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // ============
  // ============
  // ============
  // ============
  // ============
  // ============
  // ============
  const refreshVillagePulse = useCallback(async (village: VillageData) => {
    setPulseRefreshing(true);
    try {
      const supabase = createClient();

      const [driversRes, completedRidesRes] = await Promise.all([
        supabase
          .from('drivers')
          .select('id', { count: 'exact', head: true })
          .eq('village_id', village.id)
          .eq('approval_status', 'approved')
          .eq('is_available', true),
        supabase
          .from('rides')
          .select('final_price_egp, offered_price_egp, created_at, accepted_at')
          .eq('village_id', village.id)
          .eq('status', 'completed')
          .order('completed_at', { ascending: false })
          .limit(20),
      ]);

      if (driversRes.error) {
        console.error(
          'Failed to fetch online drivers count:',
          driversRes.error,
        );
      }
      if (completedRidesRes.error) {
        console.error(
          'Failed to fetch completed rides pulse:',
          completedRidesRes.error,
        );
      }

      setOnlineDriversCount(driversRes.count ?? 0);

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
  }, []);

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
            'village_id, ride_type, pickup_address, dropoff_address, offered_price_egp, round_trip_wait10, wait_minutes, change_note, beneficiary_name, beneficiary_phone',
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

          const mins = Number(oldRide.wait_minutes) || 0;
          if (mins > 0 || oldRide.round_trip_wait10) {
            setIsRoundTrip(true);
            setHasWait(true);
            setWaitMinutes(mins > 0 ? mins : 10);
          }

          const rawNote = oldRide.change_note || '';
          if (rawNote === 'bill_100') {
            setChangeNote('محتاج فكة من 100 جنيه');
          } else if (rawNote === 'bill_200') {
            setChangeNote('محتاج فكة من 200 جنيه');
          } else if (!rawNote || rawNote === 'exact') {
            setChangeNote('معايا فكة مضبوطة');
          } else {
            setChangeNote(rawNote);
          }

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

  useEffect(() => {
    if (!selectedVillageId || villages.length === 0) return;
    const matchedVillage = villages.find((v) => v.id === selectedVillageId);
    if (!matchedVillage) return;
    refreshVillagePulse(matchedVillage);
  }, [selectedVillageId, villages, refreshVillagePulse]);
  // ============
  // ============
  // ============
  // ============
  // ============
  // ============
  // ============
  // ============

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
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  interface PhoneValidationResult {
    isValid: boolean;
    normalized: string;
    error: string | null;
  }

  function normalizePhoneDigits(raw: string): string {
    let digits = raw.replace(/\D/g, '');
    if (digits.startsWith('0020')) {
      digits = '0' + digits.slice(4);
    } else if (digits.startsWith('20') && digits.length >= 12) {
      digits = '0' + digits.slice(2);
    }
    return digits.slice(0, 11);
  }

  function validateEgyptianPhone(rawPhone: string): PhoneValidationResult {
    const normalized = normalizePhoneDigits(rawPhone);

    if (!normalized) {
      return {
        isValid: false,
        normalized: '',
        error: 'أدخل رقم هاتف المستفيد.',
      };
    }

    if (!/^01[0125]\d{8}$/.test(normalized)) {
      return {
        isValid: false,
        normalized,
        error:
          'رقم الموبايل غير صحيح (11 رقماً ويبدأ بـ 010 أو 011 أو 012 أو 015).',
      };
    }

    if (/^01[0125](\d)\1{7}$/.test(normalized)) {
      return {
        isValid: false,
        normalized,
        error: 'رقم الموبايل يبدو وهمياً؛ أدخل رقماً حقيقياً.',
      };
    }

    const dummyPhones = [
      '01012345678',
      '01112345678',
      '01212345678',
      '01512345678',
    ];
    if (dummyPhones.includes(normalized)) {
      return {
        isValid: false,
        normalized,
        error: 'رقم الموبايل غير حقيقي؛ أدخل رقم المستفيد الصحيح.',
      };
    }

    return { isValid: true, normalized, error: null };
  }

  function validateBeneficiaryName(rawName: string): {
    isValid: boolean;
    cleaned: string;
    error: string | null;
  } {
    const cleaned = rawName.trim().replace(/\s+/g, ' ');

    if (!cleaned || cleaned.length < 4) {
      return {
        isValid: false,
        cleaned,
        error:
          'أدخل اسم الشخص المستفيد بشكل واضح (الاسم الأول والثاني على الأقل).',
      };
    }

    if (!/^[\u0600-\u06FFa-zA-Z\s]+$/.test(cleaned)) {
      return {
        isValid: false,
        cleaned,
        error: 'اسم المستفيد يجب أن يحتوي على حروف فقط بدون أرقام أو رموز.',
      };
    }

    const parts = cleaned.split(' ').filter(Boolean);
    if (parts.length < 2 || parts.some((p) => p.length < 2)) {
      return {
        isValid: false,
        cleaned,
        error: 'اكتب الاسم الثنائي أو الثلاثي بشكل صحيح لتجنب الأسماء الوهمية.',
      };
    }

    if (/(.)\1{3,}/.test(cleaned.replace(/\s+/g, ''))) {
      return {
        isValid: false,
        cleaned,
        error: 'أدخل اسماً حقيقياً وليس حروفاً مكررة.',
      };
    }

    return { isValid: true, cleaned, error: null };
  }
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  const villageOptions: NiceSelectOption<string>[] =
    villages.length === 0
      ? [{ value: '', label: 'لا توجد قرى مفعّلة بعد', hint: 'أضف قرية أولاً' }]
      : villages.map((v) => ({
          value: v.id,
          label: v.name,
        }));

  const handleVillageChange = (nextId: string) => {
    setSelectedVillageId(nextId);
    const found = villages.find((v) => v.id === nextId);
    if (found) refreshVillagePulse(found);
  };
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  async function handlePickContact() {
    setContactNotice(null);

    const nav = navigator as Navigator & {
      contacts?: {
        select: (
          properties: Array<'name' | 'tel'>,
          options?: { multiple?: boolean },
        ) => Promise<Array<{ name?: string[]; tel?: string[] }>>;
      };
    };

    if (!nav.contacts || typeof nav.contacts.select !== 'function') {
setContactNotice(
  'متصفحك (مثل Brave أو Safari/iOS أو الكمبيوتر) لا يدعم فتح جهات الاتصال مباشرة؛ اكتب الرقم يدوياً .',
);
      return;
    }

    try {
      const selectedList = await nav.contacts.select(['name', 'tel'], {
        multiple: false,
      });
      const picked = selectedList?.[0];
      if (!picked) {
        setContactNotice('لم يتم اختيار أي جهة اتصال.');
        return;
      }

      const pickedName = picked.name?.[0]?.trim() || '';
      const pickedTel = picked.tel?.[0]
        ? normalizePhoneDigits(picked.tel[0])
        : '';

      if (pickedName) {
        setBeneficiaryName(pickedName);
        const nameCheck = validateBeneficiaryName(pickedName);
        setNameError(nameCheck.isValid ? null : nameCheck.error);
      }

      if (pickedTel) {
        setBeneficiaryPhone(pickedTel);
        const phoneCheck = validateEgyptianPhone(pickedTel);
        setPhoneError(phoneCheck.isValid ? null : phoneCheck.error);
      } else {
        setContactNotice(
          'تم اختيار الاسم، لكن هذه الجهة لا تحتوي على رقم هاتف صالح.',
        );
      }
    } catch (err) {
      const errorName = err instanceof Error ? err.name : '';
      if (errorName === 'AbortError') {
        setContactNotice('تم إلغاء نافذة جهات الاتصال.');
      } else if (
        errorName === 'SecurityError' ||
        errorName === 'NotAllowedError' ||
        errorName === 'NotSupportedError'
      ) {
        setContactNotice(
          'المتصفح حجب الوصول لجهات الاتصال لأسباب خصوصية (شائع في Brave)؛ استخدم «لصق» أو اكتب الرقم.',
        );
      } else {
        setContactNotice(
          'تعذر فتح جهات الاتصال حالياً؛ استخدم «لصق» أو أدخل رقم المستفيد يدوياً.',
        );
      }
    }
  }

  async function handlePastePhone() {
    setContactNotice(null);

    if (!navigator.clipboard?.readText) {
      setContactNotice(
        'المتصفح لا يسمح باللصق التلقائي؛ اضغط مطولاً داخل حقل الرقم واختر «لصق».',
      );
      return;
    }

    try {
      const text = await navigator.clipboard.readText();
      const normalized = normalizePhoneDigits(text || '');
      if (!normalized) {
        setContactNotice('الحافظة لا تحتوي على رقم هاتف صالح.');
        return;
      }

      setBeneficiaryPhone(normalized);
      const check = validateEgyptianPhone(normalized);
      setPhoneError(check.isValid ? null : check.error);
    } catch {
      setContactNotice(
        'لم يُسمح بقراءة الحافظة؛ اضغط مطولاً داخل حقل الرقم واختر «لصق».',
      );
    }
  }
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // تحويل الأرقام العربية الشرقية (٠١٢٣٤٥٦٧٨٩) إلى إنجليزية (0123456789)
  function convertArabicDigitsToEnglish(text: string): string {
    return text
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776));
  }

  // استخراج رقم من نص منطوق بالعربية (مثل "خمستاشر" أو "عشرين" أو "٢٥")
  function parseSpokenArabicNumber(transcript: string): number | null {
    const normalized = convertArabicDigitsToEnglish(transcript)
      .toLowerCase()
      .replace(/جنيه|ج|بـ|ب|حوالي|تقريبا|تقريباً|خليها|اعملها/g, ' ')
      .trim();

    // لو النطق فيه رقم مباشر بالفعل مثل "15" أو "25"
    const directMatch = normalized.match(/\d+/);
    if (directMatch) {
      const num = Number(directMatch[0]);
      if (!Number.isNaN(num)) return num;
    }

    const units: Record<string, number> = {
      صفر: 0,
      واحد: 1,
      واحدة: 1,
      اتنين: 2,
      اثنين: 2,
      اثنان: 2,
      تلاتة: 3,
      ثلاثة: 3,
      ثلاث: 3,
      اربعة: 4,
      أربعة: 4,
      اربع: 4,
      أربع: 4,
      خمسة: 5,
      خمس: 5,
      ستة: 6,
      ست: 6,
      سبعة: 7,
      سبع: 7,
      تمانية: 8,
      ثمانية: 8,
      ثمان: 8,
      تسعة: 9,
      تسع: 9,
    };

    const teens: Record<string, number> = {
      عشرة: 10,
      عشر: 10,
      حداشر: 11,
      احداشر: 11,
      أحدعشر: 11,
      اطناشر: 12,
      اثناشر: 12,
      تلتاشر: 13,
      ثلاثةعشر: 13,
      ثلاثطعشر: 13,
      اربعتاشر: 14,
      أربعتاشر: 14,
      خمستاشر: 15,
      خمسطاشر: 15,
      ستاشر: 16,
      ستطاشر: 16,
      سبعتاشر: 17,
      سبعطاشر: 17,
      تمنتاشر: 18,
      ثمانطاشر: 18,
      تسعتاشر: 19,
      تسعطاشر: 19,
    };

    const tens: Record<string, number> = {
      عشرين: 20,
      عشرون: 20,
      تلاتين: 30,
      ثلاثين: 30,
      ثلاثون: 30,
      اربعين: 40,
      أربعين: 40,
      أربعون: 40,
      خمسين: 50,
      خمسون: 50,
      ستين: 60,
      ستون: 60,
      سبعين: 70,
      سبعون: 70,
      تمنين: 80,
      ثمانين: 80,
      ثمانون: 80,
      تسعين: 90,
      تسعون: 90,
    };

    const hundreds: Record<string, number> = {
      مية: 100,
      مئة: 100,
      مائة: 100,
      ميتين: 200,
      مئتين: 200,
      تلاتمية: 300,
      ثلاثمئة: 300,
      ربعمية: 400,
      أربعمئة: 400,
      خمسمية: 500,
      خمسمئة: 500,
    };

    // تنظيف المسافات وتوحيد همزات بسيطة
    const words = normalized
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .split(/\s+/)
      .filter(Boolean);

    let total = 0;
    let matchedAny = false;

    for (const rawWord of words) {
      // إزالة واو العطف لو ملتصقة مثل "وخمسين" أو "وعشرين"
      const word =
        rawWord.startsWith('و') && rawWord.length > 2
          ? rawWord.slice(1)
          : rawWord;

      if (hundreds[word] !== undefined) {
        total += hundreds[word];
        matchedAny = true;
      } else if (tens[word] !== undefined) {
        total += tens[word];
        matchedAny = true;
      } else if (teens[word] !== undefined) {
        total += teens[word];
        matchedAny = true;
      } else if (units[word] !== undefined) {
        total += units[word];
        matchedAny = true;
      }
    }

    return matchedAny ? total : null;
  }
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  const minAllowedPrice = currentVillage?.min_fare_egp ?? 5;
  const maxAllowedPrice = currentVillage?.max_fare_egp ?? 500;

  function clampPriceToVillage(value: number): number {
    if (Number.isNaN(value)) return suggestedFareEgp || minAllowedPrice;
    return Math.min(
      maxAllowedPrice,
      Math.max(minAllowedPrice, Math.round(value)),
    );
  }

  function handleStepPrice(delta: number) {
    const current = Number(offeredPrice) || suggestedFareEgp || minAllowedPrice;
    setOfferedPrice(clampPriceToVillage(current + delta));
  }

  function handleVoicePriceInput() {
    setErrorMsg(null);

    const SpeechRecognitionCtor =
      typeof window !== 'undefined'
        ? (
            window as unknown as {
              SpeechRecognition?: new () => {
                lang: string;
                interimResults: boolean;
                maxAlternatives: number;
                onstart: (() => void) | null;
                onresult:
                  | ((event: {
                      results: ArrayLike<ArrayLike<{ transcript: string }>>;
                    }) => void)
                  | null;
                onerror: (() => void) | null;
                onend: (() => void) | null;
                start: () => void;
              };
              webkitSpeechRecognition?: new () => {
                lang: string;
                interimResults: boolean;
                maxAlternatives: number;
                onstart: (() => void) | null;
                onresult:
                  | ((event: {
                      results: ArrayLike<ArrayLike<{ transcript: string }>>;
                    }) => void)
                  | null;
                onerror: (() => void) | null;
                onend: (() => void) | null;
                start: () => void;
              };
            }
          ).SpeechRecognition ||
          (
            window as unknown as {
              webkitSpeechRecognition?: new () => {
                lang: string;
                interimResults: boolean;
                maxAlternatives: number;
                onstart: (() => void) | null;
                onresult:
                  | ((event: {
                      results: ArrayLike<ArrayLike<{ transcript: string }>>;
                    }) => void)
                  | null;
                onerror: (() => void) | null;
                onend: (() => void) | null;
                start: () => void;
              };
            }
          ).webkitSpeechRecognition
        : undefined;

    if (!SpeechRecognitionCtor) {
      setErrorMsg(
        'الإدخال الصوتي غير مدعوم في هذا المتصفح؛ يمكنك كتابة السعر أو استخدام أزرار +5 و -5.',
      );
      return;
    }

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = 'ar-EG';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setIsListeningPrice(true);
    };

    recognition.onresult = (event) => {
      const spokenText = event.results?.[0]?.[0]?.transcript || '';
      const parsedNumber = parseSpokenArabicNumber(spokenText);

      if (parsedNumber === null) {
        setErrorMsg(
          `لم يتم التقاط رقم واضح من النطق ("${spokenText}")؛ جرّب قول الرقم مثل: 15 أو عشرين.`,
        );
        return;
      }

      const clamped = clampPriceToVillage(parsedNumber);
      setOfferedPrice(clamped);

      if (parsedNumber < minAllowedPrice || parsedNumber > maxAllowedPrice) {
        setErrorMsg(
          `تم ضبط السعر على ${clamped} جنيه ليكون ضمن حدود القرية (${minAllowedPrice} - ${maxAllowedPrice} جنيه).`,
        );
      }
    };

    recognition.onerror = () => {
      setIsListeningPrice(false);
      setErrorMsg('تعذر سماع الصوت؛ تأكد من صلاحية الميكروفون وحاول مرة أخرى.');
    };

    recognition.onend = () => {
      setIsListeningPrice(false);
    };

    recognition.start();
  }

  // ==========================
  // ==========================
  // ==========================
  function handleAttachCurrentLocation() {
    setLocationNotice(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationNotice(
        'تحديد الموقع غير مدعوم في هذا المتصفح؛ اكتب العنوان يدوياً.',
      );
      return;
    }

    setIsLocatingPickup(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));

        setPickupCoords({ lat, lng });
        setIsLocatingPickup(false);

        // لو خانة العنوان فاضية نحط نص مبدئي واضح بدون ما نمسح كلام العميل لو كاتب حاجة
        setPickupAddress((prev) =>
          prev.trim() ? prev : 'موقعي الحالي (GPS) _ ',
        );
      },
      (error) => {
        setIsLocatingPickup(false);
        if (error.code === error.PERMISSION_DENIED) {
          setLocationNotice(
            'تم رفض إذن الموقع؛ يمكنك السماح به من إعدادات المتصفح أو كتابة العنوان يدوياً.',
          );
        } else {
          setLocationNotice(
            'تعذر تحديد موقعك بدقة حالياً؛ اكتب أقرب مكان لك يدوياً.',
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 30000,
      },
    );
  }
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  function appendMapLinkIfMissing(
    addressText: string,
    coords: { lat: number; lng: number } | null,
  ): string {
    const cleanedAddress = addressText.trim();
    if (!coords) return cleanedAddress;

    const mapLink = `https://maps.google.com/?q=${coords.lat},${coords.lng}`;
    if (cleanedAddress.includes(mapLink)) {
      return cleanedAddress;
    }

    return `${cleanedAddress} | 📍 ${mapLink}`;
  }
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  async function handleSubmitOrder(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;

    // 1. تصفير رسائل الخطأ السابقة دفعة واحدة
    setErrorMsg(null);
    setNameError(null);
    setPhoneError(null);

    // 2. التحقق من الجلسة والقرية والنطاق السعري
    if (!userId || !currentVillage) {
      setErrorMsg('اختر القرية أولاً لإتمام الطلب.');
      return;
    }

    const numericPrice = Number(offeredPrice);
    if (
      !Number.isFinite(numericPrice) ||
      numericPrice < currentVillage.min_fare_egp ||
      numericPrice > currentVillage.max_fare_egp
    ) {
      setErrorMsg(
        `السعر يجب أن يكون ضمن النطاق المعتمد للقرية (${currentVillage.min_fare_egp} - ${currentVillage.max_fare_egp} جنيه).`,
      );
      return;
    }

    // 3. التحقق من عناوين الانطلاق ونقطة النهاية وصحة الإحداثيات (إن وُجدت)
    const cleanPickupLabel = pickupAddress.trim();
    const cleanDropoffLabel = dropoffAddress.trim();

    if (cleanPickupLabel.length < 3 || cleanDropoffLabel.length < 3) {
      setErrorMsg(
        'أدخل عنوان الانطلاق وعنوان الوصول بوضوح أو حددهما من الخريطة.',
      );
      return;
    }

    const validPickupCoords =
      pickupCoords &&
      Number.isFinite(pickupCoords.lat) &&
      Number.isFinite(pickupCoords.lng) &&
      Math.abs(pickupCoords.lat) <= 90 &&
      Math.abs(pickupCoords.lng) <= 180
        ? {
            lat: Number(pickupCoords.lat.toFixed(6)),
            lng: Number(pickupCoords.lng.toFixed(6)),
          }
        : null;

    const validDropoffCoords =
      dropoffCoords &&
      Number.isFinite(dropoffCoords.lat) &&
      Number.isFinite(dropoffCoords.lng) &&
      Math.abs(dropoffCoords.lat) <= 90 &&
      Math.abs(dropoffCoords.lng) <= 180
        ? {
            lat: Number(dropoffCoords.lat.toFixed(6)),
            lng: Number(dropoffCoords.lng.toFixed(6)),
          }
        : null;

    // 3.5 التحقق من تفاصيل طلبات البيت إذا كان نوع الطلب home_orders
    const isSpecialCargoOrHome =
      rideType === 'home_orders' || rideType === 'parcel';
    const cleanHomeOrderDetails = homeOrderDetails.trim();
    setHomeOrderValidationError(null);

    if (isSpecialCargoOrHome && !cleanHomeOrderDetails) {
      const msg =
        rideType === 'parcel'
          ? 'من فضلك اكتب أو سجّل تفاصيل الأمانة أولاً قبل إرسال الطلب.'
          : 'من فضلك اكتب أو سجّل تفاصيل طلبات البيت أولاً قبل إرسال الطلب.';
      setHomeOrderValidationError(msg);
      setErrorMsg(msg);
      return;
    }

    // 4. التحقق من بيانات المستفيد إذا كان الطلب لشخص آخر
    let cleanBeneficiaryName: string | null = null;
    let cleanBeneficiaryPhone: string | null = null;

    if (!isSpecialCargoOrHome && forSomeoneElse) {
      const nameCheck = validateBeneficiaryName(beneficiaryName);
      if (!nameCheck.isValid) {
        setNameError(nameCheck.error);
        setErrorMsg(nameCheck.error || 'أدخل اسم الشخص المستفيد من الطلب.');
        return;
      }

      const phoneCheck = validateEgyptianPhone(beneficiaryPhone);
      if (!phoneCheck.isValid || !phoneCheck.normalized) {
        setPhoneError(phoneCheck.error);
        setErrorMsg(phoneCheck.error || 'رقم هاتف المستفيد غير صحيح.');
        return;
      }

      cleanBeneficiaryName = nameCheck.cleaned;
      cleanBeneficiaryPhone = phoneCheck.normalized;
    }

    // 5. التحقق من موعد الحجز المسبق
    let scheduledIso: string | null = null;
    if (bookingTiming === 'scheduled') {
      const built = buildScheduledIsoAndLabel(scheduledDay, scheduledTime);
      if (!built) {
        setErrorMsg('اختر ساعة صحيحة لموعد الحجز المسبق.');
        return;
      }
      if (built.isPastOrTooSoon) {
        setErrorMsg(
          'أقل موعد للحجز المسبق هو بعد 30 دقيقة من الآن؛ للتحرك السريع اختر "دلوقتي حالاً".',
        );
        return;
      }
      scheduledIso = built.iso;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();

      // 6. فحص حالة الحساب قبل الإدراج لتفادي طلبات غير مصرح بها
      const { data: profile, error: profileErr } = await supabase
        .from('profiles')
        .select('suspended_until')
        .eq('id', userId)
        .maybeSingle();

      if (profileErr) {
        setErrorMsg('تعذر التحقق من حالة الحساب حالياً؛ حاول مرة أخرى.');
        return;
      }

      if (isAccountTemporarilySuspended(profile?.suspended_until)) {
        setErrorMsg(
          'حسابك موقوف مؤقتاً لمدة 24 ساعة بسبب تكرار إلغاء الرحلات بعد القبول.',
        );
        return;
      }

      // 7. تجهيز الحقول النهائية وتنفيذ الإدراج في قاعدة البيانات
      const trackingCode = generateTrackingCode();
      const deliveryPin =
        rideType === 'parcel' || rideType === 'home_orders'
          ? generateDeliveryPin()
          : null;
      const effectiveWaitMinutes =
        isRoundTrip && hasWait
          ? Math.min(120, Math.max(1, Math.floor(Number(waitMinutes) || 10)))
          : 0;

      const finalPickupAddress = appendMapLinkIfMissing(
        cleanPickupLabel,
        validPickupCoords,
      ).slice(0, 300);

      const finalDropoffAddress = appendMapLinkIfMissing(
        cleanDropoffLabel,
        validDropoffCoords,
      ).slice(0, 300);

      const cleanNote =
        typeof changeNote === 'string' ? changeNote.trim().slice(0, 120) : '';

      const { data: insertedRide, error } = await supabase
        .from('rides')
        .insert({
          tracking_code: trackingCode,
          village_id: currentVillage.id,
          customer_id: userId,
          ride_type: rideType,
          pickup_address: finalPickupAddress,
          dropoff_address: finalDropoffAddress,
          offered_price_egp: numericPrice,
          round_trip_wait10: isSpecialCargoOrHome ? false : isRoundTrip,
          wait_minutes: isSpecialCargoOrHome ? 0 : effectiveWaitMinutes,
          change_note: isSpecialCargoOrHome ? '' : cleanNote || '',
          beneficiary_name: isSpecialCargoOrHome ? null : cleanBeneficiaryName,
          beneficiary_phone: isSpecialCargoOrHome
            ? null
            : cleanBeneficiaryPhone,
          home_order_details: isSpecialCargoOrHome
            ? cleanHomeOrderDetails
            : null,
          delivery_pin: deliveryPin,
          scheduled_for: scheduledIso,
          status: 'open',
        })
        .select('id')
        .single();

      if (error || !insertedRide) {
        const errObj =
          error && typeof error === 'object'
            ? (error as Record<string, unknown>)
            : null;

        const message =
          (typeof errObj?.message === 'string' && errObj.message) ||
          (error instanceof Error ? error.message : null) ||
          (!insertedRide && !error
            ? 'تم رفض أو إخفاء الصف المُدرج (تحقق من سياسات RLS الخاصة بـ INSERT و SELECT على جدول الرحلات).'
            : 'خطأ غير معروف من Supabase');

        const code = typeof errObj?.code === 'string' ? errObj.code : undefined;
        const details =
          typeof errObj?.details === 'string' ? errObj.details : undefined;
        const hint = typeof errObj?.hint === 'string' ? errObj.hint : undefined;

        console.error(
          'Supabase ride insert error:',
          message,
          '| code:',
          code ?? 'none',
          '| details:',
          details ?? 'none',
          '| hint:',
          hint ?? 'none',
          '| insertedRide:',
          insertedRide,
        );

        setErrorMsg(
          `تعذر تسجيل الطلب: ${message}${code ? ` [${code}]` : ''}${hint ? ` — ${hint}` : ''}`,
        );
        return;
      }

      // حفظ آخر مستفيد محلياً بعد نجاح تسجيل الطلب فقط
      if (!isSpecialCargoOrHome && forSomeoneElse && cleanBeneficiaryPhone) {
        saveRecentBeneficiary(
          cleanBeneficiaryName || beneficiaryName,
          cleanBeneficiaryPhone,
        );
      }

      // 8. تحديث القرية والكاش المحلي وإرسال إشعار تيليجرام في الخلفية دون تعطيل التوجيه
      void supabase
        .from('profiles')
        .update({ village_id: currentVillage.id })
        .eq('id', userId);

      saveActiveRideCache(userId, {
        rideId: insertedRide.id,
        villageName: currentVillage.name,
        status: 'open',
        pickupText: finalPickupAddress,
        dropoffText: finalDropoffAddress,
        priceEgp: numericPrice,
        updatedAt: new Date().toISOString(),
      });

      void fetch('/api/dispatch/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rideId: insertedRide.id }),
      })
        .then(async (res) => {
          const data = await res.json().catch(() => null);
          console.log('Telegram dispatch response:', res.status, data);
        })
        .catch((err) => {
          console.error('Telegram dispatch fetch failed:', err);
        });

      router.push(`/orders/${insertedRide.id}`);
    } catch {
      setErrorMsg('حدث خطأ غير متوقع أثناء إرسال الطلب.');
    } finally {
      setSubmitting(false);
    }
  }
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================
  // ==========================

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
  const landmarks = getVillageLandmarks(currentVillage);

  return (
    <div className='max-w-2xl mx-auto space-y-5'>
      {/* رأس الصفحة ومؤشر القرية الحي */}
      <div className='rounded-2xl glass-panel p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3'>
        {/* ====================== */}
        {/* ====================== */}
        {/* ====================== */}
        {/* ====================== */}
        <div
          dir='rtl'
          className='rounded-2xl bg-slate-900/75 border border-white/10 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 transition-all duration-300 hover:border-emerald-500/30 hover:bg-slate-900/90'
        >
          {/* اليمين: اسم القرية وسرعة الاستجابة */}
          <div className='space-y-1'>
            <div className='flex items-center gap-2'>
              <span className='relative flex h-2.5 w-2.5 shrink-0'>
                <span className='animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75' />
                <span className='relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400' />
              </span>

              <h3 className='text-sm sm:text-base font-extrabold text-white'>
                {currentVillage?.name || 'اختر القرية'}
              </h3>
            </div>

            <p className='text-xs text-slate-300'>
              {formatAcceptSpeedLabel(avgAcceptSeconds)
                ? ` ${formatAcceptSpeedLabel(avgAcceptSeconds)}`
                : 'متاحون لاستقبال طلبك الآن'}
            </p>
          </div>
          {/* ======= */}
          {/* ======= */}
          {/* ======= */}
          {/* ======= */}
          {/* ======= */}
          {/* اليسار: عدد السائقين المتاحين */}
          <div className='flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 transition-transform duration-300 hover:scale-[1.03]'>
            <span className='text-xs font-medium text-slate-200'>
              سائقون متاحون
            </span>
            <span className='text-base font-black text-emerald-400 tabular-nums'>
              {onlineDriversCount}
            </span>
          </div>
          {/* ====================== */}
          {/* ====================== */}
          {/* ====================== */}
          {/* ====================== */}
        </div>
        {/* ====================== */}
        {/* ====================== */}
        {/* ====================== */}
        {/* ====================== */}
        {/* ====================== */}

        {/* {currentVillage ? (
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
        ) : null} */}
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
          {/* ============= */}
          {/* ============= */}
          {/* ============= */}
          {/* ============= */}
          {/* ============= */}
          <div className='space-y-1.5'>
            <label className='text-xs font-bold text-slate-200 flex items-center gap-1.5'>
              <MapPin className='w-3.5 h-3.5 text-purple-400' />
              <span>القرية المطلوب منها السائق</span>
            </label>

            {/* input مخفي للحفاظ على required في الفورم فقط */}
            <input
              type='text'
              value={selectedVillageId}
              onChange={() => {}}
              required
              tabIndex={-1}
              aria-hidden='true'
              className='sr-only'
            />

            <NiceSelect<string>
              value={selectedVillageId}
              onChange={handleVillageChange}
              options={villageOptions}
              title='اختر القرية المطلوب منها السائق'
              placeholder='اختر القرية...'
              searchable={true}
              searchPlaceholder='ابحث باسم القرية...'
              disabled={villages.length === 0}
              className='block w-full'
              buttonClassName='w-full px-3.5 py-2.5 rounded-xl bg-slate-900/75 border-slate-400/20 text-sm'
              align='right'
            />
          </div>
          {/* ============== */}
          {/* ============== */}
          {/* ============== */}
          {/* ============== */}
          <div className='space-y-1.5'>
            <label className='text-xs font-bold text-slate-200'>
              نوع الطلب
            </label>
            <div className='grid grid-cols-3 gap-2'>
              <button
                type='button'
                onClick={() => setRideType('passenger')}
                className={`py-2.5 px-2.5 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  rideType === 'passenger'
                    ? 'bg-blue-600 border-blue-400 text-white'
                    : 'bg-slate-900/60 border-slate-400/20 text-slate-300'
                }`}
              >
                <Users className='w-4 h-4 shrink-0' />
                <span>ركاب</span>
              </button>

              <button
                type='button'
                onClick={() => setRideType('parcel')}
                className={`py-2.5 px-2.5 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  rideType === 'parcel'
                    ? 'bg-emerald-600 border-emerald-400 text-white'
                    : 'bg-slate-900/60 border-slate-400/20 text-slate-300'
                }`}
              >
                <Package className='w-4 h-4 shrink-0' />
                <span>أمانة</span>
              </button>

              <button
                type='button'
                onClick={() => setRideType('home_orders')}
                className={`py-2.5 px-2.5 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  rideType === 'home_orders'
                    ? 'bg-amber-600 border-amber-400 text-white'
                    : 'bg-slate-900/60 border-slate-400/20 text-slate-300'
                }`}
              >
                <ShoppingBag className='w-4 h-4 shrink-0' />
                <span>طلبات البيت</span>
              </button>
            </div>
          </div>
          {/* ============== */}
          {/* ============== */}
          {/* ============== */}
          {/* ============== */}
          {/* ============== */}
          {/* ============== */}
          {/* ============== */}

          {/* يظهر مباشرة قبل مكان التحرك / الاستلام عند اختيار طلبات البيت */}

          {(rideType === 'home_orders' || rideType === 'parcel') && (
            <div className='space-y-2 rounded-xl border border-slate-700/80 bg-slate-900/75 p-3'>
              <div className='flex items-center justify-between gap-2'>
                <span className='text-xs font-bold text-slate-100'>
                  {rideType === 'parcel'
                    ? 'تفاصيل الأمانة أو الطرد'
                    : 'تفاصيل طلبات البيت'}
                </span>

                <button
                  type='button'
                  onClick={handleToggleHomeOrderVoice}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border cursor-pointer transition ${
                    isListeningVoice
                      ? 'bg-rose-600 border-rose-400 text-white'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-emerald-300'
                  }`}
                >
                  {isListeningVoice ? (
                    <>
                      <MicOff className='w-3.5 h-3.5' />
                      <span>جاري الاستماع...</span>
                    </>
                  ) : (
                    <>
                      <Mic className='w-3.5 h-3.5' />
                      <span>اكتب بالصوت</span>
                    </>
                  )}
                </button>
              </div>

              <textarea
                rows={2}
                value={homeOrderDetails}
                onChange={(e) => setHomeOrderDetails(e.target.value)}
                placeholder={
                  rideType === 'parcel'
                    ? 'اكتب وصف الأمانة أو محتواها وتنبيهات التسليم...'
                    : 'اكتب الأصناف أو المحل أو الصيدلية براحتك...'
                }
                className='w-full rounded-lg bg-slate-950/80 border border-slate-700 px-2.5 py-2 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-400'
              />

              <p className='text-[11px] text-slate-400'>
                {rideType === 'parcel'
                  ? 'مثال: ظرف أو شنطة صغيرة، تسلم باليد، قابلة للكسر أو محتاجة حرص.'
                  : 'مثال: 2 كيلو طماطم، لبن، دواء من الصيدلية، أو بديل لو مش متوفر.'}
              </p>

              {homeOrderValidationError ? (
                <p className='text-[11px] font-bold text-rose-300'>
                  {homeOrderValidationError}
                </p>
              ) : null}

              {voiceErrorMsg ? (
                <p className='text-[11px] font-bold text-rose-300'>
                  {voiceErrorMsg}
                </p>
              ) : null}
            </div>
          )}
          {/* ============== */}
          {/* ============== */}
          {/* ============== */}
          {/* ============== */}
        </div>
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* نقطة البداية + الصوت + GPS + لوكيشن خارجي */}
        <div className='space-y-1.5'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <label className='text-xs font-bold text-slate-200'>
              مكان التحرك / الاستلام
            </label>

            <div className='flex flex-wrap items-center gap-1.5'>
              <button
                type='button'
                onClick={() => {
                  setExternalLocationNotice(null);
                  handleAttachCurrentLocation();
                }}
                disabled={isLocatingPickup}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                  pickupCoords
                    ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                    : 'bg-blue-500/15 hover:bg-blue-500/25 border-blue-400/30 text-blue-200'
                }`}
                title='إرفاق موقعك الحالي على الخريطة للسائق'
              >
                <MapPin className='w-3.5 h-3.5' />
                <span>
                  {isLocatingPickup
                    ? 'جاري تحديد موقعك...'
                    : pickupCoords
                      ? 'تم إرفاق موقعك'
                      : 'موقعي (GPS)'}
                </span>
              </button>

              <VoiceInputButton
                onTranscript={(txt) =>
                  setPickupAddress((prev) => (prev ? `${prev} - ${txt}` : txt))
                }
              />
            </div>
          </div>

          <input
            type='text'
            required
            value={pickupAddress}
            onChange={(e) => setPickupAddress(e.target.value)}
            placeholder='مثال: بجوار المسجد الكبير أو اسم الشارع'
            className='w-full px-3.5 py-2.5 rounded-xl bg-slate-900/75 border border-slate-400/20 text-white text-sm outline-none focus:border-blue-400/60'
          />

          {/* خانة لصق لينك لوكيشن خارجي من الواتس أو الخرائط */}
          {/* <div className='p-2.5 rounded-xl bg-slate-900/60 border border-slate-400/15 space-y-2'>
            <div className='flex items-center justify-between gap-2'>
              <span className='inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-300'>
                <span>
                  لوكيشن شخص آخر من الواتس (الصق اللينك أو الإحداثيات)
                </span>
                <span className='px-1.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[10px] font-bold'>
                  اختياري
                </span>
              </span>
              {externalLocationInput ? (
                <button
                  type='button'
                  onClick={() => {
                    setExternalLocationInput('');
                    setExternalLocationNotice(null);
                  }}
                  className='text-[11px] text-slate-400 hover:text-rose-300 font-semibold cursor-pointer'
                >
                  مسح
                </button>
              ) : null}
            </div>

            <div className='flex items-center gap-1.5'>
              <input
                type='text'
                value={externalLocationInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setExternalLocationInput(val);
                  const autoParsed = parseExternalLocation(val);
                  if (autoParsed) {
                    setPickupCoords(autoParsed);
                    setLocationNotice(null);
                    setExternalLocationNotice(
                      'تم استخراج الإحداثيات من اللينك وربطها بالطلب.',
                    );
                  } else if (externalLocationNotice) {
                    setExternalLocationNotice(null);
                  }
                }}
                placeholder='الصق لينك الموقع هنا...'
                className='flex-1 px-3 py-2 rounded-lg bg-slate-950/70 border border-slate-400/20 text-white text-xs outline-none focus:border-emerald-400/60'
              />
              <button
                type='button'
                onClick={() =>
                  resolveExternalLocation({
                    currentInput: externalLocationInput,
                    setCoords: setPickupCoords,
                    setAddress: setPickupAddress,
                    setNotice: setExternalLocationNotice,
                    clearOppositeNotice: () => setLocationNotice(null),
                    targetLabel: 'التحرك',
                  })
                }
                className='px-3 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-xs font-bold shrink-0 cursor-pointer transition'
              >
                اعتماد
              </button>
            </div>

            {externalLocationNotice ? (
              <p className='text-[11px] text-emerald-300/90'>
                {externalLocationNotice}
              </p>
            ) : null}
          </div> */}

          {/* ========================== */}
          {/* ========================== */}
          {/* ========================== */}
          {/* ========================== */}
          {/* ========================== */}
          {/* ========================== */}
          {/* زرار فتح الخريطة لنقطة البداية */}
          {/* <button
            type='button'
            onClick={() => setMapModalTarget('pickup')}
            className='inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-500/15 border border-blue-400/30 text-blue-300 hover:bg-blue-500/25 text-[11px] font-bold cursor-pointer'
          >
            <MapPin className='w-3.5 h-3.5' />
            <span>
              {pickupCoords ? 'تم تحديد الموقع ✓' : 'تحديد من الخريطة'}
            </span>
          </button> */}
          {/* ========================== */}
          {/* ========================== */}
          {/* ========================== */}
          {/* ========================== */}
          {/* ========================== */}

          {/* شارة تأكيد تحديد الموقع مع رابط المعاينة على الخريطة */}
          {pickupCoords ? (
            <div className='space-y-1.5 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-400/25 text-[11px] text-emerald-200'>
              <div className='flex items-center justify-between gap-2'>
                <span className='font-bold'>
                  تم تحديد موقعك بنجاح — اضغط على الخريطة لمراجعته
                </span>
                <button
                  type='button'
                  onClick={() => {
                    setPickupCoords(null);
                    setLocationNotice(null);
                    setExternalLocationNotice(null);
                  }}
                  className='shrink-0 inline-flex items-center gap-0.5 text-rose-300 hover:text-rose-200 font-bold cursor-pointer'
                  title='إزالة الموقع المرفق'
                >
                  <X className='w-3.5 h-3.5' />
                  <span>إلغاء</span>
                </button>
              </div>

              <div className='flex flex-wrap items-center justify-between gap-2 text-slate-300'>
                <span>اكتب اسم الشارع أو معلم قريب لتسهيل الوصول.</span>
                <a
                  href={`https://maps.google.com/?q=${pickupCoords.lat},${pickupCoords.lng}`}
                  target='_blank'
                  rel='noopener noreferrer'
                  className='text-emerald-300 underline font-bold hover:text-emerald-200'
                >
                  راجع موقعك على الخريطة
                </a>
              </div>
            </div>
          ) : null}

          {locationNotice ? (
            <p className='text-[11px] text-amber-300/90 px-1'>
              {locationNotice}
            </p>
          ) : null}
        </div>
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* نقطة الوصول + الصوت + لوكيشن خارجي */}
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
            className='w-full px-3.5 py-2.5 rounded-xl bg-slate-900/75 border border-slate-400/20 text-white text-sm outline-none focus:border-blue-400/60'
          />

          {/* خانة لصق لينك لوكيشن نقطة النهاية من الواتس أو الخرائط */}
          {/* <div className='p-2.5 rounded-xl bg-slate-900/60 border border-slate-400/15 space-y-2'>
            <div className='flex items-center justify-between gap-2'>
              <span className='inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-300'>
                <span>لوكيشن نقطة النهاية من الواتس (الصق اللينك أو الإحداثيات)</span>
                <span className='px-1.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[10px] font-bold'>
                  اختياري
                </span>
              </span>
              {externalDropoffInput ? (
                <button
                  type='button'
                  onClick={() => {
                    setExternalDropoffInput('');
                    setExternalDropoffNotice(null);
                  }}
                  className='text-[11px] text-slate-400 hover:text-rose-300 font-semibold cursor-pointer'
                >
                  مسح
                </button>
              ) : null}
            </div>

            <div className='flex items-center gap-1.5'>
              <input
                type='text'
                value={externalDropoffInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setExternalDropoffInput(val);
                  const autoParsed = parseExternalLocation(val);
                  if (autoParsed) {
                    setDropoffCoords(autoParsed);
                    setExternalDropoffNotice(
                      'تم استخراج إحداثيات نقطة النهاية وربطها بالطلب.',
                    );
                  } else if (externalDropoffNotice) {
                    setExternalDropoffNotice(null);
                  }
                }}
                placeholder='الصق لينك موقع نقطة النهاية هنا...'
                className='flex-1 px-3 py-2 rounded-lg bg-slate-950/70 border border-slate-400/20 text-white text-xs outline-none focus:border-emerald-400/60'
              />
              <button
                type='button'
                onClick={() =>
                  resolveExternalLocation({
                    currentInput: externalDropoffInput,
                    setCoords: setDropoffCoords,
                    setAddress: setDropoffAddress,
                    setNotice: setExternalDropoffNotice,
                    targetLabel: 'نقطة النهاية',
                  })
                }
                className='px-3 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-xs font-bold shrink-0 cursor-pointer transition'
              >
                اعتماد
              </button>
            </div>

            {externalDropoffNotice ? (
              <p className='text-[11px] text-emerald-300/90'>
                {externalDropoffNotice}
              </p>
            ) : null}
          </div> */}

          {/* شارة تأكيد لوكيشن نقطة النهاية مع رابط المعاينة على الخريطة */}
          {dropoffCoords ? (
            <div className='space-y-1.5 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-400/25 text-[11px] text-emerald-200'>
              <div className='flex items-center justify-between gap-2'>
                <span className='font-bold'>
                  تم إرفاق لوكيشن نقطة النهاية بنجاح
                </span>
                <button
                  type='button'
                  onClick={() => {
                    setDropoffCoords(null);
                    setExternalDropoffNotice(null);
                  }}
                  className='shrink-0 inline-flex items-center gap-0.5 text-rose-300 hover:text-rose-200 font-bold cursor-pointer'
                  title='إزالة لوكيشن نقطة النهاية'
                >
                  <X className='w-3.5 h-3.5' />
                  <span>إلغاء</span>
                </button>
              </div>

              <div className='flex flex-wrap items-center justify-between gap-2 text-slate-300'>
                <span>اكتب اسم المكان أو معلم قريب لتوضيح نقطة النهاية.</span>
                <a
                  href={`https://maps.google.com/?q=${dropoffCoords.lat},${dropoffCoords.lng}`}
                  target='_blank'
                  rel='noopener noreferrer'
                  className='text-emerald-300 underline font-bold hover:text-emerald-200'
                >
                  راجع نقطة النهاية على الخريطة
                </a>
              </div>
            </div>
          ) : null}

          {/* معالم القرية السريعة */}
          {landmarks.length > 0 ? (
            <div className='flex flex-wrap items-center gap-1.5 pt-1'>
              <span className='text-[11px] text-slate-400'>معالم سريعة:</span>
              {landmarks.map((lm) => (
                <button
                  key={lm}
                  type='button'
                  onClick={() => setDropoffAddress(lm)}
                  className='px-2.5 py-1 rounded-lg bg-white/10 hover:bg-purple-500/25 border border-white/10 text-[11px] text-slate-200 cursor-pointer'
                >
                  {lm}
                </button>
              ))}
            </div>
          ) : null}
        </div>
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

        {/* توقيت الطلب: دلوقتي حالاً أو حجز مسبق */}
        <div className='space-y-2 rounded-2xl bg-slate-900/55 border border-slate-400/15 p-3'>
          <div className='flex items-center justify-between gap-2'>
            <label className='text-xs font-bold text-slate-200 flex items-center gap-1.5'>
              <Clock className='w-3.5 h-3.5 text-blue-400' />
              <span>موعد تحرك السائق</span>
            </label>
            <span className='text-[11px] text-slate-400'>
              {bookingTiming === 'now' ? 'تحرك فوري' : 'حجز مسبق للسائق'}
            </span>
          </div>

          <div className='grid grid-cols-2 gap-2'>
            <button
              type='button'
              onClick={() => setBookingTiming('now')}
              className={`py-2 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                bookingTiming === 'now'
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                  : 'bg-slate-900/70 border-slate-400/20 text-slate-300 hover:bg-slate-800/70'
              }`}
            >
              دلوقتي حالاً
            </button>

            <button
              type='button'
              onClick={() => setBookingTiming('scheduled')}
              className={`py-2 px-3 rounded-xl border text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                bookingTiming === 'scheduled'
                  ? 'bg-blue-500/20 border-blue-400/50 text-blue-200'
                  : 'bg-slate-900/70 border-slate-400/20 text-slate-300 hover:bg-slate-800/70'
              }`}
            >
              <CalendarClock className='w-3.5 h-3.5' />
              <span>حجز لوقت تاني</span>
            </button>
          </div>
          {/* ================== */}
          {/* ================== */}
          {/* ================== */}

          {bookingTiming === 'scheduled' ? (
            <div className='space-y-2.5 pt-2 border-t border-slate-400/15'>
              <div className='grid grid-cols-2 gap-2'>
                {/* اختيار اليوم */}
                <div className='flex rounded-xl bg-slate-950/70 p-1 border border-slate-400/15'>
                  <button
                    type='button'
                    onClick={() => setScheduledDay('today')}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      scheduledDay === 'today'
                        ? 'bg-blue-500/25 text-blue-200'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    النهاردة
                  </button>
                  <button
                    type='button'
                    onClick={() => setScheduledDay('tomorrow')}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      scheduledDay === 'tomorrow'
                        ? 'bg-blue-500/25 text-blue-200'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    بكرة
                  </button>
                </div>
                {/* ====== */}
                {/* ====== */}
                {/* ====== */}
                {/* ====== */}
                {/* اختيار الساعة بنظام 12 ساعة (ص / م) */}
                {(() => {
                  const [rawH, rawM] = scheduledTime.split(':').map(Number);
                  const safeH24 = Number.isNaN(rawH) ? 7 : rawH;
                  const safeM = Number.isNaN(rawM) ? 0 : rawM;
                  const period: 'AM' | 'PM' = safeH24 >= 12 ? 'PM' : 'AM';
                  const hour12 = safeH24 % 12 === 0 ? 12 : safeH24 % 12;

                  const updateTime12 = (
                    newH12: number,
                    newM: number,
                    newPeriod: 'AM' | 'PM',
                  ) => {
                    let h24 = newH12 % 12;
                    if (newPeriod === 'PM') h24 += 12;
                    const formatted = `${String(h24).padStart(2, '0')}:${String(newM).padStart(2, '0')}`;
                    setScheduledTime(formatted);
                  };

                  const hourOptions: NiceSelectOption<number>[] = [
                    12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
                  ].map((h) => ({
                    value: h,
                    label: String(h),
                  }));

                  const minuteOptions: NiceSelectOption<number>[] = [
                    0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55,
                  ].map((m) => ({
                    value: m,
                    label: String(m).padStart(2, '0'),
                  }));

                  const periodOptions: NiceSelectOption<'AM' | 'PM'>[] = [
                    { value: 'AM', label: 'ص', hint: 'صباحاً' },
                    { value: 'PM', label: 'م', hint: 'مساءً' },
                  ];

                  return (
                    <div className='inline-flex items-center gap-1 sm:gap-1.5 bg-slate-950/70 border border-slate-400/20 rounded-xl px-1.5 sm:px-2 py-1 w-fit max-w-full'>
                      {/* الساعة */}
                      <NiceSelect<number>
                        value={hour12}
                        onChange={(nextH) => updateTime12(nextH, safeM, period)}
                        options={hourOptions}
                        title='اختر الساعة'
                        align='right'
                        buttonClassName='!px-1.5 sm:!px-2 !py-0.5 sm:!py-1 !gap-1 !rounded-lg !bg-transparent !border-transparent hover:!bg-slate-800/80 text-[11px] sm:text-xs font-bold text-white'
                      />

                      <span className='text-slate-400 font-bold text-[11px] sm:text-xs select-none'>
                        :
                      </span>

                      {/* الدقائق */}
                      <NiceSelect<number>
                        value={safeM}
                        onChange={(nextM) =>
                          updateTime12(hour12, nextM, period)
                        }
                        options={minuteOptions}
                        title='اختر الدقائق'
                        align='right'
                        buttonClassName='!px-1.5 sm:!px-2 !py-0.5 sm:!py-1 !gap-1 !rounded-lg !bg-transparent !border-transparent hover:!bg-slate-800/80 text-[11px] sm:text-xs font-bold text-white'
                      />

                      {/* صباحاً / مساءً */}
                      <NiceSelect<'AM' | 'PM'>
                        value={period}
                        onChange={(nextP) => updateTime12(hour12, safeM, nextP)}
                        options={periodOptions}
                        title='اختر صباحاً أو مساءً'
                        align='left'
                        buttonClassName='!px-1.5 sm:!px-2 !py-0.5 sm:!py-1 !gap-0.5 sm:!gap-1 !rounded-lg !bg-slate-900 !border-blue-400/25 text-[11px] sm:text-xs font-bold text-blue-200 shrink-0'
                      />
                    </div>
                  );
                })()}
                {/* ========== */}
                {/* ========== */}
                {/* ========== */}
                {/* ========== */}
                {/* ========== */}
                {/* ========== */}
                {/* ========== */}
                {/* ========== */}
                {/* ========== */}
              </div>

              {/* اختصارات مواعيد سريعة للقرى */}
              <div className='flex flex-wrap items-center gap-1.5'>
                <span className='text-[11px] text-slate-400'>
                  مواعيد سريعة:
                </span>
                {[
                  { label: '7:00 ص (مدارس / شغل)', val: '07:00' },
                  { label: 'وقت آخر', val: '14:00' },
                ].map((preset) => {
                  const isActive =
                    preset.val === '07:00'
                      ? scheduledTime === '07:00'
                      : scheduledTime !== '07:00';

                  return (
                    <button
                      key={preset.val}
                      type='button'
                      onClick={() => setScheduledTime(preset.val)}
                      className={`px-2 py-1 rounded-lg border text-[11px] cursor-pointer transition ${
                        isActive
                          ? 'bg-blue-500/25 border-blue-400/40 text-blue-200 font-bold'
                          : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {(() => {
                const preview = buildScheduledIsoAndLabel(
                  scheduledDay,
                  scheduledTime,
                );
                if (!preview) return null;

                if (preview.isPastOrTooSoon) {
                  return (
                    <p className='text-[11px] text-amber-300 leading-relaxed font-medium'>
                      أقل وقت للحجز المسبق هو بعد 30 دقيقة من الآن. لو محتاج
                      تحرك سريع اختر <strong>دلوقتي حالاً</strong>.
                    </p>
                  );
                }

                return (
                  <p className='text-[11px] text-slate-300 leading-relaxed'>
                    يظهر للسائقين فوراً كـ{' '}
                    <strong className='text-blue-300'>حجز مسبق</strong> لـ{' '}
                    <strong className='text-white'>{preview.label}</strong>. ولو
                    محدش قبل الطلب، تنتهي صلاحيته تلقائياً{' '}
                    <strong className='text-amber-300'>
                      {preview.expiryLabel} (قبل الميعاد بـ{' '}
                      {preview.bufferMinutes} د)
                    </strong>{' '}
                    عشان نبلغك بدري.
                  </p>
                );
              })()}
            </div>
          ) : null}
          {/* ================== */}
          {/* ================== */}
        </div>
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
        {/* السعر المقترح والتسعير الاسترشادي */}
        <div className='space-y-1.5'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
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

          <div className='flex items-center gap-2'>
            <button
              type='button'
              onClick={() => handleStepPrice(-5)}
              disabled={Number(offeredPrice) <= minAllowedPrice}
              className='shrink-0 px-3 py-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700/90 disabled:opacity-40 disabled:pointer-events-none border border-slate-400/20 text-slate-100 text-xs sm:text-sm font-extrabold transition cursor-pointer'
              title='تقليل 5 جنيه'
            >
              -5 ج
            </button>

            <input
              type='number'
              inputMode='numeric'
              required
              min={minAllowedPrice}
              max={maxAllowedPrice}
              value={offeredPrice}
              onChange={(e) => {
                const cleanedText = convertArabicDigitsToEnglish(
                  e.target.value,
                );
                setOfferedPrice(
                  cleanedText === ''
                    ? ('' as unknown as number)
                    : Number(cleanedText),
                );
              }}
              onBlur={() => {
                setOfferedPrice(clampPriceToVillage(Number(offeredPrice)));
              }}
              className='w-full px-3.5 py-2.5 rounded-xl bg-slate-900/75 border border-slate-400/20 text-white text-base font-extrabold text-center outline-none focus:border-emerald-400/60'
            />

            <button
              type='button'
              onClick={() => handleStepPrice(5)}
              disabled={Number(offeredPrice) >= maxAllowedPrice}
              className='shrink-0 px-3 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 disabled:pointer-events-none border border-emerald-400/30 text-emerald-200 text-xs sm:text-sm font-extrabold transition cursor-pointer'
              title='زيادة 5 جنيه'
            >
              +5 ج
            </button>

            <button
              type='button'
              onClick={handleVoicePriceInput}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-bold transition cursor-pointer ${
                isListeningPrice
                  ? 'bg-rose-500/20 border-rose-400/50 text-rose-200 animate-pulse'
                  : 'bg-blue-500/15 hover:bg-blue-500/25 border-blue-400/30 text-blue-200'
              }`}
              title='نطق السعر بالعربي'
            >
              <Mic className='w-4 h-4' />
              <span className='hidden sm:inline'>
                {isListeningPrice ? 'جاري الاستماع...' : 'صوت'}
              </span>
            </button>
          </div>
        </div>
        {/* ================== */}
        {/* ================== */}
        {/* ================== */}

        <div className='p-3.5 rounded-xl bg-gradient-to-r from-emerald-500/10 via-cyan-500/10 to-blue-500/10 border border-cyan-400/25 text-xs text-slate-200 flex items-center gap-2.5 shadow-sm shadow-cyan-950/20'>
          <ShieldCheck className='w-4 h-4 text-emerald-400 shrink-0' />
          <span className='leading-relaxed'>
            سيتم توليد{' '}
            <strong className='text-amber-300 font-bold'>
              كود أمان واحد من 4 أرقام
            </strong>{' '}
            تلقائياً؛ لا تنسَ حفظه وإعطاءه للسائق لأنه مطلوب لإنهاء الرحلة.
          </span>
        </div>

        {/* ================== */}
        {/* ================== */}
        {/* ================== */}
        {/* ================== */}
        {/* ================== */}
        {/* ================== */}
        {rideType !== 'home_orders' && rideType !== 'parcel' && (
          <CollapsibleSection
            title='خيارات إضافية (ذهاب وعودة، الفكة، اطلب لغيرك)'
            subtitle='اختياري — حدد العودة والانتظار، الفكة، أو اطلب لشخص آخر'
            badgeText='Options'
            accentColor='purple'
          >
            <div className='space-y-4 pt-2'>
              {/* 1. ذهاب فقط أو ذهاب وعودة + تحديد الانتظار */}
              <div className='space-y-2'>
                <label className='text-xs font-bold text-slate-200 flex items-center gap-1.5'>
                  <Repeat className='w-4 h-4 text-purple-300' />
                  <span>نظام الرحلة والانتظار</span>
                </label>

                <div className='grid grid-cols-2 gap-2 text-xs'>
                  <button
                    type='button'
                    onClick={() => {
                      setIsRoundTrip(false);
                      setHasWait(false);
                    }}
                    className={`py-2 px-3 rounded-xl font-bold border cursor-pointer ${
                      !isRoundTrip
                        ? 'bg-blue-600/30 border-blue-400 text-white'
                        : 'bg-slate-900/60 border-slate-400/20 text-slate-300'
                    }`}
                  >
                    ذهاب فقط
                  </button>
                  <button
                    type='button'
                    onClick={() => setIsRoundTrip(true)}
                    className={`py-2 px-3 rounded-xl font-bold border cursor-pointer ${
                      isRoundTrip
                        ? 'bg-purple-600/30 border-purple-400 text-white'
                        : 'bg-slate-900/60 border-slate-400/20 text-slate-300'
                    }`}
                  >
                    ذهاب وعودة
                  </button>
                </div>

                {isRoundTrip ? (
                  <div className='p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2.5 text-xs'>
                    <p className='text-[11px] font-bold text-slate-300'>
                      حدد مدة انتظار السائق قبل العودة (اختياري):
                    </p>

                    <div className='flex flex-wrap items-center gap-2'>
                      {/* بوكس بدون انتظار */}
                      <button
                        type='button'
                        onClick={() => {
                          setHasWait(false);
                          setWaitMinutes(0);
                        }}
                        className={`px-3 py-1.5 rounded-lg font-bold border cursor-pointer transition ${
                          !hasWait || waitMinutes === 0
                            ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                            : 'bg-slate-900 text-slate-200 border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        بدون انتظار
                      </button>

                      {/* بوكس انتظار 10 دقائق */}
                      <button
                        type='button'
                        onClick={() => {
                          setHasWait(true);
                          setWaitMinutes(10);
                        }}
                        className={`px-3 py-1.5 rounded-lg font-bold border cursor-pointer transition ${
                          hasWait && waitMinutes === 10
                            ? 'bg-amber-500 text-slate-950 border-amber-300'
                            : 'bg-slate-900 text-slate-200 border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        انتظار 10 دقائق
                      </button>

                      {/* إدخال عدد دقائق مخصص ظاهر دائماً */}
                      <div className='flex items-center gap-1.5'>
                        <input
                          type='number'
                          min={0}
                          max={180}
                          placeholder='0'
                          value={hasWait && waitMinutes > 0 ? waitMinutes : ''}
                          onChange={(e) => {
                            const val = Math.min(
                              180,
                              Math.max(0, Number(e.target.value) || 0),
                            );
                            setWaitMinutes(val);
                            setHasWait(val > 0);
                          }}
                          className={`w-20 px-2.5 py-1.5 rounded-lg bg-slate-900 border font-bold text-center transition ${
                            hasWait && waitMinutes > 0 && waitMinutes !== 10
                              ? 'border-amber-400 text-amber-200'
                              : 'border-slate-700 text-white'
                          }`}
                        />
                        <span className='text-slate-300'>دقيقة</span>
                      </div>
                    </div>

                    <p className='text-[11px] text-slate-400'>
                      {hasWait && waitMinutes > 0
                        ? `ذهاب وعودة مع انتظار ${waitMinutes} دقيقة.`
                        : 'ذهاب وعودة بدون انتظار.'}
                    </p>
                  </div>
                ) : null}
              </div>

              {/* 2. توضيح الفكة المسبقة للسائق بالعربي */}
              <div className='space-y-1.5'>
                <label className='text-xs font-bold text-slate-200 flex items-center gap-1.5'>
                  <Coins className='w-4 h-4 text-amber-300' />
                  <span>توضيح الفكة المسبقة للسائق</span>
                </label>
                <div className='grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px]'>
                  {[
                    'معايا فكة مضبوطة',
                    'محتاج فكة من 50 جنيه',
                    'محتاج فكة من 100 جنيه',
                    'محتاج فكة من 200 جنيه',
                  ].map((label) => (
                    <button
                      key={label}
                      type='button'
                      onClick={() => setChangeNote(label)}
                      className={`py-1.5 px-2 rounded-lg font-bold border cursor-pointer transition ${
                        changeNote === label
                          ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                          : 'bg-slate-900/60 border-slate-400/20 text-slate-300 hover:border-slate-400/40'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3. اطلب لغيرك */}
              <div className='space-y-2 pt-2 border-t border-slate-400/15'>
                <label className='flex items-center gap-2.5 text-xs sm:text-sm text-slate-100 font-bold cursor-pointer'>
                  <input
                    type='checkbox'
                    checked={forSomeoneElse}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setForSomeoneElse(checked);
                      if (!checked) {
                        setNameError(null);
                        setPhoneError(null);
                        setContactNotice(null);
                      }
                    }}
                    className='w-4 h-4 accent-blue-500'
                  />
                  <UserPlus className='w-4 h-4 text-blue-300' />
                  <span>اطلب لغيرك (شخص آخر لا يملك إنترنت)</span>
                </label>
                {/* === */}
                {/* === */}
                {/* === */}
                {/* === */}
                {/* === */}
                {/* === */}
                {/* === */}
                {/* === */}
                {forSomeoneElse ? (
                  <div className='space-y-2.5 pt-1'>
                    <div className='grid grid-cols-1 sm:grid-cols-2 gap-3'>
                      <div className='space-y-1.5'>
                        <div className='relative'>
                          <input
                            type='text'
                            required={forSomeoneElse}
                            value={beneficiaryName}
                            onChange={(e) => {
                              const val = e.target.value;
                              setBeneficiaryName(val);
                              if (nameError) {
                                const check = validateBeneficiaryName(val);
                                setNameError(
                                  check.isValid ? null : check.error,
                                );
                              }
                            }}
                            onBlur={() => {
                              const check =
                                validateBeneficiaryName(beneficiaryName);
                              setNameError(check.isValid ? null : check.error);
                            }}
                            placeholder='اسم المستفيد أو صفة عامة (مثال: راكب أساسي)'
                            className={`w-full px-3 pe-8 py-2 rounded-xl bg-slate-900/75 border text-white text-xs sm:text-sm outline-none transition ${
                              nameError
                                ? 'border-rose-400/80 focus:border-rose-400'
                                : 'border-slate-400/20 focus:border-blue-400'
                            }`}
                          />

                          {beneficiaryName ? (
                            <button
                              type='button'
                              onClick={() => {
                                setBeneficiaryName('');
                                setNameError(null);
                              }}
                              title='مسح الاسم'
                              className='absolute inset-y-0 end-2 flex items-center text-slate-400 hover:text-rose-300 cursor-pointer'
                            >
                              <X className='w-3.5 h-3.5' />
                            </button>
                          ) : null}
                        </div>

                        {/* اختيارات سريعة للحفاظ على الخصوصية */}
                        <div className='flex flex-wrap items-center gap-1.5 pt-0.5'>
                          {['راكب أساسي', 'ضيف العائلة', 'فرد من الأسرة'].map(
                            (presetLabel) => {
                              const isSelected =
                                beneficiaryName.trim() === presetLabel;
                              return (
                                <button
                                  key={presetLabel}
                                  type='button'
                                  onClick={() => {
                                    setBeneficiaryName(presetLabel);
                                    const check =
                                      validateBeneficiaryName(presetLabel);
                                    setNameError(
                                      check.isValid ? null : check.error,
                                    );
                                  }}
                                  className={`px-2 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                                    isSelected
                                      ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                                      : 'bg-slate-800/70 hover:bg-blue-500/20 border-slate-400/20 text-slate-300'
                                  }`}
                                >
                                  {presetLabel}
                                </button>
                              );
                            },
                          )}
                        </div>

                        {nameError ? (
                          <p className='text-[11px] text-rose-300 px-1'>
                            {nameError}
                          </p>
                        ) : null}
                      </div>

                      <div className='space-y-1.5'>
                        <div className='flex items-center gap-1.5'>
                          <input
                            type='tel'
                            inputMode='numeric'
                            dir='ltr'
                            required={forSomeoneElse}
                            maxLength={11}
                            value={beneficiaryPhone}
                            onChange={(e) => {
                              const normalized = normalizePhoneDigits(
                                e.target.value,
                              );
                              setBeneficiaryPhone(normalized);
                              if (phoneError) {
                                const check = validateEgyptianPhone(normalized);
                                setPhoneError(
                                  check.isValid ? null : check.error,
                                );
                              }
                            }}
                            onBlur={() => {
                              const check =
                                validateEgyptianPhone(beneficiaryPhone);
                              setPhoneError(check.isValid ? null : check.error);
                            }}
                            placeholder='010xxxxxxxx'
                            className={`w-full px-3 py-2 rounded-xl bg-slate-900/75 border text-white text-xs sm:text-sm text-right outline-none transition ${
                              phoneError
                                ? 'border-rose-400/80 focus:border-rose-400'
                                : 'border-slate-400/20 focus:border-blue-400'
                            }`}
                          />

                          <button
                            type='button'
                            onClick={handlePickContact}
                            title='اختيار من جهات الاتصال'
                            className='shrink-0 inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-blue-500/15 hover:bg-blue-500/25 border border-blue-400/30 text-blue-200 text-xs font-medium transition cursor-pointer'
                          >
                            <Contact className='w-4 h-4' />
                            <span className='hidden sm:inline'>
                              جهات الاتصال
                            </span>
                          </button>
                        </div>

                        {/* آخر المستفيدين المحفوظين محلياً */}
                        {recentBeneficiaries.length > 0 ? (
                          <div className='flex flex-wrap items-center gap-1 pt-0.5'>
                            <span className='text-[9px] text-slate-400'>
                              الأخيرة:
                            </span>
                            {recentBeneficiaries.map((item) => (
                              <div
                                key={item.phone}
                                className='inline-flex items-center gap-0.5 rounded bg-slate-800/75 border border-slate-600/40 ps-1.5 pe-0.5 py-[1px] text-[9px] leading-tight text-slate-200'
                              >
                                <button
                                  type='button'
                                  onClick={() => {
                                    setBeneficiaryName(item.name);
                                    setBeneficiaryPhone(item.phone);
                                    setNameError(null);
                                    setPhoneError(null);
                                    setContactNotice(null);
                                  }}
                                  title={`${item.name} - ${item.phone}`}
                                  className='truncate max-w-[78px] hover:text-sky-300 cursor-pointer'
                                >
                                  {item.name} · {item.phone.slice(-4)}
                                </button>
                                <button
                                  type='button'
                                  onClick={() =>
                                    removeRecentBeneficiary(item.phone)
                                  }
                                  aria-label={`حذف ${item.name}`}
                                  title='حذف من القائمة'
                                  className='rounded p-[1px] text-slate-400 hover:bg-rose-500/20 hover:text-rose-300 cursor-pointer'
                                >
                                  <X className='w-2 h-2' />
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : null}

                        <p className='text-[11px] text-slate-400 px-1'>
                          يمكنك كتابة رقمك إذا لم ترغب في كتابة رقم المستفيد.
                        </p>

                        {phoneError ? (
                          <p className='text-[11px] text-rose-300 px-1'>
                            {phoneError}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    {contactNotice ? (
                      <p className='text-[11px] text-amber-300/90 px-1'>
                        {contactNotice}
                      </p>
                    ) : null}
                  </div>
                ) : null}
                {/* ==== */}
                {/* ==== */}
                {/* ==== */}
                {/* ==== */}
                {/* ==== */}
                {/* ==== */}
              </div>
            </div>
          </CollapsibleSection>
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
        <button
          type='submit'
          disabled={submitting || villages.length === 0}
          className='w-full py-3.5 rounded-2xl font-extrabold text-white bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500 disabled:border disabled:border-slate-700 disabled:cursor-not-allowed active:scale-[0.99] transition-all cursor-pointer text-base flex items-center justify-center gap-2 shadow-sm shadow-blue-950/40'
        >
          {submitting ? (
            <>
              <span>جاري إرسال الطلب...</span>
              <Loader2 className='w-5 h-5 shrink-0 animate-spin' />
            </>
          ) : (
            'إرسال الطلب الآن'
          )}
        </button>
      </form>
      {/* ================================== */}
      {/* ================================== */}
      {/* ================================== */}
      {/* ================================== */}
      {/* ================================== */}
      {/* ================================== */}

      {/* ================================== */}
      {/* ================================== */}
      {/* ================================== */}
      {/* ================================== */}
      {/* ================================== */}
      {/* ================================== */}
      {/* ================================== */}
      {/* ================================== */}
      {/* ================================== */}
      {/* ================================== */}
      {/* ================================== */}
      {/* ================================== */}
      {/* ================================== */}
      {/* ================================== */}
      {/* ================================== */}
      {/* ================================== */}
    </div>
  );
}

export default function NewOrderPage() {
  // ==================
  // ==================
  // ==================
  // ==================

  // ==================
  // ==================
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
