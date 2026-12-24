import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, CloudRain, Gift, MessageCircle, Send } from 'lucide-react';
import { auth } from '../../firebase';
import { safeParseJson } from '../../utils/safeFetch';

export interface CrashChatMessageItem {
  id: string;
  uid: string;
  author: string;
  avatarIdx: number;
  text: string;
  kind: 'chat' | 'rain' | 'system';
  rainId?: string;
  createdAtMs: number;
}

export interface CrashRainItem {
  id: string;
  amount: number;
  totalSlots: number;
  claimedCount: number;
  remainingSlots: number;
  claimedByMe: boolean;
  message: string;
  gameId: string | null;
  active: boolean;
  createdAtMs: number;
  expiresAtMs: number;
}

interface CrashChatPanelProps {
  isLoggedIn: boolean;
  avatarIdx: number;
  avatarUrls: string[];
  onClaimedFreeBet?: (amount: number) => void;
}

function formatMsgTime(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString('en-KE', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return '';
  }
}

export const CrashChatPanel: React.FC<CrashChatPanelProps> = React.memo(({
  isLoggedIn,
  avatarIdx,
  avatarUrls,
  onClaimedFreeBet,
}) => {
  const [messages, setMessages] = useState<CrashChatMessageItem[]>([]);
  const [rains, setRains] = useState<CrashRainItem[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const listRef = useRef<HTMLDivElement | null>(null);

  const fetchChatAndRain = useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      if (auth.currentUser) {
        const token = await auth.currentUser.getIdToken().catch(() => '');
        if (token) headers.Authorization = `Bearer ${token}`;
      }
      const [chatRes, rainRes] = await Promise.all([
        fetch('/api/crash/chat', { cache: 'no-store' }),
        fetch('/api/crash/rain', { headers, cache: 'no-store' }),
      ]);
      const chatJson = await safeParseJson<{ ok?: boolean; messages?: CrashChatMessageItem[] }>(chatRes);
      if (chatRes.ok && chatJson?.ok && Array.isArray(chatJson.messages)) {
        setMessages(chatJson.messages);
      }
      const rainJson = await safeParseJson<{ ok?: boolean; rains?: CrashRainItem[] }>(rainRes);
      if (rainRes.ok && rainJson?.ok && Array.isArray(rainJson.rains)) {
        setRains(rainJson.rains);
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  useEffect(() => {
    void fetchChatAndRain();
  }, [fetchChatAndRain, isLoggedIn]);

  useEffect(() => {
    const onChat = (ev: Event) => {
      const detail = (ev as CustomEvent<{ message?: CrashChatMessageItem }>).detail;
      const incoming = detail?.message;
      if (!incoming?.id) return;
      setMessages((prev) => {
        if (prev.some((m) => m.id === incoming.id)) return prev;
        return [...prev.slice(-119), incoming];
      });
    };
    const onRain = (ev: Event) => {
      const detail = (ev as CustomEvent<{ rain?: CrashRainItem }>).detail;
      const incoming = detail?.rain;
      if (!incoming?.id) {
        void fetchChatAndRain();
        return;
      }
      setRains((prev) => {
        const existing = prev.find((r) => r.id === incoming.id);
        const merged: CrashRainItem = {
          ...incoming,
          // Preserve local claimedByMe flag since broadcast payloads omit viewer UID
          claimedByMe: existing ? existing.claimedByMe : incoming.claimedByMe,
        };
        if (existing) {
          return prev.map((r) => (r.id === incoming.id ? merged : r));
        }
        return [merged, ...prev].slice(0, 15);
      });
    };
    window.addEventListener('swaribet:crash-chat', onChat);
    window.addEventListener('swaribet:crash-rain', onRain);
    return () => {
      window.removeEventListener('swaribet:crash-chat', onChat);
      window.removeEventListener('swaribet:crash-rain', onRain);
    };
  }, [fetchChatAndRain]);

  useEffect(() => {
    if (!listRef.current) return;
    listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages.length]);

  const hasLiveRainTimer = rains.some((r) => r.active && r.expiresAtMs > Date.now());
  useEffect(() => {
    if (!hasLiveRainTimer) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);
    return () => window.clearInterval(id);
  }, [hasLiveRainTimer]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    if (!isLoggedIn || !auth.currentUser) {
      setFeedback({ ok: false, text: 'Sign in to chat with other players.' });
      return;
    }
    setSending(true);
    setFeedback(null);
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch('/api/crash/chat', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text,
          avatarIdx,
          displayName: auth.currentUser.displayName || undefined,
        }),
      });
      const json = await safeParseJson<{
        ok?: boolean;
        message?: CrashChatMessageItem;
        error?: string;
      }>(res);
      if (res.ok && json?.ok) {
        setDraft('');
        if (json.message) {
          setMessages((prev) =>
            prev.some((m) => m.id === json.message!.id) ? prev : [...prev.slice(-119), json.message!]
          );
        }
      } else {
        setFeedback({ ok: false, text: json?.error || 'Could not send message.' });
      }
    } catch {
      setFeedback({ ok: false, text: 'Network error sending message.' });
    } finally {
      setSending(false);
    }
  };

  const handleClaimRain = async (rainId: string) => {
    if (!isLoggedIn || !auth.currentUser) {
      setFeedback({ ok: false, text: 'Sign in to claim free bet rain!' });
      return;
    }
    setClaimingId(rainId);
    setFeedback(null);
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch(`/api/crash/rain/${encodeURIComponent(rainId)}/claim`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await safeParseJson<{
        ok?: boolean;
        voucher?: { amount: number };
        rain?: CrashRainItem;
        error?: string;
      }>(res);
      if (res.ok && json?.ok && json.rain) {
        setRains((prev) => prev.map((r) => (r.id === rainId ? json.rain! : r)));
        const wonAmt = Number(json.voucher?.amount || json.rain.amount);
        setFeedback({ ok: true, text: `Claimed KES ${wonAmt.toLocaleString()} Free Bet!` });
        window.dispatchEvent(new CustomEvent('swaribet:crash-free-bets'));
        onClaimedFreeBet?.(wonAmt);
      } else {
        setFeedback({ ok: false, text: json?.error || 'Could not claim rain free bet.' });
        if (res.status === 409) {
          void fetchChatAndRain();
        }
      }
    } catch {
      setFeedback({ ok: false, text: 'Network error claiming free bet.' });
    } finally {
      setClaimingId(null);
    }
  };

  const activeRains = rains.filter(
    (r) => r.active && r.remainingSlots > 0 && nowMs < r.expiresAtMs
  );
  const rainMap = new Map<string, CrashRainItem>(rains.map((r) => [r.id, r]));

  return (
    <div className="rounded-2xl border border-[#30445F] bg-[#101F33] text-white overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-3.5 py-2.5 bg-[#14243A] border-b border-[#30445F] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-extrabold tracking-wide">
          <MessageCircle className="w-4 h-4 text-[#A3F500]" />
          <span>Players Chat</span>
          {activeRains.length > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFB020]/20 text-[#FFB020] text-[10px] font-bold">
              <CloudRain className="w-3 h-3" />
              {activeRains.length} Rain Live
            </span>
          )}
        </div>
        <span className="text-[10px] font-mono text-[#AAB6C8]">{messages.length} msgs</span>
      </div>

      {/* Pinned Active Rain Drop Cards */}
      {activeRains.length > 0 && (
        <div className="px-2.5 pt-2.5 flex flex-col gap-2">
          {activeRains.slice(0, 2).map((r) => {
            const secondsLeft = Math.max(0, Math.ceil((r.expiresAtMs - nowMs) / 1000));
            return (
              <div
                key={r.id}
                className="rounded-xl border border-[#FFB020]/45 bg-gradient-to-r from-[#172A42] via-[#14243A] to-[#101F33] px-3 py-2.5 flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-[#FFB020]/15 border border-[#FFB020]/45 flex items-center justify-center shrink-0">
                    <Gift className="w-4 h-4 text-[#FFB020]" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#FFB020] truncate">
                      <span>KES {r.amount.toLocaleString()} Free Bet Rain</span>
                      <span className="px-1.5 py-0.5 rounded bg-[#EF4444]/20 border border-[#EF4444]/40 text-[#EF4444] font-mono text-[10px] tabular-nums shrink-0">
                        {secondsLeft}s left
                      </span>
                    </div>
                    <div className="text-[10px] text-[#AAB6C8] truncate">
                      {r.remainingSlots}/{r.totalSlots} left · {r.message}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={r.claimedByMe || claimingId === r.id || !r.active || secondsLeft <= 0}
                  onClick={() => void handleClaimRain(r.id)}
                  className={`shrink-0 px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer ${
                    r.claimedByMe
                      ? 'bg-[#22C55E]/20 text-[#22C55E] border border-[#22C55E]/40 cursor-default'
                      : 'bg-[#A3F500] hover:bg-[#B7FF2E] text-[#071426] disabled:opacity-50'
                  }`}
                >
                  {r.claimedByMe ? (
                    <span className="inline-flex items-center gap-1">
                      <Check className="w-3 h-3" /> Claimed
                    </span>
                  ) : claimingId === r.id ? (
                    '...'
                  ) : (
                    'Claim'
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Messages Feed */}
      <div
        ref={listRef}
        className="flex-1 px-3 py-2.5 flex flex-col gap-2 overflow-y-auto max-h-[260px] min-h-[150px]"
      >
        {messages.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#64748B]">
            No messages yet. Say hello or watch here for Free Bet Rain!
          </div>
        ) : (
          messages.map((m) => {
            if (m.kind === 'rain' && m.rainId) {
              const r = rainMap.get(m.rainId);
              const isExpired = r ? !r.active || nowMs >= r.expiresAtMs || r.remainingSlots <= 0 : true;
              const secsLeft = r ? Math.max(0, Math.ceil((r.expiresAtMs - nowMs) / 1000)) : 0;
              return (
                <div
                  key={m.id}
                  className="rounded-xl border border-[#22C55E]/40 bg-[#071426] px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#A3F500]">
                      <CloudRain className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {r ? `Rain Drop: KES ${r.amount.toLocaleString()} Free Bet` : 'Free Bet Rain'}
                      </span>
                      {r && !isExpired && (
                        <span className="px-1.5 py-0.5 rounded bg-[#EF4444]/20 text-[#EF4444] font-mono text-[9px] tabular-nums">
                          {secsLeft}s
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-white mt-0.5 break-words">{m.text}</div>
                    {r && (
                      <div className="text-[10px] font-mono text-[#AAB6C8] mt-0.5">
                        {r.claimedCount}/{r.totalSlots} claimed · {isExpired ? 'Expired' : `${secsLeft}s left`} · {formatMsgTime(m.createdAtMs)}
                      </div>
                    )}
                  </div>
                  {r && (
                    <button
                      type="button"
                      disabled={r.claimedByMe || isExpired || claimingId === r.id}
                      onClick={() => void handleClaimRain(r.id)}
                      className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer ${
                        r.claimedByMe
                          ? 'bg-[#22C55E]/20 text-[#22C55E]'
                          : isExpired
                          ? 'bg-[#172A42] text-[#64748B] cursor-not-allowed'
                          : 'bg-[#A3F500] hover:bg-[#B7FF2E] text-[#071426]'
                      }`}
                    >
                      {r.claimedByMe ? 'Claimed' : isExpired ? 'Expired' : claimingId === r.id ? '...' : 'Claim'}
                    </button>
                  )}
                </div>
              );
            }

            const imgSrc = avatarUrls[m.avatarIdx % Math.max(1, avatarUrls.length)];
            return (
              <div key={m.id} className="flex items-start gap-2 text-xs">
                {imgSrc && (
                  <img
                    src={imgSrc}
                    alt=""
                    width={24}
                    height={24}
                    loading="lazy"
                    className="w-6 h-6 rounded-full object-cover border border-[#30445F] shrink-0 mt-0.5"
                  />
                )}
                <div className="min-w-0 flex-1 rounded-xl bg-[#071426] border border-[#30445F] px-2.5 py-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[11px] text-[#FFB020] truncate">{m.author}</span>
                    <span className="text-[10px] font-mono text-[#64748B] shrink-0">
                      {formatMsgTime(m.createdAtMs)}
                    </span>
                  </div>
                  <p className="text-[12px] text-white leading-snug break-words mt-0.5">{m.text}</p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`px-3 py-1.5 text-[11px] font-semibold border-t border-[#30445F] ${
            feedback.ok ? 'text-[#22C55E] bg-[#22C55E]/10' : 'text-[#EF4444] bg-[#EF4444]/10'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Message Input */}
      <form
        onSubmit={handleSend}
        className="p-2.5 border-t border-[#30445F] bg-[#14243A] flex items-center gap-2"
      >
        <input
          type="text"
          maxLength={200}
          value={draft}
          disabled={!isLoggedIn || sending}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={isLoggedIn ? 'Write a message...' : 'Sign in to chat & claim Rain'}
          className="flex-1 min-w-0 rounded-full bg-[#071426] border border-[#30445F] px-3.5 py-2 text-xs text-white placeholder:text-[#64748B] focus:outline-none focus:border-[#A3F500] disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={!isLoggedIn || sending || !draft.trim()}
          aria-label="Send message"
          className="w-9 h-9 rounded-full bg-[#A3F500] hover:bg-[#B7FF2E] disabled:opacity-40 text-[#071426] flex items-center justify-center shrink-0 cursor-pointer"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
});

CrashChatPanel.displayName = 'CrashChatPanel';
