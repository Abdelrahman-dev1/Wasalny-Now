export interface RawAuditLog {
  id: string;
  actor_id?: string | null;
  actor_email?: string | null;
  action_type: string;
  target_table?: string | null;
  target_id?: string | null;
  metadata_json?: string | Record<string, unknown> | null;
  created_at: string;
}

export interface AuditLookupMaps {
  profilesById: Record<
    string,
    { fullName?: string | null; phone?: string | null; role?: string | null; villageId?: string | null }
  >;
  driversByAnyId: Record<
    string,
    {
      id: string;
      userId: string;
      fullName?: string | null;
      villageName?: string | null;
      vehicleType?: string | null;
      vehiclePlate?: string | null;
    }
  >;
  ridesById: Record<
    string,
    {
      trackingCode?: string | null;
      customerId?: string | null;
      driverId?: string | null;
      villageId?: string | null;
      pickupAddress?: string | null;
      dropoffAddress?: string | null;
      finalPriceEgp?: number | null;
      offeredPriceEgp?: number | null;
      cancelReason?: string | null;
      cancelledByRole?: string | null;
    }
  >;
  villagesById: Record<string, string>;
}

export interface PresentedAuditLog {
  id: string;
  title: string;
  summary: string;
  severity: 'info' | 'success' | 'warning' | 'danger';
  categoryLabel: string;
  villageLabel: string | null;
  actorLabel: string | null;
  chips: Array<{ label: string; value: string }>;
  createdAt: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuidLike(val: unknown): val is string {
  return typeof val === 'string' && UUID_REGEX.test(val.trim());
}

function cleanText(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed || isUuidLike(trimmed)) return null;
  return trimmed;
}

function safeParseMeta(raw: RawAuditLog['metadata_json']): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

function resolveRoleLabel(role: unknown): string {
  const r = String(role ?? '').toLowerCase();
  if (r === 'driver' || r === 'سائق') return 'سائق';
  if (r === 'customer' || r === 'عميل' || r === 'passenger') return 'عميل';
  if (r === 'admin') return 'إدارة';
  return 'حساب';
}

function resolveCustomerName(
  customerId: unknown,
  meta: Record<string, unknown>,
  maps: AuditLookupMaps,
): string | null {
  const direct =
    cleanText(meta.customer_name) ??
    cleanText(meta.full_name) ??
    cleanText(meta.passenger_name);
  if (direct) return direct;

  if (typeof customerId === 'string' && customerId.trim()) {
    const p = maps.profilesById[customerId.trim()];
    const fromProfile = cleanText(p?.fullName);
    if (fromProfile) return fromProfile;
  }
  return null;
}

function resolveDriverInfo(
  driverId: unknown,
  meta: Record<string, unknown>,
  maps: AuditLookupMaps,
): { name: string | null; village: string | null; vehicle: string | null } {
  let name = cleanText(meta.driver_name);
  let village = cleanText(meta.village) ?? cleanText(meta.village_name);
  let vehicle: string | null = null;

  if (typeof driverId === 'string' && driverId.trim()) {
    const idKey = driverId.trim();
    const d = maps.driversByAnyId[idKey];
    if (d) {
      name = name ?? cleanText(d.fullName);
      village = village ?? cleanText(d.villageName);
      const vType = cleanText(d.vehicleType);
      const vPlate = cleanText(d.vehiclePlate);
      if (vType && vPlate) vehicle = `${vType} (${vPlate})`;
      else if (vType) vehicle = vType;
      else if (vPlate) vehicle = vPlate;
    }

    if (!name) {
      const p = maps.profilesById[idKey];
      name = cleanText(p?.fullName);
      if (!village && p?.villageId) {
        village = cleanText(maps.villagesById[p.villageId]);
      }
    }
  }

  return { name, village, vehicle };
}

function resolveVillageName(
  villageId: unknown,
  meta: Record<string, unknown>,
  maps: AuditLookupMaps,
  fallbackDriverVillage?: string | null,
): string | null {
  const fromMeta = cleanText(meta.village) ?? cleanText(meta.village_name);
  if (fromMeta) return fromMeta;

  if (typeof villageId === 'string' && villageId.trim()) {
    const fromMap = cleanText(maps.villagesById[villageId.trim()]);
    if (fromMap) return fromMap;
  }

  return fallbackDriverVillage ?? null;
}

