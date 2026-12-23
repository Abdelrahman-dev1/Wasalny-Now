'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import Link from 'next/link';
import {
  Truck,
  CheckCircle2,
  Clock,
  FileDown,
  QrCode,
  RefreshCw,
  Send,
  AlertTriangle,
  XCircle,
  MessageCircle,
  ArrowUp,
  Info,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  validateEgyptianNationalId,
  validateEgyptianPhone,
} from '@/lib/validators';
import {
  generateDriverArchivePdf,
  generatePrintableQrCardPdf,
  mergeAndCompressIdCard,
} from '@/lib/driver-docs';
import DriverLiveDispatch from '@/components/driver/DriverLiveDispatch';
import UnifiedAdBanner from '@/components/ads/UnifiedAdBanner';
import { NiceSelect } from '@/components/NiceSelect';

interface VillageOption {
  id: string;
  name: string;
  telegram_chat_id: string | null;
  telegram_group_url?: string | null;
}

type VehicleType = 'toktok' | 'motorcycle' | 'car';
type ApprovalStatus =
| 'pending'
  | 'approved'
  | 'rejected'
  | 'suspended'
  | 'blocked'
  | 'cancelled';

interface DriverRecord {
  id: string;
  village_id: string;
  national_id_last4: string;
  vehicle_type: VehicleType;
  vehicle_plate: string | null;
  approval_status: ApprovalStatus;
  subscription_active?: boolean;
  subscription_fee?: number;
  subscription_expires_at?: string | null;
  telegram_linked: boolean;
  telegram_connect_code: string | null;
  id_card_cloudinary_url: string | null;
  created_at: string;
}

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const MAX_RAW_FILE_SIZE_BYTES = 12 * 1024 * 1024; // 12MB لكل صورة قبل الضغط
const MAX_MERGED_BLOB_SIZE_BYTES = 6 * 1024 * 1024; // 6MB بعد الدمج والضغط

function formatDetailedError(err: unknown, fallbackMessage: string): string {
  if (!err || typeof err !== 'object') {
    return typeof err === 'string' && err.trim() ? err : fallbackMessage;
  }

  const e = err as {
    message?: string;
    code?: string;
    details?: string;
    hint?: string;
  };

  const parts = [
    e.message?.trim() || fallbackMessage,
    e.code ? `code=${e.code}` : null,
    e.details ? `details=${e.details}` : null,
    e.hint ? `hint=${e.hint}` : null,
  ].filter(Boolean);

  return parts.join(' | ');
}

function generateSecureConnectCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = 'DRV-';
  for (let i = 0; i < bytes.length; i += 1) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return code;
}

function validateCardImageFile(
  file: File | null,
  sideLabel: string,
): string | null {
  if (!file) {
    return `يجب إرفاق ${sideLabel}.`;
  }
  if (file.size <= 0 || file.size > MAX_RAW_FILE_SIZE_BYTES) {
    return `حجم ${sideLabel} يجب أن يكون أكبر من 0 وأقل من 12 ميجابايت.`;
  }
  if (file.type && !ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) {
    return `صيغة ${sideLabel} غير مدعومة؛ اختر صورة JPG أو PNG أو WEBP.`;
  }
  return null;
}











