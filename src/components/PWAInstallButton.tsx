import React, { useEffect, useState } from 'react';
import { ExternalLink, Smartphone, X } from 'lucide-react';
import { buildInstallTabUrl, usePWAInstall } from '../hooks/usePWAInstall';
import { withAssetVersion } from '../utils/assetVersion';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar' | 'modal';
  siteName?: string;
  logoUrl?: string;
  appLogoUrl?: string;
  brandVersion?: string;
  openingAnimationUrl?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  siteName = 'SwariBet',
  logoUrl = '',
  appLogoUrl = '',
  brandVersion = '',
}) => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [logoLoadFailed, setLogoLoadFailed] = useState(false);

  const rawLogo = (appLogoUrl || logoUrl || '').trim();
  const versionedLogo = withAssetVersion(rawLogo, brandVersion);

  useEffect(() => {
    setLogoLoadFailed(false);
  }, [versionedLogo]);

  if (isInstalled) {
    return null;
  }

  const installTabUrl = buildInstallTabUrl();

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    setShowGuide(true);
  };

  const renderDirectFullTabLink = isInIframe && !isInstallable && !isIOS;

  const headerClass =
    'inline-flex items-center gap-1.5 px-2.5 sm:px-3 min-h-[34px] py-1.5 text-xs font-bold rounded-full border border-[#A3F500]/45 bg-[#A3F500]/10 hover:bg-[#A3F500]/20 text-slate-900 dark:text-[#A3F500] transition-colors whitespace-nowrap shrink-0 cursor-pointer';
  const sidebarClass =
    'flex items-center justify-between px-2.5 py-2 rounded-lg text-sm font-semibold text-slate-800 dark:text-[#A3F500] hover:bg-[#A3F500]/10 transition-colors cursor-pointer';
  const modalClass =
    'sb-btn-lime w-full py-2.5 px-4 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer';

  const renderIcon = (sizeClass: string) =>
    versionedLogo && !logoLoadFailed ? (
      <img
        src={versionedLogo}
        alt={siteName}
        decoding="sync"
        onError={() => setLogoLoadFailed(true)}
        className={`${sizeClass} rounded object-contain shrink-0`}
      />
    ) : (
      <Smartphone className={`${sizeClass} text-[#A3F500] shrink-0`} />
    );

  const buttonNode = renderDirectFullTabLink ? (
    variant === 'header' ? (
      <a
        href={installTabUrl}
        target="_blank"
        rel="noopener noreferrer"
        title={`Install ${siteName} App`}
        className={headerClass}
      >
        {renderIcon('w-4 h-4')}
        <span>App</span>
      </a>
    ) : variant === 'sidebar' ? (
      <a
        href={installTabUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={sidebarClass}
      >
        <span className="flex items-center gap-2 whitespace-nowrap">
          {renderIcon('w-4 h-4')}
          <span>{siteName} App</span>
        </span>
      </a>
    ) : (
      <a
        href={installTabUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={modalClass}
      >
        {renderIcon('w-4 h-4')}
        <span>{siteName} App</span>
        <ExternalLink className="w-3.5 h-3.5" />
      </a>
    )
  ) : variant === 'header' ? (
    <button
      type="button"
      onClick={() => void handleClick()}
      title={`Install ${siteName} App`}
      className={headerClass}
    >
      {renderIcon('w-4 h-4')}
      <span>App</span>
    </button>
  ) : variant === 'sidebar' ? (
    <button
      type="button"
      onClick={() => void handleClick()}
      className={sidebarClass}
    >
      <span className="flex items-center gap-2 whitespace-nowrap">
        {renderIcon('w-4 h-4')}
        <span>{siteName} App</span>
      </span>
    </button>
  ) : (
    <button
      type="button"
      onClick={() => void handleClick()}
      className={modalClass}
    >
      {renderIcon('w-4 h-4')}
      <span>{siteName} App</span>
    </button>
  );

  return (
    <>
      {buttonNode}

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="App"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071426]/85 backdrop-blur-md p-4"
        >
          <div className="sb-card-3d w-full max-w-sm rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                {versionedLogo && !logoLoadFailed ? (
                  <img
                    src={versionedLogo}
                    alt={siteName}
                    decoding="sync"
                    onError={() => setLogoLoadFailed(true)}
                    className="w-8 h-8 rounded-lg object-contain shrink-0"
                  />
                ) : (
                  <Smartphone className="w-5 h-5 text-[#A3F500] shrink-0" />
                )}
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {siteName} App
                  </h3>
                  {logoLoadFailed && (
                    <p className="text-[10px] text-[#EF4444]">App logo failed to load</p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-slate-500 dark:text-[#AAB6C8] hover:bg-slate-100 dark:hover:bg-[#172A42] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-xs text-slate-600 dark:text-[#AAB6C8] space-y-1.5 list-decimal pl-4 leading-relaxed">
                <li>
                  Tap the <strong className="text-slate-900 dark:text-white">Share</strong> icon in Safari&apos;s toolbar.
                </li>
                <li>
                  Scroll down and tap <strong className="text-slate-900 dark:text-white">Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong className="text-slate-900 dark:text-white">Add</strong> to open the App full-screen.
                </li>
              </ol>
            ) : (
              <div className="text-xs text-slate-600 dark:text-[#AAB6C8] space-y-2 leading-relaxed">
                {isInIframe && (
                  <p className="p-2.5 rounded-lg bg-[#FFB020]/10 border border-[#FFB020]/35 text-amber-700 dark:text-[#FFB020]">
                    Open in its own browser tab to add this App to your home screen.
                  </p>
                )}
                <ol className="space-y-1.5 list-decimal pl-4">
                  {isInIframe && (
                    <li>
                      <a
                        href={installTabUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#00B8FF] hover:underline"
                      >
                        Open App tab
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </li>
                  )}
                  <li>
                    In Chrome on Android, open menu <strong className="text-slate-900 dark:text-white">⋮</strong> → <strong className="text-slate-900 dark:text-white">Add to Home screen</strong> to launch the App directly.
                  </li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2 rounded-xl bg-slate-100 dark:bg-[#172A42] border border-transparent dark:border-[#30445F] text-xs font-semibold text-slate-800 dark:text-white hover:bg-slate-200 dark:hover:bg-[#14243A] cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
