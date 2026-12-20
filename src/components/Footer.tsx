import React from 'react';
import { SupportTopic } from './SupportModal';

interface FooterProps {
  siteName?: string;
  onOpenSupport: (topic: SupportTopic) => void;
}

export const Footer: React.FC<FooterProps> = ({
  siteName = 'SwariBet',
  onOpenSupport,
}) => {
  return (
    <footer className="border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0E1623] mt-10">
      <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-start sm:items-center gap-3">
            <span className="font-mono font-bold text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded px-1.5 py-0.5 shrink-0">
              18+
            </span>
            <p className="leading-relaxed">
              Licensed and regulated by the Betting Control and Licensing Board of Kenya (<strong className="font-mono text-slate-800 dark:text-slate-200">BCLB 42098</strong>). Play responsibly.{' '}
              <button
                type="button"
                onClick={() => onOpenSupport('responsible')}
                className="text-emerald-600 dark:text-emerald-400 hover:underline font-medium cursor-pointer"
              >
                Responsible gaming
              </button>
              {' · '}
              <button
                type="button"
                onClick={() => onOpenSupport('terms')}
                className="text-emerald-600 dark:text-emerald-400 hover:underline font-medium cursor-pointer"
              >
                Terms
              </button>
              {' · '}
              <button
                type="button"
                onClick={() => onOpenSupport('privacy')}
                className="text-emerald-600 dark:text-emerald-400 hover:underline font-medium cursor-pointer"
              >
                Privacy
              </button>
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0 font-medium flex-wrap">
            <a
              href="mailto:support@swaribet.shop"
              className="text-emerald-600 dark:text-emerald-400 hover:underline font-semibold"
            >
              support@swaribet.shop
            </a>
            <span aria-hidden="true">·</span>
            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
              M-PESA
            </span>
            <span aria-hidden="true">·</span>
            <span>© 2026 {siteName}. All rights reserved.</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
