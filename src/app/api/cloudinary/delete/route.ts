import { NextRequest, NextResponse } from 'next/server';

async function sha1Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-1', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function POST(req: NextRequest) {
  try {
    const { public_id } = (await req.json()) as { public_id?: string };

    if (!public_id || typeof public_id !== 'string') {
      return NextResponse.json({ error: 'public_id مطلوب' }, { status: 400 });
    }

    const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;

    if (!cloudName || !apiKey || !apiSecret) {
      return NextResponse.json(
        { error: 'إعدادات Cloudinary ناقصة في السيرفر' },
        { status: 500 }
      );
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const signature = await sha1Hex(
      `public_id=${public_id}&timestamp=${timestamp}${apiSecret}`
    );

    const body = new URLSearchParams({
      public_id,
      api_key: apiKey,
      timestamp: String(timestamp),
      signature,
    });

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`,
      { method: 'POST', body }
    );

    const data = await res.json();

    if (!res.ok || (data.result !== 'ok' && data.result !== 'not found')) {
      return NextResponse.json(
        { error: 'فشل حذف الصورة من Cloudinary', details: data },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true, result: data.result });
  } catch {
    return NextResponse.json({ error: 'خطأ داخلي أثناء الحذف' }, { status: 500 });
  }
}
