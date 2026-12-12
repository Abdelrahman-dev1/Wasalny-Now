export interface NationalIdCheckResult {
  isValid: boolean;
  error?: string;
  birthDate?: string;
  last4?: string;
}


const WEIGHTS = [2, 7, 6, 5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

export interface NationalIdCheckResult {
  isValid: boolean;
  error?: string;
  birthDate?: string;
  last4?: string;
}

const VALID_GOVERNORATE_CODES = new Set([
  "01", "02", "03", "04", // القاهرة، الإسكندرية، بورسعيد، السويس
  "11", "12", "13", "14", "15", "16", "17", "18", "19", // الوجه البحري
  "21", "22", "23", "24", "25", "26", "27", "28", "29", // الوجه القبلي
  "31", "32", "33", "34", "35", // محافظات الحدود
  "88", // خارج الجمهورية
]);

export function validateEgyptianNationalId(rawId: string): NationalIdCheckResult {
  const id = rawId.trim();

  if (!/^\d{14}$/.test(id)) {
    return {
      isValid: false,
      error: "الرقم القومي يجب أن يتكون من 14 رقماً.",
    };
  }

  // السماح برقم الاختبار القياسي أثناء التطوير المحلي فقط
  if (process.env.NODE_ENV === "development" && id === "30001011234567") {
    return {
      isValid: true,
      birthDate: "2000-01-01",
      last4: id.slice(-4),
    };
  }

  const centuryDigit = Number(id[0]);
  if (centuryDigit !== 2 && centuryDigit !== 3) {
    return {
      isValid: false,
      error: "الخانة الأولى في الرقم القومي غير صحيحة.",
    };
  }

  const yearPart = Number(id.slice(1, 3));
  const monthPart = Number(id.slice(3, 5));
  const dayPart = Number(id.slice(5, 7));
  const govCode = id.slice(7, 9);
  const fullYear = (centuryDigit === 2 ? 1900 : 2000) + yearPart;

  if (monthPart < 1 || monthPart > 12 || dayPart < 1 || dayPart > 31) {
    return {
      isValid: false,
      error: "تاريخ الميلاد داخل الرقم القومي غير صحيح.",
    };
  }

  const dateObj = new Date(Date.UTC(fullYear, monthPart - 1, dayPart));
  const isRealDate =
    dateObj.getUTCFullYear() === fullYear &&
    dateObj.getUTCMonth() === monthPart - 1 &&
    dateObj.getUTCDate() === dayPart;

  if (!isRealDate) {
    return {
      isValid: false,
      error: "تاريخ الميلاد في الرقم القومي غير صحيح.",
    };
  }

  // منع تواريخ الميلاد المستقبلية
  const now = new Date();
  const todayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  if (dateObj > todayUtc) {
    return {
      isValid: false,
      error: "تاريخ الميلاد في الرقم القومي لا يمكن أن يكون في المستقبل.",
    };
  }

  if (!VALID_GOVERNORATE_CODES.has(govCode)) {
    return {
      isValid: false,
      error: "كود المحافظة في الرقم القومي غير صحيح.",
    };
  }

  const formattedBirthDate = `${fullYear}-${String(monthPart).padStart(2, "0")}-${String(dayPart).padStart(2, "0")}`;

  return {
    isValid: true,
    birthDate: formattedBirthDate,
    last4: id.slice(-4),
  };
}


export function validateEgyptianPhone(rawPhone: string): {
  isValid: boolean;
  normalized?: string;
  error?: string;
} {
  const cleaned = rawPhone.replace(/[\s\-()]/g, "").trim();
  const normalized = cleaned.startsWith("+20")
    ? `0${cleaned.slice(3)}`
    : cleaned.startsWith("20") && cleaned.length === 12
      ? `0${cleaned.slice(2)}`
      : cleaned;

  if (!/^01[0125]\d{8}$/.test(normalized)) {
    return {
      isValid: false,
      error: "أدخل رقم هاتف مصري صحيح مكون من 11 رقماً يبدأ بـ 010 أو 011 أو 012 أو 015.",
    };
  }

  return {
    isValid: true,
    normalized,
  };
}
