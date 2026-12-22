'use client';

import { useEffect, useMemo, useState } from 'react';
import { NiceSelect, type NiceSelectOption } from '@/components/NiceSelect';


import {
  CheckCircle2,
  XCircle,
  Search,
  ExternalLink,
  Wallet,
  CreditCard,
  ChevronRight,
  Plus,
  Pencil,
  Trash2,
  Power,
  AlertTriangle,
  CalendarClock,
  Download,
  SlidersHorizontal,
  StickyNote,
  RefreshCw,
  FileDown,
  Eye,
  Send,
  MessageCircle,
  Phone,
  EyeOff,
  Copy,
  Check,
  X,
  ChevronLeft,
  Calendar,
  Clock,
  Bell,
} from 'lucide-react';


import { createClient } from '@/lib/supabase/client';
import { generateDriverArchivePdf } from '@/lib/driver-docs';
import DriverTgReminderTab from '@/components/admin/DriverTgReminderTab';


// ============
// ============
// ============
const formatRideTiming = (value?: string | null) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  return {
    dateLabel: date.toLocaleDateString('ar-EG-u-nu-latn', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric', // <-- أضفنا السنة هنا
    }),
    timeLabel: date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }),
  };
};
// ============
// ============
// ============
// ============
// ============
// ============
// ============
type SubscriptionSortBy =
  | 'newest'
  | 'highest_remaining'
  | 'expiring_first'
  | 'highest_paid';

const subscriptionSortOptions: NiceSelectOption<SubscriptionSortBy>[] = [
  { value: 'newest', label: 'الترتيب: الأحدث تقديمًا' },
  { value: 'highest_remaining', label: 'الترتيب: الأكثر متبقيًا' },
  { value: 'expiring_first', label: 'الترتيب: الأقرب للانتهاء' },
  { value: 'highest_paid', label: 'الترتيب: الأكثر دفعًا' },
];
// ============
// ============
// ============
// ============
// ============


export interface DriverSubscriptionPayment {
  id: string;
  driver_id: string;
  user_id: string;
  amount: number;
  payment_method:
    | 'cash'
    | 'vodafone_cash'
    | 'instapay'
    | 'bank_transfer'
    | 'other'
    | string;
  paid_at: string;
  notes: string | null;
  created_at: string;
}

interface AdminDriverRow {
  id: string;
  user_id: string;
  village_id: string;
  national_id_last4: string;
  national_id_full?: string | null;
  vehicle_type: string;
  vehicle_plate: string | null;
  approval_status:
    | 'pending'
    | 'approved'
    | 'rejected'
    | 'suspended'
    | 'blocked'
    | 'cancelled';
  is_available?: boolean;
  subscription_active: boolean;
  subscription_expires_at: string | null;
  subscription_fee: number;
  subscription_plan_days: number;
  admin_note: string | null;
  payments?: DriverSubscriptionPayment[];
  telegram_linked: boolean;
  telegram_display_name: string | null;
  id_card_cloudinary_url: string | null;
  completed_trips: number;
  created_at: string;
  profiles: {
    full_name: string;
    phone: string | null;
    email: string;
    is_banned?: boolean | null;
    ban_reason?: string | null;
  } | null;
  villages: {
    name: string;
    telegram_chat_id: string | null;
  } | null;
}






