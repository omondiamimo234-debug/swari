import React, { useEffect, useState } from 'react';
import { Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { withAssetVersion } from '../utils/assetVersion';

interface PWAAutoInstallBannerProps {
  siteName?: string;
  logoUrl?: string;
  appLogoUrl?: string;
  brandVersion?: string;
  openingAnimationUrl?: string;
}

export const PWAAutoInstallBanner: React.FC<PWAAutoInstallBannerProps> = ({
  siteName = 'SwariBet',
  logoUrl = '',
  appLogoUrl = '',
  brandVersion = '',
}) => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [open, setOpen] = useState(false);
  const [logoLoadFailed, setLogoLoadFailed] = useState(false);

  const rawLogo = (appLogoUrl || logoUrl || '').trim();
  const versionedLogo = withAssetVersion(rawLogo, brandVersion);

  useEffect(() => {
    setLogoLoadFailed(false);
  }, [versionedLogo]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('install') === '1' && !isInstalled && !isInIframe) {
      setOpen(true);
    }
  }, [isInstalled, isInIframe]);

  if (!open || isInstalled) return null;

  const dismiss = () => {
    setOpen(false);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('install');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    } catch {
      // Non-fatal
    }
  };

  const handleOpenApp = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        dismiss();
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${siteName} App`}
      className="fixed inset-0 z-50 bg-[#071426]/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
    >
      <div className="sb-card-3d w-full max-w-md rounded-3xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            {versionedLogo && !logoLoadFailed ? (
              <img
                src={versionedLogo}
                alt={siteName}
                decoding="sync"
                onError={() => setLogoLoadFailed(true)}
                className="w-11 h-11 rounded-xl object-contain border border-slate-200 dark:border-[#30445F] bg-[#071426]/40 shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-xl bg-[#A3F500] flex items-center justify-center text-[#071426] shrink-0">
                <Smartphone className="w-5 h-5" />
              </div>
            )}
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                {siteName} App
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#AAB6C8]">
                {logoLoadFailed
                  ? 'Active app logo failed to load — verify asset URL in Admin.'
                  : 'Full-screen home screen access with offline support'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close"
            className="p-2 rounded-full text-slate-500 dark:text-[#AAB6C8] hover:bg-slate-100 dark:hover:bg-[#172A42] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isInstallable ? (
          <button
            type="button"
            onClick={() => void handleOpenApp()}
            className="sb-btn-lime w-full min-h-[48px] rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Smartphone className="w-4 h-4" />
            <span>App</span>
          </button>
        ) : isIOS ? (
          <ol className="text-xs text-slate-600 dark:text-[#AAB6C8] space-y-1.5 list-decimal pl-4 leading-relaxed">
            <li>Tap Safari&apos;s <strong className="text-slate-900 dark:text-white">Share</strong> icon.</li>
            <li>Tap <strong className="text-slate-900 dark:text-white">Add to Home Screen</strong>.</li>
            <li>Tap <strong className="text-slate-900 dark:text-white">Add</strong> to add the App.</li>
          </ol>
        ) : (
          <div className="text-xs text-slate-600 dark:text-[#AAB6C8] space-y-2 leading-relaxed">
            <p>
              Tap your browser menu (<strong className="text-slate-900 dark:text-white">⋮</strong>) and choose <strong className="text-slate-900 dark:text-white">Add to Home screen</strong> to launch the App on your device.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
