import React from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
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
} from 'lucide-react';
import { createServerSupabase } from '@/lib/supabase/server';
import { SITE_CONFIG } from '../config/site';
import { AdminProfileProvider, AdminProfileInfo } from './AdminProfileContext';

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

export default async function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const email = (user?.email || '').toLowerCase();
  if (!user || email !== SITE_CONFIG.adminEmail.toLowerCase()) {
    redirect('/login?unauthorized=1');
  }

  let profileData: AdminProfileInfo = {
    fullName: 'بشمهندس عبدالرحمن',
    phone: '',
    email: user.email || '',
    role: 'admin',
  };

  try {
    const { data: profileRow } = await supabase
      .from('profiles')
      .select('full_name, phone, role')
      .eq('id', user.id)
      .maybeSingle();

    if (profileRow) {
      profileData = {
        fullName: profileRow.full_name?.trim() || 'بشمهندس عبدالرحمن',
        phone: profileRow.phone?.trim() || '',
        email: user.email || '',
        role: profileRow.role?.trim() || 'admin',
      };
    }
  } catch {
    // الإبقاء على القيم الافتراضية الآمنة في حال تعذر قراءة البروفايل
  }

  return (
    <AdminProfileProvider value={profileData}>
      <div className='space-y-4 sm:space-y-5'>
        <div className='rounded-2xl glass-panel p-2.5 sm:p-3.5 flex flex-col gap-2.5'>
          <div className='flex flex-wrap items-center justify-between gap-2 px-1'>
            <div className='flex items-center gap-2'>
              <span className='px-2.5 py-1 rounded-lg bg-gradient-to-r from-blue-600/25 to-emerald-600/25 border border-blue-400/35 text-blue-200 text-[11px] font-extrabold tracking-wide'>
                ADMIN CONTROL
              </span>
              <span className='text-xs font-bold text-slate-200'>
                {profileData.fullName}
              </span>
              {profileData.phone ? (
                <span
                  dir='ltr'
                  className='text-[11px] text-emerald-300 font-semibold hidden sm:inline'
                >
                  {profileData.phone}
                </span>
              ) : null}
            </div>

            <span
              dir='ltr'
              className='text-[11px] text-slate-400 hidden md:inline'
            >
              {profileData.email}
            </span>
          </div>

          <nav className='flex items-center gap-1.5 overflow-x-auto pb-1'>
            {ADMIN_TABS.map((tab) => {
              const Icon = tab.icon;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className='px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-xs font-bold text-slate-300 hover:text-white hover:bg-blue-600/20 border border-transparent hover:border-blue-400/30 transition-colors flex items-center gap-1.5 shrink-0'
                >
                  <Icon className='w-3.5 h-3.5 text-emerald-400 shrink-0' />
                  <span>{tab.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div>{children}</div>
      </div>
    </AdminProfileProvider>
  );
}
