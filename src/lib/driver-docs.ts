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

  // كارت مضغوط أقصر من A7 عشان مفيش فراغ تحت الاسم (74mm x 90mm)
  const pdfW = 74;
  const pdfH = 90;

  const canvas = document.createElement("canvas");
  canvas.width = 740;
  canvas.height = 900;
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
  ctx.lineWidth = 7;
  roundRect(ctx, 18, 18, w - 36, h - 36, 26);
  ctx.stroke();

  // شريط علوي بالهوية الرباعية
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, "#7c3aed");
  grad.addColorStop(0.5, "#2563eb");
  grad.addColorStop(1, "#10b981");
  ctx.fillStyle = grad;
  ctx.fillRect(42, 42, w - 84, 9);

  // العنوان والوصف متقاربين
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 52px 'Plus Jakarta Sans', 'Cairo', sans-serif";
  ctx.fillText("Wasalny-Now", w / 2, 110);

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "700 26px 'Cairo', sans-serif";
  ctx.fillText("سائق معتمد • خدمة توصيل القرية", w / 2, 152);

  // مربع QR
  const qrSize = 460;
  const qrPad = 16;
  const qrX = (w - qrSize) / 2;
  const qrY = 182;

  ctx.fillStyle = "#ffffff";
  roundRect(ctx, qrX - qrPad, qrY - qrPad, qrSize + qrPad * 2, qrSize + qrPad * 2, 22);
  ctx.fill();
  ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

  // اسم السائق قريب من الـ QR
  const nameY = qrY + qrSize + 76;
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 44px 'Cairo', 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(payload.fullName, w / 2, nameY);

  // سطر المسح لازق بمقاس منطقي تحت الاسم
  ctx.fillStyle = "#6ee7b7";
  ctx.font = "700 24px 'Cairo', sans-serif";
  ctx.fillText("امسح الكود لفتح الصفحة", w / 2, nameY + 46);

  const imgData = canvas.toDataURL("image/jpeg", 0.92);
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [pdfW, pdfH],
  });
  pdf.addImage(imgData, "JPEG", 0, 0, pdfW, pdfH);
  pdf.save(`Wasalny-Now-QR-${payload.fullName.replace(/\s+/g, "-")}.pdf`);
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
 * توليد بطاقة QR للطباعة (A5) بتصميم أنيق ومشجع للسائق لطباعتها في أي مكتبة ووضعها على الماكينة
 */
// export async function generatePrintableQrCardPdf(
//   payload: DriverCardPayload
// ): Promise<void> {
//   await document.fonts.ready;

//   const qrDataUrl = await QRCode.toDataURL(payload.profileUrl, {
//     width: 420,
//     margin: 2,
//     color: {
//       dark: "#111827",
//       light: "#ffffff",
//     },
//   });
//   const qrImg = await loadImageFromSrc(qrDataUrl);

//   // أبعاد A5 بنسبة 150 DPI تقريباً للطباعة الواضحة
//   const canvas = document.createElement("canvas");
//   canvas.width = 874;
//   canvas.height = 1240;
//   const ctx = canvas.getContext("2d");
//   if (!ctx) return;

//   ctx.direction = "rtl";
//   ctx.textAlign = "right";

//   // خلفية وسط متزنة مع إطار أنيق
//   ctx.fillStyle = "#1c2135";
//   ctx.fillRect(0, 0, canvas.width, canvas.height);

//   ctx.strokeStyle = "#8b5cf6";
//   ctx.lineWidth = 8;
//   roundRect(ctx, 28, 28, canvas.width - 56, canvas.height - 56, 36);
//   ctx.stroke();

//   // شريط علوي بالهوية الرباعية
//   const grad = ctx.createLinearGradient(0, 0, canvas.width, 0);
//   grad.addColorStop(0, "#7c3aed");
//   grad.addColorStop(0.5, "#2563eb");
//   grad.addColorStop(1, "#10b981");
//   ctx.fillStyle = grad;
//   ctx.fillRect(60, 72, canvas.width - 120, 12);