export default function AdminDriversPage() {
  const [drivers, setDrivers] = useState<AdminDriverRow[]>([]);
  const [hiddenDriverIds, setHiddenDriverIds] = useState<string[]>([]);
  const [tab, setTab] = useState<
    'pending' | 'approved' | 'rejected' | 'blocked'
  >('pending');
  const [groupSearch, setGroupSearch] = useState('');
  const [selectedDriver, setSelectedDriver] = useState<AdminDriverRow | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  // ==============================
  // ==============================
  // ==============================
  // ==============================



  // ==============================
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(5);

  const pageSizeOptions: NiceSelectOption<string>[] = [
    { value: '5', label: '5 / صفحة' },
    { value: '10', label: '10 / صفحة' },
    { value: '20', label: '20 / صفحة' },
    { value: '50', label: '50 / صفحة' },
  ];
  // ==============================
  // ==============================

  const [paymentsByDriverId, setPaymentsByDriverId] = useState<
    Record<string, DriverSubscriptionPayment[]>
  >({});
  const [subscriptionFilter, setSubscriptionFilter] = useState<
    'all' | 'inactive_or_unpaid' | 'expiring_soon' | 'active_paid'
  >('all');
  const [sortBy, setSortBy] = useState<
    'newest' | 'highest_remaining' | 'expiring_first' | 'highest_paid'
  >('newest');

  // تبويب داخل نافذة المراجعة ('overview' | 'finance')

  // فورم إضافة / تعديل دفعة
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<string>('cash');
  const [paymentPaidAt, setPaymentPaidAt] = useState<string>(() =>
    new Date().toISOString().slice(0, 16),
  );
  const [paymentNotes, setPaymentNotes] = useState<string>('');
  const [autoActivateOnPayment, setAutoActivateOnPayment] =
    useState<boolean>(true);
  const [autoExtendDaysOnPayment, setAutoExtendDaysOnPayment] =
    useState<boolean>(true);

  // تعديل قيمة الاشتراك والمدة والملاحظة الإدارية للسائق
  const [feeInput, setFeeInput] = useState<string>('0');
  const [planDaysInput, setPlanDaysInput] = useState<string>('30');
  const [expiresAtInput, setExpiresAtInput] = useState<string>('');
  const [adminNoteInput, setAdminNoteInput] = useState<string>('');
  const [savingFinanceMeta, setSavingFinanceMeta] = useState<boolean>(false);

  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================

  async function handleToggleBanDriverUser(
    driverUserId: string,
    currentlyBanned: boolean,
  ) {
    const supabase = createClient();
    const nextBanned = !currentlyBanned;

    const { error } = await supabase
      .from('profiles')
      .update({
        is_banned: nextBanned,
        ban_reason: nextBanned ? 'إيقاف وحظر حساب السائق من الإدارة' : null,
      })
      .eq('id', driverUserId);

    if (!error) {
      await supabase
        .from('drivers')
        .update({
          approval_status: nextBanned ? 'blocked' : 'approved',
        })
        .eq('user_id', driverUserId);

      await loadDrivers();
    }
  }
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  function getDriverFinanceSummary(driver: AdminDriverRow) {
    const driverPayments =
      paymentsByDriverId[driver.id] ?? driver.payments ?? [];
    const totalPaid = driverPayments.reduce(
      (sum, item) => sum + Number(item.amount || 0),
      0,
    );
    const fee = Math.max(0, Number(driver.subscription_fee || 0));
    const remaining = Math.max(0, fee - totalPaid);
    const overpayment = Math.max(0, totalPaid - fee);
    const paidPercent =
      fee > 0 ? Math.min(100, Math.round((totalPaid / fee) * 100)) : 100;

    const nowMs = Date.now();
    const expiresMs = driver.subscription_expires_at
      ? new Date(driver.subscription_expires_at).getTime()
      : null;
    const daysLeft =
      expiresMs !== null
        ? Math.ceil((expiresMs - nowMs) / (1000 * 60 * 60 * 24))
        : null;
    const isExpired = expiresMs !== null && expiresMs < nowMs;
    const isExpiringSoon =
      expiresMs !== null && !isExpired && daysLeft !== null && daysLeft <= 5;

    return {
      payments: driverPayments,
      totalPaid,
      fee,
      remaining,
      overpayment,
      paidPercent,
      daysLeft,
      isExpired,
      isExpiringSoon,
    };
  }

  async function handleToggleSubscriptionActive(driver: AdminDriverRow) {
    if (driver.approval_status !== 'approved') return;

    const nextActive = !driver.subscription_active;
    const summary = getDriverFinanceSummary(driver);

    const confirmMsg = nextActive
      ? `تأكيد تنشيط اشتراك السائق (${driver.profiles?.full_name || 'سائق'})؟\nالمتبقي عليه: ${summary.remaining.toLocaleString('ar-EG')} ج.م`
      : `تأكيد إلغاء تنشيط اشتراك السائق (${driver.profiles?.full_name || 'سائق'})؟ سيظهر له تنبيه دفع الاشتراك ويتوقف عن العمل.`;

    if (typeof window !== 'undefined' && !window.confirm(confirmMsg)) {
      return;
    }

    setActionLoading(true);
    const supabase = createClient();

    const planDays = Math.max(1, Number(driver.subscription_plan_days || 30));
    const baseMs =
      driver.subscription_expires_at &&
      new Date(driver.subscription_expires_at).getTime() > Date.now()
        ? new Date(driver.subscription_expires_at).getTime()
        : Date.now();

    const nextExpiresAt = nextActive
      ? driver.subscription_expires_at && !summary.isExpired
        ? driver.subscription_expires_at
        : new Date(baseMs + planDays * 24 * 60 * 60 * 1000).toISOString()
      : driver.subscription_expires_at;

    const { error } = await supabase
      .from('drivers')
      .update({
        subscription_active: nextActive,
        is_available: nextActive ? driver.is_available : false,
        subscription_expires_at: nextExpiresAt,
        updated_at: new Date().toISOString(),
      })
      .eq('id', driver.id);

    if (!error) {
      await supabase.from('audit_logs').insert({
        action_type: nextActive
          ? 'DRIVER_SUBSCRIPTION_ACTIVATED'
          : 'DRIVER_SUBSCRIPTION_DEACTIVATED',
        target_table: 'drivers',
        target_id: driver.id,
        metadata_json: JSON.stringify({
          driver_name: driver.profiles?.full_name,
          village: driver.villages?.name,
          subscription_active: nextActive,
          remaining: summary.remaining,
        }),
      });

      await loadDrivers();
      setSelectedDriver((prev) =>
        prev && prev.id === driver.id
          ? {
              ...prev,
              subscription_active: nextActive,
              is_available: nextActive ? prev.is_available : false,
              subscription_expires_at: nextExpiresAt,
            }
          : prev,
      );
    } else {
      console.error('Error toggling subscription_active:', error);
    }

    setActionLoading(false);
  }

  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  const [modalTab, setModalTab] = useState<'overview' | 'finance' | 'telegram'>(
    'overview',
  );
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  function openDriverModal(
    driver: AdminDriverRow,
    initialTab: 'overview' | 'finance' = 'overview',
  ) {
    const summary = getDriverFinanceSummary(driver);
    setSelectedDriver(driver);
    setModalTab(initialTab);
    setEditingPaymentId(null);
    setPaymentAmount(summary.remaining > 0 ? String(summary.remaining) : '');
    setPaymentMethod('cash');
    setPaymentPaidAt(
      new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16),
    );
    setPaymentNotes('');
    setFeeInput(String(driver.subscription_fee ?? 0));
    setPlanDaysInput(String(driver.subscription_plan_days ?? 30));
    setExpiresAtInput(
      driver.subscription_expires_at
        ? new Date(
            new Date(driver.subscription_expires_at).getTime() -
              new Date().getTimezoneOffset() * 60000,
          )
            .toISOString()
            .slice(0, 16)
        : '',
    );
    setAdminNoteInput(driver.admin_note ?? '');
  }

  function resetPaymentForm(driver?: AdminDriverRow | null) {
    const target = driver ?? selectedDriver;
    const summary = target ? getDriverFinanceSummary(target) : null;
    setEditingPaymentId(null);
    setPaymentAmount(
      summary && summary.remaining > 0 ? String(summary.remaining) : '',
    );
    setPaymentMethod('cash');
    setPaymentPaidAt(
      new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16),
    );
    setPaymentNotes('');
  }

  function startEditingPayment(payment: DriverSubscriptionPayment) {
    setEditingPaymentId(payment.id);
    setPaymentAmount(String(payment.amount));
    setPaymentMethod(payment.payment_method || 'cash');
    setPaymentPaidAt(
      payment.paid_at
        ? new Date(
            new Date(payment.paid_at).getTime() -
              new Date().getTimezoneOffset() * 60000,
          )
            .toISOString()
            .slice(0, 16)
        : new Date().toISOString().slice(0, 16),
    );
    setPaymentNotes(payment.notes ?? '');
  }

  async function handleSaveSubscriptionSettings() {
    if (!selectedDriver) return;
    setSavingFinanceMeta(true);
    const supabase = createClient();

    const parsedFee = Math.max(0, Number(feeInput) || 0);
    const parsedDays = Math.max(1, Number(planDaysInput) || 30);
    const parsedExpiresIso = expiresAtInput
      ? new Date(expiresAtInput).toISOString()
      : null;
    const trimmedNote = adminNoteInput.trim() || null;

    const { error } = await supabase
      .from('drivers')
      .update({
        subscription_fee: parsedFee,
        subscription_plan_days: parsedDays,
        subscription_expires_at: parsedExpiresIso,
        admin_note: trimmedNote,
        updated_at: new Date().toISOString(),
      })
      .eq('id', selectedDriver.id);

    if (!error) {
      await supabase.from('audit_logs').insert({
        action_type: 'DRIVER_SUBSCRIPTION_SETTINGS_UPDATED',
        target_table: 'drivers',
        target_id: selectedDriver.id,
        metadata_json: JSON.stringify({
          driver_name: selectedDriver.profiles?.full_name,
          subscription_fee: parsedFee,
          subscription_plan_days: parsedDays,
          subscription_expires_at: parsedExpiresIso,
        }),
      });

      const updatedDriver: AdminDriverRow = {
        ...selectedDriver,
        subscription_fee: parsedFee,
        subscription_plan_days: parsedDays,
        subscription_expires_at: parsedExpiresIso,
        admin_note: trimmedNote,
      };
      setSelectedDriver(updatedDriver);
      await loadDrivers();
    } else {
      console.error('Error updating subscription settings:', error);
    }

    setSavingFinanceMeta(false);
  }

  async function handleSavePayment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedDriver) return;

    const numericAmount = Number(paymentAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      if (typeof window !== 'undefined') {
        window.alert('من فضلك أدخل مبلغًا صحيحًا أكبر من صفر.');
      }
      return;
    }

    setActionLoading(true);
    const supabase = createClient();
    const paidIso = paymentPaidAt
      ? new Date(paymentPaidAt).toISOString()
      : new Date().toISOString();

    if (editingPaymentId) {
      const { error } = await supabase
        .from('driver_subscription_payments')
        .update({
          amount: numericAmount,
          payment_method: paymentMethod,
          paid_at: paidIso,
          notes: paymentNotes.trim() || null,
        })
        .eq('id', editingPaymentId);

      if (error) {
        console.error('Error updating payment:', error);
        setActionLoading(false);
        return;
      }

      await supabase.from('audit_logs').insert({
        action_type: 'DRIVER_PAYMENT_UPDATED',
        target_table: 'driver_subscription_payments',
        target_id: editingPaymentId,
        metadata_json: JSON.stringify({
          driver_id: selectedDriver.id,
          driver_name: selectedDriver.profiles?.full_name,
          amount: numericAmount,
          payment_method: paymentMethod,
        }),
      });
    } else {
      const { error } = await supabase
        .from('driver_subscription_payments')
        .insert({
          driver_id: selectedDriver.id,
          user_id: selectedDriver.user_id,
          amount: numericAmount,
          payment_method: paymentMethod,
          paid_at: paidIso,
          notes: paymentNotes.trim() || null,
        });

      if (error) {
        console.error('Error inserting payment:', error);
        setActionLoading(false);
        return;
      }

      await supabase.from('audit_logs').insert({
        action_type: 'DRIVER_PAYMENT_ADDED',
        target_table: 'driver_subscription_payments',
        target_id: selectedDriver.id,
        metadata_json: JSON.stringify({
          driver_name: selectedDriver.profiles?.full_name,
          amount: numericAmount,
          payment_method: paymentMethod,
        }),
      });

      if (autoActivateOnPayment || autoExtendDaysOnPayment) {
        const planDays = Math.max(
          1,
          Number(selectedDriver.subscription_plan_days || 30),
        );
        const currentExpMs = selectedDriver.subscription_expires_at
          ? new Date(selectedDriver.subscription_expires_at).getTime()
          : 0;
        const baseMs =
          autoExtendDaysOnPayment && currentExpMs > Date.now()
            ? currentExpMs
            : Date.now();
        const nextExpiresAt = autoExtendDaysOnPayment
          ? new Date(baseMs + planDays * 24 * 60 * 60 * 1000).toISOString()
          : selectedDriver.subscription_expires_at;

        await supabase
          .from('drivers')
          .update({
            subscription_active: autoActivateOnPayment
              ? true
              : selectedDriver.subscription_active,
            subscription_expires_at: nextExpiresAt,
            updated_at: new Date().toISOString(),
          })
          .eq('id', selectedDriver.id);

        setSelectedDriver((prev) =>
          prev
            ? {
                ...prev,
                subscription_active: autoActivateOnPayment
                  ? true
                  : prev.subscription_active,
                subscription_expires_at: nextExpiresAt,
              }
            : prev,
        );
      }
    }

    await loadDrivers();
    resetPaymentForm(selectedDriver);
    setActionLoading(false);
  }

  async function handleDeletePayment(payment: DriverSubscriptionPayment) {
    if (!selectedDriver) return;
    if (
      typeof window !== 'undefined' &&
      !window.confirm(
        `حذف دفعة بقيمة ${Number(payment.amount).toLocaleString('ar-EG')} ج.م؟`,
      )
    ) {
      return;
    }

    setActionLoading(true);
    const supabase = createClient();

    const { error } = await supabase
      .from('driver_subscription_payments')
      .delete()
      .eq('id', payment.id);

    if (!error) {
      await supabase.from('audit_logs').insert({
        action_type: 'DRIVER_PAYMENT_DELETED',
        target_table: 'driver_subscription_payments',
        target_id: payment.id,
        metadata_json: JSON.stringify({
          driver_id: selectedDriver.id,
          driver_name: selectedDriver.profiles?.full_name,
          amount: payment.amount,
        }),
      });

      if (editingPaymentId === payment.id) {
        resetPaymentForm(selectedDriver);
      }
      await loadDrivers();
    } else {
      console.error('Error deleting payment:', error);
    }

    setActionLoading(false);
  }
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  function handleExportDriverStatementPdf(driver: AdminDriverRow) {
    if (typeof window === 'undefined') return;
    const summary = getDriverFinanceSummary(driver);

    const methodLabels: Record<string, string> = {
      cash: 'كاش (Cash)',
      vodafone_cash: 'فودافون كاش (Vodafone Cash)',
      instapay: 'إنستا باي (InstaPay)',
      bank_transfer: 'تحويل بنكي (Bank Transfer)',
      other: 'أخرى (Other)',
    };

    const escapeHtml = (val: unknown) =>
      String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const driverName = escapeHtml(
      driver.profiles?.full_name || 'سائق / Driver',
    );
    const driverPhone = escapeHtml(driver.profiles?.phone || 'غير مسجل');
    const villageName = escapeHtml(driver.villages?.name || 'غير محدد');
    const vehicleType = escapeHtml(driver.vehicle_type || '-');
    const adminNote = escapeHtml(driver.admin_note || '');
    const statusLabel = driver.subscription_active
      ? 'نشط ومفعّل / Active'
      : 'غير نشط / Inactive';
    const expiresLabel = driver.subscription_expires_at
      ? new Date(driver.subscription_expires_at).toLocaleDateString('ar-EG', {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        })
      : 'غير محدد / Not set';
    const printedAt = new Date().toLocaleString('ar-EG', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    const paymentsRows =
      summary.payments.length === 0
        ? `<tr><td colspan="5" style="text-align:center; padding:18px; color:#64748b;">لا توجد دفعات مسجلة حتى الآن — No payments recorded</td></tr>`
        : summary.payments
            .map(
              (p, idx) => `
              <tr>
                <td style="text-align:center;">${idx + 1}</td>
                <td style="font-weight:700; color:#047857;">${Number(p.amount).toLocaleString('en-US')} ج.م</td>
                <td>${escapeHtml(methodLabels[p.payment_method] || p.payment_method)}</td>
                <td dir="ltr" style="text-align:center;">${new Date(
                  p.paid_at,
                ).toLocaleString('en-GB', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: true,
                })}</td>
                <td>${escapeHtml(p.notes || '-')}</td>
              </tr>
            `,
            )
            .join('');

    const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>كشف حساب السائق - ${driverName}</title>
  <style>
    * { box-sizing: border-box; font-family: 'Segoe UI', Tahoma, Arial, sans-serif; }
    body { margin: 0; padding: 24px; background: #f8fafc; color: #0f172a; }
    .sheet {
      max-width: 820px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 16px;
      padding: 28px;
      box-shadow: 0 4px 20px rgba(15, 23, 42, 0.06);
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #7c3aed;
      padding-bottom: 16px;
      margin-bottom: 20px;
    }
    .title { font-size: 22px; font-weight: 800; color: #1e1b4b; margin: 0; }
    .subtitle { font-size: 12px; color: #64748b; margin: 4px 0 0; }
    .badge {
      padding: 6px 14px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 700;
      background: ${driver.subscription_active ? '#dcfce7' : '#fef3c7'};
      color: ${driver.subscription_active ? '#166534' : '#92400e'};
      border: 1px solid ${driver.subscription_active ? '#86efac' : '#fcd34d'};
    }
    .info-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10px 20px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 14px 16px;
      font-size: 13px;
      margin-bottom: 20px;
    }
    .info-grid span { color: #64748b; }
    .cards {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      margin-bottom: 22px;
    }
    .card {
      border-radius: 12px;
      padding: 14px;
      border: 1px solid #e2e8f0;
      background: #f8fafc;
    }
    .card.paid { background: #ecfdf5; border-color: #a7f3d0; }
    .card.rem { background: ${summary.remaining > 0 ? '#fffbeb' : '#ecfdf5'}; border-color: ${summary.remaining > 0 ? '#fde68a' : '#a7f3d0'}; }
    .card-label { font-size: 11px; color: #475569; margin: 0 0 6px; }
    .card-val { font-size: 18px; font-weight: 800; margin: 0; color: #0f172a; }
    .card.paid .card-val { color: #047857; }
    .card.rem .card-val { color: ${summary.remaining > 0 ? '#b45309' : '#047857'}; }
    h3 { font-size: 15px; margin: 0 0 10px; color: #1e293b; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    th, td { border: 1px solid #e2e8f0; padding: 9px 10px; text-align: right; }
    th { background: #1e293b; color: #ffffff; font-weight: 700; }
    tr:nth-child(even) td { background: #f8fafc; }
    .note-box {
      margin-top: 18px;
      padding: 12px 14px;
      border-radius: 10px;
      background: #f1f5f9;
      border-right: 4px solid #7c3aed;
      font-size: 12px;
      color: #334155;
    }
    .footer {
      margin-top: 24px;
      padding-top: 12px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: #64748b;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .sheet { border: none; box-shadow: none; padding: 12px; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <h1 class="title">كشف حساب اشتراك السائق</h1>
        <p class="subtitle">Driver Subscription Statement • وصلني الآن</p>
      </div>
      <div class="badge">${statusLabel}</div>
    </div>

    <div class="info-grid">
      <div><span>الاسم / Name: </span><strong>${driverName}</strong></div>
      <div><span>الهاتف / Phone: </span><strong dir="ltr">${driverPhone}</strong></div>
      <div><span>القرية / Village: </span><strong>${villageName}</strong></div>
      <div><span>المركبة / Vehicle: </span><strong>${vehicleType}</strong></div>
      <div><span>انتهاء الاشتراك / Expires: </span><strong>${expiresLabel}</strong></div>
      <div><span>عدد الدفعات / Payments: </span><strong>${summary.payments.length}</strong></div>
    </div>

    <div class="cards">
      <div class="card">
        <p class="card-label">قيمة الاشتراك / Subscription Fee</p>
        <p class="card-val">${summary.fee.toLocaleString('en-US')} ج.م</p>
      </div>
      <div class="card paid">
        <p class="card-label">إجمالي المدفوع / Total Paid</p>
        <p class="card-val">${summary.totalPaid.toLocaleString('en-US')} ج.م</p>
      </div>
      <div class="card rem">
        <p class="card-label">المتبقي / Remaining</p>
        <p class="card-val">${summary.remaining.toLocaleString('en-US')} ج.م</p>
      </div>
    </div>

    <h3>سجل الدفعات / Payment History</h3>
    <table>
      <thead>
        <tr>
          <th style="text-align:center; width:45px;">#</th>
          <th>المبلغ / Amount</th>
          <th>طريقة الدفع / Method</th>
          <th style="text-align:center;">التاريخ والوقت / Date</th>
          <th>ملاحظات / Notes</th>
        </tr>
      </thead>
      <tbody>
        ${paymentsRows}
      </tbody>
    </table>

    ${
      adminNote
        ? `<div class="note-box"><strong>ملاحظة إدارية / Admin Note:</strong> ${adminNote}</div>`
        : ''
    }

    <div class="footer">
      <span>تاريخ الطباعة / Printed at: ${printedAt}</span>
      <span>Driver ID: <span dir="ltr">${escapeHtml(driver.id.slice(0, 8))}</span></span>
    </div>
  </div>
  <script>
    window.onload = function () {
      setTimeout(function () { window.print(); }, 250);
    };
  </script>
</body>
</html>`;

    const printWindow = window.open('', '_blank', 'width=900,height=700');
    if (!printWindow) {
      window.alert('يرجى السماح بالنوافذ المنبثقة (Pop-ups) لتصدير ملف PDF.');
      return;
    }
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
  }
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  async function handleHideOrDeleteCancelledDriver(driverId: string) {
    setHiddenDriverIds((prev) =>
      prev.includes(driverId) ? prev : [...prev, driverId],
    );

    const supabase = createClient();

    await supabase
      .from('driver_cancelled_applications')
      .delete()
      .eq('id', driverId);

    await supabase
      .from('driver_national_ids')
      .delete()
      .eq('driver_id', driverId);

    const { error } = await supabase
      .from('drivers')
      .delete()
      .eq('id', driverId)
      .eq('approval_status', 'cancelled');

    if (error) {
      console.error('Error deleting cancelled driver application:', error);
    }

    setDrivers((prev) => prev.filter((item) => item.id !== driverId));
    if (selectedDriver?.id === driverId) {
      setSelectedDriver(null);
    }
  }
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================

  async function loadDrivers() {
    setLoading(true);
    const supabase = createClient();

    const [
      { data: driversData, error: driversError },
      { data: nationalIdsData, error: idsError },
      { data: cancelledAppsData, error: cancelledError },
      { data: villagesData },
    ] = await Promise.all([
      supabase
        .from('drivers')
        .select(
          `
 id, user_id, village_id, national_id_last4, vehicle_type, vehicle_plate,
          approval_status, is_available, subscription_active, subscription_expires_at,
          subscription_fee, subscription_plan_days, admin_note,
          telegram_linked, telegram_display_name,
          id_card_cloudinary_url, completed_trips, created_at,
          profiles:user_id ( full_name, phone, email, is_banned, ban_reason ),
          villages:village_id ( name, telegram_chat_id )
        `,
        )
        .order('created_at', { ascending: false }),
      supabase
        .from('driver_national_ids')
        .select('driver_id, national_id_full'),
      supabase
        .from('driver_cancelled_applications')
        .select(
          `
          id, original_driver_id, user_id, village_id, national_id_last4,
          national_id_full, vehicle_type, vehicle_plate, id_card_cloudinary_url,
          telegram_linked, telegram_display_name, cancelled_at, created_at
        `,
        )
        .order('cancelled_at', { ascending: false }),
      supabase.from('villages').select('id, name, telegram_chat_id'),
    ]);
    // =============
    // =============
    // =============
    // =============
    // =============
    const { data: paymentsData, error: paymentsError } = await supabase
      .from('driver_subscription_payments')
      .select(
        'id, driver_id, user_id, amount, payment_method, paid_at, notes, created_at',
      )
      .order('paid_at', { ascending: false });

    if (paymentsError) {
      console.warn('Could not load driver payments:', paymentsError.message);
    }

    const groupedPayments: Record<string, DriverSubscriptionPayment[]> = {};
    for (const p of (paymentsData as DriverSubscriptionPayment[]) ?? []) {
      if (!groupedPayments[p.driver_id]) {
        groupedPayments[p.driver_id] = [];
      }
      groupedPayments[p.driver_id].push(p);
    }
    setPaymentsByDriverId(groupedPayments);
    // =============
    // =============
    // =============
    // =============
    // =============
    if (driversError) {
      console.error('Error loading drivers:', driversError);
    }

    if (idsError) {
      console.warn('Could not load national IDs:', idsError.message);
    }

    if (cancelledError) {
      console.error(
        'Could not load cancelled applications:',
        cancelledError.message,
      );
    }

    const fullIdByDriverId = new Map<string, string>();
    for (const row of nationalIdsData ?? []) {
      if (row.driver_id && row.national_id_full) {
        fullIdByDriverId.set(row.driver_id, row.national_id_full);
      }
    }

    const villageMap = new Map<
      string,
      { name: string; telegram_chat_id: string | null }
    >();
    for (const v of villagesData ?? []) {
      villageMap.set(v.id, {
        name: v.name,
        telegram_chat_id: v.telegram_chat_id ?? null,
      });
    }

    const profileByUserId = new Map<string, AdminDriverRow['profiles']>();
    for (const d of (driversData as unknown as AdminDriverRow[]) ?? []) {
      if (d.user_id && d.profiles && !profileByUserId.has(d.user_id)) {
        profileByUserId.set(d.user_id, d.profiles);
      }
    }

    const mergedDrivers: AdminDriverRow[] = (
      (driversData as unknown as AdminDriverRow[]) ?? []
    ).map((driver) => ({
      ...driver,
      national_id_full: fullIdByDriverId.get(driver.id) ?? null,
      subscription_fee: Number(driver.subscription_fee ?? 0),
      subscription_plan_days: Number(driver.subscription_plan_days ?? 30),
      admin_note: driver.admin_note ?? null,
      payments: groupedPayments[driver.id] ?? [],
    }));

    const cancelledRows: AdminDriverRow[] = (
      (cancelledAppsData as unknown as Array<{
        id: string;
        original_driver_id: string;
        user_id: string;
        village_id: string | null;
        national_id_last4: string;
        national_id_full?: string | null;
        vehicle_type: string;
        vehicle_plate: string | null;
        id_card_cloudinary_url: string | null;
        telegram_linked: boolean;
        telegram_display_name: string | null;
        cancelled_at: string;
        created_at: string;
      }>) ?? []
    ).map((c) => ({
      id: c.id,
      user_id: c.user_id,
      village_id: c.village_id || '',
      national_id_last4: c.national_id_last4,
      national_id_full: c.national_id_full ?? null,
      vehicle_type: c.vehicle_type,
      vehicle_plate: c.vehicle_plate,
      approval_status: 'cancelled',
      subscription_active: false,
      telegram_linked: c.telegram_linked,
      telegram_display_name: c.telegram_display_name,
      id_card_cloudinary_url: c.id_card_cloudinary_url,
      completed_trips: 0,
      created_at: c.cancelled_at || c.created_at,
      profiles: profileByUserId.get(c.user_id) ?? null,
      villages: c.village_id ? (villageMap.get(c.village_id) ?? null) : null,
    }));

    setDrivers([...mergedDrivers, ...cancelledRows]);
    setLoading(false);
  }

  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================

  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  useEffect(() => {
    loadDrivers();
  }, []);
  // ====================
  // ====================
  // ====================
  useEffect(() => {
    setCurrentPage(1);
  }, [tab, groupSearch, pageSize]);
  // ====================
  // ====================
  // ====================

  async function updateDriverStatus(
    driver: AdminDriverRow,
    nextStatus: 'approved' | 'rejected' | 'suspended' | 'blocked',
  ) {
    setActionLoading(true);
    const supabase = createClient();

    await supabase
      .from('drivers')
      .update({
        approval_status: nextStatus,
        is_available: nextStatus === 'approved',
        updated_at: new Date().toISOString(),
      })
      .eq('id', driver.id);

    if (nextStatus === 'approved' && driver.user_id) {
      await supabase
        .from('profiles')
        .update({
          is_banned: false,
          ban_reason: null,
        })
        .eq('id', driver.user_id);
    }

    await supabase.from('audit_logs').insert({
      action_type: `DRIVER_${nextStatus.toUpperCase()}`,
      target_table: 'drivers',
      target_id: driver.id,
      metadata_json: JSON.stringify({
        driver_name: driver.profiles?.full_name,
        village: driver.villages?.name,
      }),
    });

    setActionLoading(false);
    setSelectedDriver(null);
    loadDrivers();
  }
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  const normalizeText = (val: unknown) =>
    String(val ?? '')
      .toLowerCase()
      .trim();

  const normalizePhoneDigits = (val: unknown) => {
    const digits = String(val ?? '').replace(/\D+/g, '');
    if (digits.startsWith('20') && digits.length > 10) {
      return digits.slice(2);
    }
    return digits;
  };

  const rawQuery = groupSearch.trim();
  const q = normalizeText(rawQuery);
  const qDigits = normalizePhoneDigits(rawQuery);

  const matchesDriverQuery = (d: any) => {
    if (!q) return true;

    const profile = Array.isArray(d.profiles) ? d.profiles[0] : d.profiles;

    const villageName = normalizeText(d.villages?.name);
    const driverName = normalizeText(
      profile?.full_name ||
        profile?.name ||
        d.full_name ||
        d.name ||
        d.telegram_display_name ||
        d.telegram_username,
    );
    const rawPhone = profile?.phone || d.phone || '';
    const phoneText = normalizeText(rawPhone);
    const phoneDigits = normalizePhoneDigits(rawPhone);

    const textMatch =
      villageName.includes(q) ||
      driverName.includes(q) ||
      phoneText.includes(q);

    const digitMatch =
      qDigits.length >= 3 &&
      phoneDigits.length > 0 &&
      (phoneDigits.includes(qDigits) ||
        `0${phoneDigits}`.includes(qDigits) ||
        qDigits.includes(phoneDigits));

    return textMatch || digitMatch;
  };

  const financeOverview = useMemo(() => {
    const approvedDrivers = drivers.filter(
      (d) =>
        d.approval_status === 'approved' && !hiddenDriverIds.includes(d.id),
    );
    let totalCollected = 0;
    let totalRemaining = 0;
    let activeCount = 0;
    let inactiveCount = 0;
    let expiringSoonCount = 0;

    for (const d of approvedDrivers) {
      const s = getDriverFinanceSummary(d);
      totalCollected += s.totalPaid;
      totalRemaining += s.remaining;
      if (d.subscription_active) activeCount += 1;
      else inactiveCount += 1;
      if (d.subscription_active && s.isExpiringSoon) expiringSoonCount += 1;
    }

    return {
      totalApproved: approvedDrivers.length,
      totalCollected,
      totalRemaining,
      activeCount,
      inactiveCount,
      expiringSoonCount,
    };
  }, [drivers, hiddenDriverIds, paymentsByDriverId]);
  // ===
  // ===
  // ===
  // ===
  // ===
  // ===
  const filteredDrivers = useMemo(() => {
    const list = drivers.filter((d) => {
      if (hiddenDriverIds.includes(d.id)) return false;

      const tabMatch =
        tab === 'pending'
          ? d.approval_status === 'pending' || d.approval_status === 'cancelled'
          : tab === 'rejected'
            ? d.approval_status === 'rejected'
            : tab === 'blocked'
              ? d.approval_status === 'blocked' ||
                d.approval_status === 'suspended'
              : d.approval_status === 'approved';

      if (!tabMatch || !matchesDriverQuery(d)) return false;

      if (tab === 'approved' && subscriptionFilter !== 'all') {
        const s = getDriverFinanceSummary(d);
        if (subscriptionFilter === 'inactive_or_unpaid') {
          return !d.subscription_active || s.remaining > 0;
        }
        if (subscriptionFilter === 'expiring_soon') {
          return d.subscription_active && (s.isExpiringSoon || s.isExpired);
        }
        if (subscriptionFilter === 'active_paid') {
          return d.subscription_active && s.remaining === 0;
        }
      }

      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'newest') {
        return (
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
      }
      const sa = getDriverFinanceSummary(a);
      const sb = getDriverFinanceSummary(b);
      if (sortBy === 'highest_remaining') return sb.remaining - sa.remaining;
      if (sortBy === 'highest_paid') return sb.totalPaid - sa.totalPaid;
      if (sortBy === 'expiring_first') {
        const da = sa.daysLeft ?? 99999;
        const db = sb.daysLeft ?? 99999;
        return da - db;
      }
      return 0;
    });
  }, [
    drivers,
    hiddenDriverIds,
    tab,
    groupSearch,
    subscriptionFilter,
    sortBy,
    paymentsByDriverId,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredDrivers.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedDrivers = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredDrivers.slice(start, start + pageSize);
  }, [filteredDrivers, safePage, pageSize]);
  // ===

  // ===
  // ===
  // ===
  // ===
  // ===
  // ===
  const villageGroupsMap = new Map<
    string,
    {
      id: string;
      name: string;
      chatId: string;
    }
  >();

  for (const d of drivers) {
    const villageName = d.villages?.name;
    const villageId = d.village_id;
    if (!villageName || !villageId) continue;

    if (!matchesDriverQuery(d)) continue;

    if (!villageGroupsMap.has(villageId)) {
      villageGroupsMap.set(villageId, {
        id: villageId,
        name: villageName,
        chatId: d.villages?.telegram_chat_id?.trim() || '',
      });
    }
  }

  const villageGroups = Array.from(villageGroupsMap.values());

  // ===============================
  // ===============================
  // ===============================
  // ===============================

  const getWhatsappUrl = (phone: string) => {
    const digits = phone.replace(/\D+/g, '');
    if (!digits) return null;

    // لو الرقم مصري وبيبدأ بـ 01 (مثلاً 010...) نحوله لـ 2010...
    const formatted = digits.startsWith('0')
      ? `2${digits}`
      : digits.startsWith('20')
        ? digits
        : `20${digits}`;

    return `https://wa.me/${formatted}`;
  };

  // ===============================
  // ===============================
  // ==============================
  const [groupsModalOpen, setGroupsModalOpen] = useState(false);
  const [copiedGroupId, setCopiedGroupId] = useState<string | null>(null);
  const [groupPage, setGroupPage] = useState(1);
  const GROUPS_PER_PAGE = 6;

  const visibleVillageGroups = useMemo(
    () => villageGroups.slice(0, 2),
    [villageGroups],
  );

  const filteredModalGroups = useMemo(() => {
    const q = groupSearch.trim().toLowerCase();
    if (!q) return villageGroups;
    return villageGroups.filter((g) => g.name.toLowerCase().includes(q));
  }, [villageGroups, groupSearch]);

  const totalGroupPages = Math.max(
    1,
    Math.ceil(filteredModalGroups.length / GROUPS_PER_PAGE),
  );
  const safeGroupPage = Math.min(groupPage, totalGroupPages);

  const paginatedModalGroups = useMemo(() => {
    const start = (safeGroupPage - 1) * GROUPS_PER_PAGE;
    return filteredModalGroups.slice(start, start + GROUPS_PER_PAGE);
  }, [filteredModalGroups, safeGroupPage]);

  function getTelegramGroupHref(chatId?: string | null): string {
    if (!chatId) return 'https://t.me';
    return chatId.startsWith('http')
      ? chatId
      : `https://web.telegram.org/k/#${chatId}`;
  }

  async function handleCopyGroupLink(groupId: string, href: string) {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(href);
      } else if (typeof document !== 'undefined') {
        const textarea = document.createElement('textarea');
        textarea.value = href;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }

      setCopiedGroupId(groupId);
      window.setTimeout(() => {
        setCopiedGroupId((prev) => (prev === groupId ? null : prev));
      }, 1800);
    } catch (err) {
      console.error('Failed to copy group link:', err);
    }
  }
  // ==============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  return (
    <div className='space-y-6'>
      {/* ============= */}
      {/* ============= */}
      {/* ============= */}
      {/* ============= */}
      {/* ============= */}
      {/* ============= */}
      <div className='flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-slate-400/15'>
        <div className='flex items-start justify-between gap-3'>
          <div>
            <h1 className='text-xl sm:text-2xl font-extrabold text-white'>
              Drivers
            </h1>
            <p className='text-[11px] sm:text-xs text-slate-300 mt-0.5'>
              معروض{' '}
              <span className='text-emerald-300 font-bold'>
                {paginatedDrivers.length}
              </span>{' '}
              من{' '}
              <span className='text-blue-300 font-bold'>
                {filteredDrivers.length}
              </span>{' '}
              (صفحة {safePage} من {totalPages} • {pageSize}/صفحة)
            </p>
          </div>

          <button
            type='button'
            onClick={loadDrivers}
            className='px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shrink-0'
          >
            <RefreshCw className='w-3.5 h-3.5' />
            <span className='hidden sm:inline'>Refresh</span>
          </button>
        </div>

        {filteredDrivers.length > 0 && (
          <div className='flex flex-wrap items-center gap-2'>
            <div className='w-28 shrink-0'>
              <NiceSelect<string>
                value={String(pageSize)}
                onChange={(val) => {
                  setPageSize(Number(val));
                  setCurrentPage(1);
                }}
                options={pageSizeOptions}
                title='عدد العناصر في الصفحة'
                placeholder='العدد...'
                searchable={false}
                className='block w-full'
                buttonClassName='w-full px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700/80 text-xs font-bold text-slate-200 outline-none'
                align='right'
              />
            </div>

            <div className='flex items-center gap-1.5 bg-slate-900/90 border border-slate-700/60 rounded-xl p-1 max-w-full'>
              <button
                type='button'
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className='px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-blue-600/30 disabled:opacity-40 disabled:pointer-events-none text-slate-200 text-xs font-bold flex items-center gap-1 transition cursor-pointer shrink-0'
              >
                <ChevronRight className='w-3.5 h-3.5' />
                <span className='hidden sm:inline'>السابق</span>
              </button>

              <div className='flex items-center gap-1 overflow-x-auto max-w-[160px] sm:max-w-[260px] px-1 py-0.5'>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(
                  (pageNum) => {
                    const active = pageNum === safePage;
                    return (
                      <button
                        key={pageNum}
                        type='button'
                        onClick={() => setCurrentPage(pageNum)}
                        className={`min-w-[28px] h-7 px-2 rounded-lg text-xs font-extrabold transition shrink-0 cursor-pointer ${
                          active
                            ? 'bg-purple-600 text-white'
                            : 'bg-slate-800/60 hover:bg-slate-800 text-slate-300'
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  },
                )}
              </div>

              <button
                type='button'
                onClick={() =>
                  setCurrentPage((p) => Math.min(totalPages, p + 1))
                }
                disabled={safePage >= totalPages}
                className='px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-emerald-600/30 disabled:opacity-40 disabled:pointer-events-none text-slate-200 text-xs font-bold flex items-center gap-1 transition cursor-pointer shrink-0'
              >
                <span className='hidden sm:inline'>التالي</span>
                <ChevronLeft className='w-3.5 h-3.5' />
              </button>
            </div>
          </div>
        )}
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

      {/* تبويبات سريعة ومنظمة */}
      <div className='flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3'>
        <div className='flex items-center gap-1 sm:gap-2 p-1 rounded-xl bg-slate-900/60 border border-slate-400/15 overflow-x-auto no-scrollbar'>
          {(['pending', 'approved', 'rejected', 'blocked'] as const).map(
            (t) => (
              <button
                key={t}
                type='button'
                onClick={() => setTab(t)}
                dir='ltr'
                className={`px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-lg text-[10px] sm:text-xs font-extrabold uppercase whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  tab === t
                    ? 'bg-purple-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {t}
              </button>
            ),
          )}
        </div>

        {/* بحث سريع في القرى والسائقين */}
        <div className='relative w-full sm:w-72 md:w-80 shrink-0'>
          <Search className='w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2' />
          <input
            type='text'
            value={groupSearch}
            onChange={(e) => setGroupSearch(e.target.value)}
            placeholder='بحث: قرية، سواق، تليفون...'
            className='w-full pr-8 sm:pr-10 pl-7 sm:pl-8 py-1.5 sm:py-2.5 rounded-xl sm:rounded-2xl bg-slate-900/75 border border-slate-400/20 focus:border-purple-400/60 focus:ring-2 focus:ring-purple-500/20 outline-none text-[11px] sm:text-xs text-white placeholder:text-[10px] sm:placeholder:text-xs placeholder:text-slate-400 transition-all'
          />
          {groupSearch && (
            <button
              type='button'
              onClick={() => setGroupSearch('')}
              aria-label='مسح البحث'
              className='absolute left-2 sm:left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-[11px] sm:text-xs px-1 py-0.5 rounded-lg hover:bg-slate-800/80 transition-colors cursor-pointer'
            >
              ✕
            </button>
          )}
        </div>
      </div>
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* شريط الوصول السريع لجروبات تيليجرام */}
      {villageGroups.length > 0 ? (
        <div className='space-y-2'>
          <div className='flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar sm:flex-wrap sm:overflow-visible'>
            <span className='text-[11px] text-slate-300 font-bold flex items-center gap-1 shrink-0'>
              <Send className='w-3.5 h-3.5 text-blue-400' />
              <span className='hidden sm:inline'>جروبات القرى:</span>
            </span>

            {visibleVillageGroups.slice(0, 2).map((g) => {
              const groupHref = getTelegramGroupHref(g.chatId);
              const isCopied = copiedGroupId === g.id;

              return (
                <div
                  key={g.id}
                  className='inline-flex items-center rounded-lg bg-blue-500/15 border border-blue-400/30 overflow-hidden shrink-0 max-w-[155px] sm:max-w-[190px]'
                >
                  <a
                    href={groupHref}
                    target='_blank'
                    rel='noopener noreferrer'
                    title={g.name}
                    className='px-2.5 py-1 hover:bg-blue-500/25 text-blue-200 text-[11px] font-bold inline-flex items-center gap-1 transition-colors min-w-0'
                  >
                    <span className='truncate'>{g.name}</span>
                    <ExternalLink className='w-3 h-3 shrink-0' />
                  </a>

                  <button
                    type='button'
                    onClick={() => handleCopyGroupLink(g.id, groupHref)}
                    title={`نسخ رابط جروب ${g.name}`}
                    aria-label={`نسخ رابط جروب ${g.name}`}
                    className='px-1.5 py-1 border-r border-blue-400/25 hover:bg-blue-500/25 text-blue-200 hover:text-white transition-colors cursor-pointer shrink-0'
                  >
                    {isCopied ? (
                      <Check className='w-3.5 h-3.5 text-emerald-300' />
                    ) : (
                      <Copy className='w-3.5 h-3.5' />
                    )}
                  </button>
                </div>
              );
            })}

            {villageGroups.length > 2 ? (
              <button
                type='button'
                onClick={() => {
                  setGroupSearch('');
                  setGroupPage(1);
                  setGroupsModalOpen(true);
                }}
                className='px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-slate-100 text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0'
              >
                <span>+{villageGroups.length - 2}</span>
                <span className='hidden sm:inline'>الباقي</span>
              </button>
            ) : null}
          </div>

          {/* مودال عرض القرى مع البحث والـ Pagination */}
          {groupsModalOpen ? (
            <div
              className='fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4'
              onClick={() => setGroupsModalOpen(false)}
            >
              <div
                className='w-full max-w-md max-h-[85vh] flex flex-col rounded-2xl bg-slate-900 border border-slate-400/20 p-4 space-y-3 shadow-2xl'
                onClick={(e) => e.stopPropagation()}
              >
                <div className='flex items-center justify-between border-b border-slate-400/15 pb-2.5 shrink-0'>
                  <div className='flex items-center gap-2 min-w-0'>
                    <Send className='w-4 h-4 text-blue-400 shrink-0' />
                    <h3 className='text-xs sm:text-sm font-extrabold text-white truncate'>
                      جروبات القرى ({filteredModalGroups.length})
                    </h3>
                  </div>
                  <button
                    type='button'
                    onClick={() => setGroupsModalOpen(false)}
                    className='p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer shrink-0'
                    aria-label='إغلاق'
                  >
                    <X className='w-4 h-4' />
                  </button>
                </div>

                {/* حقل البحث السريع */}
                <div className='relative shrink-0'>
                  <Search className='w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2' />
                  <input
                    type='text'
                    value={groupSearch}
                    onChange={(e) => {
                      setGroupSearch(e.target.value);
                      setGroupPage(1);
                    }}
                    placeholder='ابحث باسم القرية...'
                    className='w-full pr-8 pl-8 py-1.5 rounded-xl bg-slate-950/70 border border-slate-400/20 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-400/50'
                  />
                  {groupSearch ? (
                    <button
                      type='button'
                      onClick={() => {
                        setGroupSearch('');
                        setGroupPage(1);
                      }}
                      aria-label='مسح البحث'
                      className='absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs px-1 cursor-pointer'
                    >
                      ✕
                    </button>
                  ) : null}
                </div>

                {/* قائمة القرى للصفحة الحالية */}
                <div className='space-y-1.5 overflow-y-auto pr-0.5 flex-1 min-h-0'>
                  {paginatedModalGroups.length > 0 ? (
                    paginatedModalGroups.map((g) => {
                      const groupHref = getTelegramGroupHref(g.chatId);
                      const isCopied = copiedGroupId === g.id;

                      return (
                        <div
                          key={g.id}
                          className='flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/55 border border-slate-400/15'
                        >
                          <span
                            title={g.name}
                            className='text-xs font-bold text-white truncate min-w-0'
                          >
                            {g.name}
                          </span>

                          <div className='flex items-center gap-1 shrink-0'>
                            <button
                              type='button'
                              onClick={() =>
                                handleCopyGroupLink(g.id, groupHref)
                              }
                              title={isCopied ? 'تم النسخ' : 'نسخ الرابط'}
                              aria-label={isCopied ? 'تم النسخ' : 'نسخ الرابط'}
                              className='p-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-slate-100 transition-colors cursor-pointer'
                            >
                              {isCopied ? (
                                <Check className='w-3.5 h-3.5 text-emerald-300' />
                              ) : (
                                <Copy className='w-3.5 h-3.5' />
                              )}
                            </button>

                            <a
                              href={groupHref}
                              target='_blank'
                              rel='noopener noreferrer'
                              className='px-2 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors'
                            >
                              <span>فتح</span>
                              <ExternalLink className='w-3 h-3' />
                            </a>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <p className='text-xs text-slate-400 text-center py-8'>
                      لا توجد قرية مطابقة لبحثك.
                    </p>
                  )}
                </div>

                {/* شريط Pagination */}
                {filteredModalGroups.length > GROUPS_PER_PAGE ? (
                  <div className='flex items-center justify-between pt-2.5 border-t border-slate-400/15 text-xs shrink-0'>
                    <button
                      type='button'
                      disabled={safeGroupPage <= 1}
                      onClick={() => setGroupPage((p) => Math.max(1, p - 1))}
                      className='px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-40 disabled:pointer-events-none text-white font-bold cursor-pointer'
                    >
                      السابق
                    </button>

                    <span className='text-slate-300 font-bold tabular-nums text-[11px]'>
                      {safeGroupPage} / {totalGroupPages}
                    </span>

                    <button
                      type='button'
                      disabled={safeGroupPage >= totalGroupPages}
                      onClick={() =>
                        setGroupPage((p) => Math.min(totalGroupPages, p + 1))
                      }
                      className='px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-40 disabled:pointer-events-none text-white font-bold cursor-pointer'
                    >
                      التالي
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* شريط الإحصائيات المالية والفلترة السريعة */}
      {tab === 'approved' && (
        <div className='space-y-3'>
          <div className='grid grid-cols-2 lg:grid-cols-4 gap-3'>
            <div className='rounded-2xl glass-panel p-3.5 border border-emerald-500/25'>
              <p className='text-[11px] text-slate-400'>إجمالي المحصّل</p>
              <p className='text-lg font-extrabold text-emerald-300 mt-0.5'>
                {financeOverview.totalCollected.toLocaleString('ar-EG')} ج.م
              </p>
            </div>
            <div className='rounded-2xl glass-panel p-3.5 border border-amber-500/25'>
              <p className='text-[11px] text-slate-400'>إجمالي المتبقي</p>
              <p className='text-lg font-extrabold text-amber-300 mt-0.5'>
                {financeOverview.totalRemaining.toLocaleString('ar-EG')} ج.م
              </p>
            </div>
            <div className='rounded-2xl glass-panel p-3.5 border border-sky-500/25'>
              <p className='text-[11px] text-slate-400'>نشط / غير نشط</p>
              <p className='text-lg font-extrabold text-white mt-0.5'>
                <span className='text-emerald-300'>
                  {financeOverview.activeCount}
                </span>
                <span className='text-slate-500 mx-1.5'>/</span>
                <span className='text-rose-300'>
                  {financeOverview.inactiveCount}
                </span>
              </p>
            </div>
            <div className='rounded-2xl glass-panel p-3.5 border border-purple-500/25'>
              <p className='text-[11px] text-slate-400'>قرب انتهاء الاشتراك</p>
              <p className='text-lg font-extrabold text-purple-300 mt-0.5'>
                {financeOverview.expiringSoonCount}
              </p>
            </div>
          </div>
          {/* =============== */}
          {/* =============== */}
          {/* =============== */}
          {/* =============== */}
          {/* =============== */}
          {/* =============== */}
          <div className='flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5'>
            <div className='flex flex-wrap items-center gap-1.5 sm:gap-2'>
              {(
                [
                  { id: 'all', label: 'الكل' },
                  { id: 'inactive_or_unpaid', label: 'غير نشط / عليه متبقي' },
                  { id: 'expiring_soon', label: 'قرب ينتهي / منتهي' },
                  { id: 'active_paid', label: 'نشط ومسدّد' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type='button'
                  onClick={() => setSubscriptionFilter(f.id)}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-[10px] sm:text-[11px] font-bold border cursor-pointer transition-colors ${
                    subscriptionFilter === f.id
                      ? 'bg-purple-600 text-white border-purple-400/60'
                      : 'bg-slate-900/60 text-slate-300 border-slate-400/20 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className='w-full sm:w-56 shrink-0'>
              <NiceSelect<SubscriptionSortBy>
                value={sortBy}
                onChange={(val) => setSortBy(val)}
                options={subscriptionSortOptions}
                title='ترتيب الاشتراكات'
                placeholder='اختر الترتيب...'
                searchable={false}
                className='block w-full'
                buttonClassName='w-full px-3 py-1.5 rounded-xl bg-slate-900/75 border border-slate-400/20 text-xs text-slate-200 outline-none focus:border-purple-400/60 cursor-pointer'
                align='right'
              />
            </div>
          </div>
          {/* ===== */}
          {/* ===== */}
          {/* ===== */}
          {/* ===== */}
          {/* ===== */}
        </div>
      )}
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
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* قائمة السائقين */}
      {loading ? (
        <div className='rounded-xl glass-panel p-6 text-center text-slate-300 text-xs sm:text-sm'>
          جاري تحميل بيانات السائقين...
        </div>
      ) : filteredDrivers.length === 0 ? (
        <div className='rounded-xl glass-panel p-6 text-center text-slate-300 text-xs sm:text-sm'>
          لا يوجد سائقون مطابقون للبحث أو القسم الحالي.
        </div>
      ) : (
        <div className='grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5 sm:gap-3'>
          {paginatedDrivers.map((d) => {
            const profile = Array.isArray(d.profiles)
              ? d.profiles[0]
              : d.profiles;
            const isBanned = Boolean(profile?.is_banned);
            const isCancelledByDriver = d.approval_status === 'cancelled';
            const driverDisplayName =
              profile?.full_name ||
              profile?.name ||
              d.telegram_display_name ||
              'Driver';
            const driverPhone = profile?.phone || d.phone || 'غير مسجل';
const driverTiming = formatRideTiming(d.created_at) ?? {
  dateLabel: '--',
  timeLabel: '--:--',
};
            const finance = getDriverFinanceSummary(d);
            const isApproved = d.approval_status === 'approved';
            const isSubActive = Boolean(d.subscription_active);

            return (
              <div
                key={`${d.approval_status}-${d.id}`}
                className={`group rounded-xl glass-panel p-3 sm:p-3.5 space-y-2.5 border transition-all ${
                  isCancelledByDriver
                    ? 'border-amber-400/40 bg-amber-950/15 hover:border-amber-400/60'
                    : 'border-slate-400/20 hover:border-purple-400/35'
                }`}
              >
                {/* الهيدر: الاسم + شارات الحالة + حالة تيليجرام */}
                <div className='flex items-start justify-between gap-2'>
                  <div className='space-y-1.5 min-w-0 flex-1'>
                    <div className='flex flex-wrap items-center gap-1.5'>
                      <h3 className='text-sm sm:text-[15px] font-extrabold text-white truncate'>
                        {driverDisplayName}
                      </h3>

                      {isBanned && (
                        <span className='px-1.5 py-0.5 rounded-full text-[9px] sm:text-[10px] font-bold bg-rose-500/20 text-rose-200 border border-rose-500/35 leading-none'>
                          محظور
                        </span>
                      )}

                      {isApproved && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[9px] sm:text-[10px] font-bold border leading-none ${
                            isSubActive
                              ? 'bg-emerald-500/20 text-emerald-200 border-emerald-500/35'
                              : 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                          }`}
                        >
                          {isSubActive ? 'نشط' : 'مطلوب دفع'}
                        </span>
                      )}

                      {isApproved &&
                        isSubActive &&
                        (finance.isExpired || finance.isExpiringSoon) && (
                          <span className='px-1.5 py-0.5 rounded-full text-[9px] sm:text-[10px] font-bold bg-orange-500/20 text-orange-200 border border-orange-400/40 leading-none'>
                            {finance.isExpired
                              ? 'منتهي'
                              : `${finance.daysLeft}ي`}
                          </span>
                        )}

                      {isCancelledByDriver && (
                        <span className='px-1.5 py-0.5 rounded-full text-[9px] sm:text-[10px] font-extrabold bg-amber-500/20 text-amber-200 border border-amber-400/40 leading-none'>
                          ملغي من السائق
                        </span>
                      )}
                    </div>

                    {/* القرية + الهاتف + أزرار التواصل */}
                    <div className='flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-300'>
                      <span className='truncate max-w-[140px]'>
                        <strong className='text-white font-semibold'>
                          {d.villages?.name || 'غير محدد'}
                        </strong>
                      </span>

                      <span className='text-slate-600'>•</span>

                      {driverPhone !== 'غير مسجل' ? (
                        <span className='inline-flex items-center gap-1'>
                          <span
                            dir='ltr'
                            className='font-mono text-purple-200 tabular-nums'
                          >
                            {driverPhone}
                          </span>

                          <a
                            href={`tel:${driverPhone}`}
                            title='اتصال مباشر'
                            aria-label='اتصال مباشر'
                            className='inline-flex items-center justify-center w-5 h-5 rounded-md bg-blue-500/20 hover:bg-blue-500/35 border border-blue-400/30 text-blue-300 transition-colors'
                          >
                            <Phone className='w-3 h-3' />
                          </a>

                          <a
                            href={getWhatsappUrl(driverPhone) || undefined}
                            target='_blank'
                            rel='noopener noreferrer'
                            title='مراسلة عبر واتساب'
                            aria-label='مراسلة عبر واتساب'
                            className='inline-flex items-center justify-center w-5 h-5 rounded-md bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/30 text-emerald-300 transition-colors'
                          >
                            <MessageCircle className='w-3 h-3' />
                          </a>
                        </span>
                      ) : (
                        <span className='text-slate-400'>غير مسجل</span>
                      )}
                    </div>
                    {/* ================= */}
                    {/* ================= */}
                    {/* ================= */}
                    {/* ================= */}
                    {/* ================= */}
                    {/* ================= */}
                    {/* ================= */}
                    {/* ================= */}
                    {/* ================= */}
                    {/* التوقيت + البطاقة والمركبة */}
                    <div className='flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-slate-400'>
                      <div className='inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg border text-[10px] tabular-nums whitespace-nowrap bg-slate-900/90 border-white/15'>
                        <span className='inline-flex items-center gap-1 font-bold text-sky-300'>
                          <Calendar className='w-3 h-3 shrink-0 text-sky-400' />
                          <span>{driverTiming.dateLabel}</span>
                        </span>

                        <span
                          className='h-2.5 w-px bg-white/15'
                          aria-hidden='true'
                        />

                        <span
                          dir='ltr'
                          className='inline-flex items-center gap-1 font-extrabold text-emerald-300'
                        >
                          <Clock className='w-3 h-3 shrink-0 opacity-85' />
                          <span>{driverTiming.timeLabel}</span>
                        </span>
                      </div>

                      <span className='text-slate-600'>•</span>
                      <span className='font-mono text-slate-300'>
                        ****{d.national_id_last4}
                      </span>
                      <span className='text-slate-300 truncate'>
                        {d.vehicle_type}
                      </span>
                    </div>
                    {/* ======================= */}
                    {/* ======================= */}
                    {/* ======================= */}
                    {/* ======================= */}
                    {/* ======================= */}
                    {/* ======================= */}
                    {/* ======================= */}
                    {/* ======================= */}
                    {/* ======================= */}
                    {/* ======================= */}
                  </div>

                  <span
                    dir='ltr'
                    className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      d.telegram_linked
                        ? 'bg-blue-500/15 text-blue-200 border-blue-400/30'
                        : 'bg-slate-500/15 text-slate-300 border-slate-400/20'
                    }`}
                  >
                    {d.telegram_linked
                      ? `TG: ${d.telegram_display_name || 'Linked'}`
                      : 'TG Pending'}
                  </span>
                </div>

                {/* ملخص المالية للسائقين المعتمدين */}
                {isApproved && (
                  <div className='rounded-lg bg-slate-900/60 border border-slate-400/15 px-2.5 py-2 space-y-1.5 text-[10px] sm:text-[11px] tabular-nums'>
                    <div className='flex items-center justify-between gap-1.5'>
                      <span className='text-slate-300 truncate'>
                        مطلوب:{' '}
                        <strong className='text-white'>
                          {finance.fee.toLocaleString('ar-EG')}
                        </strong>
                      </span>
                      <span className='text-emerald-300 truncate'>
                        مدفوع:{' '}
                        <strong>
                          {finance.totalPaid.toLocaleString('ar-EG')}
                        </strong>
                      </span>
                      <span
                        className={`truncate ${
                          finance.remaining > 0
                            ? 'text-amber-300'
                            : 'text-emerald-300'
                        }`}
                      >
                        باقي:{' '}
                        <strong>
                          {finance.remaining.toLocaleString('ar-EG')}
                        </strong>
                      </span>
                    </div>

                    <div className='w-full h-1 rounded-full bg-slate-800 overflow-hidden'>
                      <div
                        className={`h-full transition-all ${
                          finance.paidPercent >= 100
                            ? 'bg-emerald-500'
                            : finance.paidPercent >= 50
                              ? 'bg-amber-400'
                              : 'bg-rose-500'
                        }`}
                        style={{ width: `${finance.paidPercent}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* الأزرار مضغوطة ومرتبة */}
                <div className='flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-400/15'>
                  {isCancelledByDriver && (
                    <button
                      type='button'
                      onClick={() => handleHideOrDeleteCancelledDriver(d.id)}
                      className='px-2 py-1 rounded-lg bg-slate-700/40 hover:bg-red-600/35 border border-slate-400/25 hover:border-red-400/40 text-slate-100 hover:text-red-200 text-[10px] sm:text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors'
                    >
                      <EyeOff className='w-3 h-3' />
                      <span>حذف</span>
                    </button>
                  )}

                  {isApproved && (
                    <button
                      type='button'
                      disabled={actionLoading}
                      onClick={() => handleToggleSubscriptionActive(d)}
                      className={`px-2 py-1 rounded-lg border text-[10px] sm:text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-60 ${
                        isSubActive
                          ? 'bg-amber-600/20 hover:bg-amber-600/35 border-amber-400/40 text-amber-200'
                          : 'bg-sky-600/25 hover:bg-sky-600/40 border-sky-400/40 text-sky-200'
                      }`}
                    >
                      <Power className='w-3 h-3' />
                      <span>{isSubActive ? 'إيقاف' : 'تنشيط'}</span>
                    </button>
                  )}

                  <button
                    type='button'
                    onClick={() =>
                      handleToggleBanDriverUser(d.user_id, isBanned)
                    }
                    className={`px-2 py-1 rounded-lg border text-[10px] sm:text-[11px] font-bold cursor-pointer transition-colors ${
                      isBanned || d.approval_status === 'blocked'
                        ? 'bg-emerald-600/25 hover:bg-emerald-600/40 border-emerald-500/40 text-emerald-200'
                        : 'bg-rose-600/25 hover:bg-rose-600/40 border-rose-500/40 text-rose-200'
                    }`}
                  >
                    {isBanned || d.approval_status === 'blocked'
                      ? 'فك الحظر'
                      : 'حظر'}
                  </button>

                  {isApproved && (
                    <button
                      type='button'
                      onClick={() => openDriverModal(d, 'finance')}
                      className='px-2 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-400/35 text-emerald-200 text-[10px] sm:text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors'
                    >
                      <Wallet className='w-3 h-3' />
                      <span>الفلوس</span>
                    </button>
                  )}

                  <button
                    type='button'
                    onClick={() => openDriverModal(d, 'overview')}
                    className='ms-auto px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[10px] sm:text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors shadow-sm shadow-purple-950/50'
                  >
                    <Eye className='w-3 h-3' />
                    <span>Review</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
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
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* نافذة المراجعة الدقيقة للسائق (Modal) */}

      {selectedDriver
        ? (() => {
            const modalFinance = getDriverFinanceSummary(selectedDriver);
            const rawPhone = selectedDriver.profiles?.phone?.trim() || '';
            const digitsOnly = rawPhone.replace(/\D/g, '');
            const whatsappPhone = digitsOnly.startsWith('01')
              ? `20${digitsOnly.slice(1)}`
              : digitsOnly;
            const reminderText = encodeURIComponent(
              `مرحبًا كابتن ${selectedDriver.profiles?.full_name || ''}، نذكرك بخصوص اشتراك الحساب في المنصة. قيمة الاشتراك: ${modalFinance.fee.toLocaleString('ar-EG')} ج.م، المدفوع: ${modalFinance.totalPaid.toLocaleString('ar-EG')} ج.م، والمتبقي: ${modalFinance.remaining.toLocaleString('ar-EG')} ج.م. يرجى التواصل مع الإدارة لتأكيد السداد وتفعيل الحساب.`,
            );

            return (
              // =====
              // =====
              // =====
              // =====
              <div className='fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4'>
                <div className='w-full max-w-xl sm:max-w-2xl rounded-2xl glass-panel p-3.5 sm:p-5 space-y-3 sm:space-y-4 max-h-[82vh] sm:max-h-[84vh] overflow-y-auto overscroll-contain'>
                  <div className='flex items-center justify-between gap-2 border-b border-slate-400/15 pb-2.5'>
                    {/* === */}
                    {/* === */}
                    {/* === */}
                    {/* === */}
                    {/* === */}
                    {/* === */}
                    {/* === */}
                    {/* === */}
                    {/* === */}
                    {/* === */}
                    {/* === */}
                    {/* === */}
                    {/* === */}

                    <div className='space-y-1'>
                      <h2 className='text-lg font-extrabold text-white'>
                        مراجعة ملف السائق:{' '}
                        {selectedDriver.profiles?.full_name || 'سائق'}
                      </h2>
                      <div className='flex flex-wrap items-center gap-2'>
                        <button
                          type='button'
                          onClick={() => setModalTab('overview')}
                          className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                            modalTab === 'overview'
                              ? 'bg-purple-600 text-white'
                              : 'bg-white/5 text-slate-300 hover:text-white'
                          }`}
                        >
                          بيانات السائق والبطاقة
                        </button>
                        <button
                          type='button'
                          onClick={() => setModalTab('finance')}
                          className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                            modalTab === 'finance'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white/5 text-slate-300 hover:text-white'
                          }`}
                        >
                          <Wallet className='w-3.5 h-3.5' />
                          <span>الاشتراك وسجل الفلوس</span>
                        </button>
                        <button
                          type='button'
                          onClick={() => setModalTab('telegram')}
                          className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                            modalTab === 'telegram'
                              ? 'bg-sky-600 text-white'
                              : 'bg-white/5 text-slate-300 hover:text-white'
                          }`}
                        >
                          <Bell className='w-3.5 h-3.5' />
                          <span>تذكير تيليجرام</span>
                        </button>
                      </div>
                    </div>
                    {/* ================= */}
                    {/* ================= */}
                    {/* ================= */}
                    {/* ================= */}
                    {/* ================= */}
                    {/* ================= */}
                    {/* ================= */}
                    {/* ================= */}
                    {/* ================= */}
                    {/* ================= */}
                    {/* ================= */}
                    {/* ================= */}
                    {/* ================= */}
                    {/* ================= */}
                    {/* ================= */}
                    {/* ================= */}
                    {/* ================= */}
                    {/* ================= */}
                    <button
                      type='button'
                      onClick={() => setSelectedDriver(null)}
                      className='text-xs text-slate-300 hover:text-white px-2.5 py-1 rounded-lg bg-white/10 cursor-pointer'
                    >
                      Close
                    </button>
                  </div>
                  {/* =========== */}
                  {/* =========== */}
                  {/* =========== */}
                  {/* =========== */}
                  {/* =========== */}
                  {/* =========== */}
                  {/* =========== */}
                  {/* {modalTab === 'overview' ? ( */}
                  {modalTab === 'overview' && (
                    // =====
                    // =====
                    // =====
                    // =====
                    // =====
                    // =====
                    // =====
                    // =====
                    // =====
                    // =====
                    // =====
                    // =====
                    <>
                      <div className='grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-200 bg-slate-900/50 p-4 rounded-2xl'>
                        <div>
                          القرية:{' '}
                          <strong>{selectedDriver.villages?.name}</strong>
                        </div>

                        <div className='flex items-center justify-between gap-2 flex-wrap'>
                          <div>
                            الهاتف:{' '}
                            <strong dir='ltr'>{rawPhone || 'غير متوفر'}</strong>
                          </div>

                          {digitsOnly && (
                            <div className='flex items-center gap-2'>
                              <a
                                href={`tel:${rawPhone}`}
                                title='اتصال مباشر'
                                aria-label='اتصال مباشر'
                                className='p-2 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-400 transition-colors'
                              >
                                <Phone className='w-4 h-4' />
                              </a>

                              <a
                                href={`https://wa.me/${whatsappPhone}`}
                                target='_blank'
                                rel='noopener noreferrer'
                                title='مراسلة واتساب'
                                aria-label='مراسلة واتساب'
                                className='p-2 rounded-lg bg-green-600/15 hover:bg-green-600/25 text-green-400 transition-colors'
                              >
                                <MessageCircle className='w-4 h-4' />
                              </a>
                            </div>
                          )}
                        </div>

                        <div>
                          الرقم القومي للبطاقة:{' '}
                          <strong dir='ltr'>
                            {selectedDriver.national_id_full ??
                              `****${selectedDriver.national_id_last4}`}
                          </strong>
                        </div>

                        <div>
                          نوع المركبة:{' '}
                          <strong>{selectedDriver.vehicle_type}</strong>
                        </div>
                        <div>
                          حساب تيليجرام:{' '}
                          <strong>
                            {selectedDriver.telegram_display_name ||
                              'لم يربط البوت بعد'}
                          </strong>
                        </div>
                        <div>
                          التوقيت الدقيق:{' '}
                          <strong>
                            {new Date(selectedDriver.created_at).toLocaleString(
                              'ar-EG',
                              {
                                dateStyle: 'short',
                                timeStyle: 'medium',
                              },
                            )}
                          </strong>
                        </div>
                      </div>

                      {selectedDriver.id_card_cloudinary_url ? (
                        <div className='space-y-2'>
                          <p className='text-xs font-bold text-blue-300'>
                            صورة البطاقة المرفقة للمطابقة:
                          </p>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={selectedDriver.id_card_cloudinary_url}
                            alt='Driver ID Card'
                            className='max-h-72 rounded-2xl mx-auto border border-slate-400/20 object-contain'
                          />
                        </div>
                      ) : (
                        <p className='text-xs text-amber-300'>
                          لم يتم رفع صورة سحابية؛ راجع ملف الـ PDF المحلي
                          المحفوظ أثناء التقديم.
                        </p>
                      )}

                      <div className='flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-400/15'>
                        <button
                          type='button'
                          onClick={() =>
                            generateDriverArchivePdf({
                              driverId: selectedDriver.id,
                              fullName:
                                selectedDriver.profiles?.full_name || 'Driver',
                              phone: selectedDriver.profiles?.phone || '',
                              nationalIdLast4: selectedDriver.national_id_last4,
                              nationalIdFull:
                                selectedDriver.national_id_full || '',
                              villageName: selectedDriver.villages?.name || '',
                              vehicleType: selectedDriver.vehicle_type,
                              profileUrl: `${window.location.origin}/driver`,
                              idCardDataUrl:
                                selectedDriver.id_card_cloudinary_url,
                            })
                          }
                          className='px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer'
                        >
                          <FileDown className='w-4 h-4 text-purple-300' />
                          <span>Download PDF</span>
                        </button>

                        <div className='flex flex-wrap items-center gap-2'>
                          <button
                            type='button'
                            disabled={actionLoading}
                            onClick={() =>
                              updateDriverStatus(selectedDriver, 'approved')
                            }
                            className='px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer'
                          >
                            <CheckCircle2 className='w-4 h-4' />
                            <span>Approve</span>
                          </button>

                          <button
                            type='button'
                            disabled={actionLoading}
                            onClick={() =>
                              updateDriverStatus(selectedDriver, 'rejected')
                            }
                            className='px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer'
                          >
                            <XCircle className='w-4 h-4' />
                            <span>Reject</span>
                          </button>
                        </div>
                      </div>
                    </>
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
                  )}
                  {/* // == // == // == // == */}
                  {/* : ( */}
                  {/* // ============ // ============ */}
                  {modalTab === 'finance' && (
                    // ============
                    // ============
                    // ============
                    // ============
                    // ============
                    // ============
                    // ============
                    <div className='space-y-5 text-xs'>
                      {/* ملخص مالي سريع */}
                      <div className='grid grid-cols-2 sm:grid-cols-4 gap-3'>
                        <div className='rounded-2xl bg-slate-900/60 border border-slate-400/15 p-3'>
                          <p className='text-[11px] text-slate-400'>
                            قيمة الاشتراك
                          </p>
                          <p className='text-base font-extrabold text-white mt-0.5'>
                            {modalFinance.fee.toLocaleString('ar-EG')} ج.م
                          </p>
                        </div>
                        <div className='rounded-2xl bg-slate-900/60 border border-emerald-500/25 p-3'>
                          <p className='text-[11px] text-slate-400'>
                            إجمالي المدفوع
                          </p>
                          <p className='text-base font-extrabold text-emerald-300 mt-0.5'>
                            {modalFinance.totalPaid.toLocaleString('ar-EG')} ج.م
                          </p>
                        </div>
                        <div className='rounded-2xl bg-slate-900/60 border border-amber-500/25 p-3'>
                          <p className='text-[11px] text-slate-400'>
                            الناقص (المتبقي)
                          </p>
                          <p className='text-base font-extrabold text-amber-300 mt-0.5'>
                            {modalFinance.remaining.toLocaleString('ar-EG')} ج.م
                          </p>
                        </div>
                        <div className='rounded-2xl bg-slate-900/60 border border-sky-500/25 p-3'>
                          <p className='text-[11px] text-slate-400'>
                            حالة الاشتراك
                          </p>
                          <p
                            className={`text-sm font-extrabold mt-1 ${
                              selectedDriver.subscription_active
                                ? 'text-emerald-300'
                                : 'text-rose-300'
                            }`}
                          >
                            {selectedDriver.subscription_active
                              ? 'نشط ومفعّل'
                              : 'غير نشط'}
                          </p>
                        </div>
                      </div>

                      {/* شريط حالة وتذكير واتساب وتصدير */}
                      <div className='flex flex-wrap items-center justify-between gap-2 bg-slate-900/45 border border-slate-400/15 p-3 rounded-2xl'>
                        <div className='text-slate-300'>
                          <span>انتهاء الاشتراك: </span>
                          <strong className='text-white'>
                            {selectedDriver.subscription_expires_at
                              ? new Date(
                                  selectedDriver.subscription_expires_at,
                                ).toLocaleDateString('ar-EG')
                              : 'غير محدد'}
                          </strong>
                          {modalFinance.overpayment > 0 && (
                            <span className='mr-2 text-emerald-300'>
                              (فائض:{' '}
                              {modalFinance.overpayment.toLocaleString('ar-EG')}{' '}
                              ج.م)
                            </span>
                          )}
                        </div>

                        <div className='flex flex-wrap items-center gap-2'>
                          {digitsOnly && (
                            <a
                              href={`https://wa.me/${whatsappPhone}?text=${reminderText}`}
                              target='_blank'
                              rel='noopener noreferrer'
                              className='px-3 py-1.5 rounded-xl bg-green-600/20 hover:bg-green-600/35 border border-green-500/35 text-green-200 font-bold inline-flex items-center gap-1.5'
                            >
                              <MessageCircle className='w-3.5 h-3.5' />
                              <span>إرسال تذكير واتساب</span>
                            </a>
                          )}

                          <button
                            type='button'
                            onClick={() =>
                              handleExportDriverStatementPdf(selectedDriver)
                            }
                            className='px-3 py-1.5 rounded-xl bg-purple-600/20 hover:bg-purple-600/35 border border-purple-400/35 text-purple-200 font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors'
                          >
                            <FileDown className='w-3.5 h-3.5' />
                            <span>تصدير PDF</span>
                          </button>
                        </div>
                      </div>

                      {/* إعدادات الاشتراك والملاحظة الإدارية */}
                      <div className='rounded-2xl bg-slate-900/50 border border-slate-400/15 p-4 space-y-3'>
                        <p className='font-bold text-white flex items-center gap-1.5'>
                          <SlidersHorizontal className='w-4 h-4 text-purple-300' />
                          <span>إعدادات الاشتراك والملاحظة الإدارية</span>
                        </p>

                        <div className='grid grid-cols-1 sm:grid-cols-3 gap-3'>
                          <label className='space-y-1'>
                            <span className='text-[11px] text-slate-400'>
                              قيمة الاشتراك المطلوبة (ج.م)
                            </span>
                            <input
                              type='number'
                              min='0'
                              step='1'
                              value={feeInput}
                              onChange={(e) => setFeeInput(e.target.value)}
                              className='w-full px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-400/20 text-white outline-none focus:border-purple-400'
                            />
                          </label>

                          <label className='space-y-1'>
                            <span className='text-[11px] text-slate-400'>
                              مدة التجديد (بالأيام)
                            </span>
                            <input
                              type='number'
                              min='1'
                              step='1'
                              value={planDaysInput}
                              onChange={(e) => setPlanDaysInput(e.target.value)}
                              className='w-full px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-400/20 text-white outline-none focus:border-purple-400'
                            />
                          </label>

                          <label className='space-y-1'>
                            <span className='text-[11px] text-slate-400'>
                              تاريخ انتهاء الاشتراك
                            </span>
                            <input
                              type='datetime-local'
                              value={expiresAtInput}
                              onChange={(e) =>
                                setExpiresAtInput(e.target.value)
                              }
                              className='w-full px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-400/20 text-white outline-none focus:border-purple-400'
                            />
                          </label>
                        </div>

                        <label className='block space-y-1'>
                          <span className='text-[11px] text-slate-400'>
                            ملاحظة إدارية داخلية (تظهر لك فقط)
                          </span>
                          <input
                            type='text'
                            value={adminNoteInput}
                            onChange={(e) => setAdminNoteInput(e.target.value)}
                            placeholder='مثال: اتفق يدفع يوم 1 أو دفع جزء كاش...'
                            className='w-full px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-400/20 text-white outline-none focus:border-purple-400'
                          />
                        </label>

                        <div className='flex justify-end'>
                          <button
                            type='button'
                            disabled={savingFinanceMeta}
                            onClick={handleSaveSubscriptionSettings}
                            className='px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold cursor-pointer disabled:opacity-60'
                          >
                            {savingFinanceMeta
                              ? 'جاري الحفظ...'
                              : 'حفظ إعدادات الاشتراك'}
                          </button>
                        </div>
                      </div>

                      {/* فورم تسجيل / تعديل دفعة */}
                      <form
                        onSubmit={handleSavePayment}
                        className='rounded-2xl bg-slate-900/50 border border-emerald-500/20 p-4 space-y-3'
                      >
                        <div className='flex flex-wrap items-center justify-between gap-2'>
                          <p className='font-bold text-emerald-300 flex items-center gap-1.5'>
                            <Plus className='w-4 h-4' />
                            <span>
                              {editingPaymentId
                                ? 'تعديل دفعة مسجلة'
                                : 'تسجيل دفعة جديدة'}
                            </span>
                          </p>

                          {/* أزرار مبالغ سريعة */}
                          <div className='flex flex-wrap items-center gap-1.5'>
                            {modalFinance.remaining > 0 && (
                              <button
                                type='button'
                                onClick={() =>
                                  setPaymentAmount(
                                    String(modalFinance.remaining),
                                  )
                                }
                                className='px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 text-[11px] font-bold cursor-pointer'
                              >
                                كامل المتبقي ({modalFinance.remaining})
                              </button>
                            )}
                            {modalFinance.fee > 0 && (
                              <button
                                type='button'
                                onClick={() =>
                                  setPaymentAmount(
                                    String(Math.ceil(modalFinance.fee / 2)),
                                  )
                                }
                                className='px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-[11px] font-bold cursor-pointer'
                              >
                                نصف الاشتراك
                              </button>
                            )}
                            {[100, 200].map((preset) => (
                              <button
                                key={preset}
                                type='button'
                                onClick={() => setPaymentAmount(String(preset))}
                                className='px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-[11px] font-bold cursor-pointer'
                              >
                                {preset}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className='grid grid-cols-1 sm:grid-cols-3 gap-3'>
                          <label className='space-y-1'>
                            <span className='text-[11px] text-slate-400'>
                              المبلغ المدفوع (ج.م)
                            </span>
                            <input
                              type='number'
                              min='1'
                              step='0.5'
                              required
                              value={paymentAmount}
                              onChange={(e) => setPaymentAmount(e.target.value)}
                              className='w-full px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-400/20 text-white outline-none focus:border-emerald-400'
                            />
                          </label>

                          <label className='space-y-1'>
                            <span className='text-[11px] text-slate-400'>
                              طريقة الدفع
                            </span>
                            <select
                              value={paymentMethod}
                              onChange={(e) => setPaymentMethod(e.target.value)}
                              className='w-full px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-400/20 text-white outline-none focus:border-emerald-400'
                            >
                              <option value='cash'>كاش</option>
                              <option value='vodafone_cash'>فودافون كاش</option>
                              <option value='instapay'>إنستا باي</option>
                              <option value='bank_transfer'>تحويل بنكي</option>
                              <option value='other'>أخرى</option>
                            </select>
                          </label>

                          <label className='space-y-1'>
                            <span className='text-[11px] text-slate-400'>
                              تاريخ ووقت الدفع
                            </span>
                            <input
                              type='datetime-local'
                              value={paymentPaidAt}
                              onChange={(e) => setPaymentPaidAt(e.target.value)}
                              className='w-full px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-400/20 text-white outline-none focus:border-emerald-400'
                            />
                          </label>
                        </div>

                        <label className='block space-y-1'>
                          <span className='text-[11px] text-slate-400'>
                            ملاحظة على الدفعة
                          </span>
                          <input
                            type='text'
                            value={paymentNotes}
                            onChange={(e) => setPaymentNotes(e.target.value)}
                            placeholder='مثال: اشتراك شهر ديسمبر أو دفعة أولى...'
                            className='w-full px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-400/20 text-white outline-none focus:border-emerald-400'
                          />
                        </label>

                        {!editingPaymentId && (
                          <div className='flex flex-wrap items-center gap-4 text-[11px] text-slate-300'>
                            <label className='inline-flex items-center gap-1.5 cursor-pointer'>
                              <input
                                type='checkbox'
                                checked={autoActivateOnPayment}
                                onChange={(e) =>
                                  setAutoActivateOnPayment(e.target.checked)
                                }
                              />
                              <span>
                                تنشيط الاشتراك تلقائيًا عند حفظ الدفعة
                              </span>
                            </label>

                            <label className='inline-flex items-center gap-1.5 cursor-pointer'>
                              <input
                                type='checkbox'
                                checked={autoExtendDaysOnPayment}
                                onChange={(e) =>
                                  setAutoExtendDaysOnPayment(e.target.checked)
                                }
                              />
                              <span>
                                تمديد المدة (
                                {selectedDriver.subscription_plan_days || 30}{' '}
                                يوم) تلقائيًا
                              </span>
                            </label>
                          </div>
                        )}

                        <div className='flex items-center justify-end gap-2'>
                          {editingPaymentId && (
                            <button
                              type='button'
                              onClick={() => resetPaymentForm(selectedDriver)}
                              className='px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 font-bold cursor-pointer'
                            >
                              إلغاء التعديل
                            </button>
                          )}
                          <button
                            type='submit'
                            disabled={actionLoading}
                            className='px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer disabled:opacity-60'
                          >
                            {actionLoading
                              ? 'جاري الحفظ...'
                              : editingPaymentId
                                ? 'تحديث الدفعة'
                                : 'حفظ الدفعة'}
                          </button>
                        </div>
                      </form>

                      {/* سجل الفلوس */}
                      <div className='rounded-2xl bg-slate-900/50 border border-slate-400/15 p-4 space-y-3'>
                        <p className='font-bold text-white'>
                          سجل الفلوس ({modalFinance.payments.length})
                        </p>

                        {modalFinance.payments.length === 0 ? (
                          <p className='text-slate-400 text-center py-4'>
                            لا توجد دفعات مسجلة لهذا السائق حتى الآن.
                          </p>
                        ) : (
                          <div className='space-y-2'>
                            {modalFinance.payments.map((p) => (
                              <div
                                key={p.id}
                                className='flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-950/60 border border-slate-400/10 p-3'
                              >
                                <div className='space-y-0.5'>
                                  <div className='flex items-center gap-2'>
                                    <span className='font-extrabold text-emerald-300'>
                                      {Number(p.amount).toLocaleString('ar-EG')}{' '}
                                      ج.م
                                    </span>
                                    <span className='px-2 py-0.5 rounded-md bg-white/10 text-[10px] text-slate-200'>
                                      {p.payment_method}
                                    </span>
                                    <span className='text-[11px] text-slate-400'>
                                      {new Date(p.paid_at).toLocaleString(
                                        'ar-EG',
                                        {
                                          dateStyle: 'short',
                                          timeStyle: 'short',
                                        },
                                      )}
                                    </span>
                                  </div>
                                  {p.notes && (
                                    <p className='text-[11px] text-slate-300'>
                                      {p.notes}
                                    </p>
                                  )}
                                </div>

                                <div className='flex items-center gap-1.5'>
                                  <button
                                    type='button'
                                    onClick={() => startEditingPayment(p)}
                                    title='تعديل الدفعة'
                                    className='p-2 rounded-lg bg-white/10 hover:bg-white/15 text-sky-300 cursor-pointer'
                                  >
                                    <Pencil className='w-3.5 h-3.5' />
                                  </button>
                                  <button
                                    type='button'
                                    onClick={() => handleDeletePayment(p)}
                                    title='حذف الدفعة'
                                    className='p-2 rounded-lg bg-rose-600/15 hover:bg-rose-600/25 text-rose-300 cursor-pointer'
                                  >
                                    <Trash2 className='w-3.5 h-3.5' />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    // =================
                    // =================
                    // =================
                    // =================
                    // =================
                    // =================
                    // =================
                    // =================
                    // =================
                    // =================
                  )}
                  {/* ============= */}
                  {/* ============= */}
                  {/* ============= */}
                  {/* ============= */}
                  {/* ============= */}
                  {modalTab === 'telegram' && (
                    <DriverTgReminderTab
                      driverId={selectedDriver.id}
                      driverName={selectedDriver.profiles?.full_name || 'سائق'}
                    />
                  )}
                  {/* ============= */}
                  {/* ============= */}
                  {/* ============= */}
                  {/* ============= */}
                  {/* ============= */}
                  {/* ============= */}
                  {/* ============= */}
                  {/* ============= */}
                </div>
              </div>
            );
          })()
        : null}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
    </div>
  );
}
