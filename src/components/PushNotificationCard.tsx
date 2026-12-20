import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCircle2,
  Loader2,
  Send,
  ShieldAlert,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  DEFAULT_PUSH_PREFERENCES,
  enablePushNotifications,
  fetchMyPushDevices,
  fetchPushPublicConfig,
  getBrowserNotificationPermission,
  getSavedLocalFcmHash,
  MyPushDevice,
  PushCategory,
  PushPreferences,
  PushPublicConfig,
  sendSelfTestPush,
  unsubscribePushNotifications,
  updateMyPushPreferences,
} from '../utils/fcmPush';

const CATEGORY_META: Array<{ key: PushCategory; label: string; desc: string }> = [
  {
    key: 'deposits',
    label: 'Deposits & Wallet',
    desc: 'Verified M-Pesa / SasaPay deposit confirmations.',
  },
  {
    key: 'bets',
    label: 'Bet Status Updates',
    desc: 'Settled tickets, cash outs, and winnings.',
  },
  {
    key: 'account',
    label: 'Account & Security',
    desc: 'Important account updates and verification alerts.',
  },
  {
    key: 'welcome',
    label: 'Welcome Alert',
    desc: 'One-time welcome alert when your account is registered.',
  },
  {
    key: 'announcements',
    label: 'Announcements & Promos',
    desc: 'Admin broadcasts, jackpots, and special match alerts.',
  },
];

interface PushNotificationCardProps {
  isLoggedIn: boolean;
  onRequireLogin: () => void;
  onPermissionChange?: (granted: boolean) => void;
}