export function presentAuditLog(
  log: RawAuditLog,
  maps: AuditLookupMaps,
): PresentedAuditLog {
  const meta = safeParseMeta(log.metadata_json);
  const action = (log.action_type || '').toUpperCase();
  const targetId = typeof log.target_id === 'string' ? log.target_id.trim() : '';
  const linkedRide =
    log.target_table === 'rides' && targetId ? maps.ridesById[targetId] : undefined;

  const customerId = meta.customer_id ?? linkedRide?.customerId ?? null;
  const driverId =
    meta.driver_id ??
    linkedRide?.driverId ??
    (log.target_table === 'drivers' ? targetId : null);

  const customerName = resolveCustomerName(customerId, meta, maps);
  const driverInfo = resolveDriverInfo(driverId, meta, maps);
  const villageName = resolveVillageName(
    meta.village_id ?? linkedRide?.villageId ?? null,
    meta,
    maps,
    driverInfo.village,
  );

  const actorLabel = cleanText(log.actor_email);

  switch (action) {
    case 'RIDE_COMPLETED': {
      const priceNum =
        typeof linkedRide?.finalPriceEgp === 'number' && linkedRide.finalPriceEgp > 0
          ? linkedRide.finalPriceEgp
          : typeof linkedRide?.offeredPriceEgp === 'number' && linkedRide.offeredPriceEgp > 0
            ? linkedRide.offeredPriceEgp
            : null;

      const routeText =
        cleanText(linkedRide?.pickupAddress) && cleanText(linkedRide?.dropoffAddress)
          ? `${cleanText(linkedRide?.pickupAddress)} ← ${cleanText(linkedRide?.dropoffAddress)}`
          : null;

      const chips: Array<{ label: string; value: string }> = [];
      if (cleanText(linkedRide?.trackingCode)) {
        chips.push({ label: 'كود الرحلة', value: cleanText(linkedRide?.trackingCode)! });
      }
      if (priceNum !== null) {
        chips.push({ label: 'الأجرة', value: `${priceNum} ج.م` });
      }
      if (routeText) {
        chips.push({ label: 'المسار', value: routeText });
      }

      const parts = ['اكتملت رحلة'];
      if (driverInfo.name) parts.push(`مع السائق ${driverInfo.name}`);
      if (customerName) parts.push(`للعميل ${customerName}`);
      if (priceNum !== null) parts.push(`بقيمة ${priceNum} ج.م`);

      return {
        id: log.id,
        title: 'رحلة مكتملة',
        summary: parts.join(' '),
        severity: 'success',
        categoryLabel: 'الرحلات',
        villageLabel: villageName,
        actorLabel,
        chips,
        createdAt: log.created_at,
      };
    }

    case 'CANCEL_STRIKE': {
      const strikesCount =
        typeof meta.strikes_count === 'number' ? meta.strikes_count : null;
      const roleSource = meta.cancelled_by_role ?? linkedRide?.cancelledByRole;
      const roleLabel = resolveRoleLabel(roleSource);
      const personName = roleLabel === 'سائق' ? driverInfo.name : customerName;
      const reasonText =
        cleanText(meta.cancel_reason) ??
        cleanText(meta.reason) ??
        cleanText(linkedRide?.cancelReason);

      const chips: Array<{ label: string; value: string }> = [
        { label: 'الطرف', value: roleLabel },
      ];
      if (personName) {
        chips.push({ label: `اسم ال${roleLabel}`, value: personName });
      }
      if (strikesCount !== null) {
        chips.push({ label: 'إجمالي الإنذارات', value: `${strikesCount}` });
      }
      if (reasonText) {
        chips.push({ label: 'السبب', value: reasonText });
      }

      const summary = [
        `تم تسجيل إنذار إلغاء على ${roleLabel}`,
        personName ? `(${personName})` : '',
        strikesCount !== null ? `— إجمالي الإنذارات: ${strikesCount}` : '',
      ]
        .filter(Boolean)
        .join(' ');

      return {
        id: log.id,
        title:
          strikesCount !== null
            ? `إنذار إلغاء (رقم ${strikesCount})`
            : 'إنذار إلغاء',
        summary,
        severity: 'warning',
        categoryLabel: 'مخالفات الإلغاء',
        villageLabel: villageName,
        actorLabel,
        chips,
        createdAt: log.created_at,
      };
    }

    case 'AUTO_SUSPEND_24H': {
      const strikesCount =
        typeof meta.strikes_count === 'number' ? meta.strikes_count : null;
      const roleSource = meta.cancelled_by_role ?? linkedRide?.cancelledByRole;
      const roleLabel = resolveRoleLabel(roleSource);
      const personName = roleLabel === 'سائق' ? driverInfo.name : customerName;

      const chips: Array<{ label: string; value: string }> = [
        { label: 'المدة', value: '24 ساعة' },
        { label: 'الطرف', value: roleLabel },
      ];
      if (personName) {
        chips.push({ label: `اسم ال${roleLabel}`, value: personName });
      }
      if (strikesCount !== null) {
        chips.push({ label: 'عدد المخالفات', value: `${strikesCount}` });
      }

      const summary = [
        `إيقاف تلقائي لمدة 24 ساعة لحساب ${roleLabel}`,
        personName ? `(${personName})` : '',
        strikesCount !== null ? `بعد الوصول إلى ${strikesCount} مخالفات` : '',
      ]
        .filter(Boolean)
        .join(' ');

      return {
        id: log.id,
        title: 'إيقاف تلقائي 24 ساعة',
        summary,
        severity: 'danger',
        categoryLabel: 'إيقاف تلقائي',
        villageLabel: villageName,
        actorLabel,
        chips,
        createdAt: log.created_at,
      };
    }

    case 'DRIVER_APPROVED': {
      const chips: Array<{ label: string; value: string }> = [];
      if (driverInfo.vehicle) {
        chips.push({ label: 'المركبة', value: driverInfo.vehicle });
      }

      const summary = [
        'تم اعتماد السائق',
        driverInfo.name ? `«${driverInfo.name}»` : '',
        villageName ? `في قرية ${villageName}` : '',
      ]
        .filter(Boolean)
        .join(' ');

      return {
        id: log.id,
        title: 'اعتماد سائق',
        summary,
        severity: 'success',
        categoryLabel: 'السائقون',
        villageLabel: villageName,
        actorLabel,
        chips,
        createdAt: log.created_at,
      };
    }

    case 'DRIVER_REJECTED': {
      const reasonText = cleanText(meta.reason) ?? cleanText(meta.rejection_reason);
      const chips: Array<{ label: string; value: string }> = [];
      if (reasonText) {
        chips.push({ label: 'السبب', value: reasonText });
      }

      const summary = [
        'تم رفض طلب انضمام السائق',
        driverInfo.name ? `«${driverInfo.name}»` : '',
        villageName ? `في قرية ${villageName}` : '',
      ]
        .filter(Boolean)
        .join(' ');

      return {
        id: log.id,
        title: 'رفض طلب سائق',
        summary,
        severity: 'warning',
        categoryLabel: 'السائقون',
        villageLabel: villageName,
        actorLabel,
        chips,
        createdAt: log.created_at,
      };
    }

    case 'DRIVER_SUSPENDED': {
      const reasonText = cleanText(meta.reason) ?? cleanText(meta.suspend_reason);
      const chips: Array<{ label: string; value: string }> = [];
      if (driverInfo.vehicle) {
        chips.push({ label: 'المركبة', value: driverInfo.vehicle });
      }
      if (reasonText) {
        chips.push({ label: 'السبب', value: reasonText });
      }

      const summary = [
        'تم إيقاف حساب السائق',
        driverInfo.name ? `«${driverInfo.name}»` : '',
        villageName ? `في قرية ${villageName}` : '',
      ]
        .filter(Boolean)
        .join(' ');

      return {
        id: log.id,
        title: 'إيقاف سائق',
        summary,
        severity: 'danger',
        categoryLabel: 'السائقون',
        villageLabel: villageName,
        actorLabel,
        chips,
        createdAt: log.created_at,
      };
    }

    case 'RAPID_REPEAT_PAIR_CHECK': {
      const within10m =
        typeof meta.completed_within_10m === 'number'
          ? meta.completed_within_10m
          : null;

      const chips: Array<{ label: string; value: string }> = [];
      if (driverInfo.name) {
        chips.push({ label: 'السائق', value: driverInfo.name });
      }
      if (customerName) {
        chips.push({ label: 'العميل', value: customerName });
      }
      if (within10m !== null) {
        chips.push({ label: 'خلال 10 دقائق', value: `${within10m} رحلات` });
      }

      const summary = [
        'تنبيه تكرار سريع بين نفس الطرفين:',
        driverInfo.name ? `السائق ${driverInfo.name}` : 'سائق',
        customerName ? `والعميل ${customerName}` : 'وعميل',
        within10m !== null
          ? `أتمّا ${within10m} رحلات خلال 10 دقائق`
          : 'أتمّا رحلات متكررة خلال فترة قصيرة',
      ].join(' ');

      return {
        id: log.id,
        title: 'تنبيه تكرار سريع',
        summary,
        severity: 'warning',
        categoryLabel: 'مراقبة النشاط',
        villageLabel: villageName,
        actorLabel,
        chips,
        createdAt: log.created_at,
      };
    }

    case 'REWARD_CANCELLED_FRAUD': {
      const rewardTitle =
        cleanText(meta.title) ?? cleanText(meta.reward_title) ?? 'عرض مكافأة';
      const reasonText = cleanText(meta.reason);

      const chips: Array<{ label: string; value: string }> = [
        { label: 'العرض', value: rewardTitle },
      ];
      if (customerName) {
        chips.push({ label: 'العميل', value: customerName });
      }
      if (reasonText) {
        chips.push({ label: 'السبب', value: reasonText });
      }

      const summary = `تم إلغاء مكافأة «${rewardTitle}» بسبب الاشتباه في تلاعب أو استغلال`;

      return {
        id: log.id,
        title: 'إلغاء مكافأة (اشتباه تلاعب)',
        summary,
        severity: 'danger',
        categoryLabel: 'المكافآت والولاء',
        villageLabel: villageName,
        actorLabel,
        chips,
        createdAt: log.created_at,
      };
    }

    default: {
      const readableEntries: Array<{ label: string; value: string }> = [];
      for (const [k, v] of Object.entries(meta)) {
        if (isUuidLike(v)) continue;
        const cleanVal =
          typeof v === 'boolean'
            ? v
              ? 'نعم'
              : 'لا'
            : typeof v === 'number'
              ? String(v)
              : cleanText(v);
        if (cleanVal) {
          readableEntries.push({
            label: k.replaceAll('_', ' '),
            value: cleanVal,
          });
        }
        if (readableEntries.length >= 4) break;
      }

      const summaryParts = ['حدث نظام'];
      if (driverInfo.name) summaryParts.push(`للسائق ${driverInfo.name}`);
      if (customerName) summaryParts.push(`للعميل ${customerName}`);
      if (villageName) summaryParts.push(`في ${villageName}`);

      return {
        id: log.id,
        title: 'تحديث نظام',
        summary: summaryParts.join(' '),
        severity: 'info',
        categoryLabel: 'النظام',
        villageLabel: villageName,
        actorLabel,
        chips: readableEntries,
        createdAt: log.created_at,
      };
    }
  }
}

