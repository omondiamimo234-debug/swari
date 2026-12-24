import React, { useEffect, useState } from 'react';
import { Bot, Headset, Loader2, MessageSquare, Send, Smartphone, X } from 'lucide-react';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, isDegradableFirestoreError, OperationType } from '../firebase';
import { SupportChannelId, SupportMessageRecord } from '../types/sportsbook';
import { safeParseJson } from '../utils/safeFetch';
import { PWAInstallButton } from './PWAInstallButton';

export type SupportTopic =
  | 'chat'
  | 'help'
  | 'faqs'
  | 'contact'
  | 'about'
  | 'terms'
  | 'privacy'
  | 'responsible'
  | 'close_account'
  | 'download_app';

interface SupportModalProps {
  topic: SupportTopic | null;
  onClose: () => void;
  onCloseAccount?: () => void;
  onOpenLogin?: () => void;
  isLoggedIn?: boolean;
  userId?: string;
  displayName?: string;
  phoneNumber?: string;
  siteName?: string;
  logoUrl?: string;
  appLogoUrl?: string;
  openingAnimationUrl?: string;
}

const TOPIC_TITLES: Record<SupportTopic, string> = {
  chat: 'SwariBet 24/7 Support & AI Assistants',
  help: 'Help Centre',
  faqs: 'Frequently Asked Questions',
  contact: 'Contact Support',
  about: 'About SwariBet',
  terms: 'Terms & Conditions',
  privacy: 'Privacy Policy',
  responsible: 'Responsible Gaming',
  close_account: 'Close Account',
  download_app: 'Get the SwariBet App',
};

const SUPPORT_CHANNELS: {
  id: SupportChannelId;
  label: string;
  role: string;
  greeting: string;
}[] = [
  {
    id: 'admin',
    label: 'Live Support',
    role: 'Admin Support Desk',
    greeting:
      'Jambo! Message our live Support Desk here — our administrator replies directly in this thread.',
  },
  {
    id: 'odds',
    label: 'Leo · Odds AI',
    role: 'Sports & Bet Settlement AI',
    greeting:
      'Hi! I am Leo, your Odds & Tickets assistant. Ask me about 1X2, multibets, match start/end schedules, or Jackpots.',
  },
  {
    id: 'mpesa',
    label: 'Amani · M-Pesa AI',
    role: 'M-Pesa & Bonus AI',
    greeting:
      'Jambo! I am Amani, your M-Pesa & Wallet specialist. Ask about deposits (from KES 50), withdrawals (from KES 150), or your KES 10 referral reward.',
  },
  {
    id: 'casino',
    label: 'Zuri · Casino AI',
    role: 'Crash & Casino AI',
    greeting:
      'Hey! I am Zuri. Ask me how Aviator, JetX, Slots, Mines, Roulette, or Blackjack rounds settle into your KES wallet.',
  },
];

