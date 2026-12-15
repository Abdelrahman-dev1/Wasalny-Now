import React from 'react';
import { redirect } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import { SITE_CONFIG } from '../config/site';
import { AdminProfileProvider, AdminProfileInfo } from './AdminProfileContext';
import AdminNavBar from './AdminNavBar';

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
  const expectedAdminEmail = SITE_CONFIG.adminEmail.toLowerCase();

  if (!user || email !== expectedAdminEmail) {
    redirect('/login?unauthorized=1');
  }

  let profileData: AdminProfileInfo = {
    fullName: 'بشمهندس عبدالرحمن',
    phone: '',
    email: user.email || '',
    role: 'admin',
  };

  try {
    const { data: profileRow, error } = await supabase
      .from('profiles')
      .select('full_name, phone, role, is_banned')
      .eq('id', user.id)
      .maybeSingle();

    if (error || !profileRow) {
      redirect('/login?unauthorized=1');
    }

    if (
      Boolean(profileRow.is_banned) ||
      (profileRow.role && profileRow.role !== 'admin')
    ) {
      redirect('/login?unauthorized=1');
    }

    profileData = {
      fullName: profileRow.full_name?.trim() || 'بشمهندس عبدالرحمن',
      phone: profileRow.phone?.trim() || '',
      email: user.email || '',
      role: 'admin',
    };
  } catch {
    redirect('/login?unauthorized=1');
  }

  return (
    <AdminProfileProvider value={profileData}>
      <div className='space-y-4 sm:space-y-5'>
        <AdminNavBar profile={profileData} />
        <div>{children}</div>
      </div>
    </AdminProfileProvider>
  );
}