export const PushNotificationCard: React.FC<PushNotificationCardProps> = ({
  isLoggedIn,
  onRequireLogin,
  onPermissionChange,
}) => {
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getBrowserNotificationPermission()
  );
  const [config, setConfig] = useState<PushPublicConfig | null>(null);
  const [devices, setDevices] = useState<MyPushDevice[]>([]);
  const [preferences, setPreferences] = useState<PushPreferences>({ ...DEFAULT_PUSH_PREFERENCES });
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [localHash, setLocalHash] = useState<string>(() => getSavedLocalFcmHash());

  const loadState = useCallback(async () => {
    setPermission(getBrowserNotificationPermission());
    setLocalHash(getSavedLocalFcmHash());
    setLoading(true);
    try {
      const pubCfg = await fetchPushPublicConfig();
      setConfig(pubCfg);
      if (isLoggedIn && auth.currentUser) {
        const mine = await fetchMyPushDevices(auth.currentUser);
        if (mine.ok) {
          setDevices(mine.devices);
          setPreferences(mine.preferences);
        }
      } else {
        setDevices([]);
      }
    } finally {
      setLoading(false);
    }
  }, [isLoggedIn]);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const currentDeviceRegistered =
    Boolean(localHash) && devices.some((d) => d.tokenHash === localHash && d.enabled);

  const handleEnable = async () => {
    if (!isLoggedIn || !auth.currentUser) {
      onRequireLogin();
      return;
    }
    setBusyAction('enable');
    setStatusMsg(null);
    const res = await enablePushNotifications({
      user: auth.currentUser,
      preferences,
    });
    setPermission(getBrowserNotificationPermission());
    setLocalHash(getSavedLocalFcmHash());
    onPermissionChange?.(getBrowserNotificationPermission() === 'granted');
    setStatusMsg({ ok: res.ok, text: res.message });
    if (res.ok) {
      const mine = await fetchMyPushDevices(auth.currentUser);
      if (mine.ok) {
        setDevices(mine.devices);
        setPreferences(mine.preferences);
      }
    }
    setBusyAction(null);
  };

  const handleUnsubscribe = async (tokenHashOverride?: string) => {
    if (!isLoggedIn || !auth.currentUser) return;
    setBusyAction(tokenHashOverride || 'unsubscribe');
    setStatusMsg(null);
    const res = await unsubscribePushNotifications(auth.currentUser, tokenHashOverride);
    setLocalHash(getSavedLocalFcmHash());
    setStatusMsg({ ok: res.ok, text: res.message });
    const mine = await fetchMyPushDevices(auth.currentUser);
    if (mine.ok) setDevices(mine.devices);
    setBusyAction(null);
  };

  const handleTogglePreference = async (category: PushCategory) => {
    const nextVal = !preferences[category];
    const nextPrefs = { ...preferences, [category]: nextVal };
    setPreferences(nextPrefs);
    if (!isLoggedIn || !auth.currentUser) return;

    setBusyAction(`pref_${category}`);
    setStatusMsg(null);
    const res = await updateMyPushPreferences(auth.currentUser, { [category]: nextVal });
    if (res.ok && res.preferences) {
      setPreferences(res.preferences);
      setStatusMsg({ ok: true, text: 'Notification preference updated.' });
    } else if (!res.ok) {
      setPreferences(preferences);
      setStatusMsg({ ok: false, text: res.error || 'Could not update preference.' });
    }
    setBusyAction(null);
  };

  const handleTestSelf = async () => {
    if (!isLoggedIn || !auth.currentUser) return;
    setBusyAction('test');
    setStatusMsg(null);
    const res = await sendSelfTestPush(auth.currentUser);
    setStatusMsg({ ok: res.ok, text: res.message });
    setBusyAction(null);
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-5 flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Bell className="w-4 h-4 text-emerald-500" />
            <span>Push Notifications</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Receive verified deposit, bet settlement, and account alerts on Chrome desktop and supported devices.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!currentDeviceRegistered && permission !== 'denied' && permission !== 'unsupported' && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleEnable()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold cursor-pointer min-h-[38px]"
            >
              {busyAction === 'enable' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Bell className="w-3.5 h-3.5" />
              )}
              <span>Enable Notifications</span>
            </button>
          )}
          {currentDeviceRegistered && (
            <>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleTestSelf()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-bold cursor-pointer min-h-[38px] disabled:opacity-60"
              >
                {busyAction === 'test' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Send Test</span>
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleUnsubscribe()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-rose-500/10 hover:border-rose-500/40 text-slate-700 dark:text-slate-200 hover:text-rose-500 text-xs font-semibold cursor-pointer min-h-[38px] disabled:opacity-60"
              >
                <BellOff className="w-3.5 h-3.5" />
                <span>Unsubscribe</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Honest State Notices */}
      {permission === 'denied' && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-800 dark:text-amber-300">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Notifications are currently blocked in your browser. We will not prompt you again. To turn them on later, click the site settings icon beside the address bar and allow Notifications.
          </span>
        </div>
      )}

      {permission === 'unsupported' && (
        <div className="flex items-start gap-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2.5 text-xs text-slate-600 dark:text-slate-300">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>This browser does not support Web Push notifications.</span>
        </div>
      )}

      {config && !config.vapidConfigured && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-800 dark:text-amber-300">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Web Push VAPID public key is pending setup by the site administrator. Device registration will activate once the key is saved.
          </span>
        </div>
      )}

      {statusMsg && (
        <div
          className={`flex items-start gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
            statusMsg.ok
              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
          }`}
        >
          {statusMsg.ok ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          ) : (
            <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Status Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-3 py-2">
          <div className="text-slate-400">Browser Permission</div>
          <div className="font-bold text-slate-900 dark:text-white capitalize mt-0.5">
            {permission}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-3 py-2">
          <div className="text-slate-400">This Device</div>
          <div className="font-bold text-slate-900 dark:text-white mt-0.5">
            {currentDeviceRegistered ? 'Registered' : 'Not registered'}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-3 py-2 col-span-2 sm:col-span-1">
          <div className="text-slate-400">Active Devices</div>
          <div className="font-bold text-slate-900 dark:text-white mt-0.5">
            {loading ? '…' : devices.filter((d) => d.enabled).length}
          </div>
        </div>
      </div>

      {/* Category Preferences */}
      {isLoggedIn && (
        <div className="flex flex-col gap-2">
          <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
            Notification Preferences
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {CATEGORY_META.map((item) => {
              const globalDisabled = config ? !config.categories[item.key] : false;
              const checked = preferences[item.key];
              return (
                <label
                  key={item.key}
                  className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 px-3 py-2.5 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>{item.label}</span>
                      {globalDisabled && (
                        <span className="text-[10px] font-medium text-amber-500">Paused by admin</span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      {item.desc}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={busyAction !== null}
                    onChange={() => void handleTogglePreference(item.key)}
                    className="w-4 h-4 mt-0.5 accent-emerald-600 shrink-0"
                  />
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* Registered Devices List */}
      {isLoggedIn && devices.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
            Your Registered Devices
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
            {devices.map((dev) => {
              const isThis = dev.tokenHash === localHash;
              return (
                <div
                  key={dev.tokenHash}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Smartphone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {dev.deviceLabel}
                        {isThis ? ' (This device)' : ''}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {dev.platform} · Token {dev.tokenSuffix}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleUnsubscribe(dev.tokenHash)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    title="Remove device"
                    aria-label="Remove device"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