function makeMsgId(): string {
  return `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export const SupportModal: React.FC<SupportModalProps> = ({
  topic,
  onClose,
  onCloseAccount,
  onOpenLogin,
  isLoggedIn = false,
  userId,
  displayName,
  phoneNumber,
  siteName = 'SwariBet',
  logoUrl = '',
  appLogoUrl = '',
  openingAnimationUrl = '',
}) => {
  const [channel, setChannel] = useState<SupportChannelId>('admin');
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<SupportMessageRecord[]>([]);
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const [serverSupportMode, setServerSupportMode] = useState(false);

  const buildSupportAuthHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    try {
      const token = await auth.currentUser?.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch {
      // Ignore token lookup error
    }
    return headers;
  };

  useEffect(() => {
    if (topic !== 'chat') return;
    if (!isLoggedIn || !userId) {
      setMessages([]);
      return;
    }

    const fetchServerThread = async () => {
      try {
        const headers = await buildSupportAuthHeaders();
        const res = await fetch('/api/support/thread', { headers });
        if (!res.ok) return;
        const json = await safeParseJson<{
          ok?: boolean;
          thread?: { messages?: SupportMessageRecord[] };
        }>(res);
        if (json?.ok && Array.isArray(json.thread?.messages)) {
          setMessages(json.thread.messages);
        }
      } catch {
        // Non-fatal
      }
    };

    if (serverSupportMode) {
      void fetchServerThread();
      const id = window.setInterval(() => {
        void fetchServerThread();
      }, 4500);
      return () => window.clearInterval(id);
    }

    const threadId = `user_${userId}`;
    const threadPath = `supportThreads/${threadId}`;
    const unsub = onSnapshot(
      doc(db, 'supportThreads', threadId),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as { messages?: SupportMessageRecord[] };
          if (Array.isArray(data.messages)) {
            setMessages(data.messages);
          }
        } else {
          setMessages([]);
        }
      },
      (error) => {
        if (isDegradableFirestoreError(error)) {
          setServerSupportMode(true);
          void fetchServerThread();
          return;
        }
        handleFirestoreError(error, OperationType.GET, threadPath);
      }
    );
    return () => unsub();
  }, [topic, isLoggedIn, userId, serverSupportMode]);

  if (!topic) return null;

  const activeMeta = SUPPORT_CHANNELS.find((c) => c.id === channel) || SUPPORT_CHANNELS[0];
  const channelMessages = messages.filter((m) => m.channel === channel);

  const persistThreadMessages = async (
    nextMessages: SupportMessageRecord[],
    markUnreadForAdmin: boolean
  ) => {
    if (!isLoggedIn || !userId) return;
    if (serverSupportMode) return;
    const threadId = `user_${userId}`;
    const threadRef = doc(db, 'supportThreads', threadId);
    const nowIso = new Date().toISOString();
    const bounded = nextMessages.slice(-80);
    const safeName = (displayName || 'SwariBet Player').trim().slice(0, 80) || 'SwariBet Player';
    const safePhone = (phoneNumber || '').trim().slice(0, 16);

    try {
      const existing = await getDoc(threadRef);
      if (!existing.exists()) {
        await setDoc(threadRef, {
          threadId,
          ownerUid: userId,
          displayName: safeName,
          ...(safePhone ? { phoneNumber: safePhone } : {}),
          unreadForAdmin: markUnreadForAdmin,
          updatedAtIso: nowIso,
          messages: bounded,
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(threadRef, {
          displayName: safeName,
          ...(safePhone ? { phoneNumber: safePhone } : {}),
          unreadForAdmin: markUnreadForAdmin,
          updatedAtIso: nowIso,
          messages: bounded,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      if (isDegradableFirestoreError(err)) {
        setServerSupportMode(true);
        throw err;
      }
      throw err;
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim().slice(0, 1200);
    if (!trimmed || sending) return;

    if (channel === 'admin' && (!isLoggedIn || !userId)) {
      setChatError('Sign in to send messages to Live Admin Support and receive saved replies.');
      return;
    }

    setChatError(null);
    setSending(true);
    const nowIso = new Date().toISOString();
    const userMsg: SupportMessageRecord = {
      id: makeMsgId(),
      sender: 'user',
      channel,
      text: trimmed,
      createdAtIso: nowIso,
    };
    const withUserMsg = [...messages, userMsg].slice(-80);

    try {
      if (channel === 'admin') {
        if (serverSupportMode) {
          const headers = await buildSupportAuthHeaders();
          const res = await fetch('/api/support/message', {
            method: 'POST',
            headers,
            body: JSON.stringify({ channel: 'admin', text: trimmed }),
          });
          const json = await safeParseJson<{
            ok?: boolean;
            error?: string;
            thread?: { messages?: SupportMessageRecord[] };
          }>(res);
          if (res.ok && json?.ok && Array.isArray(json.thread?.messages)) {
            setMessages(json.thread.messages);
            setChatInput('');
            return;
          }
          setChatError(json?.error || 'Could not send message.');
          return;
        }
        try {
          await persistThreadMessages(withUserMsg, true);
          setMessages(withUserMsg);
          setChatInput('');
          return;
        } catch (err) {
          if (isDegradableFirestoreError(err)) {
            const headers = await buildSupportAuthHeaders();
            const res = await fetch('/api/support/message', {
              method: 'POST',
              headers,
              body: JSON.stringify({ channel: 'admin', text: trimmed }),
            });
            const json = await safeParseJson<{
              ok?: boolean;
              error?: string;
              thread?: { messages?: SupportMessageRecord[] };
            }>(res);
            if (res.ok && json?.ok && Array.isArray(json.thread?.messages)) {
              setMessages(json.thread.messages);
              setChatInput('');
              return;
            }
          }
          throw err;
        }
      }

      // Optimistically show user message in chat window
      setMessages(withUserMsg);
      setChatInput('');

      const history = withUserMsg
        .filter((m) => m.channel === channel)
        .slice(-8)
        .map((m) => ({ sender: m.sender, text: m.text }));

      const res = await fetch('/api/support/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel,
          text: trimmed,
          history,
        }),
      });
      const data = await safeParseJson<{
        ok?: boolean;
        replyText?: string;
        agentName?: string;
        error?: string;
      }>(res);

      if (!res.ok || !data?.ok || !data.replyText) {
        if (isLoggedIn && userId) {
          await persistThreadMessages(withUserMsg, false).catch(() => {});
        }
        setChatError(data?.error || 'AI assistant is currently unavailable.');
        return;
      }

      const aiMsg: SupportMessageRecord = {
        id: makeMsgId(),
        sender: 'ai',
        channel,
        agentName: data.agentName || activeMeta.label,
        text: data.replyText,
        createdAtIso: new Date().toISOString(),
      };
      const withAiReply = [...withUserMsg, aiMsg].slice(-80);
      setMessages(withAiReply);
      if (isLoggedIn && userId) {
        await persistThreadMessages(withAiReply, false).catch((err) => {
          if (!isDegradableFirestoreError(err)) {
            throw err;
          }
        });
      }
    } catch (err) {
      if (isLoggedIn && userId && !isDegradableFirestoreError(err)) {
        try {
          handleFirestoreError(err, OperationType.WRITE, `supportThreads/user_${userId}`);
        } catch {
          setChatError('Could not deliver message right now.');
        }
      } else if (!isDegradableFirestoreError(err)) {
        setChatError('Network error sending message.');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={TOPIC_TITLES[topic]}
      className="fixed inset-0 z-50 bg-[#071426]/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
    >
      <div className="sb-card-3d w-full max-w-lg rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#30445F] dark:bg-[#071426]/50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {topic === 'chat' && <MessageSquare className="w-4 h-4 text-[#A3F500]" />}
            {topic === 'download_app' && <Smartphone className="w-4 h-4 text-[#A3F500]" />}
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {TOPIC_TITLES[topic]}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-slate-500 dark:text-[#AAB6C8] hover:bg-slate-100 dark:hover:bg-[#172A42] hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 text-xs text-slate-600 dark:text-[#AAB6C8] leading-relaxed overflow-y-auto space-y-3">
          {topic === 'chat' && (
            <div className="flex flex-col gap-3">
              {/* Channel Switcher: Live Admin + 3 AI Specialists */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {SUPPORT_CHANNELS.map((ch) => {
                  const active = ch.id === channel;
                  const Icon = ch.id === 'admin' ? Headset : Bot;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        setChannel(ch.id);
                        setChatError(null);
                      }}
                      className={`px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#A3F500] border-[#A3F500] text-[#071426] font-extrabold shadow-sm shadow-[#A3F500]/25'
                          : 'bg-slate-50 dark:bg-[#071426] border-slate-200 dark:border-[#30445F] text-slate-700 dark:text-[#AAB6C8] hover:border-[#A3F500]/60 dark:hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-1 font-bold text-[11px] truncate">
                        <Icon className="w-3 h-3 shrink-0" />
                        <span className="truncate">{ch.label}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="text-[11px] text-slate-500 dark:text-[#64748B]">
                Active desk: <strong className="text-slate-800 dark:text-white">{activeMeta.role}</strong>
              </div>

              {channel === 'admin' && !isLoggedIn && (
                <div className="px-3 py-2.5 rounded-xl bg-[#FFB020]/10 border border-[#FFB020]/35 flex items-center justify-between gap-2 text-xs text-amber-700 dark:text-[#FFB020]">
                  <span>Sign in to chat live with Admin Support, or pick an AI desk above.</span>
                  {onOpenLogin && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenLogin();
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#A3F500] hover:bg-[#B4FF26] text-[#071426] font-extrabold whitespace-nowrap cursor-pointer"
                    >
                      Sign In
                    </button>
                  )}
                </div>
              )}

              {chatError && (
                <div className="px-3 py-2 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/35 text-[#EF4444] text-xs font-medium">
                  {chatError}
                </div>
              )}

              <div className="space-y-2.5 max-h-64 min-h-[160px] overflow-y-auto pr-1 rounded-xl bg-slate-50 dark:bg-[#071426] p-3 border border-slate-200/70 dark:border-[#30445F]">
                <div className="p-3 rounded-xl max-w-[88%] bg-white dark:bg-[#14243A] border border-slate-200 dark:border-[#30445F] text-slate-800 dark:text-white">
                  <div className="text-[10px] font-bold text-[#A3F500] mb-0.5">
                    {activeMeta.label}
                  </div>
                  <p>{activeMeta.greeting}</p>
                </div>

                {channelMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`p-3 rounded-xl max-w-[88%] ${
                      m.sender === 'user'
                        ? 'ml-auto bg-[#A3F500] text-[#071426] font-semibold'
                        : 'bg-white dark:bg-[#14243A] border border-slate-200 dark:border-[#30445F] text-slate-800 dark:text-white'
                    }`}
                  >
                    {m.sender !== 'user' && (
                      <div className="text-[10px] font-bold text-[#FFB020] mb-0.5">
                        {m.agentName || activeMeta.label}
                      </div>
                    )}
                    <p className="whitespace-pre-wrap">{m.text}</p>
                  </div>
                ))}
              </div>

              <form onSubmit={handleSendChat} className="flex items-center gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={`Message ${activeMeta.label}...`}
                  className="sb-input flex-1 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#A3F500]"
                />
                <button
                  type="submit"
                  disabled={sending || !chatInput.trim()}
                  className="sb-btn-lime px-3.5 py-2.5 rounded-lg disabled:opacity-50 font-extrabold inline-flex items-center gap-1 cursor-pointer"
                >
                  {sending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>{sending ? 'Sending' : 'Send'}</span>
                </button>
              </form>
            </div>
          )}

          {topic === 'faqs' && (
            <div className="space-y-3">
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">
                  How do I claim the Welcome Bonus?
                </p>
                <p>New clients unlock a one-time 100% match up to KES 10,000 on their first M-Pesa deposit.</p>
              </div>
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">
                  How do referrals work?
                </p>
                <p>Share your invite code from Profile — you and your friend each receive KES 10 immediately on signup.</p>
              </div>
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">
                  How are bets &amp; jackpots settled?
                </p>
                <p>Bets and jackpots wait for each game&apos;s real start and finish time and settle after the final whistle.</p>
              </div>
            </div>
          )}

          {topic === 'help' && (
            <div className="space-y-2.5">
              <p>
                Need help with M-Pesa deposits, bet verification, or casino rounds? Open{' '}
                <strong className="text-slate-900 dark:text-white">Live Support</strong> or chat with our Odds, M-Pesa, and Casino AI specialists 24/7.
              </p>
              <p>
                Email us anytime at{' '}
                <a
                  href="mailto:support@swaribet.shop"
                  className="font-semibold text-[#00B8FF] hover:underline"
                >
                  support@swaribet.shop
                </a>
                .
              </p>
            </div>
          )}

          {topic === 'contact' && (
            <div className="space-y-2.5">
              <p>
                Use our 24/7 Live Support Chat to reach an administrator directly or speak instantly with our specialized Odds, M-Pesa, and Casino AI desks.
              </p>
              <p>
                Support Email:{' '}
                <a
                  href="mailto:support@swaribet.shop"
                  className="font-semibold text-[#00B8FF] hover:underline"
                >
                  support@swaribet.shop
                </a>
              </p>
            </div>
          )}

          {topic === 'about' && (
            <div className="space-y-2.5">
              <p>
                SwariBet delivers pre-match &amp; live sports betting, Daily &amp; Mega Jackpots, Virtuals, and all 42+ live registered Casino &amp; Instant games (Aviator Crash, Video &amp; Fruit Slots, Roulette, Blackjack, Baccarat, Plinko, Mines, Dice, Limbo, Neon Keno 80, Hi-Lo Streak, Golden Coin Flip, Mega Wheel, Safari Gold Scratch Cards, and Video Poker) with instant M-PESA settlement.
              </p>
              <p>
                Licensed and regulated by the Betting Control and Licensing Board of Kenya (<strong className="font-mono text-slate-900 dark:text-white">BCLB 42098</strong>).
              </p>
              <p>
                Official support desk:{' '}
                <a
                  href="mailto:support@swaribet.shop"
                  className="font-semibold text-[#00B8FF] hover:underline"
                >
                  support@swaribet.shop
                </a>
              </p>
            </div>
          )}

          {topic === 'terms' && (
            <div className="space-y-2">
              <p>
                Participants must be 18 years or older and reside in a jurisdiction where online wagering is permitted. All Sportsbook markets, Jackpots, Virtuals, Crash games, Video &amp; Fruit Slots, Roulette, Blackjack, Baccarat, Plinko, Mines, Dice, Limbo, Keno, Hi-Lo, Coin Flip, Mega Wheel, Scratch Cards, and Video Poker games hosted on SwariBet are officially registered, live, and governed by the Betting Control and Licensing Board of Kenya (<strong className="font-mono text-slate-900 dark:text-white">BCLB 42098</strong>).
              </p>
            </div>
          )}

          {topic === 'privacy' && (
            <p>
              Your M-PESA phone number, account profile, and SwariBet Sportsbook &amp; Casino game history (BCLB 42098) are encrypted and used strictly for account verification, instant payouts, and regulatory compliance.
            </p>
          )}

          {topic === 'responsible' && (
            <p>
              Licensed and regulated by the Betting Control and Licensing Board of Kenya (<strong className="font-mono text-slate-900 dark:text-white">BCLB 42098</strong>). Gambling can be addictive—please play responsibly across all Sportsbook and Casino games. Play within your personal budget or message Live Support or email{' '}
              <a
                href="mailto:support@swaribet.shop"
                className="font-semibold text-[#00B8FF] hover:underline"
              >
                support@swaribet.shop
              </a>{' '}
              for self-exclusion assistance.
            </p>
          )}

          {topic === 'download_app' && (
            <div className="space-y-3">
              <p>
                Add this App directly to your Android, iOS, or desktop home screen for fast full-screen betting:
              </p>
              <PWAInstallButton
                variant="modal"
                siteName={siteName}
                logoUrl={logoUrl}
                appLogoUrl={appLogoUrl}
                openingAnimationUrl={openingAnimationUrl}
              />
              <ul className="list-disc pl-5 space-y-1">
                <li><strong className="text-slate-900 dark:text-white">Chrome / Android / Desktop:</strong> Tap App above or open browser menu (⋮) → &ldquo;Add to Home screen&rdquo;.</li>
                <li><strong className="text-slate-900 dark:text-white">Safari / iOS:</strong> Tap Share → &ldquo;Add to Home Screen&rdquo;.</li>
              </ul>
            </div>
          )}

          {topic === 'close_account' && (
            <div className="space-y-3">
              <p>
                Closing or pausing your SwariBet session signs you out of this device immediately. Reach out in Live Support or email{' '}
                <a
                  href="mailto:support@swaribet.shop"
                  className="font-semibold text-[#00B8FF] hover:underline"
                >
                  support@swaribet.shop
                </a>{' '}
                for permanent account closure.
              </p>
              {onCloseAccount && (
                <button
                  type="button"
                  onClick={() => {
                    onCloseAccount();
                    onClose();
                  }}
                  className="px-4 py-2 rounded-lg bg-[#EF4444] hover:bg-red-600 text-white font-semibold cursor-pointer"
                >
                  Sign Out &amp; Pause Session
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