//   // اسم المنصة بالإنجليزية السهلة
//   ctx.fillStyle = "#ffffff";
//   ctx.textAlign = "center";
//   ctx.font = "800 52px 'Plus Jakarta Sans', 'Cairo', sans-serif";
//   ctx.fillText("Wasalny-Now", canvas.width / 2, 150);

//   ctx.fillStyle = "#cbd5e1";
//   ctx.font = "700 28px 'Cairo', sans-serif";
//   ctx.fillText("سائق معتمد • خدمة توصيل القرية", canvas.width / 2, 200);

//   // مربع الـ QR في المنتصف
//   const qrBoxSize = 420;
//   const qrX = (canvas.width - qrBoxSize) / 2;
//   const qrY = 245;

//   ctx.fillStyle = "#ffffff";
//   roundRect(ctx, qrX - 18, qrY - 18, qrBoxSize + 36, qrBoxSize + 36, 28);
//   ctx.fill();
//   ctx.drawImage(qrImg, qrX, qrY, qrBoxSize, qrBoxSize);

//   // بيانات السائق بوضوح
//   ctx.textAlign = "center";
//   ctx.fillStyle = "#ffffff";
//   ctx.font = "800 38px 'Cairo', sans-serif";
//   ctx.fillText(payload.fullName, canvas.width / 2, 745);

//   ctx.fillStyle = "#93c5fd";
//   ctx.font = "700 28px 'Cairo', sans-serif";
//   ctx.fillText(
//     `القرية: ${payload.villageName}  |  المركبة: ${payload.vehicleType}`,
//     canvas.width / 2,
//     795
//   );

//   ctx.fillStyle = "#6ee7b7";
//   ctx.font = "700 26px 'Cairo', sans-serif";
//   ctx.fillText("امسح الكود بكاميرا الموبايل لفتح ملف السائق والطلب", canvas.width / 2, 845);

//   // صندوق تحفيزي للطباعة والتركيب على الماكينة
//   ctx.fillStyle = "rgba(37, 43, 68, 0.95)";
//   roundRect(ctx, 70, 895, canvas.width - 140, 250, 24);
//   ctx.fill();

//   ctx.textAlign = "right";
//   ctx.fillStyle = "#fca5a5";
//   ctx.font = "800 26px 'Cairo', sans-serif";
//   ctx.fillText("تنبيه مهم للسائق:", canvas.width - 105, 945);

//   ctx.fillStyle = "#f1f5f9";
//   ctx.font = "600 23px 'Cairo', sans-serif";
//   ctx.fillText(
//     "• يمكنك طباعة هذه البطاقة في أي مكتبة وتثبيتها في مكان واضح على الماكينة.",
//     canvas.width - 105,
//     995
//   );
//   ctx.fillText(
//     "• وجود الكود يسهّل على الركاب والأهالي الوصول إليك وطلب مشوارك بسرعة.",
//     canvas.width - 105,
//     1040
//   );
//   ctx.fillText(
//     "• حافظ على نظافة الكود ووضوحه ليظل قابلاً للمسح السريع دائماً.",
//     canvas.width - 105,
//     1085
//   );

//   const imgData = canvas.toDataURL("image/jpeg", 0.92);
//   const pdf = new jsPDF({
//     orientation: "portrait",
//     unit: "mm",
//     format: "a5",
//   });
//   pdf.addImage(imgData, "JPEG", 0, 0, 148, 210);
//   pdf.save(`Wasalny-Now-QR-${payload.fullName.replace(/\s+/g, "-")}.pdf`);
// }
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
// ==========
// ==========
// ==========
// ==========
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
  ctx.fillText("ملف أرشيف ومراجعة سائق - Wasalny-Now", canvas.width - 70, 100);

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
