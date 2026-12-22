'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  MapPin,
  Truck,
  Users,
  Ticket,
  Megaphone,
  ShieldAlert,
  Star,
  SlidersHorizontal,
  Route,
  Mail,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import type { AdminProfileInfo } from './AdminProfileContext';

const ADMIN_TABS = [
  { href: '/admin', label: 'Overview', icon: LayoutDashboard },
  { href: '/admin/rides', label: 'Rides Log', icon: Route },
  { href: '/admin/villages', label: 'Villages', icon: MapPin },
  { href: '/admin/drivers', label: 'Drivers', icon: Truck },
  { href: '/admin/customers', label: 'Customers', icon: Users },
  { href: '/admin/rewards', label: 'Vouchers', icon: Ticket },
  { href: '/admin/ads', label: 'Ads', icon: Megaphone },
  { href: '/admin/ratings', label: 'Ratings', icon: Star },
  { href: '/admin/controls', label: 'Controls', icon: SlidersHorizontal },
  { href: '/admin/audit', label: 'Audit & SOS', icon: ShieldAlert },
];

interface AdminNavBarProps {
  profile: AdminProfileInfo;
}

export default function AdminNavBar({ profile }: AdminNavBarProps) {
  const pathname = usePathname();

  return (
    <div className='rounded-2xl glass-panel border border-white/10 p-3 sm:p-4 flex flex-col gap-3 shadow-lg'>
      {/* ============= */}
      {/* ============= */}
      {/* ============= */}
      {/* ============= */}
      {/* ============= */}
      {/* شريط بيانات الأدمن: الشارة + الاسم + الهاتف + الجيميل بتنسيق مرتب */}
      <div className='flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-1 sm:gap-2 pb-1.5 sm:pb-2 border-b border-white/10'>
        <div className='flex items-center gap-1.5 min-w-0'>
          <span className='px-1.5 py-0.5 sm:px-2 rounded-md bg-gradient-to-r from-emerald-500/20 via-teal-500/20 to-sky-500/20 border border-emerald-400/35 text-emerald-200 text-[8px] sm:text-[10px] font-extrabold tracking-wide inline-flex items-center gap-1 shrink-0'>
            <ShieldCheck className='w-2.5 h-2.5 sm:w-3 sm:h-3 text-emerald-300 shrink-0' />
            <span>ADMIN</span>
          </span>

          <span className='text-[9px] sm:text-xs font-extrabold text-white truncate'>
            {profile.fullName}
          </span>
        </div>

        <div className='flex items-center gap-1 sm:gap-1.5 min-w-0 flex-wrap'>
          {profile.phone ? (
            <span
              dir='ltr'
              className='px-1.5 py-0.5 rounded-md bg-slate-900/80 border border-white/10 text-[8px] sm:text-[10px] font-semibold text-emerald-300 inline-flex items-center gap-0.5 shrink-0'
            >
              <Phone className='w-2.5 h-2.5 text-emerald-400 shrink-0' />
              <span>{profile.phone}</span>
            </span>
          ) : null}

          {profile.email ? (
            <div
              dir='ltr'
              className='px-1.5 py-0.5 rounded-md bg-slate-950/75 border border-white/10 text-[8px] sm:text-[10px] font-medium text-sky-200 inline-flex items-center gap-1 min-w-0 max-w-[180px] sm:max-w-xs truncate'
              title={profile.email}
            >
              <Mail className='w-2.5 h-2.5 text-sky-400 shrink-0' />
              <span className='truncate'>{profile.email}</span>
            </div>
          ) : null}
        </div>
      </div>

      {/* ============= */}
      {/* ============= */}
      {/* ============= */}
      {/* ============= */}
      {/* ============= */}
      {/* ============= */}
      {/* ============= */}
      {/* ============= */}
      {/* التابات مع تمييز واضح للتاب النشطة */}
      <nav
        aria-label='أقسام لوحة التحكم'
        className='flex items-center gap-1.5 overflow-x-auto pb-1'
      >
        {ADMIN_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive =
            tab.href === '/admin'
              ? pathname === '/admin'
              : pathname === tab.href || pathname?.startsWith(`${tab.href}/`);

          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={isActive ? 'page' : undefined}
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 shrink-0 ${
                isActive
                  ? 'text-white bg-gradient-to-r from-emerald-600/45 via-teal-600/35 to-sky-600/40 border-emerald-300/70 shadow-md shadow-emerald-950/50 ring-1 ring-emerald-400/40'
                  : 'text-slate-300 bg-slate-900/45 hover:text-white hover:bg-blue-600/20 border-white/[0.06] hover:border-blue-400/30'
              }`}
            >
              <Icon
                className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                  isActive
                    ? 'text-emerald-200 scale-110'
                    : 'text-emerald-400/80'
                }`}
              />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
