'use client';

import React from 'react';
import Image from 'next/image';
import {
  ChevronRight,
  ChevronLeft,
  Heart,
  Bookmark,
  Sparkles,
  FileText,
  Eye,
  MessageCircle,
  Phone,
} from 'lucide-react';

export type CompareAdItem = {
  id: string;
  storeName: string;
  locationText?: string | null;
  title: string;
  description?: string | null;
  images?: (string | null | undefined)[] | null;
  likesCount?: number | null;
  commentsCount?: number | null;
  phone?: string | null;
};

export type CompareAdCardProps = {
  cAd: CompareAdItem;
  cardIndex: number;
  isTopEngagement: boolean;
  isTopLikes: boolean;
  isTopComments: boolean;
  isFavorite: boolean;
  onLike: () => void;
  onToggleFavorite: () => void;
  onRemove: () => void;
  onRecordClick: (adId: string) => void;

  whatsappHref: string | null;
};

export function CompareAdCard({
  cAd,
  cardIndex,
  isTopEngagement,
  isTopLikes,
  isTopComments,
  isFavorite,
  onLike,
  onToggleFavorite,
  onRemove,
  onRecordClick,
  whatsappHref,
}: CompareAdCardProps) {
  const images = Array.isArray(cAd.images)
    ? cAd.images.filter((img): img is string => Boolean(img))
    : [];

  const [activeImgIdx, setActiveImgIdx] = React.useState(0);
  const [isPaused, setIsPaused] = React.useState(false);
  const [showTitle, setShowTitle] = React.useState(false);
  const [showDesc, setShowDesc] = React.useState(false);
  const touchStartX = React.useRef<number | null>(null);
  const resumeTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {



    setActiveImgIdx(0);




  }, [cAd.id, images.length]);

  React.useEffect(() => {
    if (images.length <= 1 || isPaused) return;
    const delay = 3400 + cardIndex * 450;
    const timer = window.setInterval(() => {
      setActiveImgIdx((prev) => (prev + 1) % images.length);
    }, delay);
    return () => window.clearInterval(timer);
  }, [images.length, isPaused, cardIndex]);

  React.useEffect(() => {
    return () => {
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
      }
    };
  }, []);

  const goPrevImg = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (images.length <= 1) return;
    setActiveImgIdx((prev) => (prev - 1 + images.length) % images.length);
  };

  const goNextImg = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (images.length <= 1) return;
    setActiveImgIdx((prev) => (prev + 1) % images.length);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    setIsPaused(true);
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current !== null) {
      const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
      const diff = endX - touchStartX.current;
      if (Math.abs(diff) > 32 && images.length > 1) {
        if (diff > 0) {
          goPrevImg();
        } else {
          goNextImg();
        }
      }
    }
    touchStartX.current = null;
    resumeTimerRef.current = window.setTimeout(() => {
      setIsPaused(false);
    }, 1800);
  };

  const currentImage = images[activeImgIdx] ?? images[0] ?? null;

  return (
    <div
      className={`rounded-xl bg-slate-950/90 border p-2 flex flex-col justify-between gap-1.5 transition ${
        isTopEngagement
          ? 'border-sky-400/45 shadow-md shadow-sky-950/40'
          : 'border-white/10'
      }`}
    >
      <div className='space-y-1.5 min-w-0'>
        {/* شارة الأعلى تفاعلًا + المتجر والمكان */}
        <div className='flex items-center justify-between gap-1 min-w-0'>
          <div className='min-w-0'>
            <div className='text-[10px] font-extrabold text-emerald-300 truncate leading-tight'>
              {cAd.storeName}
            </div>
            {cAd.locationText ? (
              <div className='text-[9.5px] text-slate-400 truncate leading-tight'>
                {cAd.locationText}
              </div>
            ) : null}
          </div>

          {isTopEngagement ? (
            <span className='px-1.5 py-0.5 rounded-md bg-amber-400/15 border border-amber-300/30 text-amber-200 text-[9px] font-black inline-flex items-center gap-0.5 shrink-0'>
              <Sparkles className='w-2.5 h-2.5 text-amber-300' />
              <span>الأعلى تفاعلًا</span>
            </span>
          ) : null}
        </div>

        {/* منطقة الصورة البارزة بتقليب تلقائي + تاتش + أزرار */}
        <div
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className='relative h-32 sm:h-36 rounded-xl bg-slate-900 border border-white/10 overflow-hidden flex items-center justify-center select-none'
        >
          {currentImage ? (
            <Image
              src={currentImage}
              alt={`${cAd.title} - ${activeImgIdx + 1}`}
              width={600}
              height={400}
              sizes='(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 280px'
              loading='eager'
              decoding='async'
              draggable={false}
              className='w-full h-full object-contain p-1 transition-opacity duration-300'
            />
          ) : (
            <span className='text-[10px] text-slate-500'>بدون صورة</span>
          )}

          {images.length > 1 ? (
            <>
              <button
                type='button'
                onClick={goPrevImg}
                aria-label='الصورة السابقة'
                className='absolute right-1 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer transition'
              >
                <ChevronRight className='w-3 h-3' />
              </button>
              <button
                type='button'
                onClick={goNextImg}
                aria-label='الصورة التالية'
                className='absolute left-1 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer transition'
              >
                <ChevronLeft className='w-3 h-3' />
              </button>

              {/* عداد ونقاط التنقل */}
              <div className='absolute bottom-1 inset-x-1.5 flex items-center justify-between gap-1 pointer-events-none'>
                <span className='px-1.5 py-0.5 rounded bg-black/65 text-[9px] font-bold text-slate-200 leading-none'>
                  {activeImgIdx + 1}/{images.length}
                </span>
                <div className='flex items-center gap-1 pointer-events-auto'>
                  {images.map((_, dotIdx) => (
                    <button
                      key={`${cAd.id}-dot-${dotIdx}`}
                      type='button'
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveImgIdx(dotIdx);
                      }}
                      aria-label={`صورة ${dotIdx + 1}`}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        dotIdx === activeImgIdx
                          ? 'w-3 bg-sky-400'
                          : 'w-1.5 bg-white/40 hover:bg-white/70'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </>
          ) : null}
        </div>

        {/* أزرار إظهار العنوان والوصف عند الحاجة لتوفير المساحة */}
        <div className='flex items-center justify-between gap-1 bg-white/[0.03] border border-white/10 rounded-lg px-2 py-1'>
          <span className='text-[10px] font-bold text-slate-300 truncate'>
            {showTitle ? cAd.title : 'العنوان والتفاصيل'}
          </span>

          <div className='flex items-center gap-1 shrink-0'>
            <button
              type='button'
              onClick={() => setShowTitle((prev) => !prev)}
              title='عرض / إخفاء العنوان'
              aria-label='عرض أو إخفاء العنوان'
              className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold inline-flex items-center gap-0.5 cursor-pointer transition ${
                showTitle
                  ? 'bg-sky-500/25 text-sky-200 border border-sky-400/35'
                  : 'bg-white/5 hover:bg-white/10 text-slate-300'
              }`}
            >
              <Eye className='w-2.5 h-2.5' />
              <span>العنوان</span>
            </button>

            {cAd.description ? (
              <button
                type='button'
                onClick={() => setShowDesc((prev) => !prev)}
                title='عرض / إخفاء الوصف'
                aria-label='عرض أو إخفاء الوصف'
                className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold inline-flex items-center gap-0.5 cursor-pointer transition ${
                  showDesc
                    ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/35'
                    : 'bg-white/5 hover:bg-white/10 text-slate-300'
                }`}
              >
                <FileText className='w-2.5 h-2.5' />
                <span>الوصف</span>
              </button>
            ) : null}
          </div>
        </div>

        {showTitle ? (
          <h4 className='text-[11px] font-black text-white bg-slate-900/90 border border-white/10 rounded-lg p-1.5 leading-snug break-words'>
            {cAd.title}
          </h4>
        ) : null}

        {showDesc && cAd.description ? (
          <p className='text-[10.5px] text-slate-200 bg-slate-900/90 border border-white/10 rounded-lg p-1.5 leading-relaxed break-words'>
            {cAd.description}
          </p>
        ) : null}

        {/* شريط مقارنة مضغوط للأرقام والمزايا */}
        <div className='grid grid-cols-3 gap-1 text-center pt-0.5'>
          <div
            className={`rounded-md py-0.5 px-1 border text-[9.5px] font-bold ${
              isTopLikes
                ? 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                : 'bg-white/[0.03] border-white/10 text-slate-300'
            }`}
          >
            إعجاب: {cAd.likesCount ?? 0}
          </div>
          <div
            className={`rounded-md py-0.5 px-1 border text-[9.5px] font-bold ${
              isTopComments
                ? 'bg-sky-500/15 border-sky-400/35 text-sky-200'
                : 'bg-white/[0.03] border-white/10 text-slate-300'
            }`}
          >
            تعليق: {cAd.commentsCount ?? 0}
          </div>
          <div className='rounded-md py-0.5 px-1 border bg-white/[0.03] border-white/10 text-slate-300 text-[9.5px] font-bold'>
            صور: {images.length}
          </div>
        </div>

        {/* شارات المزايا والتواصل المتاحة */}
        {/* <div className='flex flex-wrap items-center gap-1'>
          <span className='px-1.5 py-0.5 rounded bg-white/[0.04] text-[9px] text-slate-300'>
            {whatsappHref ? 'واتساب متاح' : 'بدون واتساب'}
          </span>
          <span className='px-1.5 py-0.5 rounded bg-white/[0.04] text-[9px] text-slate-300'>
            {cAd.phone ? 'اتصال متاح' : 'بدون هاتف'}
          </span>
        </div> */}
      </div>

      {/* إجراءات سريعة وتواصل */}
      <div className='space-y-1 pt-1.5 border-t border-white/10'>
        <div className='grid grid-cols-2 gap-1'>
          <button
            type='button'
            onClick={onLike}
            className='py-1 px-1.5 rounded-lg text-[10px] font-bold bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-200 inline-flex items-center justify-center gap-1 cursor-pointer transition'
          >
            <Heart className='w-2.5 h-2.5' />
            <span>إعجاب</span>
          </button>

          <button
            type='button'
            onClick={onToggleFavorite}
            className={`py-1 px-1.5 rounded-lg text-[10px] font-bold border inline-flex items-center justify-center gap-1 cursor-pointer transition ${
              isFavorite
                ? 'bg-amber-500/25 border-amber-400/40 text-amber-200'
                : 'bg-amber-500/10 hover:bg-amber-500/20 border-amber-400/25 text-amber-200/90'
            }`}
          >
            <Bookmark className='w-2.5 h-2.5' />
            <span>{isFavorite ? 'بالمفضلة' : 'مفضلة'}</span>
          </button>
        </div>

        <div className='flex items-center gap-1'>
          {whatsappHref ? (
            <a
              href={whatsappHref}
              target='_blank'
              rel='noopener noreferrer'
              onClick={() => onRecordClick(cAd.id)}
              className='flex-1 py-1 px-1.5 rounded-lg text-center text-[10px] font-extrabold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center justify-center gap-1 transition'
            >
              <MessageCircle className='w-3 h-3' />
              <span>واتساب</span>
            </a>
          ) : null}

          {cAd.phone ? (
            <a
              href={`tel:${cAd.phone}`}
              onClick={() => onRecordClick(cAd.id)}
              className='py-1 px-2 rounded-lg text-[10px] font-extrabold bg-white/10 hover:bg-white/15 text-white inline-flex items-center justify-center gap-1 transition'
            >
              <Phone className='w-3 h-3 text-emerald-300' />
              <span>اتصال</span>
            </a>
          ) : null}

          <button
            type='button'
            onClick={onRemove}
            className='py-1 px-2 rounded-lg text-[10px] font-bold bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-200 cursor-pointer transition'
          >
            إزالة
          </button>
        </div>
      </div>
    </div>
  );
}