export async function buildAuditLookupMaps(
  supabase: {
    from: (table: string) => {
      select: (cols: string) => {
        in: (
          col: string,
          vals: string[],
        ) => Promise<{ data: Array<Record<string, unknown>> | null }>;
      };
    };
  },
  logs: RawAuditLog[],
): Promise<AuditLookupMaps> {
  const profileIds = new Set<string>();
  const driverIds = new Set<string>();
  const rideIds = new Set<string>();
  const villageIds = new Set<string>();

  for (const log of logs) {
    const meta = safeParseMeta(log.metadata_json);
    const targetId = typeof log.target_id === 'string' ? log.target_id.trim() : '';

    if (isUuidLike(meta.customer_id)) profileIds.add(String(meta.customer_id).trim());
    if (isUuidLike(meta.driver_id)) driverIds.add(String(meta.driver_id).trim());
    if (isUuidLike(meta.village_id)) villageIds.add(String(meta.village_id).trim());

    if (log.target_table === 'rides' && isUuidLike(targetId)) {
      rideIds.add(targetId);
    } else if (log.target_table === 'drivers' && isUuidLike(targetId)) {
      driverIds.add(targetId);
    } else if (log.target_table === 'profiles' && isUuidLike(targetId)) {
      profileIds.add(targetId);
    }
  }

  const ridesById: AuditLookupMaps['ridesById'] = {};
  if (rideIds.size > 0) {
    const { data: ridesData } = await supabase
      .from('rides')
      .select(
        'id, tracking_code, customer_id, driver_id, village_id, pickup_address, dropoff_address, final_price_egp, offered_price_egp, cancel_reason, cancelled_by_role',
      )
      .in('id', Array.from(rideIds));

    for (const r of ridesData ?? []) {
      const id = String(r.id ?? '');
      if (!id) continue;
      ridesById[id] = {
        trackingCode: (r.tracking_code as string | null) ?? null,
        customerId: (r.customer_id as string | null) ?? null,
        driverId: (r.driver_id as string | null) ?? null,
        villageId: (r.village_id as string | null) ?? null,
        pickupAddress: (r.pickup_address as string | null) ?? null,
        dropoffAddress: (r.dropoff_address as string | null) ?? null,
        finalPriceEgp: typeof r.final_price_egp === 'number' ? r.final_price_egp : null,
        offeredPriceEgp:
          typeof r.offered_price_egp === 'number' ? r.offered_price_egp : null,
        cancelReason: (r.cancel_reason as string | null) ?? null,
        cancelledByRole: (r.cancelled_by_role as string | null) ?? null,
      };

      if (isUuidLike(r.customer_id)) profileIds.add(String(r.customer_id));
      if (isUuidLike(r.driver_id)) driverIds.add(String(r.driver_id));
      if (isUuidLike(r.village_id)) villageIds.add(String(r.village_id));
    }
  }

  const driversByAnyId: AuditLookupMaps['driversByAnyId'] = {};
  if (driverIds.size > 0) {
    const idsArr = Array.from(driverIds);
    const { data: byDriverId } = await supabase
      .from('drivers')
      .select('id, user_id, village_id, vehicle_type, vehicle_plate')
      .in('id', idsArr);

    const { data: byUserId } = await supabase
      .from('drivers')
      .select('id, user_id, village_id, vehicle_type, vehicle_plate')
      .in('user_id', idsArr);

    const allDrivers = [...(byDriverId ?? []), ...(byUserId ?? [])];
    for (const d of allDrivers) {
      const dId = String(d.id ?? '');
      const uId = String(d.user_id ?? '');
      if (isUuidLike(uId)) profileIds.add(uId);
      if (isUuidLike(d.village_id)) villageIds.add(String(d.village_id));

      const entry = {
        id: dId,
        userId: uId,
        fullName: null as string | null,
        villageName: null as string | null,
        vehicleType: (d.vehicle_type as string | null) ?? null,
        vehiclePlate: (d.vehicle_plate as string | null) ?? null,
      };
      if (dId) driversByAnyId[dId] = { ...entry };
      if (uId) driversByAnyId[uId] = { ...entry };
    }
  }

  const profilesById: AuditLookupMaps['profilesById'] = {};
  if (profileIds.size > 0) {
    const { data: profs } = await supabase
      .from('profiles')
      .select('id, full_name, phone, role, village_id')
      .in('id', Array.from(profileIds));

    for (const p of profs ?? []) {
      const pId = String(p.id ?? '');
      if (!pId) continue;
      profilesById[pId] = {
        fullName: (p.full_name as string | null) ?? null,
        phone: (p.phone as string | null) ?? null,
        role: (p.role as string | null) ?? null,
        villageId: (p.village_id as string | null) ?? null,
      };
      if (isUuidLike(p.village_id)) villageIds.add(String(p.village_id));
    }
  }

  const villagesById: AuditLookupMaps['villagesById'] = {};
  if (villageIds.size > 0) {
    const { data: vils } = await supabase
      .from('villages')
      .select('id, name')
      .in('id', Array.from(villageIds));

    for (const v of vils ?? []) {
      const vId = String(v.id ?? '');
      if (vId && typeof v.name === 'string') {
        villagesById[vId] = v.name;
      }
    }
  }

  for (const key of Object.keys(driversByAnyId)) {
    const entry = driversByAnyId[key];
    const prof = entry.userId ? profilesById[entry.userId] : profilesById[key];
    if (prof?.fullName) entry.fullName = prof.fullName;
    if (prof?.villageId && villagesById[prof.villageId]) {
      entry.villageName = villagesById[prof.villageId];
    }
  }

  return {
    profilesById,
    driversByAnyId,
    ridesById,
    villagesById,
  };
}
