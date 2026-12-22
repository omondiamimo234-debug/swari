import React, { useEffect } from 'react';
import { Bell, BellRing, ExternalLink, MessageSquare, Volume2, X } from 'lucide-react';

export interface NotificationMessageItem {
  id: string;
  title: string;
  body: string;
  url: string;
  playSound?: boolean;
  variant?: 'default' | 'deposit' | 'alert';
  textOnly?: boolean;
  category?: 'sports' | 'casino' | 'general';
  createdAtIso: string;
}

interface NotificationsToastProps {
  toast: NotificationMessageItem | null;
  iconUrl: string;
  onDismiss: () => void;
  onViewMessage: (item: NotificationMessageItem) => void;
}

export const OverscreenNotificationToast: React.FC<NotificationsToastProps> = ({
  toast,
  iconUrl,
  onDismiss,
  onViewMessage,
}) => {
  const [exiting, setExiting] = React.useState(false);

  useEffect(() => {
    if (!toast) {
      setExiting(false);
      return;
    }
    setExiting(false);
    const fadeTimer = window.setTimeout(() => setExiting(true), 3900);
    const hideTimer = window.setTimeout(onDismiss, 4250);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [toast, onDismiss]);

  if (!toast) return null;

  const textTag =
    toast.category === 'sports'
      ? 'SPORTS ALERT'
      : toast.category === 'casino'
      ? 'CASINO ALERT'
      : toast.textOnly
      ? 'LIVE TEXT ALERT'
      : 'Tap to open';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-2.5 left-1/2 -translate-x-1/2 z-[120] w-[calc(100%-24px)] max-w-[390px] pointer-events-none"
    >
      <div
        className={`pointer-events-auto rounded-2xl border ${
          toast.category === 'casino'
            ? 'border-[#A3F500]/55'
            : 'border-[#00B8FF]/55'
        } bg-[#101F33]/95 backdrop-blur-md text-white shadow-2xl px-3.5 py-2.5 flex items-center gap-2.5 transition-all duration-300 ease-out ${
          exiting ? 'opacity-0 -translate-y-3 scale-[0.97]' : 'opacity-100 translate-y-0 scale-100'
        }`}
      >
        {!toast.textOnly && (
          <img
            src={iconUrl}
            alt="SwariBet"
            className="w-8 h-8 rounded-lg object-cover border border-[#30445F] shrink-0 bg-[#071426]"
          />
        )}
        <button
          type="button"
          onClick={() => {
            onViewMessage(toast);
            onDismiss();
          }}
          className="flex-1 min-w-0 text-left cursor-pointer"
        >
          <div
            className={`flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider ${
              toast.category === 'casino' ? 'text-[#A3F500]' : 'text-[#00B8FF]'
            }`}
          >
            {!toast.textOnly && <BellRing className="w-3 h-3" />}
            <span>{textTag}</span>
          </div>
          <div className="text-xs font-extrabold text-white truncate">{toast.title}</div>
          <div className="text-[11px] text-[#AAB6C8] line-clamp-2 leading-snug">{toast.body}</div>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="p-1 rounded-lg text-[#AAB6C8] hover:text-white hover:bg-[#172A42] shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

interface NotificationsInboxModalProps {
  isOpen: boolean;
  messages: NotificationMessageItem[];
  iconUrl: string;
  notificationsEnabled: boolean;
  onClose: () => void;
  onEnableAlerts: () => void;
  onOpenTargetUrl: (url: string) => void;
}

export const NotificationsInboxModal: React.FC<NotificationsInboxModalProps> = ({
  isOpen,
  messages,
  iconUrl,
  notificationsEnabled,
  onClose,
  onEnableAlerts,
  onOpenTargetUrl,
}) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Messages and Notifications"
      onClick={onClose}
      className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 bg-[#071426]/80 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[85dvh] flex flex-col rounded-2xl sb-card-3d text-white overflow-hidden"
      >
        <div className="px-4 py-3.5 border-b border-[#30445F] bg-[#14243A] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={iconUrl}
              alt="SwariBet"
              className="w-7 h-7 rounded-lg object-cover border border-[#30445F] shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold leading-tight flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-[#A3F500]" />
                <span>Messages &amp; Alerts</span>
              </h2>
              <p className="text-[10px] text-[#AAB6C8]">All notifications saved as messages</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close messages"
            className="min-w-[34px] min-h-[34px] rounded-full bg-[#172A42] hover:bg-[#30445F] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2.5 border-b border-[#30445F] bg-[#071426] flex items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-[#AAB6C8] flex items-center gap-1.5">
            {notificationsEnabled ? (
              <>
                <BellRing className="w-3.5 h-3.5 text-[#22C55E]" />
                <span className="text-[#22C55E] font-semibold">Screen &amp; sound alerts ON</span>
              </>
            ) : (
              <>
                <Bell className="w-3.5 h-3.5 text-[#FFB020]" />
                <span>Enable alerts with SwariBet logo</span>
              </>
            )}
          </span>
          <button
            type="button"
            onClick={onEnableAlerts}
            className="px-2.5 py-1 rounded-lg bg-[#A3F500]/15 hover:bg-[#A3F500]/25 border border-[#A3F500]/40 text-[#A3F500] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Volume2 className="w-3 h-3" />
            <span>{notificationsEnabled ? 'Test Alert' : 'Enable'}</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-2.5 bg-[#071426]">
          {messages.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#AAB6C8] flex flex-col items-center gap-2">
              <MessageSquare className="w-7 h-7 text-[#64748B]" />
              <span>No messages yet. Updates and promos will appear here.</span>
            </div>
          ) : (
            messages.map((msg) => {
              const dt = new Date(msg.createdAtIso);
              const when = Number.isNaN(dt.getTime())
                ? ''
                : dt.toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  });
              return (
                <div
                  key={msg.id}
                  className={`rounded-xl border p-3 flex flex-col gap-1.5 ${
                    msg.variant === 'deposit'
                      ? 'border-[#22C55E]/35 bg-[#22C55E]/10'
                      : 'border-[#30445F] bg-[#101F33]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {!msg.textOnly && (
                        <img
                          src={iconUrl}
                          alt=""
                          className="w-5 h-5 rounded object-cover shrink-0"
                        />
                      )}
                      {msg.textOnly && (msg.category === 'sports' || msg.category === 'casino') && (
                        <span
                          className={`text-[9px] font-extrabold uppercase tracking-wider shrink-0 ${
                            msg.category === 'casino' ? 'text-[#A3F500]' : 'text-[#00B8FF]'
                          }`}
                        >
                          {msg.category === 'casino' ? 'CASINO' : 'SPORTS'} ·
                        </span>
                      )}
                      <span className="text-xs font-extrabold text-white truncate">{msg.title}</span>
                    </div>
                    {when && (
                      <span className="text-[10px] font-mono text-[#AAB6C8] shrink-0">{when}</span>
                    )}
                  </div>
                  <p className="text-xs text-[#AAB6C8] leading-relaxed whitespace-pre-wrap">
                    {msg.body}
                  </p>
                  {msg.url && msg.url !== '/' && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenTargetUrl(msg.url);
                        onClose();
                      }}
                      className="self-start mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#00B8FF] hover:underline cursor-pointer"
                    >
                      <span>Open link</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
