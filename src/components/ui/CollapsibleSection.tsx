'use client';

import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

interface CollapsibleSectionProps {
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  badgeText?: string;
  accentColor?: 'purple' | 'blue' | 'emerald' | 'red';
  children: ReactNode;
}

const ACCENT_MAP: Record<
  NonNullable<CollapsibleSectionProps['accentColor']>,
  string
> = {
  purple: 'border-purple-400/25 hover:border-purple-400/45',
  blue: 'border-blue-400/25 hover:border-blue-400/45',
  emerald: 'border-emerald-400/25 hover:border-emerald-400/45',
  red: 'border-rose-400/25 hover:border-rose-400/45',
};

export default function CollapsibleSection({
  title,
  subtitle,
  defaultOpen = false,
  badgeText,
  accentColor = 'blue',
  children,
}: CollapsibleSectionProps) {
  const [isOpen, setIsOpen] = useState<boolean>(defaultOpen);

  return (
    <div
      className={`rounded-2xl glass-panel border transition-colors ${ACCENT_MAP[accentColor]}`}
    >
      <button
        type='button'
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className='w-full px-5 py-4 flex items-center justify-between gap-4 text-right cursor-pointer'
      >
        <div className='space-y-1'>
          <div className='flex items-center gap-2.5 flex-wrap'>
            <span className='text-base sm:text-lg font-bold text-white'>
              {title}
            </span>
            {badgeText ? (
              <span className='px-2.5 py-0.5 text-xs font-semibold rounded-full bg-white/10 text-slate-100'>
                {badgeText}
              </span>
            ) : null}
          </div>
          {subtitle ? (
            <p className='text-xs sm:text-sm text-slate-300'>{subtitle}</p>
          ) : null}
        </div>

        <ChevronDown
          className={`w-5 h-5 text-slate-200 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen ? (
        <div className='px-5 pb-5 pt-2 border-t border-slate-400/15'>
          {children}
        </div>
      ) : null}
    </div>
  );
}
