import { redirect } from 'next/navigation';
import Link from 'next/link';
import {
  LayoutDashboard,
  MapPin,
  Truck,
  Ticket,
  Megaphone,
  ShieldAlert,
} from 'lucide-react';
import { createServerSupabase } from '@/lib/supabase/server';
import { SITE_CONFIG } from '../config/site';

const ADMIN_TABS = [
  { href: '/admin', label: 'Overview', icon: LayoutDashboard },
  { href: '/admin/villages', label: 'Villages', icon: MapPin },
  { href: '/admin/drivers', label: 'Drivers', icon: Truck },
  { href: '/admin/rewards', label: 'Vouchers', icon: Ticket },
  { href: '/admin/ads', label: 'Ads', icon: Megaphone },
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

  return (
    <div className='space-y-6'>
      <div className='rounded-2xl glass-panel p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3'>
        <div className='flex items-center gap-2'>
          <span className='px-2.5 py-1 rounded-lg bg-purple-600/25 border border-purple-400/35 text-purple-200 text-xs font-extrabold'>
            ADMIN CONTROL
          </span>
          <span dir='ltr' className='text-xs text-slate-300 hidden sm:inline'>
            {email}
          </span>
        </div>

        <nav className='flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0'>
          {ADMIN_TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className='px-3 py-2 rounded-xl text-xs sm:text-sm font-bold text-slate-200 hover:text-white hover:bg-white/10 border border-transparent hover:border-white/15 transition-colors flex items-center gap-1.5 shrink-0'
              >
                <Icon className='w-4 h-4 text-purple-300' />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div>{children}</div>
    </div>
  );
}
