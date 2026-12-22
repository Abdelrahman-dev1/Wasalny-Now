'use client';
import { NiceSelect, type NiceSelectOption } from '@/components/NiceSelect';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  Ban,
  Calendar,
  Car,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Eye,
  FileText,
  FilterX,
  History,
  Mail,
  MapPin,
  MessageCircle,
  PhoneCall,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
// import { AuditLookupMaps, RawAuditLog } from '../../../lib/audit-log-presenter';
import {
  buildAuditLookupMaps,
  presentAuditLog,
  type AuditLookupMaps,
  type RawAuditLog,
} from '../../../lib/audit-log-presenter';

type TimeFilterKey = 'all' | 'today' | 'week' | 'month';
type QuickStatFilter =
  | 'all'
  | 'open_disputes'
  | 'resolved_disputes'
  | 'gps_disputes'
  | 'unseen_logs';
type SectionFocusKey = 'both' | 'disputes' | 'logs';
type SortOrderKey = 'newest' | 'oldest' | 'open_first';

interface ReporterInfo {
  id: string;
  full_name: string | null;
  phone: string | null;
  email: string | null;
  is_banned?: boolean | null;
}

interface DriverMini {
  id: string;
  user_id: string | null;
  vehicle_type: string | null;
  vehicle_plate: string | null;
}

interface RideContextInfo {
  id: string;
  tracking_code: string | null;
  pickup_address: string | null;
  dropoff_address: string | null;
  status: string | null;
  customer_id: string | null;
  driver_id: string | null;
  cancel_reason?: string | null;
  driver_note?: string | null;
}

interface DisputeRow {
  id: string;
  ride_id: string | null;
  reporter_id: string | null;
  category: string;
  details_text: string;
  last_lat: number | null;
  last_lng: number | null;
  status: string;
  created_at: string;
  reporter?: ReporterInfo | null;
  ride?: RideContextInfo | null;
  driverName?: string;
  driverPhone?: string;
  vehicleInfo?: string;
}

interface AuditLogRow {
  id: string;
  actor_id: string | null;
  actor_email: string | null;
  action_type: string;
  target_table: string | null;
  target_id: string | null;
  metadata_json: string | Record<string, unknown> | null;
  created_at: string;
}
// =====================
// =====================
// =====================
// =====================
// =====================
// =====================

// =====================
// =====================
// =====================
// =====================
// =====================
// =====================
// =====================
// =====================
// =====================
const TARGET_TABLE_LABELS: Record<string, string> = {
  rides: 'الرحلات',
  orders: 'الطلبات',
  drivers: 'السائقون',
  profiles: 'الحسابات',
  pricing: 'التسعير',
  villages: 'القرى',
  ads: 'العروض والإعلانات',
  disputes: 'البلاغات والنزاعات',
};

const META_KEY_LABELS: Record<string, string> = {
  status: 'الحالة',
  old_status: 'الحالة السابقة',
  new_status: 'الحالة الجديدة',
  price: 'السعر',
  fare: 'الأجرة',
  reason: 'السبب',
  village: 'القرية',
  from_village: 'من قرية',
  to_village: 'إلى قرية',
  phone: 'رقم الهاتف',
  name: 'الاسم',
  driver_name: 'اسم السائق',
  customer_name: 'اسم العميل',
};

function getReadableTargetLabel(table?: string | null) {
  if (!table) return null;
  return TARGET_TABLE_LABELS[table] ?? 'سجل النظام';
}

function extractReadableMetaEntries(
  rawMeta: unknown,
): Array<{ label: string; value: string }> {
  if (!rawMeta) return [];

  let parsed: unknown = rawMeta;
  if (typeof rawMeta === 'string') {
    try {
      parsed = JSON.parse(rawMeta);
    } catch {
      const cleaned = rawMeta.trim();
      return cleaned ? [{ label: 'التفاصيل', value: cleaned }] : [];
    }
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return [];
  }

  const hiddenKeys = new Set([
    'id',
    'target_id',
    'actor_id',
    'user_id',
    'driver_id',
    'ride_id',
    'order_id',
    'created_at',
    'updated_at',
  ]);

  return Object.entries(parsed as Record<string, unknown>)
    .filter(([key, val]) => {
      if (hiddenKeys.has(key.toLowerCase())) return false;
      if (val === null || val === undefined || val === '') return false;
      return (
        typeof val === 'string' ||
        typeof val === 'number' ||
        typeof val === 'boolean'
      );
    })
    .slice(0, 6)
    .map(([key, val]) => {
      const normalizedKey = key.toLowerCase();
      const label = META_KEY_LABELS[normalizedKey] ?? key.replaceAll('_', ' ');
      const value =
        typeof val === 'boolean' ? (val ? 'نعم' : 'لا') : String(val);

      return { label, value };
    });
}

// =====================
// =====================
// =====================
// =====================
const PAGE_SIZE_OPTIONS = [
  { value: 5, label: '5 / صفحة' },
  { value: 10, label: '10 / صفحة' },
  { value: 20, label: '20 / صفحة' },
  { value: 50, label: '50 / صفحة' },
];
// =====================
// =====================
// =====================
// =====================
const SEEN_AUDIT_STORAGE_KEY = 'wasalny_admin_seen_audit_ids_v1';
const DISPUTES_PAGE_SIZE = 6;
const LOGS_PAGE_SIZE = 10;

function formatWhatsAppEgypt(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('01') && digits.length === 11) {
    digits = `2${digits}`;
  } else if (digits.startsWith('1') && digits.length === 10) {
    digits = `20${digits}`;
  }
  return digits;
}

function getFriendlyActionTitle(actionType: string): string {
  const key = actionType.trim().toLowerCase();
  const map: Record<string, string> = {
    sos_alert: 'إنذار طوارئ عاجل',
    dispute_created: 'بلاغ أو شكوى جديدة',
    ride_cancelled: 'إلغاء رحلة',
    driver_approved: 'اعتماد كابتن جديد',
    user_banned: 'حظر حساب مستخدم',
    user_unbanned: 'فك حظر حساب',
    strike_added: 'تسجيل مخالفة / إنذار',
    ad_created: 'إنشاء حملة إعلانية',
  };
  return map[key] || actionType;
}

function getFriendlyCategoryLabel(cat: string): string {
  const key = cat.trim().toLowerCase();
  const map: Record<string, string> = {
    sos: 'طوارئ عاجلة',
    emergency: 'طوارئ عاجلة',
    lost_item: 'مفقودات',
    complaint: 'شكوى عميل / كابتن',
    fare_dispute: 'خلاف على الأجرة',
    behavior: 'سلوك غير لائق',
  };
  return map[key] || cat || 'بلاغ عام';
}

function passesTimeFilter(iso: string, filter: TimeFilterKey): boolean {
  if (filter === 'all') return true;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return false;

  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();

  if (filter === 'today') return ts >= startOfToday;
  if (filter === 'week') return ts >= Date.now() - 7 * 24 * 60 * 60 * 1000;
  if (filter === 'month') return ts >= Date.now() - 30 * 24 * 60 * 60 * 1000;
  return true;
}

