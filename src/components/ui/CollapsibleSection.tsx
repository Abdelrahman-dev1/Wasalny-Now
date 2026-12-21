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

interface AccentTheme {
  panel: string;
  headerHover: string;
  title: string;
  subtitle: string;
  badge: string;
  chevronWrap: string;
  chevron: string;
  divider: string;
  content: string;
}

const ACCENT_MAP: Record<
  NonNullable<CollapsibleSectionProps['accentColor']>,
  AccentTheme
> = {
  purple: {
    panel: 'border-purple-400/25 hover:border-purple-400/45',
    headerHover: 'hover:bg-purple-500/[0.06]',
    title: 'text-purple-200',
    subtitle: 'text-violet-200/70',
    badge: 'bg-purple-500/15 text-purple-200 border-purple-400/30',
    chevronWrap: 'bg-purple-500/15 border-purple-400/30',
    chevron: 'text-purple-200',
    divider: 'border-purple-400/15',
    content:
      'text-slate-200 [&_strong]:text-purple-200 [&_li::marker]:text-purple-300',
  },
  blue: {
    panel: 'border-sky-400/25 hover:border-sky-400/45',
    headerHover: 'hover:bg-sky-500/[0.06]',
    title: 'text-sky-200',
    subtitle: 'text-cyan-100/70',
    badge: 'bg-sky-500/15 text-sky-200 border-sky-400/30',
    chevronWrap: 'bg-sky-500/15 border-sky-400/30',
    chevron: 'text-sky-200',
    divider: 'border-sky-400/15',
    content:
      'text-slate-200 [&_strong]:text-sky-200 [&_li::marker]:text-sky-300',
  },
  emerald: {
    panel: 'border-emerald-400/25 hover:border-emerald-400/45',
    headerHover: 'hover:bg-emerald-500/[0.06]',
    title: 'text-emerald-200',
    subtitle: 'text-teal-100/70',
    badge: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/30',
    chevronWrap: 'bg-emerald-500/15 border-emerald-400/30',
    chevron: 'text-emerald-200',
    divider: 'border-emerald-400/15',
    content:
      'text-slate-200 [&_strong]:text-emerald-200 [&_li::marker]:text-emerald-300',
  },
  red: {
    panel: 'border-rose-400/25 hover:border-rose-400/45',
    headerHover: 'hover:bg-rose-500/[0.06]',
    title: 'text-rose-200',
    subtitle: 'text-amber-100/70',
    badge: 'bg-rose-500/15 text-rose-200 border-rose-400/30',
    chevronWrap: 'bg-rose-500/15 border-rose-400/30',
    chevron: 'text-rose-200',
    divider: 'border-rose-400/15',
    content:
      'text-slate-200 [&_strong]:text-rose-200 [&_li::marker]:text-rose-300',
  },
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
  const theme = ACCENT_MAP[accentColor];

  return (
    <div
      className={`group rounded-2xl glass-panel border overflow-hidden transition-colors duration-200 ${theme.panel}`}
    >
      <button
        type='button'
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className={`w-full px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-3 sm:gap-4 text-right cursor-pointer transition-colors ${theme.headerHover}`}
      >
        <div className='space-y-1 min-w-0'>
          <div className='flex items-center gap-2 flex-wrap'>
            <span
              className={`text-sm sm:text-base font-extrabold tracking-tight ${theme.title}`}
            >
              {title}
            </span>
            {badgeText ? (
              <span
                className={`px-2 py-0.5 text-[10px] sm:text-[11px] font-bold rounded-full border ${theme.badge}`}
              >
                {badgeText}
              </span>
            ) : null}
          </div>
          {subtitle ? (
            <p
              className={`text-[11px] sm:text-xs leading-relaxed ${theme.subtitle}`}
            >
              {subtitle}
            </p>
          ) : null}
        </div>

        <span
          className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 transition-transform duration-300 ${theme.chevronWrap} ${
            isOpen ? 'rotate-180' : ''
          }`}
        >
          <ChevronDown
            className={`w-4 h-4 ${theme.chevron} ${
              !isOpen
                ? 'animate-bounce group-hover:animate-none [animation-duration:1.8s]'
                : ''
            }`}
          />
        </span>
      </button>

      <div
        className={`grid transition-[grid-template-rows] duration-300 ease-out ${
          isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        }`}
      >
        <div className='overflow-hidden'>
          <div
            className={`px-4 sm:px-5 pb-4 sm:pb-5 pt-3 border-t text-xs sm:text-sm leading-relaxed ${theme.divider} ${theme.content}`}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
