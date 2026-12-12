'use client';

import React, { createContext, useContext } from 'react';

export interface AdminProfileInfo {
  fullName: string;
  phone: string;
  email: string;
  role: string;
}

const DefaultAdminContext: AdminProfileInfo = {
  fullName: 'بشمهندس عبدالرحمن',
  phone: '',
  email: '',
  role: 'admin',
};

const AdminProfileContext =
  createContext<AdminProfileInfo>(DefaultAdminContext);

export function AdminProfileProvider({
  value,
  children,
}: {
  value: AdminProfileInfo;
  children: React.ReactNode;
}) {
  return (
    <AdminProfileContext.Provider value={value}>
      {children}
    </AdminProfileContext.Provider>
  );
}

export function useAdminProfile(): AdminProfileInfo {
  return useContext(AdminProfileContext);
}