function parseMetadataText(
  raw: string | Record<string, unknown> | null,
): string {
  if (!raw) return '';
  if (typeof raw === 'object') {
    try {
      return JSON.stringify(raw, null, 2);
    } catch {
      return String(raw);
    }
  }
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = JSON.parse(trimmed);
    return JSON.stringify(parsed, null, 2);
  } catch {
    return trimmed;
  }
}

export default function AdminAuditPage() {
  const [disputes, setDisputes] = useState<DisputeRow[]>([]);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [seenIds, setSeenIds] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // الفلاتر والترتيب والتبويب والصفحات
  const [statFilter, setStatFilter] = useState<QuickStatFilter>('all');
  const [sectionFocus, setSectionFocus] = useState<SectionFocusKey>('both');
  const [timeFilter, setTimeFilter] = useState<TimeFilterKey>('all');
  const [sortOrder, setSortOrder] = useState<SortOrderKey>('newest');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [disputesPage, setDisputesPage] = useState<number>(1);
  const [logsPage, setLogsPage] = useState<number>(1);

  const disputesScrollRef = useRef<HTMLDivElement | null>(null);
  const logsScrollRef = useRef<HTMLDivElement | null>(null);
  const [showDisputesTopBtn, setShowDisputesTopBtn] = useState(false);
  const [showLogsTopBtn, setShowLogsTopBtn] = useState(false);
  // ===============
  // ===============
  // ===============

const [disputesPageSize, setDisputesPageSize] = useState<number>(5);

  // ===============
  // ===============
  // ===============
  // ===============



  const handleDisputesPageSizeChange = (nextSize: number) => {
    setDisputesPageSize(nextSize);
    goDisputesPage(1);
    disputesScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============

  useEffect(() => {
    if (!statusMsg) return;
    const t = window.setTimeout(() => setStatusMsg(null), 3200);
    return () => window.clearTimeout(t);
  }, [statusMsg]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(SEEN_AUDIT_STORAGE_KEY);
        if (raw) {
          setSeenIds(JSON.parse(raw) as Record<string, boolean>);
        }
      } catch {
        // تجاهل خطأ القراءة
      }
    }
  }, []);

  const persistSeenIds = useCallback((nextMap: Record<string, boolean>) => {
    setSeenIds(nextMap);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          SEEN_AUDIT_STORAGE_KEY,
          JSON.stringify(nextMap),
        );
      } catch {
        // تجاهل خطأ الحفظ
      }
    }
  }, []);

  const markLogSeen = (id: string) => {
    if (seenIds[id]) return;
    persistSeenIds({ ...seenIds, [id]: true });
  };

  const markAllLogsSeen = () => {
    const nextMap: Record<string, boolean> = { ...seenIds };
    for (const item of logs) {
      nextMap[item.id] = true;
    }
    persistSeenIds(nextMap);
    setStatusMsg('تم تحديد جميع سجلات العمليات كمقروءة.');
  };

  const loadAuditData = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();

      const [disputesRes, logsRes] = await Promise.all([
        supabase
          .from('disputes')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(200),
        supabase
          .from('audit_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(250),
      ]);

      const rawDisputes = (disputesRes.data as DisputeRow[]) || [];

      const reporterIds = Array.from(
        new Set(
          rawDisputes
            .map((d) => d.reporter_id)
            .filter((id): id is string => Boolean(id)),
        ),
      );
      const rideIds = Array.from(
        new Set(
          rawDisputes
            .map((d) => d.ride_id)
            .filter((id): id is string => Boolean(id)),
        ),
      );

      const ridesMap: Record<string, RideContextInfo> = {};
      if (rideIds.length > 0) {
        const { data: rds } = await supabase
          .from('rides')
          .select(
            'id, tracking_code, pickup_address, dropoff_address, status, customer_id, driver_id, cancel_reason, driver_note',
          )
          .in('id', rideIds);
        for (const r of (rds as RideContextInfo[]) || []) {
          ridesMap[r.id] = r;
        }
      }

      const driverIds = Array.from(
        new Set(
          Object.values(ridesMap)
            .map((r) => r.driver_id)
            .filter((id): id is string => Boolean(id)),
        ),
      );

      const driversMap: Record<string, DriverMini> = {};
      if (driverIds.length > 0) {
        const { data: drvs } = await supabase
          .from('drivers')
          .select('id, user_id, vehicle_type, vehicle_plate')
          .in('id', driverIds);
        for (const dr of (drvs as DriverMini[]) || []) {
          driversMap[dr.id] = dr;
        }
      }

      const allProfileIds = Array.from(
        new Set([
          ...reporterIds,
          ...Object.values(driversMap)
            .map((d) => d.user_id)
            .filter((uid): uid is string => Boolean(uid)),
        ]),
      );

      const profilesMap: Record<string, ReporterInfo> = {};
      if (allProfileIds.length > 0) {
        const { data: profs } = await supabase
          .from('profiles')
          .select('id, full_name, phone, email, is_banned')
          .in('id', allProfileIds);
        for (const p of (profs as ReporterInfo[]) || []) {
          profilesMap[p.id] = p;
        }
      }

      const enriched: DisputeRow[] = rawDisputes.map((d) => {
        const ride = d.ride_id ? ridesMap[d.ride_id] || null : null;
        const drv = ride?.driver_id ? driversMap[ride.driver_id] : undefined;
        const drvProfile = drv?.user_id ? profilesMap[drv.user_id] : undefined;
        const vehicleParts = [drv?.vehicle_type, drv?.vehicle_plate].filter(
          Boolean,
        );

        return {
          ...d,
          reporter: d.reporter_id ? profilesMap[d.reporter_id] || null : null,
          ride,
          driverName: drvProfile?.full_name?.trim() || '',
          driverPhone: drvProfile?.phone?.trim() || '',
          vehicleInfo: vehicleParts.join(' • '),
        };
      });

      setDisputes(enriched);
      setLogs((logsRes.data as AuditLogRow[]) || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAuditData();
  }, [loadAuditData]);

  // إحصائيات حقيقية شاملة
  const analytics = useMemo(() => {
    const totalDisputes = disputes.length;
    const openDisputes = disputes.filter((d) => d.status === 'open').length;
    const resolvedDisputes = disputes.filter((d) => d.status !== 'open').length;
    const gpsDisputes = disputes.filter(
      (d) => typeof d.last_lat === 'number' && typeof d.last_lng === 'number',
    ).length;
    const totalLogs = logs.length;
    const unseenLogs = logs.filter((l) => !seenIds[l.id]).length;

    return {
      totalDisputes,
      openDisputes,
      resolvedDisputes,
      gpsDisputes,
      totalLogs,
      unseenLogs,
    };
  }, [disputes, logs, seenIds]);

  const filteredDisputes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = disputes.filter((d) => {
      if (statFilter === 'open_disputes' && d.status !== 'open') return false;
      if (statFilter === 'resolved_disputes' && d.status === 'open')
        return false;
      if (
        statFilter === 'gps_disputes' &&
        (typeof d.last_lat !== 'number' || typeof d.last_lng !== 'number')
      ) {
        return false;
      }

      if (!passesTimeFilter(d.created_at, timeFilter)) return false;

      if (q) {
        const hay = [
          d.category,
          getFriendlyCategoryLabel(d.category),
          d.details_text,
          d.status,
          d.reporter?.full_name || '',
          d.reporter?.phone || '',
          d.reporter?.email || '',
          d.ride?.tracking_code || '',
          d.ride?.pickup_address || '',
          d.ride?.dropoff_address || '',
          d.driverName || '',
          d.driverPhone || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      if (sortOrder === 'open_first') {
        if (a.status === 'open' && b.status !== 'open') return -1;
        if (a.status !== 'open' && b.status === 'open') return 1;
      }
      const tA = Date.parse(a.created_at) || 0;
      const tB = Date.parse(b.created_at) || 0;
      return sortOrder === 'oldest' ? tA - tB : tB - tA;
    });
  }, [disputes, statFilter, timeFilter, searchQuery, sortOrder]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = logs.filter((l) => {
      if (statFilter === 'unseen_logs' && seenIds[l.id]) return false;
      if (!passesTimeFilter(l.created_at, timeFilter)) return false;

      if (q) {
        const metaStr =
          typeof l.metadata_json === 'string'
            ? l.metadata_json
            : JSON.stringify(l.metadata_json || {});
        const hay = [
          l.action_type,
          getFriendlyActionTitle(l.action_type),
          l.actor_email || '',
          l.target_table || '',
          l.target_id || '',
          metaStr,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      const tA = Date.parse(a.created_at) || 0;
      const tB = Date.parse(b.created_at) || 0;
      return sortOrder === 'oldest' ? tA - tB : tB - tA;
    });
  }, [logs, statFilter, seenIds, timeFilter, searchQuery, sortOrder]);
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
const LOGS_PAGE_SIZE_OPTIONS = [
  { value: 5, label: '5 / صفحة' },
  { value: 10, label: '10 / صفحة' },
  { value: 20, label: '20 / صفحة' },
  { value: 50, label: '50 / صفحة' },
];

const [logsPageSize, setLogsPageSize] = useState<number>(10);

const handleLogsPageSizeChange = (nextSize: number) => {
  setLogsPageSize(nextSize);
  goLogsPage(1);
  logsScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
};
  // =======================
  // =======================
  // =======================
  // =======================
  useEffect(() => {
    setDisputesPage(1);
    setLogsPage(1);
    disputesScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    logsScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [
    statFilter,
    timeFilter,
    searchQuery,
    sortOrder,
    sectionFocus,
    disputesPageSize,
    logsPageSize,
  ]);

  // Pagination للبلاغات
  const totalDisputesItems = filteredDisputes.length;
  const totalDisputesPages = Math.max(
    1,
    Math.ceil(totalDisputesItems / disputesPageSize),
  );
  const safeDisputesPage = Math.min(
    Math.max(1, disputesPage),
    totalDisputesPages,
  );
  const disputesStart = (safeDisputesPage - 1) * disputesPageSize;
  const disputesEnd = Math.min(
    disputesStart + disputesPageSize,
    totalDisputesItems,
  );
  const paginatedDisputes = useMemo(
    () => filteredDisputes.slice(disputesStart, disputesEnd),
    [filteredDisputes, disputesStart, disputesEnd],
  );

  // Pagination لسجل العمليات
  const totalLogsItems = filteredLogs.length;
  const totalLogsPages = Math.max(1, Math.ceil(totalLogsItems / logsPageSize));
  const safeLogsPage = Math.min(Math.max(1, logsPage), totalLogsPages);
  const logsStart = (safeLogsPage - 1) * logsPageSize;
  const logsEnd = Math.min(logsStart + logsPageSize, totalLogsItems);
  const paginatedLogs = useMemo(
    () => filteredLogs.slice(logsStart, logsEnd),
    [filteredLogs, logsStart, logsEnd],
  );
  // ==================
  // ==================
  // ==================
  // ==================
  // ==================
  // ==================
  // ==================
  // ==================
  // ==================
  // ==================
  // ==================
  // ==================
  // ==================
  async function handleToggleDisputeStatus(dispute: DisputeRow) {
    setBusyId(dispute.id);
    setStatusMsg(null);
    const nextStatus = dispute.status === 'open' ? 'resolved' : 'open';
    const supabase = createClient();
    const { error } = await supabase
      .from('disputes')
      .update({ status: nextStatus })
      .eq('id', dispute.id);
    setBusyId(null);
    if (!error) {
      setStatusMsg(
        nextStatus === 'resolved'
          ? 'تم إغلاق البلاغ وتسجيله كمحلول.'
          : 'تمت إعادة فتح البلاغ للمتابعة.',
      );
      void loadAuditData();
    }
  }

  async function handleReopenRide(dispute: DisputeRow) {
    if (!dispute.ride_id) return;
    setBusyId(dispute.id);
    setStatusMsg(null);
    const supabase = createClient();
    const { error } = await supabase
      .from('rides')
      .update({
        status: 'open',
        driver_id: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', dispute.ride_id);
    setBusyId(null);
    if (!error) {
      setStatusMsg('تم إعادة فتح الرحلة لسائقين آخرين.');
      void loadAuditData();
    }
  }

  async function handleToggleBanReporter(dispute: DisputeRow) {
    if (!dispute.reporter_id) return;
    setBusyId(dispute.id);
    setStatusMsg(null);
    const currentlyBanned = Boolean(dispute.reporter?.is_banned);
    const supabase = createClient();
    const { error } = await supabase
      .from('profiles')
      .update({
        is_banned: !currentlyBanned,
        ban_reason: !currentlyBanned
          ? `إجراء إداري بسبب بلاغ: ${dispute.details_text.slice(0, 120)}`
          : null,
      })
      .eq('id', dispute.reporter_id);
    setBusyId(null);
    if (!error) {
      setStatusMsg(
        !currentlyBanned
          ? `تم حظر حساب (${dispute.reporter?.full_name || 'مقدم البلاغ'}).`
          : `تم فك الحظر عن (${dispute.reporter?.full_name || 'مقدم البلاغ'}).`,
      );
      void loadAuditData();
    }
  }

  async function copyText(val: string, label: string) {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setStatusMsg(`تم نسخ ${label}: ${val}`);
    } catch {
      setStatusMsg(`${label}: ${val}`);
    }
  }

  const goDisputesPage = (p: number) => {
    setDisputesPage(Math.min(totalDisputesPages, Math.max(1, p)));
    disputesScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goLogsPage = (p: number) => {
    setLogsPage(Math.min(totalLogsPages, Math.max(1, p)));
    logsScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  const EMPTY_AUDIT_MAPS: AuditLookupMaps = {
    profilesById: {},
    driversByAnyId: {},
    ridesById: {},
    villagesById: {},
  };

  const supabase = useMemo(() => createClient(), []);
  const [fetchedAuditMaps, setFetchedAuditMaps] =
    useState<AuditLookupMaps>(EMPTY_AUDIT_MAPS);

  useEffect(() => {
    if (!paginatedLogs || paginatedLogs.length === 0) {
      return;
    }

    let active = true;

    const run = async () => {
      try {
        const maps = await buildAuditLookupMaps(
          supabase as never,
          paginatedLogs as unknown as RawAuditLog[],
        );
        if (active) {
          setFetchedAuditMaps(maps);
        }
      } catch {
        // تجاهل أي خطأ مؤقت
      }
    };

    void run();

    return () => {
      active = false;
    };
  }, [paginatedLogs, supabase]);

  const auditMaps =
    !paginatedLogs || paginatedLogs.length === 0
      ? EMPTY_AUDIT_MAPS
      : fetchedAuditMaps;

  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  return (
    <div dir='rtl' className='space-y-4'>
      <style>{`
        .audit-custom-scroll::-webkit-scrollbar {
          width: 8px;
        }
        .audit-custom-scroll::-webkit-scrollbar-track {
          background: rgba(15, 23, 42, 0.65);
          border-radius: 9999px;
        }
        .audit-custom-scroll::-webkit-scrollbar-thumb {
          background: linear-gradient(180deg, rgba(244, 63, 94, 0.55), rgba(59, 130, 246, 0.55));
          border-radius: 9999px;
        }
        .audit-custom-scroll::-webkit-scrollbar-thumb:hover {
          background: linear-gradient(180deg, rgba(244, 63, 94, 0.85), rgba(59, 130, 246, 0.85));
        }
      `}</style>

      {/* الهيدر الرئيسي */}
      <div className='rounded-2xl glass-panel border border-white/10 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3'>
        <div className='space-y-1'>
          <div className='flex flex-wrap items-center gap-2'>
            <span className='px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/35 text-rose-200 text-[11px] font-extrabold inline-flex items-center gap-1'>
              <ShieldAlert className='w-3.5 h-3.5 text-rose-300' />
              <span>غرفة الطوارئ والرقابة</span>
            </span>
            <h1 className='text-lg sm:text-xl font-black text-white'>
              البلاغات، المفقودات، وسجل العمليات
            </h1>
          </div>
          <p className='text-xs text-slate-300'>
            متابعة بلاغات الطوارئ، تحديد موقع GPS، التواصل الفوري مع الأطراف،
            ومراجعة سجل النظام.
          </p>
        </div>

        <div className='flex flex-wrap items-center gap-2'>
          {statusMsg ? (
            <span className='px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-xs font-bold inline-flex items-center gap-1.5'>
              <Sparkles className='w-3.5 h-3.5 text-emerald-300 shrink-0' />
              <span>{statusMsg}</span>
            </span>
          ) : null}

          <button
            type='button'
            onClick={() => void loadAuditData()}
            className='px-3.5 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer transition'
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
            />
            <span>تحديث فوري</span>
          </button>
        </div>
      </div>

      {/* بوكسات التحليلات بأرقام حقيقية قابلة للفلترة */}
      <div className='grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5'>
        <button
          type='button'
          onClick={() => {
            setStatFilter('all');
            setSectionFocus('both');
          }}
          className={`text-right p-3 rounded-2xl border transition cursor-pointer ${
            statFilter === 'all' && sectionFocus === 'both'
              ? 'bg-blue-600/25 border-blue-400 text-white shadow-md'
              : 'glass-panel border-white/10 text-slate-300 hover:border-white/25'
          }`}
        >
          <div className='text-[11px] font-bold text-slate-300'>
            إجمالي البلاغات
          </div>
          <div className='text-2xl font-black mt-0.5 text-white'>
            {analytics.totalDisputes}
          </div>
        </button>

        <button
          type='button'
          onClick={() => {
            setStatFilter('open_disputes');
            setSectionFocus('disputes');
          }}
          className={`text-right p-3 rounded-2xl border transition cursor-pointer ${
            statFilter === 'open_disputes'
              ? 'bg-rose-600/30 border-rose-400 text-white shadow-md'
              : 'glass-panel border-white/10 text-slate-300 hover:border-white/25'
          }`}
        >
          <div className='text-[11px] font-bold text-rose-200'>
            بلاغات مفتوحة عاجلة
          </div>
          <div className='text-2xl font-black mt-0.5 text-rose-300'>
            {analytics.openDisputes}
          </div>
        </button>

        <button
          type='button'
          onClick={() => {
            setStatFilter('resolved_disputes');
            setSectionFocus('disputes');
          }}
          className={`text-right p-3 rounded-2xl border transition cursor-pointer ${
            statFilter === 'resolved_disputes'
              ? 'bg-emerald-600/25 border-emerald-400 text-white shadow-md'
              : 'glass-panel border-white/10 text-slate-300 hover:border-white/25'
          }`}
        >
          <div className='text-[11px] font-bold text-emerald-200'>
            بلاغات تم حلها
          </div>
          <div className='text-2xl font-black mt-0.5 text-emerald-300'>
            {analytics.resolvedDisputes}
          </div>
        </button>

        <button
          type='button'
          onClick={() => {
            setStatFilter('gps_disputes');
            setSectionFocus('disputes');
          }}
          className={`text-right p-3 rounded-2xl border transition cursor-pointer ${
            statFilter === 'gps_disputes'
              ? 'bg-amber-600/25 border-amber-400 text-white shadow-md'
              : 'glass-panel border-white/10 text-slate-300 hover:border-white/25'
          }`}
        >
          <div className='text-[11px] font-bold text-amber-200'>
            مرفق بها موقع GPS
          </div>
          <div className='text-2xl font-black mt-0.5 text-amber-300'>
            {analytics.gpsDisputes}
          </div>
        </button>

        <button
          type='button'
          onClick={() => {
            setStatFilter('all');
            setSectionFocus('logs');
          }}
          className={`text-right p-3 rounded-2xl border transition cursor-pointer ${
            sectionFocus === 'logs' && statFilter === 'all'
              ? 'bg-sky-600/25 border-sky-400 text-white shadow-md'
              : 'glass-panel border-white/10 text-slate-300 hover:border-white/25'
          }`}
        >
          <div className='text-[11px] font-bold text-sky-200'>سجل العمليات</div>
          <div className='text-2xl font-black mt-0.5 text-sky-300'>
            {analytics.totalLogs}
          </div>
        </button>

        <button
          type='button'
          onClick={() => {
            setStatFilter('unseen_logs');
            setSectionFocus('logs');
          }}
          className={`text-right p-3 rounded-2xl border transition cursor-pointer ${
            statFilter === 'unseen_logs'
              ? 'bg-purple-600/25 border-purple-400 text-white shadow-md'
              : 'glass-panel border-white/10 text-slate-300 hover:border-white/25'
          }`}
        >
          <div className='text-[11px] font-bold text-purple-200'>
            أحداث غير مراجعة
          </div>
          <div className='text-2xl font-black mt-0.5 text-purple-300'>
            {analytics.unseenLogs}
          </div>
        </button>
      </div>

      {/* شريط البحث التفصيلي + زر الترتيب جواه + التواريخ + اختيار القسم */}
      <div className='rounded-2xl glass-panel border border-white/10 p-3.5 space-y-3'>
        <div className='flex flex-col md:flex-row items-stretch md:items-center gap-2.5'>
          <div className='flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 rounded-2xl bg-slate-950/90 border border-white/10 p-1.5 focus-within:border-rose-400/50 transition-colors'>
            <div className='relative flex-1 flex items-center'>
              <Search className='w-4 h-4 text-slate-400 mr-2.5 shrink-0' />
              <input
                type='search'
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder='ابحث بتفاصيل البلاغ، اسم مقدم البلاغ، رقمه، كود الرحلة، الكابتن، أو نوع الحدث...'
                className='w-full px-2.5 py-1.5 bg-transparent text-xs sm:text-sm text-white placeholder:text-slate-400 focus:outline-none'
              />
            </div>

            <button
              type='button'
              onClick={() =>
                setSortOrder((prev) =>
                  prev === 'newest'
                    ? 'open_first'
                    : prev === 'open_first'
                      ? 'oldest'
                      : 'newest',
                )
              }
              className='px-3 py-1.5 rounded-xl text-xs font-extrabold bg-rose-600/20 hover:bg-rose-600/30 text-rose-200 border border-rose-400/35 transition cursor-pointer shrink-0 whitespace-nowrap'
            >
              الترتيب:{' '}
              {sortOrder === 'newest'
                ? 'الأحدث أولاً ↓'
                : sortOrder === 'open_first'
                  ? 'المفتوحة أولاً !'
                  : 'الأقدم أولاً ↑'}
            </button>
          </div>

          {(searchQuery ||
            statFilter !== 'all' ||
            timeFilter !== 'all' ||
            sectionFocus !== 'both') && (
            <button
              type='button'
              onClick={() => {
                setSearchQuery('');
                setStatFilter('all');
                setTimeFilter('all');
                setSectionFocus('both');
              }}
              className='px-3.5 py-2.5 rounded-2xl text-xs font-bold bg-white/10 hover:bg-white/15 text-slate-200 border border-white/10 transition cursor-pointer inline-flex items-center justify-center gap-1.5 shrink-0'
            >
              <FilterX className='w-3.5 h-3.5 text-rose-300' />
              <span>مسح الفلاتر</span>
            </button>
          )}
        </div>

        <div className='flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/[0.07]'>
          {/* بوكسات التواريخ */}
          <div className='flex flex-wrap items-center gap-1.5'>
            <span className='text-[11px] font-bold text-slate-400 ml-1'>
              الفترة:
            </span>
            {(
              [
                { key: 'all', label: 'الكل' },
                { key: 'today', label: 'اليوم' },
                { key: 'week', label: 'الأسبوع' },
                { key: 'month', label: 'الشهر' },
              ] as { key: TimeFilterKey; label: string }[]
            ).map((tf) => (
              <button
                key={tf.key}
                type='button'
                onClick={() => setTimeFilter(tf.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                  timeFilter === tf.key
                    ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                    : 'bg-slate-900/75 border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>

          {/* اختيار عرض الأقسام */}
          <div className='flex items-center gap-1 bg-slate-950/80 border border-white/10 rounded-xl p-1 text-[11px] font-bold'>
            {(
              [
                { key: 'both', label: 'الكل معاً' },
                { key: 'disputes', label: 'البلاغات فقط' },
                { key: 'logs', label: 'السجل فقط' },
              ] as { key: SectionFocusKey; label: string }[]
            ).map((sec) => (
              <button
                key={sec.key}
                type='button'
                onClick={() => setSectionFocus(sec.key)}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  sectionFocus === sec.key
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {sec.label}
              </button>
            ))}
          </div>
        </div>
      </div>
      {/* ===== */}
      {/* ===== */}
      {/* ===== */}
      {/* ===== */}
      {/* ===== */}
      {/* ===== */}
      {/* القسم الأول: بلاغات الطوارئ والشكاوى والمفقودات */}
      {sectionFocus !== 'logs' ? (
        <section className='space-y-2.5'>
          {/* شريط العنوان + Pagination في الأعلى + عداد معروض كام من كام */}
          <div className='rounded-2xl glass-panel border border-white/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2'>
            <div className='flex items-center gap-2'>
              <AlertTriangle className='w-4 h-4 text-rose-400' />
              <h2 className='text-sm sm:text-base font-black text-white'>
                بلاغات الطوارئ والشكاوى والمفقودات
              </h2>
            </div>

            <div className='flex flex-wrap items-center gap-1.5 bg-slate-950/80 border border-white/10 rounded-2xl p-1'>
              <div className='w-[116px] shrink-0'>
                <NiceSelect<number>
                  value={disputesPageSize}
                  onChange={(val) => {
                    setDisputesPageSize(Number(val));
                    setDisputesPage(1);
                    disputesScrollRef.current?.scrollTo({
                      top: 0,
                      behavior: 'smooth',
                    });
                  }}
                  options={PAGE_SIZE_OPTIONS}
                  title='عدد البلاغات في الصفحة'
                  searchable={false}
                  className='block w-full'
                  buttonClassName='w-full px-2.5 py-1 rounded-xl bg-slate-900 border border-white/10 text-[11px] font-extrabold text-slate-200 whitespace-nowrap focus:outline-none focus:border-rose-500/50'
                  align='right'
                />
              </div>

              <span className='px-2 text-[11px] font-bold text-slate-300 whitespace-nowrap tabular-nums'>
                عرض{' '}
                <span className='text-rose-300 font-extrabold'>
                  {totalDisputesItems === 0 ? 0 : disputesStart + 1}–
                  {disputesEnd}
                </span>{' '}
                من{' '}
                <span className='text-white font-extrabold'>
                  {totalDisputesItems}
                </span>
              </span>

              <button
                type='button'
                disabled={safeDisputesPage <= 1 || totalDisputesItems === 0}
                onClick={() => goDisputesPage(safeDisputesPage - 1)}
                className='px-2.5 py-1 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white disabled:opacity-35 transition cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-1'
              >
                <ChevronRight className='w-3.5 h-3.5' />
                <span>السابق</span>
              </button>

              <span className='px-2 text-[11px] font-extrabold text-sky-300 tabular-nums'>
                {safeDisputesPage} / {totalDisputesPages}
              </span>

              <button
                type='button'
                disabled={
                  safeDisputesPage >= totalDisputesPages ||
                  totalDisputesItems === 0
                }
                onClick={() => goDisputesPage(safeDisputesPage + 1)}
                className='px-2.5 py-1 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-35 transition cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-1'
              >
                <span>التالي</span>
                <ChevronLeft className='w-3.5 h-3.5' />
              </button>
            </div>
          </div>

          {/* حاوية البلاغات بسكرول مخفي ونظيف */}
          {loading ? (
            <div className='rounded-2xl glass-panel border border-white/10 p-6 text-center text-xs text-slate-300'>
              جاري تحميل البلاغات وبيانات الأطراف...
            </div>
          ) : paginatedDisputes.length === 0 ? (
            <div className='rounded-2xl glass-panel border border-white/10 p-6 text-center text-xs text-slate-400'>
              لا توجد بلاغات مطابقة للفلاتر الحالية.
            </div>
          ) : (
            <div className='relative rounded-2xl glass-panel border border-white/10 p-2.5 sm:p-4'>
              <div
                ref={disputesScrollRef}
                onScroll={(e) =>
                  setShowDisputesTopBtn(e.currentTarget.scrollTop > 140)
                }
                className='max-h-[300px] sm:max-h-[360px] lg:max-h-[400px] overflow-y-auto overscroll-contain pl-1 space-y-2 [&::-webkit-scrollbar]:w-[3px] [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-400/35 hover:[&::-webkit-scrollbar-thumb]:bg-slate-300/60'
              >
                {paginatedDisputes.map((d, idx) => {
                  const phone = d.reporter?.phone || '';
                  const waPhone = formatWhatsAppEgypt(phone);
                  const hasCoords =
                    typeof d.last_lat === 'number' &&
                    typeof d.last_lng === 'number';
                  const isOpen = d.status === 'open';

                  return (
                    <article
                      key={d.id}
                      className={`rounded-2xl bg-slate-900/85 border p-4 space-y-3 text-xs transition ${
                        isOpen
                          ? 'border-rose-500/40 hover:border-rose-400/65'
                          : 'border-white/10 hover:border-emerald-400/35'
                      }`}
                    >
                      <div className='flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.07]'>
                        <div className='flex flex-wrap items-center gap-2'>
                          <span className='px-2 py-0.5 rounded-md bg-white/[0.07] text-slate-300 font-extrabold'>
                            #{disputesStart + idx + 1}
                          </span>
                          <span className='px-2.5 py-1 rounded-lg bg-purple-600/25 border border-purple-400/30 text-purple-200 font-extrabold'>
                            {getFriendlyCategoryLabel(d.category)}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-extrabold border ${
                              isOpen
                                ? 'bg-rose-500/20 text-rose-200 border-rose-500/40'
                                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            }`}
                          >
                            {isOpen ? 'مفتوح للمتابعة' : 'تم الحل'}
                          </span>
                        </div>
                        {(() => {
                          const dateObj = new Date(d.created_at);
                          const dateLabel = dateObj.toLocaleDateString(
                            'ar-EG',
                            {
                              weekday: 'short',
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            },
                          );
                          const timeLabel = dateObj.toLocaleTimeString(
                            'ar-EG',
                            {
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                            },
                          );

                          return (
                            // =======
                            // =======
                            // =======
                            // =======
                            // =======
                            // =======
                            <div
                              className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-xl border text-[10px] sm:text-[11px] tabular-nums whitespace-nowrap ${
                                isOpen
                                  ? 'bg-rose-950/35 border-rose-400/35 shadow-sm'
                                  : 'bg-slate-900/95 border-white/15'
                              }`}
                            >
                              <span className='inline-flex items-center gap-1 font-bold text-sky-300'>
                                <Calendar className='w-3 h-3 shrink-0 text-sky-400' />
                                <span>{dateLabel}</span>
                              </span>

                              <span
                                className='h-3 w-px bg-white/15'
                                aria-hidden='true'
                              />

                              <span
                                dir='ltr'
                                className={`inline-flex items-center gap-1 font-extrabold ${
                                  isOpen ? 'text-rose-200' : 'text-emerald-300'
                                }`}
                              >
                                <Clock className='w-3 h-3 shrink-0 opacity-85' />
                                <span>{timeLabel}</span>
                              </span>
                            </div>
                            // ======
                            // ======
                            // ======
                            // ======
                            // ======
                            // ======
                            // ======
                          );
                        })()}
                      </div>

                      <p className='text-sm font-bold text-white bg-slate-950/85 border border-white/10 rounded-xl p-3 leading-relaxed'>
                        {d.details_text}
                      </p>

                      {/* بطاقتا مقدم البلاغ + سياق الرحلة والكابتن */}
                      <div className='grid grid-cols-1 md:grid-cols-2 gap-2.5'>
                        {/* مقدم البلاغ */}
                        <div className='rounded-xl bg-slate-950/75 border border-white/[0.07] p-3 space-y-1.5'>
                          <div className='flex items-center justify-between gap-2'>
                            <span className='text-[11px] font-extrabold text-sky-300 inline-flex items-center gap-1'>
                              <User className='w-3.5 h-3.5' />
                              <span>مقدم البلاغ</span>
                            </span>
                            {d.reporter?.is_banned ? (
                              <span className='px-2 py-0.5 rounded bg-rose-600/30 border border-rose-400/35 text-rose-200 text-[10px] font-extrabold'>
                                حساب محظور
                              </span>
                            ) : null}
                          </div>

                          <p className='text-white font-black text-sm'>
                            {d.reporter?.full_name || 'مستخدم'}
                          </p>

                          {d.reporter?.email ? (
                            <p
                              dir='ltr'
                              className='text-[11px] text-slate-400 inline-flex items-center gap-1 truncate max-w-full'
                            >
                              <Mail className='w-3 h-3 shrink-0' />
                              <span className='truncate'>
                                {d.reporter.email}
                              </span>
                            </p>
                          ) : null}

                          <div className='flex flex-wrap items-center gap-1.5 pt-1'>
                            {phone ? (
                              <>
                                <button
                                  type='button'
                                  onClick={() =>
                                    void copyText(phone, 'رقم مقدم البلاغ')
                                  }
                                  className='p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer'
                                  title='نسخ الرقم'
                                >
                                  <Copy className='w-3.5 h-3.5' />
                                </button>
                                <a
                                  href={`tel:${phone}`}
                                  className='px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1'
                                >
                                  <PhoneCall className='w-3 h-3' />
                                  <span dir='ltr'>{phone}</span>
                                </a>
                                {waPhone ? (
                                  <a
                                    href={`https://wa.me/${waPhone}`}
                                    target='_blank'
                                    rel='noopener noreferrer'
                                    className='px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold inline-flex items-center gap-1'
                                  >
                                    <MessageCircle className='w-3 h-3' />
                                    <span>واتساب</span>
                                  </a>
                                ) : null}
                              </>
                            ) : (
                              <span className='text-slate-500'>
                                لا يوجد رقم هاتف مسجل
                              </span>
                            )}
                          </div>
                        </div>

                        {/* الرحلة والكابتن */}
                        <div className='rounded-xl bg-slate-950/75 border border-white/[0.07] p-3 space-y-1.5'>
                          <div className='flex items-center justify-between gap-2'>
                            <span className='text-[11px] font-extrabold text-emerald-300 inline-flex items-center gap-1'>
                              <Car className='w-3.5 h-3.5' />
                              <span>الرحلة والكابتن المرتبط</span>
                            </span>
                            {d.ride?.tracking_code ? (
                              <span
                                dir='ltr'
                                className='px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 text-sky-200 font-extrabold'
                              >
                                #{d.ride.tracking_code}
                              </span>
                            ) : null}
                          </div>

                          {d.ride ? (
                            <>
                              <p className='text-slate-200 leading-snug'>
                                من <strong>{d.ride.pickup_address}</strong> إلى{' '}
                                <strong>{d.ride.dropoff_address}</strong>
                              </p>
                              {d.driverName ? (
                                <p className='text-slate-300'>
                                  الكابتن:{' '}
                                  <strong className='text-white'>
                                    {d.driverName}
                                  </strong>
                                  {d.driverPhone ? (
                                    <span
                                      dir='ltr'
                                      className='mr-1.5 text-emerald-300 font-bold'
                                    >
                                      ({d.driverPhone})
                                    </span>
                                  ) : null}
                                </p>
                              ) : null}
                              {d.ride.cancel_reason ? (
                                <p className='text-rose-300 text-[11px]'>
                                  سبب الإلغاء: {d.ride.cancel_reason}
                                </p>
                              ) : null}
                            </>
                          ) : (
                            <p className='text-slate-500'>
                              بلاغ عام غير مرتبط برحلة محددة
                            </p>
                          )}
                        </div>
                      </div>

                      {/* أزرار القرار الإداري */}
                      <div className='flex flex-wrap items-center gap-2 pt-1'>
                        <button
                          type='button'
                          disabled={busyId === d.id}
                          onClick={() => void handleToggleDisputeStatus(d)}
                          className={`px-3.5 py-2 rounded-xl font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition ${
                            isOpen
                              ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                              : 'bg-white/10 hover:bg-white/15 text-slate-200 border border-white/10'
                          }`}
                        >
                          <CheckCircle2 className='w-3.5 h-3.5' />
                          <span>
                            {isOpen
                              ? 'تم الحل / إغلاق البلاغ'
                              : 'إعادة فتح البلاغ'}
                          </span>
                        </button>

                        {hasCoords ? (
                          <a
                            href={`https://www.google.com/maps?q=${d.last_lat},${d.last_lng}`}
                            target='_blank'
                            rel='noopener noreferrer'
                            className='px-3.5 py-2 rounded-xl bg-amber-600/25 hover:bg-amber-600/40 border border-amber-400/35 text-amber-200 font-extrabold inline-flex items-center gap-1.5'
                          >
                            <MapPin className='w-3.5 h-3.5' />
                            <span>فتح موقع GPS</span>
                          </a>
                        ) : null}

                        {d.ride_id ? (
                          <button
                            type='button'
                            disabled={busyId === d.id}
                            onClick={() => void handleReopenRide(d)}
                            className='px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 font-bold inline-flex items-center gap-1.5 cursor-pointer'
                          >
                            <RotateCcw className='w-3.5 h-3.5 text-blue-300' />
                            <span>إعادة فتح الرحلة للكباتن</span>
                          </button>
                        ) : null}

                        {d.reporter_id ? (
                          <button
                            type='button'
                            disabled={busyId === d.id}
                            onClick={() => void handleToggleBanReporter(d)}
                            className={`px-3.5 py-2 rounded-xl font-bold inline-flex items-center gap-1.5 cursor-pointer border ${
                              d.reporter?.is_banned
                                ? 'bg-emerald-600/20 hover:bg-emerald-600/35 border-emerald-400/35 text-emerald-200'
                                : 'bg-rose-600/25 hover:bg-rose-600/40 border-rose-500/40 text-rose-200'
                            }`}
                          >
                            {d.reporter?.is_banned ? (
                              <>
                                <ShieldCheck className='w-3.5 h-3.5' />
                                <span>فك الحظر</span>
                              </>
                            ) : (
                              <>
                                <Ban className='w-3.5 h-3.5' />
                                <span>حظر مقدم البلاغ</span>
                              </>
                            )}
                          </button>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>

              {showDisputesTopBtn ? (
                <button
                  type='button'
                  onClick={() =>
                    disputesScrollRef.current?.scrollTo({
                      top: 0,
                      behavior: 'smooth',
                    })
                  }
                  aria-label='العودة لأول البلاغات'
                  className='absolute bottom-5 left-5 z-20 p-2.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white shadow-xl border border-rose-300/30 cursor-pointer'
                >
                  <ArrowUp className='w-4 h-4' />
                </button>
              ) : null}
            </div>
          )}
        </section>
      ) : null}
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
      {/* =========== */}
      {/* =========== */}
      {/* =========== */}

      {/* القسم الثاني: سجل العمليات والإنذارات التلقائية */}
      {sectionFocus !== 'disputes' ? (
        <section className='space-y-2'>
          {/* شريط العنوان + Pagination في الأعلى + عداد معروض كام من كام */}
          <div className='rounded-2xl glass-panel border border-white/10 px-3 py-2.5 sm:px-4 sm:py-3 flex flex-wrap items-center justify-between gap-2'>
            <div className='flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0'>
              <History className='w-4 h-4 text-sky-400 shrink-0' />
              <h2 className='text-xs sm:text-base font-black text-white'>
                سجل العمليات والإنذارات التلقائية
              </h2>
              {analytics.unseenLogs > 0 ? (
                <button
                  type='button'
                  onClick={markAllLogsSeen}
                  className='px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-[10px] sm:text-[11px] font-extrabold text-emerald-200 inline-flex items-center gap-1 cursor-pointer'
                >
                  <CheckCheck className='w-3 h-3 sm:w-3.5 sm:h-3.5' />
                  <span>تحديد الكل كمقروء ({analytics.unseenLogs})</span>
                </button>
              ) : null}
            </div>

            <div className='flex flex-wrap items-center gap-1 sm:gap-1.5 bg-slate-950/80 border border-white/10 rounded-xl sm:rounded-2xl p-1'>
              <div className='w-[112px] shrink-0'>
                <NiceSelect<number>
                  value={logsPageSize}
                  onChange={(val) => handleLogsPageSizeChange(Number(val))}
                  options={LOGS_PAGE_SIZE_OPTIONS}
                  title='عدد السجلات في الصفحة'
                  searchable={false}
                  className='block w-full'
                  buttonClassName='w-full px-2 py-1 rounded-lg sm:rounded-xl bg-slate-900 border border-white/10 text-[10px] sm:text-[11px] font-extrabold text-slate-200 whitespace-nowrap focus:outline-none focus:border-sky-500/50'
                  align='right'
                />
              </div>

              <span className='px-1.5 sm:px-2 text-[10px] sm:text-[11px] font-bold text-slate-300 whitespace-nowrap tabular-nums'>
                عرض{' '}
                <span className='text-sky-300 font-extrabold'>
                  {totalLogsItems === 0 ? 0 : logsStart + 1}–{logsEnd}
                </span>{' '}
                من{' '}
                <span className='text-white font-extrabold'>
                  {totalLogsItems}
                </span>
              </span>

              <button
                type='button'
                disabled={safeLogsPage <= 1 || totalLogsItems === 0}
                onClick={() => goLogsPage(safeLogsPage - 1)}
                className='px-2 py-1 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white disabled:opacity-35 transition cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-0.5 sm:gap-1'
              >
                <ChevronRight className='w-3.5 h-3.5' />
                <span>السابق</span>
              </button>

              <span className='px-1.5 sm:px-2 text-[10px] sm:text-[11px] font-extrabold text-sky-300 tabular-nums'>
                {safeLogsPage} / {totalLogsPages}
              </span>

              <button
                type='button'
                disabled={
                  safeLogsPage >= totalLogsPages || totalLogsItems === 0
                }
                onClick={() => goLogsPage(safeLogsPage + 1)}
                className='px-2 py-1 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-35 transition cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-0.5 sm:gap-1'
              >
                <span>التالي</span>
                <ChevronLeft className='w-3.5 h-3.5' />
              </button>
            </div>
          </div>

          {/* حاوية سجل العمليات بسكرول بار صغير ورفيع */}
          {loading ? (
            <div className='rounded-2xl glass-panel border border-white/10 p-5 text-center text-xs text-slate-300'>
              جاري تحميل سجل العمليات...
            </div>
          ) : paginatedLogs.length === 0 ? (
            <div className='rounded-2xl glass-panel border border-white/10 p-5 text-center text-xs text-slate-400'>
              لا توجد أحداث مسجلة مطابقة للفلاتر الحالية.
            </div>
          ) : (
            <div className='relative rounded-2xl glass-panel border border-white/10 p-2.5 sm:p-4'>
              <div
                ref={logsScrollRef}
                onScroll={(e) =>
                  setShowLogsTopBtn(e.currentTarget.scrollTop > 140)
                }
                style={{
                  scrollbarWidth: 'thin',
                  scrollbarColor: 'rgba(148,163,184,0.35) transparent',
                }}
                className='max-h-[300px] sm:max-h-[360px] lg:max-h-[400px] overflow-y-auto overscroll-contain pl-1 space-y-2 [&::-webkit-scrollbar]:w-[3px] [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-400/35 hover:[&::-webkit-scrollbar-thumb]:bg-slate-300/60'
              >
                {paginatedLogs.map((rawItem, idx) => {
                  const isUnseen = !seenIds[rawItem.id];
                  const item = presentAuditLog(
                    rawItem as unknown as RawAuditLog,
                    auditMaps,
                  );

                  const severityStyles = {
                    success: {
                      card: 'border-emerald-500/25 bg-slate-900/85',
                      title: 'text-emerald-300',
                      badge:
                        'bg-emerald-500/15 text-emerald-200 border-emerald-400/25',
                    },
                    warning: {
                      card: 'border-amber-500/30 bg-slate-900/90',
                      title: 'text-amber-300',
                      badge:
                        'bg-amber-500/15 text-amber-200 border-amber-400/25',
                    },
                    danger: {
                      card: 'border-rose-500/35 bg-rose-950/15',
                      title: 'text-rose-300',
                      badge: 'bg-rose-500/15 text-rose-200 border-rose-400/25',
                    },
                    info: {
                      card: 'border-sky-500/25 bg-slate-900/85',
                      title: 'text-sky-300',
                      badge: 'bg-sky-500/15 text-sky-200 border-sky-400/25',
                    },
                  }[item.severity];

                  return (
                    <div
                      key={item.id}
                      onClick={() => markLogSeen(item.id)}
                      className={`rounded-xl sm:rounded-2xl p-2.5 sm:p-3.5 border text-xs space-y-1.5 sm:space-y-2 transition cursor-pointer ${
                        isUnseen
                          ? 'border-amber-400/60 bg-amber-950/20 shadow-sm'
                          : `${severityStyles.card} opacity-95 hover:opacity-100`
                      }`}
                    >
                      <div className='flex flex-wrap items-center justify-between gap-1.5 sm:gap-2'>
                        <div className='flex flex-wrap items-center gap-1.5 min-w-0'>
                          <span className='px-1.5 py-0.5 rounded-md bg-white/[0.07] text-slate-300 font-extrabold text-[10px] sm:text-[11px]'>
                            #{logsStart + idx + 1}
                          </span>

                          <span
                            className={`font-black text-[11px] sm:text-xs ${severityStyles.title}`}
                          >
                            {item.title}
                          </span>

                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${severityStyles.badge}`}
                          >
                            {item.categoryLabel}
                          </span>

                          {item.villageLabel ? (
                            <span className='px-2 py-0.5 rounded-full bg-slate-950/80 border border-white/10 text-[10px] font-bold text-slate-200'>
                              {item.villageLabel}
                            </span>
                          ) : null}

                          {isUnseen ? (
                            <span className='px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[10px]'>
                              جديد
                            </span>
                          ) : null}
                        </div>

                        <div className='flex items-center gap-1.5 shrink-0'>
                          {(() => {
                            const dateObj = new Date(item.createdAt);
                            const dateLabel = dateObj.toLocaleDateString(
                              'ar-EG',
                              {
                                weekday: 'short',
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              },
                            );
                            const timeLabel = dateObj.toLocaleTimeString(
                              'ar-EG',
                              {
                                hour: '2-digit',
                                minute: '2-digit',
                                second: '2-digit',
                              },
                            );

                            return (
                              <div
                                className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-xl border text-[10px] sm:text-[11px] tabular-nums whitespace-nowrap ${
                                  isUnseen
                                    ? 'bg-amber-500/15 border-amber-400/40 shadow-sm'
                                    : 'bg-slate-900/95 border-white/15'
                                }`}
                              >
                                <span className='inline-flex items-center gap-1 font-bold text-sky-300'>
                                  <Calendar className='w-3 h-3 shrink-0 text-sky-400' />
                                  <span>{dateLabel}</span>
                                </span>

                                <span
                                  className='h-3 w-px bg-white/15'
                                  aria-hidden='true'
                                />

                                <span
                                  dir='ltr'
                                  className={`inline-flex items-center gap-1 font-extrabold ${
                                    isUnseen
                                      ? 'text-amber-200'
                                      : 'text-emerald-300'
                                  }`}
                                >
                                  <Clock className='w-3 h-3 shrink-0 opacity-85' />
                                  <span>{timeLabel}</span>
                                </span>
                              </div>
                            );
                          })()}
                          {isUnseen ? (
                            <button
                              type='button'
                              onClick={(e) => {
                                e.stopPropagation();
                                markLogSeen(item.id);
                              }}
                              className='px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer'
                            >
                              <Eye className='w-3 h-3 text-emerald-300' />
                              <span>تمت المشاهدة</span>
                            </button>
                          ) : null}
                        </div>
                      </div>

                      <p className='text-[11px] sm:text-xs font-bold text-white leading-relaxed'>
                        {item.summary}
                      </p>

                      {item.chips.length > 0 || item.actorLabel ? (
                        <div className='flex flex-wrap items-center gap-1.5 pt-0.5'>
                          {item.chips.map((chip, cIdx) => (
                            <span
                              key={`${item.id}-chip-${cIdx}`}
                              className='inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-950/85 border border-white/[0.08] text-[10px] sm:text-[11px]'
                            >
                              <span className='text-slate-400'>
                                {chip.label}:
                              </span>
                              <span className='text-slate-100 font-bold'>
                                {chip.value}
                              </span>
                            </span>
                          ))}

                          {item.actorLabel ? (
                            <span className='inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-950/70 border border-white/[0.06] text-[10px] text-slate-400'>
                              <span>بواسطة:</span>
                              <span
                                dir='ltr'
                                className='text-slate-200 font-semibold'
                              >
                                {item.actorLabel}
                              </span>
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              {showLogsTopBtn ? (
                <button
                  type='button'
                  onClick={() =>
                    logsScrollRef.current?.scrollTo({
                      top: 0,
                      behavior: 'smooth',
                    })
                  }
                  aria-label='العودة لأول سجل العمليات'
                  className='absolute bottom-4 left-4 z-20 p-2 rounded-full bg-blue-600 hover:bg-blue-500 text-white shadow-xl border border-blue-300/30 cursor-pointer'
                >
                  <ArrowUp className='w-3.5 h-3.5 sm:w-4 sm:h-4' />
                </button>
              ) : null}
            </div>
          )}
        </section>
      ) : null}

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
    </div>
  );
}
