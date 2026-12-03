export interface NationalIdCheckResult {
  isValid: boolean;
  error?: string;
  birthDate?: string;
  last4?: string;
}

const WEIGHTS = [2, 7, 6, 5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

export function validateEgyptianNationalId(rawId: string): NationalIdCheckResult {
  const id = rawId.trim();

  if (!/^\d{14}$/.test(id)) {
    return {
      isValid: false,
      error: "الرقم القومي يجب أن يتكون من 14 رقماً صحيحاً بدون مسافات أو حروف.",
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
  const govCode = Number(id.slice(7, 9));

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
      error: "تاريخ الميلاد المسجل في الرقم القومي غير موجود بالتقويم.",
    };
  }

  const now = new Date();
  const ageYears = now.getFullYear() - fullYear;
  if (ageYears < 18 || ageYears > 80) {
    return {
      isValid: false,
      error: "عمر السائق يجب أن يكون بين 18 و 80 عاماً.",
    };
  }

  if (govCode < 1 || (govCode > 35 && govCode !== 88)) {
    return {
      isValid: false,
      error: "كود المحافظة داخل الرقم القومي غير صالح.",
    };
  }

  // التحقق من رقم التدقيق الأخير (Check Digit)
  let sum = 0;
  for (let i = 0; i < 13; i += 1) {
    sum += Number(id[i]) * WEIGHTS[i];
  }
  const remainder = sum % 11;
  const expectedCheckDigit = (11 - remainder) % 10;
  const actualCheckDigit = Number(id[13]);

  if (expectedCheckDigit !== actualCheckDigit) {
    return {
      isValid: false,
      error: "رقم التحقق الأخير في الرقم القومي غير مطابق؛ راجع الأرقام بدقة.",
    };
  }

  const formattedBirth = `${fullYear}-${String(monthPart).padStart(2, "0")}-${String(dayPart).padStart(2, "0")}`;

  return {
    isValid: true,
    birthDate: formattedBirth,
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
