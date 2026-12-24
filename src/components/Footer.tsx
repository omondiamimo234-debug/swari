import React, { useEffect, useState } from 'react';
import { Globe } from 'lucide-react';
import { SupportTopic } from './SupportModal';
import { withAssetVersion } from '../utils/assetVersion';

interface FooterProps {
  siteName?: string;
  logoUrl?: string;
  appLogoUrl?: string;
  brandVersion?: string;
  onOpenSupport: (topic: SupportTopic) => void;
}

export const Footer: React.FC<FooterProps> = ({
  siteName = 'SwariBet',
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
      <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-5">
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
              href="https://www.swaribet.shop/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[#00B8FF] hover:underline font-semibold"
            >
              <Globe className="w-3 h-3" />
              <span>www.swaribet.shop</span>
            </a>
            <span aria-hidden="true" className="text-[#64748B]">·</span>
            <a
              href="https://swari.shop/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#00B8FF] hover:underline font-semibold"
            >
              swari.shop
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
        <div className="mt-3 pt-3 border-t border-slate-200/70 dark:border-[#30445F]/70 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-[#AAB6C8]">
          <span>
            Powered by{' '}
            <strong className="font-semibold text-slate-700 dark:text-white">
              SasaPay &amp; Amivon Enterprises
            </strong>
          </span>
          <span className="text-center">
            Sports data &amp; standings via{' '}
            <a
              href="https://sportscore.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#00B8FF] hover:underline font-semibold"
            >
              SportScore
            </a>{' '}
            &amp; seasonal datasets via{' '}
            <a
              href="https://github.com/openfootball/football.json"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#00B8FF] hover:underline font-semibold"
            >
              OpenFootball
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
};
