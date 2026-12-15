// app/api/ads-media/route.ts
import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { createServerSupabase } from '@/lib/supabase/server';
export const runtime = 'nodejs';

const MAX_FILE_BYTES = 6 * 1024 * 1024; // 6MB حد أقصى للملف قبل الضغط
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

function getCloudinaryConfig() {
  const cloudName =
    process.env.CLOUDINARY_CLOUD_NAME || process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  const folder = process.env.ADS_CLOUDINARY_FOLDER || 'wasalny_now/ads';

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Missing Cloudinary credentials in environment variables');
  }
  return { cloudName, apiKey, apiSecret, folder };
}

function signCloudinaryParams(params: Record<string, string | number>, apiSecret: string) {
  const sortedKeys = Object.keys(params).sort();
  const payload = sortedKeys.map((k) => `${k}=${params[k]}`).join('&');
  return crypto.createHash('sha1').update(`${payload}${apiSecret}`).digest('hex');
}

async function verifyAdminRequest(): Promise<boolean> {
  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();
    if (authErr || !user) return false;

    const { data: isSuper, error: rpcErr } = await supabase.rpc('is_super_admin');
    if (!rpcErr && Boolean(isSuper)) return true;

    const { data: profile } = await supabase
      .from('profiles')
      .select('role, is_admin')
      .eq('id', user.id)
      .maybeSingle();

    return (
      profile?.role === 'admin' ||
      profile?.role === 'super_admin' ||
      Boolean(profile?.is_admin)
    );
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  const isAdmin = await verifyAdminRequest();
  if (!isAdmin) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const fileEntry = formData.get('file');
    if (!fileEntry || !(fileEntry instanceof File)) {
      return NextResponse.json({ ok: false, error: 'ملف الصورة مطلوب' }, { status: 400 });
    }

    if (!ALLOWED_MIME_TYPES.has(fileEntry.type)) {
      return NextResponse.json(
        { ok: false, error: 'صيغة الصورة غير مدعومة (JPG, PNG, WEBP فقط)' },
        { status: 400 },
      );
    }

    if (fileEntry.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { ok: false, error: 'حجم الصورة كبير جداً (الحد الأقصى 6 ميجابايت)' },
        { status: 400 },
      );
    }

    const { cloudName, apiKey, apiSecret, folder } = getCloudinaryConfig();
    const timestamp = Math.floor(Date.now() / 1000);
    // ضغط متوازن يحافظ على وضوح تفاصيل المنتج دون إثقال الصفحة
    const transformation = 'c_limit,w_1280,h_1280,q_auto:good,f_auto';

    const paramsToSign = {
      folder,
      timestamp,
      transformation,
    };
    const signature = signCloudinaryParams(paramsToSign, apiSecret);

    const arrayBuffer = await fileEntry.arrayBuffer();
    const base64Data = Buffer.from(arrayBuffer).toString('base64');
    const dataUri = `data:${fileEntry.type};base64,${base64Data}`;

    const uploadBody = new URLSearchParams();
    uploadBody.append('file', dataUri);
    uploadBody.append('api_key', apiKey);
    uploadBody.append('timestamp', String(timestamp));
    uploadBody.append('folder', folder);
    uploadBody.append('transformation', transformation);
    uploadBody.append('signature', signature);

    const cloudRes = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
      {
        method: 'POST',
        body: uploadBody,
      },
    );

    const cloudJson = await cloudRes.json();
    if (!cloudRes.ok || !cloudJson?.secure_url || !cloudJson?.public_id) {
      return NextResponse.json(
        { ok: false, error: cloudJson?.error?.message || 'فشل رفع الصورة إلى Cloudinary' },
        { status: 500 },
      );
    }

    return NextResponse.json({
      ok: true,
      image: {
        public_id: String(cloudJson.public_id),
        url: String(cloudJson.secure_url),
        width: Number(cloudJson.width || 0) || undefined,
        height: Number(cloudJson.height || 0) || undefined,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'خطأ أثناء رفع الصورة';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const isAdmin = await verifyAdminRequest();
  if (!isAdmin) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const publicId = typeof body?.public_id === 'string' ? body.public_id.trim() : '';
    if (!publicId) {
      return NextResponse.json({ ok: false, error: 'public_id مطلوب للحذف' }, { status: 400 });
    }

    const { cloudName, apiKey, apiSecret } = getCloudinaryConfig();
    const timestamp = Math.floor(Date.now() / 1000);
    const invalidate = 'true';

    const paramsToSign = {
      invalidate,
      public_id: publicId,
      timestamp,
    };
    const signature = signCloudinaryParams(paramsToSign, apiSecret);

    const destroyBody = new URLSearchParams();
    destroyBody.append('public_id', publicId);
    destroyBody.append('timestamp', String(timestamp));
    destroyBody.append('invalidate', invalidate);
    destroyBody.append('api_key', apiKey);
    destroyBody.append('signature', signature);

    const cloudRes = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`,
      {
        method: 'POST',
        body: destroyBody,
      },
    );

    const cloudJson = await cloudRes.json();
    if (!cloudRes.ok) {
      return NextResponse.json(
        { ok: false, error: cloudJson?.error?.message || 'فشل حذف الصورة من Cloudinary' },
        { status: 500 },
      );
    }

    return NextResponse.json({
      ok: true,
      result: cloudJson?.result || 'ok',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'خطأ أثناء حذف الصورة';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
