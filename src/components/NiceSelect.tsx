'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface NiceSelectOption<T extends string | number = string | number> {
  value: T;
  label: string;
  hint?: string;
  disabled?: boolean;
}

interface NiceSelectProps<T extends string | number = string | number> {
  value: T;
  onChange: (value: T) => void;
  options: NiceSelectOption<T>[];
  title?: string;
  prefixLabel?: string;
  placeholder?: string;
  className?: string;
  buttonClassName?: string;
  align?: 'left' | 'right';
  searchable?: boolean;
  searchPlaceholder?: string;
  disabled?: boolean;
}

export function NiceSelect<T extends string | number = string | number>({
  value,
  onChange,
  options,
  title = 'اختر من القائمة',
  prefixLabel,
  placeholder = 'اختر...',
  className = '',
  buttonClassName = '',
  align = 'right',
  searchable = false,
  searchPlaceholder = 'ابحث...',
  disabled = false,
}: NiceSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState('');
  const [desktopPos, setDesktopPos] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);

  const buttonRef = useRef<HTMLButtonElement>(null);
  const desktopMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const selected = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value],
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.hint && opt.hint.toLowerCase().includes(q)),
    );
  }, [options, query]);

  const updateDesktopPosition = () => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuWidth = Math.max(rect.width, 220);
    const viewportW = window.innerWidth;

    let left = align === 'left' ? rect.left : rect.right - menuWidth;
    left = Math.max(12, Math.min(left, viewportW - menuWidth - 12));

    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 260 && rect.top > 260;
    const top = openUp ? rect.top - 8 : rect.bottom + 8;

    setDesktopPos({
      top: openUp ? -top : top, // سنستخدم transform لو احتجنا أو نحسب مباشرة
      left,
      width: menuWidth,
    });
  };

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }

    const isDesktop = window.innerWidth >= 640;
    if (isDesktop) {
      updateDesktopPosition();
    }

    const handleResizeOrScroll = () => {
      if (window.innerWidth >= 640) updateDesktopPosition();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (buttonRef.current?.contains(target)) return;
      if (desktopMenuRef.current?.contains(target)) return;
      // في الموبايل الـ backdrop هو اللي بيقفل
      if (window.innerWidth >= 640) {
        setOpen(false);
      }
    };

    const prevOverflow = document.body.style.overflow;
    if (!isDesktop) {
      document.body.style.overflow = 'hidden';
    }

    window.addEventListener('resize', handleResizeOrScroll);
    window.addEventListener('scroll', handleResizeOrScroll, true);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('resize', handleResizeOrScroll);
      window.removeEventListener('scroll', handleResizeOrScroll, true);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [open, align]);

  const handleSelect = (opt: NiceSelectOption<T>) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
  };
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  const renderOptionsList = (mobile: boolean) => (
    <div
      role='listbox'
      className={`overflow-y-auto [scrollbar-width:thin] [scrollbar-color:#22d3ee_#0f172a] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-slate-950/60 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-cyan-400/70 ${
        mobile
          ? 'max-h-[224px] px-3 py-2 space-y-1.5'
          : 'max-h-[204px] p-1.5 space-y-1'
      }`}
    >
      {filteredOptions.length === 0 ? (
        <div className='py-6 text-center text-xs text-slate-400'>
          لا توجد نتائج مطابقة
        </div>
      ) : (
        filteredOptions.map((opt) => {
          const isSelected = opt.value === value;
          return (
            <button
              key={String(opt.value)}
              type='button'
              role='option'
              aria-selected={isSelected}
              disabled={opt.disabled}
              onClick={() => handleSelect(opt)}
              className={`w-full flex items-center justify-between gap-3 rounded-xl text-right transition ${
                mobile ? 'px-3.5 py-2.5' : 'px-3 py-2'
              } ${
                opt.disabled
                  ? 'opacity-40 cursor-not-allowed'
                  : 'cursor-pointer'
              } ${
                isSelected
                  ? 'bg-gradient-to-r from-emerald-500/20 via-cyan-500/20 to-fuchsia-500/15 border border-cyan-400/40 text-white'
                  : 'bg-slate-800/50 hover:bg-slate-800 border border-transparent text-slate-200'
              }`}
            >
              <span className='flex flex-col min-w-0'>
                <span className='text-xs sm:text-[13px] font-bold truncate tabular-nums'>
                  {opt.label}
                </span>
                {opt.hint ? (
                  <span className='text-[10px] sm:text-[11px] text-slate-400 truncate'>
                    {opt.hint}
                  </span>
                ) : null}
              </span>
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                  isSelected
                    ? 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/40'
                    : 'bg-slate-900/70 border border-slate-700/80'
                }`}
              >
                {isSelected ? <Check className='w-3 h-3' /> : null}
              </span>
            </button>
          );
        })
      )}
    </div>
  );
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========

  const portalContent =
    open && mounted
      ? createPortal(
          <>
            {/* ديسكتوب: Popover عائم في Portal */}
            {desktopPos ? (
              <div
                ref={desktopMenuRef}
                style={{
                  position: 'fixed',
                  top:
                    desktopPos.top < 0
                      ? Math.abs(desktopPos.top)
                      : desktopPos.top,
                  left: desktopPos.left,
                  width: desktopPos.width,
                  transform:
                    desktopPos.top < 0 ? 'translateY(-100%)' : undefined,
                  zIndex: 9999,
                }}
                className='hidden sm:block rounded-2xl bg-slate-900/98 backdrop-blur-xl border border-slate-700/90 shadow-2xl shadow-black/70 overflow-hidden'
              >
                {searchable ? (
                  <div className='p-2 border-b border-slate-800 relative'>
                    <Search className='w-3.5 h-3.5 text-slate-400 absolute right-4.5 top-1/2 -translate-y-1/2 pointer-events-none' />
                    <input
                      type='text'
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={searchPlaceholder}
                      autoFocus
                      className='w-full pr-8 pl-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-slate-700/80 text-xs text-white placeholder:text-slate-500 outline-none focus:border-cyan-400'
                    />
                  </div>
                ) : null}
                {renderOptionsList(false)}
              </div>
            ) : null}

            {/* موبايل: موديل في نص الشاشة (مش تحت) */}
            <div
              className='sm:hidden fixed inset-0 flex items-center justify-center p-4'
              style={{ zIndex: 9999 }}
            >
              <div
                onClick={() => setOpen(false)}
                className='fixed inset-0 bg-slate-950/75 backdrop-blur-sm'
              />

              <div
                role='dialog'
                aria-modal='true'
                aria-label={title}
                className='relative w-full max-w-sm rounded-3xl bg-slate-900 border border-slate-700/90 shadow-2xl shadow-black/80 overflow-hidden'
              >
                <div className='flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-900/95'>
                  <h3 className='text-sm font-extrabold text-white'>{title}</h3>
                  <button
                    type='button'
                    onClick={() => setOpen(false)}
                    aria-label='إغلاق'
                    className='p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer'
                  >
                    <X className='w-4 h-4' />
                  </button>
                </div>

                {searchable ? (
                  <div className='px-3 pt-2.5 pb-1 relative'>
                    <Search className='w-3.5 h-3.5 text-slate-400 absolute right-5.5 top-1/2 -translate-y-1/2 pointer-events-none' />
                    <input
                      type='text'
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={searchPlaceholder}
                      className='w-full pr-8 pl-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700/80 text-xs text-white placeholder:text-slate-500 outline-none focus:border-cyan-400'
                    />
                  </div>
                ) : null}

                {renderOptionsList(true)}
              </div>
            </div>
          </>,
          document.body,
        )
      : null;

  return (
    <div className={`relative inline-flex min-w-0 ${className}`}>
      <button
        ref={buttonRef}
        type='button'
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup='listbox'
        aria-expanded={open}
        className={`inline-flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-900/95 hover:bg-slate-800 border transition text-[11px] font-bold text-slate-100 ${
          disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
        } ${
          open
            ? 'border-cyan-400/70 ring-2 ring-cyan-400/20'
            : 'border-slate-700/90 hover:border-slate-600'
        } ${buttonClassName}`}
      >
        <span className='flex items-center gap-1.5 min-w-0'>
          {prefixLabel ? (
            <span className='text-slate-400 font-semibold shrink-0'>
              {prefixLabel}
            </span>
          ) : null}
          <span className='text-cyan-200 truncate tabular-nums'>
            {selected ? selected.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-3 h-3 text-slate-400 shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180 text-cyan-300' : ''
          }`}
        />
      </button>
      {portalContent}
    </div>
  );
}