export default function DriverPortalPage() {
  const supabase = useMemo(() => createClient(), []);

  const [userId, setUserId] = useState<string | null>(null);
  const [userName, setUserName] = useState<string>('');
  const [userPhone, setUserPhone] = useState<string>('');
  const [villages, setVillages] = useState<VillageOption[]>([]);
  const [driver, setDriver] = useState<DriverRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // حقول التقديم
  const [villageId, setVillageId] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('toktok');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [frontCardFile, setFrontCardFile] = useState<File | null>(null);
  const [backCardFile, setBackCardFile] = useState<File | null>(null);
  const [mergedCardPreview, setMergedCardPreview] = useState<string | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============
  const [highlightedRideId, setHighlightedRideId] = useState<string | null>(
    null,
  );
  const hasScrolledToRideRef = useRef(false);
  // ==============
  // ==============
  // ==============
  // ==============
  const villageOptions = villages.map((v) => ({
    value: v.id,
    label: v.name,
  }));
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============
  const vehicleTypeOptions: Array<{ value: VehicleType; label: string }> = [
    { value: 'toktok', label: 'توك توك' },
    { value: 'motorcycle', label: 'موتوسيكل' },
    { value: 'car', label: 'سيارة' },
  ];
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============
  const [qrNoteOpen, setQrNoteOpen] = useState(false);
  // ==============
  // ==============
  const loadDriverData = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true);
      }

      setErrorMsg(null);
      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        const isMissingSession =
          authError?.name === 'AuthSessionMissingError' ||
          /auth session missing/i.test(authError?.message || '');

        if (authError && !isMissingSession) {
          console.error('Auth getUser error in loadDriverData:', authError);
          setErrorMsg(formatDetailedError(authError, 'تعذر التحقق من الجلسة.'));
          setUserId(null);
          setDriver(null);
          return;
        }

        if (!user) {
          setUserId(null);
          setDriver(null);
          return;
        }

        setUserId(user.id);

        const [profileRes, villagesRes, driverRes] = await Promise.all([
          supabase
            .from('profiles')
            .select('full_name, phone')
            .eq('id', user.id)
            .maybeSingle(),
          supabase
            .from('villages')
            .select('id, name, telegram_group_url, telegram_chat_id')
            .eq('is_active', true)
            .order('name', { ascending: true }),
          supabase
            .from('drivers')
            .select(
              'id, village_id, national_id_last4, vehicle_type, vehicle_plate, approval_status, subscription_active, subscription_fee, subscription_expires_at, telegram_linked, telegram_connect_code, id_card_cloudinary_url, created_at',
            )
            .eq('user_id', user.id)
            .maybeSingle(),
        ]);

        if (profileRes.error) {
          console.error('Profile fetch error:', profileRes.error);
        }
        if (villagesRes.error) {
          console.error('Villages fetch error:', villagesRes.error);
        }
        if (driverRes.error) {
          console.error('Driver row fetch error:', driverRes.error);
          setErrorMsg(
            formatDetailedError(driverRes.error, 'تعذر جلب بيانات السائق.'),
          );
          return;
        }

        const profile = profileRes.data;
        setUserName(
          profile?.full_name ||
            (user.user_metadata?.full_name as string | undefined) ||
            user.email?.split('@')[0] ||
            'Driver',
        );
        setUserPhone((prev) => profile?.phone || prev || '');

        const list = villagesRes.data || [];
        setVillages(list);
        setVillageId((prev) => {
          if (prev && list.some((v) => v.id === prev)) return prev;
          return list.length > 0 ? list[0].id : '';
        });

        const fetchedDriver = (driverRes.data as DriverRecord | null) || null;
        if (!fetchedDriver || fetchedDriver.approval_status === 'cancelled') {
          setDriver(null);
        } else {
          setDriver(fetchedDriver);
        }
      } catch (err) {
        console.error('Unexpected error in loadDriverData:', err);
        setErrorMsg(
          formatDetailedError(err, 'تعذر تحميل بيانات السائق حالياً.'),
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [supabase],
  );
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============

  useEffect(() => {
    let active = true;

    Promise.resolve().then(() => {
      if (active) {
        void loadDriverData(false);
      }
    });

    return () => {
      active = false;
    };
  }, [loadDriverData]);
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============
useEffect(() => {
  if (typeof window === 'undefined') return;
  const targetId = new URLSearchParams(window.location.search).get('rideId');
  if (!targetId) return;

  setHighlightedRideId(targetId);

  // نستنى لحظة بسيطة عشان الكروت تكون اترسمت في الصفحة
  const tryScroll = (attempts = 0) => {
    if (hasScrolledToRideRef.current) return;

    const el = document.getElementById(`ride-card-${targetId}`);
    if (el) {
      hasScrolledToRideRef.current = true;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    if (attempts < 10) {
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

  // ==============
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============

  // ==============
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============

  async function handleCardFilesChange(
    nextFront: File | null,
    nextBack: File | null,
  ) {
    setFrontCardFile(nextFront);
    setBackCardFile(nextBack);
    setErrorMsg(null);

    if (!nextFront || !nextBack) {
      return;
    }

    const frontErr = validateCardImageFile(nextFront, 'صورة وجه البطاقة');
    if (frontErr) {
      setErrorMsg(frontErr);
      return;
    }

    const backErr = validateCardImageFile(nextBack, 'صورة ظهر البطاقة');
    if (backErr) {
      setErrorMsg(backErr);
      return;
    }

    try {
      const merged = await mergeAndCompressIdCard(nextFront, nextBack);
      setMergedCardPreview(merged.dataUrl);
    } catch (err) {
      console.error('mergeAndCompressIdCard preview error:', err);
      setErrorMsg(
        formatDetailedError(
          err,
          'تعذر دمج صورتي البطاقة؛ تأكد من اختيار صورتين واضحتين.',
        ),
      );
    }
  }

  async function hashNationalId(rawId: string): Promise<string> {
    const encoded = new TextEncoder().encode(rawId.trim());
    const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function uploadMergedToCloudinary(blob: Blob): Promise<string | null> {
    const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim();
    const preset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET?.trim();
    if (!cloudName || !preset) return null;

    if (blob.size <= 0 || blob.size > MAX_MERGED_BLOB_SIZE_BYTES) {
      return null;
    }

    try {
      const formData = new FormData();
      formData.append('file', blob, `driver-id-${Date.now()}.jpg`);
      formData.append('upload_preset', preset);

      const res = await fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
        {
          method: 'POST',
          body: formData,
        },
      );

      if (!res.ok) return null;
      const json = (await res.json()) as { secure_url?: string };
      const url = json.secure_url?.trim();
      if (!url || !url.startsWith('https://')) return null;
      return url;
    } catch {
      return null;
    }
  }

  async function handleSubmitApplication(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;

    setErrorMsg(null);
    setSuccessMsg(null);

    if (!userId) {
      setErrorMsg('يجب تسجيل الدخول أولاً.');
      return;
    }

    if (!villageId || !villages.some((v) => v.id === villageId)) {
      setErrorMsg('اختر القرية التي ستعمل بها.');
      return;
    }

    const cleanNationalId = nationalId.replace(/\D/g, '').trim();
    const nidCheck = validateEgyptianNationalId(cleanNationalId);
    if (!nidCheck.isValid || !nidCheck.last4) {
      setErrorMsg(nidCheck.error || 'الرقم القومي غير صحيح.');
      return;
    }

    const phoneCheck = validateEgyptianPhone(userPhone.trim());
    if (!phoneCheck.isValid || !phoneCheck.normalized) {
      setErrorMsg(phoneCheck.error || 'رقم الهاتف غير صحيح.');
      return;
    }

    const frontErr = validateCardImageFile(frontCardFile, 'صورة وجه البطاقة');
    if (frontErr) {
      setErrorMsg(frontErr);
      return;
    }

    const backErr = validateCardImageFile(backCardFile, 'صورة ظهر البطاقة');
    if (backErr) {
      setErrorMsg(backErr);
      return;
    }

    setSubmitting(true);
    try {
      const merged = await mergeAndCompressIdCard(
        frontCardFile as File,
        backCardFile as File,
      );
      setMergedCardPreview(merged.dataUrl);

      let cloudinaryUrl: string | null = null;
      try {
        cloudinaryUrl = await uploadMergedToCloudinary(merged.blob);
      } catch {
        cloudinaryUrl = null;
      }

      const nidHash = await hashNationalId(cleanNationalId);
      const connectCode = generateSecureConnectCode();
      const normalizedPlate = vehiclePlate.trim().slice(0, 32) || null;

      const { error: profileError } = await supabase
        .from('profiles')
        .update({ phone: phoneCheck.normalized, role: 'driver' })
        .eq('id', userId);

      if (profileError) {
        console.error('Profile update error:', profileError);
        setErrorMsg(
          formatDetailedError(
            profileError,
            'تعذر تحديث بيانات الملف الشخصي ورقم الهاتف.',
          ),
        );
        return;
      }

      const driverSelectColumns =
        'id, village_id, national_id_last4, vehicle_type, vehicle_plate, approval_status, telegram_linked, telegram_connect_code, id_card_cloudinary_url, created_at';

      // التحقق هل للمستخدم سجل سابق في جدول drivers (مثلاً بحالة cancelled أو rejected أو suspended)
      const { data: existingDriver, error: existingErr } = await supabase
        .from('drivers')
        .select('id, approval_status')
        .eq('user_id', userId)
        .maybeSingle();

      if (existingErr) {
        console.error('Existing driver check error:', existingErr);
        setErrorMsg(
          formatDetailedError(existingErr, 'تعذر التحقق من سجل السائق.'),
        );
        return;
      }

      let savedDriver: DriverRecord | null = null;

      const canResubmitExisting =
        Boolean(existingDriver) &&
        ['rejected', 'cancelled', 'suspended'].includes(
          String(existingDriver?.approval_status || '').toLowerCase(),
        );

      if (canResubmitExisting && existingDriver) {
        const { error: rpcError } = await supabase.rpc(
          'resubmit_driver_application',
          {
            p_village_id: villageId,
            p_national_id_hash: nidHash,
            p_national_id_last4: nidCheck.last4,
            p_vehicle_type: vehicleType,
            p_vehicle_plate: normalizedPlate,
            p_telegram_connect_code: connectCode,
            p_id_card_cloudinary_url: cloudinaryUrl,
          },
        );

        if (rpcError) {
          console.error('resubmit_driver_application RPC error:', rpcError);
          setErrorMsg(
            formatDetailedError(rpcError, 'تعذر إعادة إرسال طلب التقديم.'),
          );
          return;
        }

        const { data: refreshedDriver, error: refreshError } = await supabase
          .from('drivers')
          .select(driverSelectColumns)
          .eq('id', existingDriver.id)
          .single();

        if (refreshError || !refreshedDriver) {
          console.error('Refresh driver after resubmit error:', refreshError);
          setErrorMsg(
            formatDetailedError(
              refreshError,
              'تم تحديث الطلب ولكن تعذر جلب بياناته.',
            ),
          );
          return;
        }

        savedDriver = refreshedDriver as DriverRecord;
      } else {
        const { data: insertedDriver, error: insertError } = await supabase
          .from('drivers')
          .insert({
            user_id: userId,
            village_id: villageId,
            national_id_hash: nidHash,
            national_id_last4: nidCheck.last4,
            vehicle_type: vehicleType,
            vehicle_plate: normalizedPlate,
            approval_status: 'pending',
            is_available: false,
            telegram_connect_code: connectCode,
            id_card_cloudinary_url: cloudinaryUrl,
          })
          .select(driverSelectColumns)
          .single();

        if (insertError || !insertedDriver) {
          console.error('Insert driver error:', insertError);
          setErrorMsg(
            formatDetailedError(insertError, 'تعذر حفظ بيانات السائق.'),
          );
          return;
        }

        savedDriver = insertedDriver as DriverRecord;
      }

      // حفظ أو تحديث الرقم القومي الكامل في الجدول المنفصل المحمي للإدارة فقط
      if (cleanNationalId && savedDriver?.id) {
        const { error: nidSaveError } = await supabase
          .from('driver_national_ids')
          .upsert(
            {
              driver_id: savedDriver.id,
              user_id: userId,
              national_id_full: cleanNationalId,
            },
            { onConflict: 'driver_id' },
          );

        if (nidSaveError) {
          console.error(
            'Failed to save full national ID:',
            nidSaveError.message,
            nidSaveError.code,
            nidSaveError.details,
            nidSaveError.hint,
          );
        }
      }

      setNationalId('');
      setUserPhone(phoneCheck.normalized);

      const selectedVillageName =
        villages.find((v) => v.id === villageId)?.name || 'القرية';

      await generateDriverArchivePdf({
        driverId: savedDriver.id,
        fullName: userName,
        phone: phoneCheck.normalized,
        nationalIdLast4: nidCheck.last4,
        nationalIdFull: cleanNationalId,
        villageName: selectedVillageName,
        vehicleType,
        profileUrl: `${window.location.origin}/driver`,
        idCardDataUrl: merged.dataUrl,
      });

      setDriver(savedDriver);

      const baseSuccessMessage =
        'تم تسجيل طلبك بنجاح وتم تنزيل ملف الأرشيف. اضغط الآن على زر Telegram لربط حسابك وطلب الانضمام لجروب القرية.';

      if (!cloudinaryUrl) {
        setSuccessMsg(
          `${baseSuccessMessage} تنبيه: تم حفظ البيانات النصية وملف الـ PDF بنجاح، لكن تعذر رفع صورة البطاقة إلى Cloudinary (id_card_cloudinary_url محفوظ كـ null)؛ يرجى مراجعة إعدادات Upload Preset في Cloudinary.`,
        );
      } else {
        setSuccessMsg(baseSuccessMessage);
      }
    } catch (err) {
      console.error('Unexpected error in handleSubmitApplication:', err);
      setErrorMsg(
        formatDetailedError(err, 'حدث خطأ أثناء معالجة البيانات أو الصورة.'),
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelApplication() {
    if (!driver?.id || isCancelling) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (driver.approval_status === 'cancelled') {
      setDriver(null);
      return;
    }

    setIsCancelling(true);
    try {
      const { data: rpcData, error: rpcError } = await supabase.rpc(
        'cancel_driver_application',
      );

      if (rpcError) {
        console.error('RPC cancel_driver_application error:', {
          message: rpcError.message,
          code: rpcError.code,
          details: rpcError.details,
          hint: rpcError.hint,
          driverSnapshot: driver,
        });
        setErrorMsg(
          `فشل الإلغاء (RPC): ${formatDetailedError(rpcError, 'تعذر إلغاء الطلب.')}`,
        );
        return;
      }

      const { data: updatedRow, error: fetchError } = await supabase
        .from('drivers')
        .select('*')
        .eq('id', driver.id)
        .maybeSingle();

      if (fetchError) {
        console.error('Fetch cancelled driver error:', fetchError);
        setErrorMsg(
          `تم الإلغاء ولكن فشل جلب السجل: ${formatDetailedError(fetchError, 'تعذر جلب السجل.')}`,
        );
        return;
      }

      if (!updatedRow) {
        const debugInfo = `driver.id=${driver.id}, oldStatus=${driver.approval_status}, rpcData=${JSON.stringify(rpcData)}`;
        console.warn('No updatedRow returned after cancel:', {
          driver,
          rpcData,
        });
        setErrorMsg(
          `لم يتم العثور على طلب قابل للإلغاء بحالته الحالية (${debugInfo})`,
        );
        return;
      }

      const { data: nidRow, error: nidError } = await supabase
        .from('driver_national_ids')
        .select('national_id_full')
        .eq('driver_id', driver.id)
        .maybeSingle();

      if (nidError) {
        console.error('Failed to read national ID before archive:', nidError);
      }

      if (userId) {
        const { error: archiveError } = await supabase
          .from('driver_cancelled_applications')
          .insert({
            original_driver_id: driver.id,
            user_id: userId,
            village_id: driver.village_id,
            national_id_last4: driver.national_id_last4,
            national_id_full: nidRow?.national_id_full ?? null,
            vehicle_type: driver.vehicle_type,
            vehicle_plate: driver.vehicle_plate,
            id_card_cloudinary_url: driver.id_card_cloudinary_url,
            telegram_linked: driver.telegram_linked,
            cancelled_at: new Date().toISOString(),
            created_at: driver.created_at,
          });

        if (archiveError) {
          console.error('Failed to archive cancelled application:', {
            message: archiveError.message,
            code: archiveError.code,
            details: archiveError.details,
            hint: archiveError.hint,
          });
        }
      }

      if ((updatedRow as DriverRecord).approval_status === 'cancelled') {
        setDriver(null);
      } else {
        setDriver(updatedRow as DriverRecord);
      }
    } catch (err) {
      console.error('Unexpected error in handleCancelApplication:', err);
      setErrorMsg(formatDetailedError(err, 'خطأ غير متوقع أثناء الإلغاء.'));
    } finally {
      setIsCancelling(false);
    }
  }
  // ========
  // ========
  // ========
  // ========
  // ========
  const [justJoinedKey, setJustJoinedKey] = useState('');
  // ========
  // ========
  // ========
  // ========
  // ========
  // ========
  // ========
  // ========
  // ========
  // ========
  // ========
  // ========
  // ========
  // ========
  // ========
  // ========
  if (loading) {
    return (
      <div className='rounded-2xl glass-panel p-8 text-center text-slate-300 text-sm'>
        Loading Driver Portal...
      </div>
    );
  }

  if (!userId) {
    return (
      <div className='max-w-lg mx-auto rounded-3xl glass-panel p-8 text-center space-y-4'>
        <Truck className='w-10 h-10 text-emerald-400 mx-auto' />
        <h1 className='text-2xl font-extrabold text-white'>Driver Portal</h1>
        <p className='text-sm text-slate-300'>
          سجّل الدخول أولاً لتقديم طلب انضمام كسائق أو متابعة حالة حسابك
          واستقبال الطلبات.
        </p>
        <Link
          href='/login'
          className='inline-block px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition-colors'
        >
          Login
        </Link>
      </div>
    );
  }

  const currentVillageName =
    villages.find((v) => v.id === (driver?.village_id || villageId))?.name ||
    'القرية';
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  const activeVillageId = driver?.village_id || villageId;
  const selectedVillage = villages.find((v) => v.id === activeVillageId);
  const rawGroupUrl = (selectedVillage?.telegram_group_url || '').trim();
  const villageTelegramGroupUrl = /^https?:\/\/(t\.me|telegram\.me)\//i.test(
    rawGroupUrl,
  )
    ? rawGroupUrl
    : '';

  const telegramStorageKey =
    userId && activeVillageId
      ? `wasalny_tg_joined_${userId}_${activeVillageId}`
      : '';

  const telegramJoined = Boolean(
    telegramStorageKey &&
    (justJoinedKey === telegramStorageKey ||
      (typeof window !== 'undefined' &&
        window.localStorage.getItem(telegramStorageKey) === '1')),
  );
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============

  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  return (
    <div className='space-y-6'>
      {/* بانر إعلانات ورعاة بوابة السائق */}
      <UnifiedAdBanner placement='searching_orders' maxItems={10} />
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1 className='text-2xl sm:text-3xl font-extrabold text-white'>
            بوابة السائق
          </h1>
          <p className='text-sm text-slate-300'>
            إدارة حساب السائق، ربط الإشعارات، وطباعة بطاقة الكود الخاصة بالمكنة
            بتاعتك
          </p>
        </div>

        <div className='flex items-center gap-2'>
          <Link
            href='/track'
            className='px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-slate-100'
          >
            البروفايل ورحلاتي
          </Link>
          <button
            type='button'
            disabled={refreshing || submitting}
            onClick={() => loadDriverData(true)}
            className='px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-slate-100 flex items-center gap-1.5 cursor-pointer disabled:opacity-60'
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {errorMsg ? (
        <div
          role='alert'
          className='flex max-w-full items-start sm:items-center gap-2 rounded-xl bg-rose-950/60 border border-rose-500/45 px-2.5 py-2 sm:px-3.5 sm:py-2.5 text-[10px] sm:text-xs font-semibold leading-snug text-rose-200'
        >
          <AlertTriangle className='w-3.5 h-3.5 shrink-0 mt-0.5 sm:mt-0 text-rose-400' />
          <span className='min-w-0 flex-1 break-words'>{errorMsg}</span>
        </div>
      ) : null}
      {/* ================ */}

      {successMsg ? (
        <div
          role='status'
          className='flex max-w-full items-start sm:items-center gap-2 rounded-xl bg-emerald-950/60 border border-emerald-500/45 px-2.5 py-2 sm:px-3.5 sm:py-2.5 text-[10px] sm:text-xs font-semibold leading-snug text-emerald-200'
        >
          <CheckCircle2 className='w-3.5 h-3.5 shrink-0 mt-0.5 sm:mt-0 text-emerald-400' />
          <span className='min-w-0 flex-1 break-words'>{successMsg}</span>
        </div>
      ) : null}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {driver ? (
        <div className='rounded-2xl sm:rounded-3xl glass-panel p-3 sm:p-6 space-y-4 sm:space-y-5'>
          {/* =========== */}
          {/* =========== */}
          {/* =========== */}
          {/* =========== */}
          {/* =========== */}
          {/* =========== */}
          {/* =========== */}
          {/* =========== */}
          {/* =========== */}
          {/* =========== */}
          {/* =========== */}
          {/* =========== */}
          {/* =========== */}
          <div className='flex flex-col gap-2.5 border-b border-slate-400/15 pb-3 sm:flex-row sm:items-center sm:justify-between'>
            <div className='min-w-0 space-y-1.5'>
              <div className='flex flex-wrap items-center gap-1.5 sm:gap-2'>
                <h2 className='text-base sm:text-xl font-extrabold text-white'>
                  {userName}
                </h2>

                {driver.approval_status === 'approved' ? (
                  driver.subscription_active === false ? (
                    <div className='flex max-w-full items-start sm:items-center gap-1.5 rounded-xl border border-amber-500/45 bg-amber-950/55 px-2.5 py-1 sm:px-3 sm:py-1.5 text-[10px] sm:text-xs font-bold leading-snug text-amber-200'>
                      <span className='min-w-0 break-words'>
                        اشتراكك الشهري غير نشط حاليًا، يرجى دفع وتفعيل الاشتراك
                        والتواصل مع الإدارة لاستئناف العمل.
                      </span>
                    </div>
                  ) : (
                    // ===
                    // ===
                    // ===
                    // ===
                    <div className='flex max-w-full items-start sm:items-center gap-1.5 rounded-xl border border-slate-700/70 bg-slate-900/70 px-2.5 py-1 sm:px-3 sm:py-1.5 text-[10px] sm:text-xs font-bold leading-snug text-slate-200'>
                      <CheckCircle2 className='h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 mt-0.5 sm:mt-0 text-emerald-400' />
                      <span className='min-w-0 break-words'>
                        تم قبول حسابك كسائق بنجاح، يمكنك الآن استقبال الطلبات في
                        قريتك.
                      </span>
                    </div>
                    // ====
                    // ====
                    // ====
                    // ====
                    // ====
                    // ====
                  )
                ) : driver.approval_status === 'pending' ? (
                  <div className='flex max-w-full items-start sm:items-center gap-1.5 rounded-xl border border-blue-500/45 bg-blue-950/55 px-2.5 py-1 sm:px-3 sm:py-1.5 text-[10px] sm:text-xs font-bold leading-snug text-blue-200'>
                    <Clock className='h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 mt-0.5 sm:mt-0 text-blue-400' />
                    <span className='min-w-0 break-words'>
                      طلبك قيد المراجعة حالياً من الإدارة، سيتم إشعارك فور
                      التفعيل.
                    </span>
                  </div>
                ) : (driver.approval_status as string) === 'blocked' ||
                  driver.approval_status === 'suspended' ? (
                  <div className='flex max-w-full items-start sm:items-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-950/65 px-2.5 py-1 sm:px-3 sm:py-1.5 text-[10px] sm:text-xs font-bold leading-snug text-rose-200'>
                    <XCircle className='h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 mt-0.5 sm:mt-0 text-rose-400' />
                    <span className='min-w-0 break-words'>
                      تم حظر حسابك كسائق من قِبل الإدارة، ولن تتمكن من استقبال
                      الطلبات حالياً.
                    </span>
                  </div>
                ) : (
                  <div className='flex max-w-full items-start sm:items-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-950/55 px-2.5 py-1 sm:px-3 sm:py-1.5 text-[10px] sm:text-xs font-bold leading-snug text-rose-200'>
                    <XCircle className='h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 mt-0.5 sm:mt-0 text-rose-400' />
                    <span className='min-w-0 break-words'>
                      تم رفض طلب الانضمام كسائق، يرجى مراجعة البيانات أو التواصل
                      مع الإدارة.
                    </span>
                  </div>
                )}
              </div>

              <p className='flex w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-xl border border-slate-700/80 bg-slate-900/75 px-2.5 py-1 sm:px-3 sm:py-1.5 text-[10px] sm:text-xs text-slate-200'>
                <span>
                  القرية:{' '}
                  <strong className='font-bold text-cyan-300'>
                    {currentVillageName}
                  </strong>
                </span>
                <span className='text-slate-500' aria-hidden='true'>
                  •
                </span>
                <span className='text-slate-300'>
                  آخر 4 أرقام للبطاقة:{' '}
                  <span
                    dir='ltr'
                    className='inline-block font-mono font-semibold text-white'
                  >
                    ****{driver.national_id_last4}
                  </span>
                </span>
              </p>
            </div>

            {(driver.approval_status as string) !== 'blocked' &&
              driver.approval_status !== 'suspended' &&
              (villageTelegramGroupUrl ? (
                // ===
                // ===
                // ===
                // ===
                // ===
                <div className='flex w-full sm:w-auto flex-col items-stretch sm:items-end gap-1'>
                  {!telegramJoined ? (
                    // ===
                    // ===
                    // ===
                    // ===
                    <div className='flex items-center justify-between sm:justify-start gap-2 rounded-lg border border-blue-500/30 bg-blue-950/35 px-2 py-1'>
                      <span className='text-[10px] text-blue-200/90 leading-tight'>
                        لإشعارات الطلبات الفورية
                      </span>
                      <a
                        href={villageTelegramGroupUrl}
                        target='_blank'
                        rel='noopener noreferrer'
                        onClick={() => {
                          if (telegramStorageKey) {
                            setJustJoinedKey(telegramStorageKey);
                            if (typeof window !== 'undefined') {
                              window.localStorage.setItem(
                                telegramStorageKey,
                                '1',
                              );
                            }
                          }
                        }}
                        className='inline-flex shrink-0 items-center justify-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[10px] sm:text-xs font-bold text-white transition-colors hover:bg-blue-500'
                      >
                        <Send className='h-3 w-3 shrink-0' />
                        <span>انضم ({selectedVillage?.name || 'القرية'})</span>
                      </a>
                    </div>
                  ) : (
                    // =====
                    // =====
                    // =====
                    // =====
                    // =====
                    <div className='flex items-center justify-between sm:justify-start gap-1.5 rounded-lg border border-sky-400/25 bg-sky-950/35 px-2 py-1 text-[10px] sm:text-xs text-sky-100'>
                      <span className='inline-flex items-center gap-1 min-w-0'>
                        <CheckCircle2 className='h-3 w-3 shrink-0 text-sky-300/90' />
                        <span className='truncate'>
                          منضم ({selectedVillage?.name || 'القرية'})
                        </span>
                      </span>
                      <a
                        href={villageTelegramGroupUrl}
                        target='_blank'
                        rel='noopener noreferrer'
                        className='inline-flex shrink-0 items-center gap-1 rounded-md bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-blue-500'
                      >
                        <Send className='h-2.5 w-2.5' />
                        <span>فتح</span>
                      </a>
                    </div>
                    // ====
                    // ====
                    // ====
                    // ====
                    // ====
                    // ====
                    // ====
                  )}
                </div>
              ) : (
                // ===
                // ===
                // ===
                // ===
                // ===
                <div className='text-[10px] sm:text-xs text-rose-300'>
                  لم يتم إضافة رابط جروب تليجرام لهذه القرية بعد.
                </div>
              ))}
          </div>
          {/* ================= */}
          {/* ================= */}
          {/* ================= */}
          {/* ================= */}
          {/* ================= */}
          {/* ================= */}
          {driver.approval_status === 'approved' ? (
            // ====
            // ====
            // ====
            // ====
            // ====
            driver.subscription_active === false ? (
              <div className='w-full rounded-xl sm:rounded-2xl border border-amber-500/45 bg-amber-950/55 p-3 sm:p-4 space-y-2.5'>
                <div className='flex items-start gap-2 text-[10px] sm:text-xs text-slate-200'>
                  <Clock className='mt-0.5 h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 text-amber-400' />
                  <div className='min-w-0 flex-1 space-y-1'>
                    <p className='text-[11px] sm:text-sm font-bold text-amber-100 leading-snug'>
                      تم إيقاف التشغيل مؤقتًا — مطلوب دفع وتفعيل الاشتراك الشهري
                    </p>
                    <p className='leading-snug sm:leading-relaxed text-slate-200/95'>
                      حسابك مقبول كسائق، ولكن اشتراكك غير نشط حاليًا ولن تتمكن
                      من استقبال أو تنفيذ الطلبات حتى يتم سداد وتفعيل الاشتراك
                      الشهري مع الإدارة.
                    </p>
                    {(Number(driver.subscription_fee || 0) > 0 ||
                      driver.subscription_expires_at) && (
                      <div className='flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[10px] sm:text-xs font-semibold text-amber-200'>
                        {Number(driver.subscription_fee || 0) > 0 && (
                          <span>
                            قيمة الاشتراك:{' '}
                            {Number(driver.subscription_fee).toLocaleString(
                              'ar-EG',
                            )}{' '}
                            ج.م
                          </span>
                        )}
                        {driver.subscription_expires_at && (
                          <span>
                            تاريخ الانتهاء:{' '}
                            {new Date(
                              driver.subscription_expires_at,
                            ).toLocaleDateString('ar-EG')}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <a
                  href={`https://wa.me/201016605189?text=${encodeURIComponent(
                    `السلام عليكم، أنا سائق (${userName || 'سائق'} - ${currentVillageName || 'قريتي'}) وأرغب في دفع وتفعيل الاشتراك الشهري على موقع وصلني ناو.`,
                  )}`}
                  target='_blank'
                  rel='noopener noreferrer'
                  className='inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 sm:px-3.5 sm:py-2 text-[11px] sm:text-xs font-bold text-white transition-colors hover:bg-emerald-500'
                >
                  <MessageCircle className='h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0' />
                  <span>تواصل واتساب مع الإدارة لدفع وتفعيل الاشتراك</span>
                </a>
              </div>
            ) : (
              // ===
              // ===
              // ===
              // ===
              // ===
              // ===
              <div className='w-full space-y-3 sm:space-y-4'>
                <div className='flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/25 bg-emerald-950/30 px-3 py-2'>
                  <div className='flex items-center gap-2 min-w-0'>
                    <CheckCircle2 className='h-4 w-4 shrink-0 text-emerald-400' />
                    <h3 className='truncate text-xs sm:text-sm font-bold text-emerald-100'>
                      حسابك معتمد ونشط
                    </h3>
                    <button
                      type='button'
                      onClick={() => setQrNoteOpen((prev) => !prev)}
                      aria-expanded={qrNoteOpen}
                      aria-label='عرض أو إخفاء تعليمات بطاقة QR'
                      className={`relative inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-all active:scale-95 cursor-pointer ${
                        qrNoteOpen
                          ? 'border-emerald-300/70 bg-emerald-400/25 text-emerald-100'
                          : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                      }`}
                    >
                      {/* === */}
                      {/* === */}
                      {/* === */}
                      {!qrNoteOpen && (
                        <>
                          <span className='pointer-events-none absolute -inset-0.5 rounded-md border border-emerald-400/55 bg-emerald-400/10 transition-colors group-hover:border-emerald-300 group-hover:bg-emerald-400/20' />
                          <span className='pointer-events-none absolute -top-0.5 -end-0.5 h-1.5 w-1.5 rounded-full bg-emerald-300 ring-2 ring-slate-950' />
                        </>
                      )}
                      <Info
                        className={`relative h-3.5 w-3.5 transition-transform duration-200 group-hover:scale-110 ${
                          qrNoteOpen
                            ? 'rotate-180 text-emerald-200'
                            : 'text-emerald-300'
                        }`}
                      />
                      {/* === */}
                      {/* === */}
                      {/* === */}
                      {/* === */}
                    </button>
                  </div>

                  <button
                    type='button'
                    onClick={() =>
                      generatePrintableQrCardPdf({
                        driverId: driver.id,
                        fullName: userName,
                        phone: userPhone || '01000000000',
                        nationalIdLast4: driver.national_id_last4,
                        villageName: currentVillageName,
                        vehicleType: driver.vehicle_type,
                        profileUrl: `${window.location.origin}/`,
                        idCardDataUrl: mergedCardPreview,
                      })
                    }
                    className='inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-emerald-500'
                  >
                    <QrCode className='h-4 w-4 shrink-0' />
                    <span>QR Card</span>
                  </button>
                </div>

                {qrNoteOpen && (
                  <p className='rounded-xl border border-emerald-400/20 bg-slate-950/50 px-3 py-2 text-xs leading-relaxed text-emerald-100/90'>
                    يمكنك الآن الذهاب إلى{' '}
                    <strong className='text-emerald-300'>أي مكتبة</strong>{' '}
                    وطباعة بطاقة الـ{' '}
                    <strong className='text-emerald-300'>QR Code</strong> الخاصة
                    بك وتثبيتها على الماكينة/التوك توك لتسهيل وصول الركاب.
                  </p>
                )}

                <DriverLiveDispatch
                  driverId={driver.id}
                  villageId={driver.village_id}
                />
              </div>
            )
          ) : (driver.approval_status as string) === 'blocked' ||
            driver.approval_status === 'suspended' ? (
            <div className='w-full rounded-2xl border border-rose-500/35 bg-rose-600/10 p-3.5 sm:p-4 space-y-3'>
              <div className='flex items-start gap-2.5 text-xs sm:text-sm text-slate-200'>
                <XCircle className='mt-0.5 h-4 w-4 shrink-0 text-rose-400' />
                <div className='min-w-0 flex-1 space-y-1'>
                  <p className='font-bold text-white'>
                    حساب السائق محظور حالياً
                  </p>
                  <p className='leading-relaxed'>
                    تم إيقاف استقبال الطلبات والتشغيل على هذا الحساب بواسطة
                    الإدارة. إذا كنت ترى أن هناك خطأ، يمكنك التواصل مع الإدارة
                    للاستفسار.
                  </p>
                </div>
              </div>
              <a
                href={`https://wa.me/201016605189?text=${encodeURIComponent(
                  `السلام عليكم، أنا سائق (${userName || 'سائق'} - ${currentVillageName || 'قريتي'}) وأستفسر بخصوص حالة حظر حسابي على موقع وصلني ناو.`,
                )}`}
                target='_blank'
                rel='noopener noreferrer'
                className='inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs sm:text-sm font-bold text-white transition-colors hover:bg-emerald-500'
              >
                <MessageCircle className='h-4 w-4 shrink-0' />
                <span>تواصل واتساب مع الإدارة</span>
              </a>
            </div>
          ) : (
            <div className='w-full rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3.5 sm:p-4 space-y-3'>
              <div className='flex items-start gap-2.5 text-xs sm:text-sm text-slate-200'>
                <Clock className='mt-0.5 h-4 w-4 shrink-0 text-amber-300' />
                <div className='min-w-0 flex-1 space-y-1'>
                  <p className='font-bold text-white'>
                    {driver.approval_status === 'rejected'
                      ? 'لم يتم اعتماد طلبك بعد'
                      : 'طلبك قيد المراجعة من الإدارة'}
                  </p>
                  <p className='leading-relaxed'>
                    {driver.approval_status === 'rejected'
                      ? 'يمكنك التواصل مع الإدارة لمعرفة سبب الرفض أو إلغاء الطلب الحالي وإعادة التقديم ببيانات صحيحة.'
                      : 'تأكد من الضغط على زر Telegram Join لإرسال طلب انضمام لجروب قريتك، وسيتم تفعيل حسابك فور مراجعة البيانات ومطابقة الصورة.'}
                  </p>
                </div>
              </div>
              <div className='flex flex-col sm:flex-row gap-2'>
                <a
                  href={`https://wa.me/201016605189?text=${encodeURIComponent(
                    `السلام عليكم، أنا سائق وقدمت طلب تسجيل على موقع وصلني ناو (${userName || 'سائق'} - ${currentVillageName || 'قريتي'})، ومستني مراجعة الطلب واعتماده. شكرًا لحضراتكم.`,
                  )}`}
                  target='_blank'
                  rel='noopener noreferrer'
                  className='inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs sm:text-sm font-bold text-white transition-colors hover:bg-emerald-500'
                >
                  <MessageCircle className='h-4 w-4 shrink-0' />
                  <span>تواصل واتساب مع الإدارة</span>
                </a>
                <button
                  type='button'
                  onClick={handleCancelApplication}
                  disabled={isCancelling}
                  className='inline-flex items-center justify-center gap-2 rounded-xl border border-red-400/30 bg-red-500/15 px-3.5 py-2 text-xs sm:text-sm font-bold text-red-200 transition-colors hover:bg-red-500/25 disabled:opacity-50'
                >
                  <XCircle className='h-4 w-4 shrink-0' />
                  <span>
                    {isCancelling
                      ? 'جاري الإلغاء...'
                      : 'إلغاء طلب التقديم وإعادة المحاولة'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        // ======================
        // ======================
        // ======================
        // ======================
        // =============
        // =============
        // =============
        // =============
        // =============
        // =============
        // =============
        // =============
        // =============
        // =============
        // =============
        // =============
        // =============
        // =============
        <form
          // ==============
          // ==============
          // ==============
          // ==============
          onSubmit={handleSubmitApplication}
          noValidate
          className='rounded-3xl glass-panel p-6 sm:p-8 space-y-5'
        >
          <h2 className='text-xl font-extrabold text-white'>
            تقديم طلب انضمام كسائق
          </h2>

          <div className='grid grid-cols-1 sm:grid-cols-2 gap-4'>
            {/* ========== */}
            {/* ========== */}
            {/* =====1===== */}
            {/* ========== */}
            <div className='space-y-1.5'>
              <label
                htmlFor='village-select'
                className='text-xs font-bold text-slate-200'
              >
                القرية <span className='text-rose-400'>*</span>
              </label>

              <NiceSelect<string>
                value={villageId}
                onChange={(val) => setVillageId(val)}
                options={villageOptions}
                title='اختر القرية'
                placeholder={
                  villages.length === 0
                    ? 'لا توجد قرى مضافة بعد من الأدمن'
                    : 'اختر القرية'
                }
                searchable={villages.length > 8}
                disabled={villages.length === 0 || submitting}
                className='block w-full'
                buttonClassName='w-full min-h-[42px] px-3.5 py-2.5 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-sm text-right whitespace-normal break-words leading-snug disabled:opacity-60 focus:outline-none focus:border-blue-500/50'
                align='right'
              />
            </div>
            {/* ===== */}
            {/* ===== */}
            {/* ===== */}
            {/* ===== */}
            {/* ===== */}
            {/* ===== */}
            {/* ===== */}
            {/* ===== */}
            <div className='space-y-1.5'>
              <label
                htmlFor='vehicle-type-select'
                className='text-xs font-bold text-slate-200'
              >
                نوع المركبة <span className='text-rose-400'>*</span>
              </label>

              <NiceSelect<VehicleType>
                value={vehicleType}
                onChange={(val) => setVehicleType(val)}
                options={vehicleTypeOptions}
                title='نوع المركبة'
                placeholder='اختر نوع المركبة'
                searchable={false}
                disabled={submitting}
                className={
                  submitting
                    ? 'block w-full pointer-events-none opacity-60'
                    : 'block w-full'
                }
                buttonClassName='w-full min-h-[42px] px-3.5 py-2.5 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-sm text-right whitespace-normal break-words leading-snug disabled:opacity-60 focus:outline-none focus:border-blue-500/50'
                align='right'
              />
            </div>
            {/* ===== */}
            {/* ===== */}
            {/* ===== */}
            {/* ===== */}
            {/* ===== */}
            {/* ===== */}
            {/* ===== */}
            <div className='space-y-1.5'>
              <label
                htmlFor='national-id-input'
                className='text-xs font-bold text-slate-200'
              >
                الرقم القومي (14 رقماً) <span className='text-rose-400'>*</span>
              </label>
              <input
                id='national-id-input'
                type='text'
                inputMode='numeric'
                autoComplete='off'
                dir='ltr'
                maxLength={14}
                required
                disabled={submitting}
                value={nationalId}
                onChange={(e) =>
                  setNationalId(e.target.value.replace(/\D/g, '').slice(0, 14))
                }
                placeholder='30001011234567'
                className='w-full px-3.5 py-2.5 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-sm text-right disabled:opacity-60'
              />
            </div>

            <div className='space-y-1.5'>
              <label
                htmlFor='phone-input'
                className='text-xs font-bold text-slate-200'
              >
                رقم الموبايل (11 رقماً) <span className='text-rose-400'>*</span>
              </label>
              <input
                id='phone-input'
                type='tel'
                inputMode='tel'
                autoComplete='tel'
                dir='ltr'
                maxLength={11}
                required
                disabled={submitting}
                value={userPhone}
                onChange={(e) =>
                  setUserPhone(e.target.value.replace(/\D/g, '').slice(0, 11))
                }
                placeholder='010xxxxxxxx'
                className='w-full px-3.5 py-2.5 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-sm text-right disabled:opacity-60'
              />
            </div>

            <div className='space-y-1.5 sm:col-span-2'>
              <label
                htmlFor='vehicle-plate-input'
                className='text-xs font-bold text-slate-200'
              >
                رقم اللوحة / كود المركبة
              </label>
              <input
                id='vehicle-plate-input'
                type='text'
                maxLength={32}
                disabled={submitting}
                value={vehiclePlate}
                onChange={(e) => setVehiclePlate(e.target.value)}
                placeholder='مثال: أ ب ج 123'
                className='w-full px-3.5 py-2.5 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-sm disabled:opacity-60'
              />
            </div>

            <div className='space-y-1.5'>
              <label
                htmlFor='front-card-input'
                className='text-xs font-bold text-slate-200'
              >
                صورة وجه البطاقة <span className='text-rose-400'>*</span>
              </label>

              <div
                className={`flex items-center gap-3 w-full px-2 py-2 rounded-xl bg-slate-900/70 border border-slate-400/20 ${
                  submitting ? 'opacity-60' : ''
                }`}
              >
                <input
                  id='front-card-input'
                  type='file'
                  accept='image/jpeg,image/png,image/webp,image/heic,image/heif'
                  required
                  disabled={submitting}
                  onChange={(e) =>
                    handleCardFilesChange(
                      e.target.files?.[0] || null,
                      backCardFile,
                    )
                  }
                  className='sr-only'
                />

                <label
                  htmlFor='front-card-input'
                  className={`shrink-0 px-3 py-2 rounded-lg bg-purple-600 text-white text-xs font-bold ${
                    submitting
                      ? 'pointer-events-none'
                      : 'cursor-pointer hover:bg-purple-500'
                  }`}
                >
                  اختر صورة
                </label>

                <span className='text-xs text-slate-300 truncate'>
                  {frontCardFile ? frontCardFile.name : 'لم يتم اختيار ملف'}
                </span>
              </div>
            </div>
            {/* ======== */}
            {/* ======== */}
            {/* ======== */}
            {/* ======== */}
            {/* ======== */}
            {/* ======== */}
            <div className='space-y-1.5'>
              <label
                htmlFor='back-card-input'
                className='text-xs font-bold text-slate-200'
              >
                صورة ظهر البطاقة <span className='text-rose-400'>*</span>
              </label>

              <div
                className={`flex items-center gap-2.5 w-full min-w-0 p-1.5 sm:px-2.5 sm:py-2 rounded-xl bg-slate-900/70 border border-slate-400/20 ${
                  submitting ? 'opacity-60' : ''
                }`}
              >
                <input
                  id='back-card-input'
                  type='file'
                  accept='image/jpeg,image/png,image/webp,image/heic,image/heif'
                  required
                  disabled={submitting}
                  onChange={(e) =>
                    handleCardFilesChange(
                      frontCardFile,
                      e.target.files?.[0] || null,
                    )
                  }
                  className='sr-only'
                />

                <label
                  htmlFor='back-card-input'
                  className={`shrink-0 whitespace-nowrap px-3 py-2 rounded-lg bg-blue-600 text-white text-[11px] sm:text-xs font-bold ${
                    submitting
                      ? 'pointer-events-none'
                      : 'cursor-pointer hover:bg-blue-500 active:scale-[0.99]'
                  }`}
                >
                  اختر صورة
                </label>

                <span
                  title={backCardFile?.name}
                  className='min-w-0 flex-1 text-[11px] sm:text-xs text-slate-300 truncate text-right'
                >
                  {backCardFile ? backCardFile.name : 'لم يتم اختيار ملف'}
                </span>
              </div>
            </div>
            {/* ==== */}
            {/* ==== */}
            {/* ==== */}
            {/* ==== */}
            {/* ==== */}
            {/* ==== */}
          </div>

          {mergedCardPreview ? (
            <div className='p-3 rounded-2xl bg-slate-900/60 border border-slate-400/20 space-y-2'>
              <p className='text-xs font-bold text-emerald-300'>
                معاينة البطاقة المدمجة والمضغوطة:
              </p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={mergedCardPreview}
                alt='Merged ID preview'
                className='max-h-60 rounded-xl mx-auto object-contain'
              />
            </div>
          ) : null}

          <button
            type='submit'
            disabled={submitting || villages.length === 0}
            className='w-full py-3 rounded-xl font-bold text-white bg-blue-600 hover:bg-blue-500 active:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer'
          >
            {submitting ? 'جاري إرسال الطلب...' : 'إرسال طلب الانضمام'}
          </button>
        </form>
      )}
    </div>
  );
}
