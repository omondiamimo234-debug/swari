import React, { useEffect, useRef } from 'react';

const ADSENSE_CLIENT_ID = 'ca-pub-7581108995297209';

interface AdSenseSlotProps {
  slotId?: string;
  format?: 'auto' | 'fluid' | 'rectangle' | 'horizontal';
  className?: string;
}

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

const AdSenseUnit: React.FC<AdSenseSlotProps> = ({
  slotId,
  format = 'auto',
  className = '',
}) => {
  const pushedRef = useRef(false);
  const insRef = useRef<HTMLModElement | null>(null);

  useEffect(() => {
    if (pushedRef.current || !slotId) return;
    pushedRef.current = true;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // AdSense script blocked or not yet filled; fail silently
    }
  }, [slotId]);

  if (!slotId) return null;

  return (
    <div className={`w-full overflow-hidden rounded-xl border border-slate-200/70 dark:border-[#30445F]/70 bg-white/60 dark:bg-[#101F33]/60 ${className}`}>
      <ins
        ref={insRef}
        className="adsbygoogle block w-full"
        style={{ display: 'block' }}
        data-ad-client={ADSENSE_CLIENT_ID}
        data-ad-slot={slotId}
        data-ad-format={format}
        data-full-width-responsive="true"
      />
    </div>
  );
};

interface AdSenseZoneProps {
  primarySlotId?: string;
  secondarySlotId?: string;
}

/**
 * Dedicated, non-intrusive Google AdSense area placed strictly below main gameplay
 * and above the footer so ads never cover or interrupt betting controls, games,
 * bet slips, wallet modals, or navigation.
 *
 * Google AdSense Auto Ads (loaded in index.html for ca-pub-7581108995297209)
 * automatically fill eligible placements across this safe zone without tampering
 * with active player sessions.
 */
export const AdSenseZone: React.FC<AdSenseZoneProps> = ({
  primarySlotId,
  secondarySlotId,
}) => {
  const hasManualSlots = Boolean(primarySlotId || secondarySlotId);
  return (
    <section
      aria-label="Sponsored advertisements"
      data-ad-client={ADSENSE_CLIENT_ID}
      data-ad-zone="swari-safe-sponsor-zone"
      className="w-full max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-3 pb-2"
    >
      <div className="flex items-center justify-between gap-2 mb-1.5 px-1">
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-[#64748B]">
          Sponsored
        </span>
      </div>
      <div
        className="w-full min-h-[12px] rounded-2xl border border-slate-200/60 dark:border-[#30445F]/60 bg-slate-100/50 dark:bg-[#101F33]/40 p-2 grid grid-cols-1 md:grid-cols-2 gap-3"
        data-ad-container="auto-ads-friendly"
      >
        {hasManualSlots ? (
          <>
            <AdSenseUnit slotId={primarySlotId} format="auto" />
            <AdSenseUnit slotId={secondarySlotId} format="auto" />
          </>
        ) : (
          <div
            className="md:col-span-2 w-full min-h-[8px]"
            data-adsense-auto-anchor="true"
            data-ad-client={ADSENSE_CLIENT_ID}
          />
        )}
      </div>
    </section>
  );
};
