import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  ExternalLink,
  MessageSquare,
  Volume2,
  Wallet,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import type { NotificationMessageItem } from './NotificationsInboxModal';

interface MessagesViewProps {
  messages: NotificationMessageItem[];
  iconUrl: string;
  notificationsEnabled: boolean;
  onEnableAlerts: () => void;
  onOpenTargetUrl: (url: string) => void;
}

type MessageFilterTab = 'all' | 'deposit' | 'alert' | 'default';

export const MessagesView: React.FC<MessagesViewProps> = ({
  messages,
  iconUrl,
  notificationsEnabled,
  onEnableAlerts,
  onOpenTargetUrl,
}) => {
  const [filter, setFilter] = useState<MessageFilterTab>('all');

  const counts = useMemo(() => {
    let deposit = 0;
    let alert = 0;
    let updates = 0;
    for (const msg of messages) {
      if (msg.variant === 'deposit') deposit += 1;
      else if (msg.variant === 'alert') alert += 1;
      else updates += 1;
    }
    return { all: messages.length, deposit, alert, default: updates };
  }, [messages]);

  const filteredMessages = useMemo(() => {
    if (filter === 'all') return messages;
    return messages.filter((msg) => {
      if (filter === 'deposit') return msg.variant === 'deposit';
      if (filter === 'alert') return msg.variant === 'alert';
      return msg.variant !== 'deposit' && msg.variant !== 'alert';
    });
  }, [messages, filter]);

  return (
    <div className="flex flex-col gap-4 pb-8">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden shadow-sm">
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={iconUrl}
              alt="SwariBet"
              className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0 bg-slate-900"
            />
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2 leading-tight">
                <MessageSquare className="w-5 h-5 text-amber-500 shrink-0" />
                <span>Messages &amp; Alerts</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                All deposit confirmations, bet alerts, and platform updates in one page.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onEnableAlerts}
            className={`px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              notificationsEnabled
                ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-700 dark:text-amber-300'
            }`}
          >
            {notificationsEnabled ? (
              <>
                <BellRing className="w-4 h-4" />
                <span>Test Alert</span>
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4" />
                <span>Enable Alerts</span>
              </>
            )}
          </button>
        </div>

        <div className="px-4 sm:px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: 'all' as const, label: `All (${counts.all})`, icon: MessageSquare },
                { id: 'deposit' as const, label: `Deposits (${counts.deposit})`, icon: Wallet },
                { id: 'alert' as const, label: `Alerts (${counts.alert})`, icon: AlertTriangle },
                { id: 'default' as const, label: `Updates (${counts.default})`, icon: Sparkles },
              ]
            ).map((tab) => {
              const Icon = tab.icon;
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    active
                      ? 'bg-amber-500 text-slate-950 shadow-sm'
                      : 'bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-amber-500/40'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
            {notificationsEnabled ? (
              <>
                <BellRing className="w-3.5 h-3.5 text-emerald-500" />
                <span className="text-emerald-600 dark:text-emerald-400">
                  Screen &amp; sound alerts ON
                </span>
              </>
            ) : (
              <>
                <Bell className="w-3.5 h-3.5 text-amber-500" />
                <span>Sound alerts OFF</span>
              </>
            )}
          </span>
        </div>

        <div className="p-4 sm:p-6 flex flex-col gap-3">
          {filteredMessages.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400 flex flex-col items-center gap-2.5">
              <MessageSquare className="w-9 h-9 text-slate-400 dark:text-slate-600" />
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                No messages in this tab yet
              </span>
              <span className="text-xs max-w-sm">
                Deposits, bet updates, jackpot notices, and announcements will appear here automatically.
              </span>
            </div>
          ) : (
            filteredMessages.map((msg) => {
              const dt = new Date(msg.createdAtIso);
              const when = Number.isNaN(dt.getTime())
                ? ''
                : dt.toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  });
              const toneClass =
                msg.variant === 'deposit'
                  ? 'border-emerald-500/35 bg-emerald-500/5 dark:bg-emerald-500/10'
                  : msg.variant === 'alert'
                  ? 'border-rose-500/35 bg-rose-500/5 dark:bg-rose-500/10'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-white/[0.03]';
              return (
                <article
                  key={msg.id}
                  className={`rounded-xl border p-4 flex flex-col gap-2 ${toneClass}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={iconUrl}
                        alt=""
                        className="w-7 h-7 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0 bg-slate-900"
                      />
                      <div className="min-w-0">
                        <h2 className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                          {msg.title}
                        </h2>
                        {when && (
                          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {when}
                          </span>
                        )}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                        msg.variant === 'deposit'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : msg.variant === 'alert'
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {msg.variant === 'deposit'
                        ? 'Deposit'
                        : msg.variant === 'alert'
                        ? 'Alert'
                        : 'Update'}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {msg.body}
                  </p>
                  {msg.url && msg.url !== '/' && msg.url !== '/messages' && (
                    <button
                      type="button"
                      onClick={() => onOpenTargetUrl(msg.url)}
                      className="self-start mt-1 inline-flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                    >
                      <span>Open page</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
