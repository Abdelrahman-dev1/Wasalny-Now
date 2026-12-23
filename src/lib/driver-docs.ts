import { jsPDF } from "jspdf";
import QRCode from "qrcode";

export interface DriverCardPayload {
  driverId: string;
  fullName: string;
  phone: string;
  nationalIdLast4: string;
  nationalIdFull?: string | null;
  villageName: string;
  vehicleType: string;
  profileUrl: string;
  idCardDataUrl?: string | null;
}

/**
 * دمج وجهي بطاقة الرقم القومي في صورة واحدة مضغوطة (~200 KB) داخل المتصفح
 */
export async function mergeAndCompressIdCard(
  frontFile: File,
  backFile: File,
  maxWidth = 900,
  targetMaxBytes = 220_000
): Promise<{ dataUrl: string; blob: Blob }> {
  const [frontImg, backImg] = await Promise.all([
    loadImageFromFile(frontFile),
    loadImageFromFile(backFile),
  ]);

  const gap = 20;
  const cardHeight = Math.round(maxWidth * 0.34);
  const canvas = document.createElement("canvas");
  canvas.width = maxWidth;
  canvas.height = cardHeight * 2 + gap;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("تعذر تهيئة لوحة الرسم لدمج البطاقة.");
  }

  ctx.fillStyle = "#1c2135";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  drawFittedImage(ctx, frontImg, 12, 12, canvas.width - 24, cardHeight - 16);
  drawFittedImage(
    ctx,
    backImg,
    12,
    cardHeight + gap / 2,
    canvas.width - 24,
    cardHeight - 16
  );

  let quality = 0.82;
  let dataUrl = canvas.toDataURL("image/jpeg", quality);

  while (estimateBase64Bytes(dataUrl) > targetMaxBytes && quality > 0.3) {
    quality -= 0.08;
    dataUrl = canvas.toDataURL("image/jpeg", quality);
  }

  const blob = dataUrlToBlob(dataUrl);
  return { dataUrl, blob };
}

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
export async function generatePrintableQrCardPdf(
  payload: DriverCardPayload
): Promise<void> {
  await document.fonts.ready;

  const qrDataUrl = await QRCode.toDataURL(payload.profileUrl, {
    width: 520,
    margin: 2,
    errorCorrectionLevel: "H",
    color: {
      dark: "#111827",
      light: "#ffffff",
    },
  });
  const qrImg = await loadImageFromSrc(qrDataUrl);

  // كارت أصغر وأكثر إحكامًا مع الحفاظ على نفس النسب والهوية
  const pdfW = 68;
  const pdfH = 84;

  const canvas = document.createElement("canvas");
  canvas.width = 680;
  canvas.height = 840;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;

  ctx.direction = "rtl";
  ctx.textAlign = "center";

  // الخلفية المتزنة
  ctx.fillStyle = "#1c2135";
  ctx.fillRect(0, 0, w, h);

  // إطار بنفسجي قريب
  ctx.strokeStyle = "#8b5cf6";
  ctx.lineWidth = 6;
  roundRect(ctx, 16, 16, w - 32, h - 32, 24);
  ctx.stroke();

  // شريط علوي بالهوية الرباعية
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, "#7c3aed");
  grad.addColorStop(0.5, "#2563eb");
  grad.addColorStop(1, "#10b981");
  ctx.fillStyle = grad;
  ctx.fillRect(38, 38, w - 76, 8);

  // العنوان منفصل بوضوح عن الوصف
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 44px 'Plus Jakarta Sans', 'Cairo', sans-serif";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("وصلني ناو", w / 2, 102);

  // شارة/ميدالية اعتماد + علامة صح + وصف هادي بلون مميز
  const badgeText = "سائق معتمد • خدمة توصيل القرية";
  ctx.font = "600 21px 'Cairo', sans-serif";
  const textWidth = ctx.measureText(badgeText).width;
  const badgeY = 144;

  // ميدالية صغيرة يسار النص (في اتجاه RTL) ومؤشر صح يمين النص
  const medalX = w / 2 - textWidth / 2 - 22;
  const checkX = w / 2 + textWidth / 2 + 18;
  drawMiniMedal(ctx, medalX, badgeY - 7);
  drawMiniCheckBadge(ctx, checkX, badgeY - 7);

  ctx.fillStyle = "#93c5fd";
  ctx.fillText(badgeText, w / 2, badgeY);

  // مربع QR
  const qrSize = 420;
  const qrPad = 14;
  const qrX = (w - qrSize) / 2;
  const qrY = 174;

  ctx.fillStyle = "#ffffff";
  roundRect(
    ctx,
    qrX - qrPad,
    qrY - qrPad,
    qrSize + qrPad * 2,
    qrSize + qrPad * 2,
    20
  );
  ctx.fill();
  ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

  // اسم السائق بمسافة مريحة تحت الـ QR
  const nameY = qrY + qrSize + 68;
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 38px 'Cairo', 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(payload.fullName, w / 2, nameY);

  // سطر المسح أسفل الاسم مباشرة
  ctx.fillStyle = "#6ee7b7";
  ctx.font = "700 21px 'Cairo', sans-serif";
  ctx.fillText("امسح الكود لفتح الصفحة", w / 2, nameY + 40);

  const imgData = canvas.toDataURL("image/jpeg", 0.92);
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [pdfW, pdfH],
  });
  pdf.addImage(imgData, "JPEG", 0, 0, pdfW, pdfH);
  pdf.save(`وصلني_ناو-QR-${payload.fullName.replace(/\s+/g, "-")}.pdf`);
}

function drawMiniCheckBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number
) {
  ctx.save();
  ctx.direction = "ltr";
  ctx.fillStyle = "rgba(16, 185, 129, 0.18)";
  ctx.strokeStyle = "#34d399";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = "#a7f3d0";
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(cx - 4.5, cy + 0.5);
  ctx.lineTo(cx - 1.2, cy + 4);
  ctx.lineTo(cx + 5, cy - 3.5);
  ctx.stroke();
  ctx.restore();
}

function drawMiniMedal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number
) {
  ctx.save();
  ctx.direction = "ltr";

  // شريطان صغيرات للميدالية
  ctx.fillStyle = "#60a5fa";
  ctx.beginPath();
  ctx.moveTo(cx - 5, cy + 4);
  ctx.lineTo(cx - 1, cy + 4);
  ctx.lineTo(cx - 3.5, cy + 12);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#fbbf24";
  ctx.beginPath();
  ctx.moveTo(cx + 1, cy + 4);
  ctx.lineTo(cx + 5, cy + 4);
  ctx.lineTo(cx + 3.5, cy + 12);
  ctx.closePath();
  ctx.fill();

  // قرص الميدالية
  ctx.fillStyle = "#f59e0b";
  ctx.strokeStyle = "#fde68a";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cx, cy - 1, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}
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

/**
 * توليد ملف PDF أرشيفي محلي للسائق يشمل البيانات النصية وصورة البطاقة المدمجة بوضوح كامل
 */
export async function generateDriverArchivePdf(
  payload: DriverCardPayload
): Promise<void> {
  await document.fonts.ready;

  const canvas = document.createElement("canvas");
  canvas.width = 1240;
  canvas.height = 1754;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.fillStyle = "#1c2135";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "right";
  ctx.direction = "rtl";
  ctx.font = "800 44px 'Cairo', sans-serif";
  ctx.fillText('ملف أرشيف ومراجعة سائق - وصلني ناو', canvas.width - 70, 100);
  ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(70, 135);
  ctx.lineTo(canvas.width - 70, 135);
  ctx.stroke();

  const nationalIdValue = payload.nationalIdFull?.trim()
    ? payload.nationalIdFull.trim()
    : `****${payload.nationalIdLast4}`;

  const lines = [
    `الاسم الكامل: ${payload.fullName}`,
    `رقم الهاتف: ${payload.phone}`,
    `الرقم القومي: ${nationalIdValue}`,
    `القرية: ${payload.villageName}`,
    `نوع المركبة: ${payload.vehicleType}`,
    `تاريخ إصدار الملف: ${new Date().toLocaleString("ar-EG")}`,
  ];

  ctx.font = "700 30px 'Cairo', sans-serif";
  ctx.fillStyle = "#e2e8f0";
  lines.forEach((line, idx) => {
    ctx.fillText(line, canvas.width - 70, 205 + idx * 54);
  });

  if (payload.idCardDataUrl) {
    try {
      const idImg = await loadImageFromSrc(payload.idCardDataUrl);
      ctx.fillStyle = "#93c5fd";
      ctx.font = "800 32px 'Cairo', sans-serif";
      ctx.fillText("صورة البطاقة المدمجة للمراجعة:", canvas.width - 70, 585);
      ctx.drawImage(idImg, 70, 620, canvas.width - 140, 760);
    } catch {
      ctx.fillStyle = "#fca5a5";
      ctx.font = "700 26px 'Cairo', sans-serif";
      ctx.fillText("تعذر تضمين صورة البطاقة في هذا الملف.", canvas.width - 70, 620);
    }
  }

  const imgData = canvas.toDataURL("image/jpeg", 0.9);
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });
  pdf.addImage(imgData, "JPEG", 0, 0, 210, 297);

  const safeName = (payload.fullName || "Driver")
    .trim()
    .replace(/[\\/:*?"<>|]/g, "")
    .replace(/\s+/g, "-");
  const safePhone = (payload.phone || "NoPhone").trim().replace(/\s+/g, "");

  pdf.save(`Driver-Archive-${safeName}-${safePhone}.pdf`);
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("صيغة الصورة غير مدعومة في المتصفح؛ اختر صورة JPG أو PNG."));
    };
    img.src = objectUrl;
  });
}

function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(",");
  const mimeMatch = parts[0].match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : "image/jpeg";
  const binary = atob(parts[1] || "");
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function loadImageFromSrc(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("تعذر تحميل الصورة."));
    img.src = src;
  });
}

function drawFittedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  maxW: number,
  maxH: number
) {
  const ratio = Math.min(maxW / img.width, maxH / img.height);
  const w = img.width * ratio;
  const h = img.height * ratio;
  const offsetX = x + (maxW - w) / 2;
  const offsetY = y + (maxH - h) / 2;
  ctx.drawImage(img, offsetX, offsetY, w, h);
}

function estimateBase64Bytes(dataUrl: string): number {
  const base64 = dataUrl.split(",")[1] || "";
  return Math.round((base64.length * 3) / 4);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
