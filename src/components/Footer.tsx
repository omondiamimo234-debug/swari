import React, { useEffect, useState } from 'react';
import { ChevronDown, Globe } from 'lucide-react';
import { SupportTopic } from './SupportModal';
import { withAssetVersion } from '../utils/assetVersion';

interface FooterProps {
  siteName?: string;
  logoUrl?: string;
  appLogoUrl?: string;
  brandVersion?: string;
  onOpenSupport: (topic: SupportTopic) => void;
}

const FOOTER_FAQS = [
  {
    q: 'What sports and games are available on SWARIBET (SWARI BET)?',
    a: 'SWARIBET offers live and pre-match betting across football, basketball, tennis, rugby, cricket, and 10+ sports alongside Live Scores, SWARIBET Aviator, Daily and Mega Jackpots, virtual sports, slots, and live casino tables.',
  },
  {
    q: 'How do deposits and withdrawals work on SWARIBET Kenya?',
    a: 'Sign in to SWARIBET Login and open your wallet to deposit or withdraw via M-Pesa, Airtel Money, or supported mobile money channels. Verified deposits update your balance automatically.',
  },
  {
    q: 'Where can I check SWARIBET Live Scores and play SWARIBET Aviator?',
    a: 'Open swaribet.shop/live for real-time SWARIBET Live Scores and in-play football odds, or visit swaribet.shop/aviator for live crash rounds and instant cashout.',
  },
];

export const Footer: React.FC<FooterProps> = ({
  siteName = 'SWARIBET',
  logoUrl = '/swaribet-logo.png',
  appLogoUrl = '/swaribet-logo.png',
  brandVersion = '',
  onOpenSupport,
}) => {
  const rawLogo = (logoUrl || appLogoUrl || '/swaribet-logo.png').trim();
  const displayLogo = withAssetVersion(rawLogo, brandVersion);
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    setLogoError(false);
  }, [displayLogo]);

  return (
    <footer className="border-t border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] mt-10">
      <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-5 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[11px] text-slate-500 dark:text-[#AAB6C8]">
          <div className="flex items-start sm:items-center gap-3">
            {displayLogo && !logoError ? (
              <img
                src={displayLogo}
                alt={`${siteName} Official Logo`}
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="w-8 h-8 rounded-lg object-contain shrink-0"
              />
            ) : null}
            <span className="font-mono font-bold text-slate-800 dark:text-white border border-slate-300 dark:border-[#30445F] bg-slate-100 dark:bg-[#14243A] rounded px-1.5 py-0.5 shrink-0">
              18+
            </span>
            <p className="leading-relaxed">
              Licensed and regulated by the Betting Control and Licensing Board of Kenya (
              <strong className="font-mono text-slate-800 dark:text-white">BCLB 42098</strong>).
              Play responsibly.{' '}
              <button
                type="button"
                onClick={() => onOpenSupport('responsible')}
                className="text-[#00B8FF] hover:underline font-medium cursor-pointer"
              >
                Responsible gaming
              </button>
              {' · '}
              <button
                type="button"
                onClick={() => onOpenSupport('terms')}
                className="text-[#00B8FF] hover:underline font-medium cursor-pointer"
              >
                Terms
              </button>
              {' · '}
              <button
                type="button"
                onClick={() => onOpenSupport('privacy')}
                className="text-[#00B8FF] hover:underline font-medium cursor-pointer"
              >
                Privacy
              </button>
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0 font-medium flex-wrap">
            <a
              href="https://swaribet.shop/"
              className="inline-flex items-center gap-1 text-[#00B8FF] hover:underline font-semibold"
            >
              <Globe className="w-3 h-3" />
              <span>swaribet.shop</span>
            </a>
            <span aria-hidden="true" className="text-[#64748B]">·</span>
            <a
              href="mailto:support@swaribet.shop"
              className="text-[#00B8FF] hover:underline font-semibold"
            >
              support@swaribet.shop
            </a>
            <span aria-hidden="true" className="text-[#64748B]">·</span>
            <span className="font-mono font-bold text-[#A3F500]">
              M-PESA
            </span>
            <span aria-hidden="true" className="text-[#64748B]">·</span>
            <span>© 2026 {siteName}. All rights reserved.</span>
          </div>
        </div>

        {/* Visible FAQ section aligned 1-to-1 with FAQPage structured data */}
        <section
          aria-label="SWARIBET Frequently Asked Questions"
          className="pt-3 border-t border-slate-200/70 dark:border-[#30445F]/70 grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px]"
        >
          {FOOTER_FAQS.map((item) => (
            <details
              key={item.q}
              className="group rounded-lg border border-slate-200/80 dark:border-[#30445F]/80 bg-slate-50/70 dark:bg-[#071426]/60 px-3 py-2"
            >
              <summary className="list-none flex items-center justify-between gap-2 font-semibold text-slate-800 dark:text-white cursor-pointer">
                <span>{item.q}</span>
                <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[#64748B] group-open:rotate-180 transition-transform" />
              </summary>
              <p className="mt-1.5 text-slate-600 dark:text-[#AAB6C8] leading-relaxed">
                {item.a}
              </p>
            </details>
          ))}
        </section>

        <div className="pt-2 border-t border-slate-200/70 dark:border-[#30445F]/70 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-[#AAB6C8]">
          <span>
            Powered by{' '}
            <strong className="font-semibold text-slate-700 dark:text-white">
              SasaPay &amp; Amivon Enterprises
            </strong>
          </span>
          <a
            href="/sitemap"
            className="text-slate-500 dark:text-[#AAB6C8] hover:text-[#00B8FF] transition-colors"
          >
            SWARIBET Directory &amp; Sitemap
          </a>
        </div>
      </div>
    </footer>
  );
};
