'use client';

import { useEffect, useState, type FormEvent } from 'react';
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

interface VillageOption {
  id: string;
  name: string;
  telegram_chat_id: string | null;
}

interface DriverRecord {
  id: string;
  village_id: string;
  national_id_last4: string;
  vehicle_type: 'toktok' | 'motorcycle' | 'car';
  vehicle_plate: string | null;
  approval_status: 'pending' | 'approved' | 'rejected' | 'suspended';
  telegram_linked: boolean;
  telegram_connect_code: string | null;
  id_card_cloudinary_url: string | null;
  created_at: string;
}

export default function DriverPortalPage() {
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
  const [vehicleType, setVehicleType] = useState<
    'toktok' | 'motorcycle' | 'car'
  >('toktok');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [frontCardFile, setFrontCardFile] = useState<File | null>(null);
  const [backCardFile, setBackCardFile] = useState<File | null>(null);
  const [mergedCardPreview, setMergedCardPreview] = useState<string | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function loadDriverData(isManualRefresh = false) {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);

    setErrorMsg(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setUserId(null);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      setUserId(user.id);

      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name, phone')
        .eq('id', user.id)
        .maybeSingle();

      setUserName(
        profile?.full_name ||
          (user.user_metadata?.full_name as string | undefined) ||
          user.email?.split('@')[0] ||
          'Driver',
      );
      setUserPhone(profile?.phone || '');

      const { data: villageRows } = await supabase
        .from('villages')
        .select('id, name, telegram_chat_id')
        .eq('is_active', true)
        .order('name', { ascending: true });

      const list = villageRows || [];
      setVillages(list);
      if (list.length > 0 && !villageId) {
        setVillageId(list[0].id);
      }

      const { data: driverRow } = await supabase
        .from('drivers')
        .select(
          'id, village_id, national_id_last4, vehicle_type, vehicle_plate, approval_status, telegram_linked, telegram_connect_code, id_card_cloudinary_url, created_at',
        )
        .eq('user_id', user.id)
        .maybeSingle();

      setDriver((driverRow as DriverRecord | null) || null);
    } catch {
      setErrorMsg('تعذر تحميل بيانات السائق حالياً.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadDriverData(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCardFilesChange(
    nextFront: File | null,
    nextBack: File | null,
  ) {
    setFrontCardFile(nextFront);
    setBackCardFile(nextBack);
    setErrorMsg(null);

    if (nextFront && nextBack) {
      try {
        const merged = await mergeAndCompressIdCard(nextFront, nextBack);
        setMergedCardPreview(merged.dataUrl);
      } catch {
        setErrorMsg('تعذر دمج صورتي البطاقة؛ تأكد من اختيار صورتين واضحتين.');
      }
    }
  }

  async function hashNationalId(rawId: string): Promise<string> {
    const encoded = new TextEncoder().encode(rawId.trim());
    const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function uploadMergedToCloudinary(blob: Blob): Promise<string | null> {
    const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
    const preset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;
    if (!cloudName || !preset) return null;

    const formData = new FormData();
    formData.append('file', blob, 'id-card.jpg');
    formData.append('upload_preset', preset);

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
      {
        method: 'POST',
        body: formData,
      },
    );

    if (!res.ok) return null;
    const json = (await res.json()) as { secure_url?: string };
    return json.secure_url || null;
  }

  async function handleSubmitApplication(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!userId) {
      setErrorMsg('يجب تسجيل الدخول أولاً.');
      return;
    }

    if (!villageId) {
      setErrorMsg('اختر القرية التي ستعمل بها.');
      return;
    }

    const nidCheck = validateEgyptianNationalId(nationalId);
    if (!nidCheck.isValid || !nidCheck.last4) {
      setErrorMsg(nidCheck.error || 'الرقم القومي غير صحيح.');
      return;
    }

    const phoneCheck = validateEgyptianPhone(userPhone);
    if (!phoneCheck.isValid || !phoneCheck.normalized) {
      setErrorMsg(phoneCheck.error || 'رقم الهاتف غير صحيح.');
      return;
    }

    if (!frontCardFile || !backCardFile) {
      setErrorMsg('يجب إرفاق صورة وجه البطاقة وصورة ظهر البطاقة.');
      return;
    }

    setSubmitting(true);
    try {
      const merged = await mergeAndCompressIdCard(frontCardFile, backCardFile);
      setMergedCardPreview(merged.dataUrl);

      const cloudinaryUrl = await uploadMergedToCloudinary(merged.blob);
      const nidHash = await hashNationalId(nationalId);
      const connectCode = `DRV-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

      const supabase = createClient();

      await supabase
        .from('profiles')
        .update({ phone: phoneCheck.normalized, role: 'driver' })
        .eq('id', userId);

      const { data: inserted, error } = await supabase
        .from('drivers')
        .insert({
          user_id: userId,
          village_id: villageId,
          national_id_hash: nidHash,
          national_id_last4: nidCheck.last4,
          vehicle_type: vehicleType,
          vehicle_plate: vehiclePlate.trim() || null,
          approval_status: 'pending',
          is_available: false,
          telegram_connect_code: connectCode,
          id_card_cloudinary_url: cloudinaryUrl,
        })
        .select(
          'id, village_id, national_id_last4, vehicle_type, vehicle_plate, approval_status, telegram_linked, telegram_connect_code, id_card_cloudinary_url, created_at',
        )
        .single();

      if (error || !inserted) {
        setErrorMsg(
          'تعذر إرسال طلب التسجيل؛ تأكد من عدم وجود طلب سابق لنفس الحساب.',
        );
        setSubmitting(false);
        return;
      }

      const selectedVillageName =
        villages.find((v) => v.id === villageId)?.name || 'القرية';

      // تنزيل نسخة أرشيفية PDF محلياً للمراجعة
      await generateDriverArchivePdf({
        driverId: inserted.id,
        fullName: userName,
        phone: phoneCheck.normalized,
        nationalIdLast4: nidCheck.last4,
        villageName: selectedVillageName,
        vehicleType,
        profileUrl: `${window.location.origin}/driver`,
        idCardDataUrl: merged.dataUrl,
      });

      setDriver(inserted as DriverRecord);
      setSuccessMsg(
        'تم تسجيل طلبك بنجاح وتم تنزيل ملف الأرشيف. اضغط الآن على زر Telegram لربط حسابك وطلب الانضمام لجروب القرية.',
      );
    } catch {
      setErrorMsg('حدث خطأ أثناء معالجة البيانات أو الصورة.');
    } finally {
      setSubmitting(false);
    }
  }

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

  const telegramDeepLink = driver?.telegram_connect_code
    ? `https://t.me/WasalnyNowBot?start=${driver.telegram_connect_code}`
    : 'https://t.me';

  return (
    <div className='space-y-6'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1 className='text-2xl sm:text-3xl font-extrabold text-white'>
            Driver Portal
          </h1>
          <p className='text-sm text-slate-300'>
            إدارة حساب السائق، ربط الإشعارات، وطباعة بطاقة الكود الخاصة
            بالماكينة
          </p>
        </div>

        <button
          type='button'
          onClick={() => loadDriverData(true)}
          className='px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-slate-100 flex items-center gap-1.5 cursor-pointer'
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
          />
          <span>Refresh</span>
        </button>
      </div>

      {errorMsg ? (
        <div className='p-4 rounded-2xl bg-rose-500/15 border border-rose-400/30 text-rose-200 text-sm flex items-center gap-2'>
          <AlertTriangle className='w-4 h-4 shrink-0' />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      {successMsg ? (
        <div className='p-4 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-sm flex items-center gap-2'>
          <CheckCircle2 className='w-4 h-4 shrink-0' />
          <span>{successMsg}</span>
        </div>
      ) : null}

      {driver ? (
        <div className='rounded-3xl glass-panel p-6 sm:p-8 space-y-6'>
          <div className='flex flex-wrap items-center justify-between gap-4 border-b border-slate-400/15 pb-5'>
            <div className='space-y-1'>
              <div className='flex items-center gap-2.5 flex-wrap'>
                <h2 className='text-xl font-extrabold text-white'>
                  {userName}
                </h2>
                <span
                  dir='ltr'
                  className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase ${
                    driver.approval_status === 'approved'
                      ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                      : driver.approval_status === 'pending'
                        ? 'bg-amber-500/20 text-amber-200 border border-amber-400/35'
                        : 'bg-rose-500/20 text-rose-200 border border-rose-400/35'
                  }`}
                >
                  {driver.approval_status}
                </span>
              </div>
              <p className='text-xs text-slate-300'>
                القرية: {currentVillageName} • آخر 4 أرقام للبطاقة: ****
                {driver.national_id_last4}
              </p>
            </div>

            {/* خطوة ربط تيليجرام وطلب الانضمام لجروب القرية */}
            <a
              href={telegramDeepLink}
              target='_blank'
              rel='noopener noreferrer'
              className='px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm inline-flex items-center gap-2 transition-colors'
            >
              <Send className='w-4 h-4' />
              <span>Telegram Join</span>
            </a>
          </div>

          {driver.approval_status === 'approved' ? (
            <div className='p-5 rounded-2xl bg-emerald-500/10 border border-emerald-400/30 space-y-4'>
              <div className='flex items-start gap-3'>
                <CheckCircle2 className='w-6 h-6 text-emerald-400 shrink-0 mt-0.5' />
                <div className='space-y-1'>
                  <h3 className='text-base font-extrabold text-white'>
                    مبروك! تم اعتماد حسابك وأصبحت عضواً نشطاً
                  </h3>
                  <p className='text-sm text-slate-200 leading-relaxed'>
                    يمكنك الآن الذهاب إلى <strong>أي مكتبة</strong> وطباعة بطاقة
                    الـ <strong>QR Code</strong> الخاصة بك وتثبيتها على
                    الماكينة/التوك توك الخاص بك لتسهيل وصول الركاب وطلب مشوارك
                    بسهولة.
                  </p>
                </div>
              </div>

              <div className='flex flex-wrap items-center gap-3'>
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
                      profileUrl: `${window.location.origin}/driver?d=${driver.id}`,
                      idCardDataUrl: mergedCardPreview,
                    })
                  }
                  className='px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer'
                >
                  <QrCode className='w-4 h-4' />
                  <span>Download QR Card</span>
                </button>
              </div>

              <DriverLiveDispatch
                driverId={driver.id}
                villageId={driver.village_id}
              />
            </div>
          ) : (
            <div className='p-5 rounded-2xl bg-amber-500/10 border border-amber-400/30 flex items-start gap-3'>
              <Clock className='w-5 h-5 text-amber-300 shrink-0 mt-0.5' />
              <div className='space-y-1 text-sm text-slate-200'>
                <p className='font-bold text-white'>
                  طلبك قيد المراجعة من الإدارة
                </p>
                <p>
                  تأكد من الضغط على زر <strong>Telegram Join</strong> لإرسال طلب
                  انضمام لجروب قريتك، وسيتم تفعيل حسابك فور مراجعة البيانات
                  ومطابقة الصورة.
                </p>
              </div>
            </div>
          )}

          <div className='flex flex-wrap items-center gap-3 pt-2'>
            <button
              type='button'
              onClick={() =>
                generateDriverArchivePdf({
                  driverId: driver.id,
                  fullName: userName,
                  phone: userPhone || '01000000000',
                  nationalIdLast4: driver.national_id_last4,
                  villageName: currentVillageName,
                  vehicleType: driver.vehicle_type,
                  profileUrl: `${window.location.origin}/driver`,
                  idCardDataUrl:
                    mergedCardPreview || driver.id_card_cloudinary_url,
                })
              }
              className='px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer'
            >
              <FileDown className='w-4 h-4 text-purple-300' />
              <span>Download PDF</span>
            </button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmitApplication}
          className='rounded-3xl glass-panel p-6 sm:p-8 space-y-5'
        >
          <h2 className='text-xl font-extrabold text-white'>
            تقديم طلب انضمام كسائق
          </h2>

          <div className='grid grid-cols-1 sm:grid-cols-2 gap-4'>
            <div className='space-y-1.5'>
              <label className='text-xs font-bold text-slate-200'>القرية</label>
              <select
                value={villageId}
                onChange={(e) => setVillageId(e.target.value)}
                required
                className='w-full px-3.5 py-2.5 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-sm'
              >
                {villages.length === 0 ? (
                  <option value=''>لا توجد قرى مضافة بعد من الأدمن</option>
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
                نوع المركبة
              </label>
              <select
                value={vehicleType}
                onChange={(e) =>
                  setVehicleType(
                    e.target.value as 'toktok' | 'motorcycle' | 'car',
                  )
                }
                className='w-full px-3.5 py-2.5 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-sm'
              >
                <option value='toktok'>توك توك</option>
                <option value='motorcycle'>موتوسيكل</option>
                <option value='car'>سيارة</option>
              </select>
            </div>

            <div className='space-y-1.5'>
              <label className='text-xs font-bold text-slate-200'>
                الرقم القومي (14 رقماً)
              </label>
              <input
                type='text'
                dir='ltr'
                maxLength={14}
                required
                value={nationalId}
                onChange={(e) =>
                  setNationalId(e.target.value.replace(/\D/g, ''))
                }
                placeholder='30001011234567'
                className='w-full px-3.5 py-2.5 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-sm text-right'
              />
            </div>

            <div className='space-y-1.5'>
              <label className='text-xs font-bold text-slate-200'>
                رقم الموبايل (11 رقماً)
              </label>
              <input
                type='tel'
                dir='ltr'
                maxLength={11}
                required
                value={userPhone}
                onChange={(e) => setUserPhone(e.target.value)}
                placeholder='010xxxxxxxx'
                className='w-full px-3.5 py-2.5 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-sm text-right'
              />
            </div>

            <div className='space-y-1.5 sm:col-span-2'>
              <label className='text-xs font-bold text-slate-200'>
                رقم اللوحة / كود المركبة (اختياري)
              </label>
              <input
                type='text'
                value={vehiclePlate}
                onChange={(e) => setVehiclePlate(e.target.value)}
                placeholder='مثال: أ ب ج 123'
                className='w-full px-3.5 py-2.5 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-sm'
              />
            </div>

            <div className='space-y-1.5'>
              <label className='text-xs font-bold text-slate-200'>
                صورة وجه البطاقة
              </label>
              <input
                type='file'
                accept='image/*'
                required
                onChange={(e) =>
                  handleCardFilesChange(
                    e.target.files?.[0] || null,
                    backCardFile,
                  )
                }
                className='w-full text-xs text-slate-200 file:ml-3 file:px-3 file:py-2 file:rounded-lg file:border-0 file:bg-purple-600 file:text-white file:font-bold'
              />
            </div>

            <div className='space-y-1.5'>
              <label className='text-xs font-bold text-slate-200'>
                صورة ظهر البطاقة
              </label>
              <input
                type='file'
                accept='image/*'
                required
                onChange={(e) =>
                  handleCardFilesChange(
                    frontCardFile,
                    e.target.files?.[0] || null,
                  )
                }
                className='w-full text-xs text-slate-200 file:ml-3 file:px-3 file:py-2 file:rounded-lg file:border-0 file:bg-blue-600 file:text-white file:font-bold'
              />
            </div>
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
            disabled={submitting}
            className='w-full py-3 rounded-xl font-bold text-white bg-gradient-to-r from-purple-600 via-blue-600 to-emerald-600 hover:opacity-95 disabled:opacity-60 transition-all cursor-pointer'
          >
            {submitting ? 'Submitting...' : 'Submit Application'}
          </button>
        </form>
      )}
    </div>
  );
}
