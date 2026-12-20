import React, { useEffect, useRef } from 'react';
import type { User } from 'firebase/auth';
import {
  enablePushNotifications,
  getBrowserNotificationPermission,
} from '../utils/fcmPush';
import { requestAppNotificationPermission } from '../utils/notifications';

interface NotificationOptInPromptProps {
  firebaseUser: User | null;
  siteName?: string;
  logoUrl?: string;
  appLogoUrl?: string;
  brandVersion?: string;
  activeSection?: string;
  onPermissionChange?: (granted: boolean) => void;
}

function isRunningInCrossOriginIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

/**
 * Headless auto-notification initializer (no blocking popup modal).
 * - When browser permission is already granted, silently registers SW & syncs FCM token.
 * - When permission is default outside a cross-origin iframe, requests automatically on load
 *   and once on the first user gesture for browsers that require a gesture.
 * - Never renders a modal/overlay.
 */
export const NotificationOptInPrompt: React.FC<NotificationOptInPromptProps> = ({
  firebaseUser,
  onPermissionChange,
}) => {
  const syncedUidRef = useRef<string | null>(null);
  const autoRequestedRef = useRef(false);
  const gestureAttachedRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const perm = getBrowserNotificationPermission();
    if (perm === 'unsupported') {
      onPermissionChange?.(false);
      return;
    }

    const syncGranted = async () => {
      onPermissionChange?.(true);
      if (firebaseUser && syncedUidRef.current !== firebaseUser.uid) {
        syncedUidRef.current = firebaseUser.uid;
        await enablePushNotifications({ user: firebaseUser }).catch(() => {});
      }
    };

    if (perm === 'granted') {
      void syncGranted();
      return;
    }

    if (perm === 'denied') {
      onPermissionChange?.(false);
      return;
    }

    if (isRunningInCrossOriginIframe()) {
      return;
    }

    const tryAutoEnable = async () => {
      if (autoRequestedRef.current) return;
      autoRequestedRef.current = true;
      try {
        if (firebaseUser) {
          const res = await enablePushNotifications({ user: firebaseUser });
          const after = getBrowserNotificationPermission();
          if (after === 'granted') {
            syncedUidRef.current = firebaseUser.uid;
            onPermissionChange?.(true);
          } else if (!res.ok) {
            onPermissionChange?.(false);
          }
          return;
        }
        const nextPerm = await requestAppNotificationPermission();
        if (nextPerm === 'granted') {
          onPermissionChange?.(true);
        }
      } catch {
        // Silently ignore browser gesture restrictions
      }
    };

    // Attempt automatically once shortly after load
    const timer = window.setTimeout(() => {
      void tryAutoEnable();
    }, 600);

    // Fallback: attach a one-time passive user-gesture listener for browsers requiring interaction
    if (!gestureAttachedRef.current) {
      gestureAttachedRef.current = true;
      const onFirstGesture = () => {
        const cur = getBrowserNotificationPermission();
        if (cur === 'granted') {
          void syncGranted();
        } else if (cur === 'default') {
          autoRequestedRef.current = false;
          void tryAutoEnable();
        }
        window.removeEventListener('pointerdown', onFirstGesture);
        window.removeEventListener('keydown', onFirstGesture);
      };
      window.addEventListener('pointerdown', onFirstGesture, { passive: true, once: true });
      window.addEventListener('keydown', onFirstGesture, { passive: true, once: true });
      return () => {
        window.clearTimeout(timer);
        window.removeEventListener('pointerdown', onFirstGesture);
        window.removeEventListener('keydown', onFirstGesture);
        gestureAttachedRef.current = false;
      };
    }

    return () => window.clearTimeout(timer);
  }, [firebaseUser, onPermissionChange]);

  // Re-sync silently when user returns to tab after changing browser permissions
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncOnFocus = () => {
      const next = getBrowserNotificationPermission();
      if (next === 'granted') {
        onPermissionChange?.(true);
        if (firebaseUser && syncedUidRef.current !== firebaseUser.uid) {
          syncedUidRef.current = firebaseUser.uid;
          void enablePushNotifications({ user: firebaseUser }).catch(() => {});
        }
      }
    };
    window.addEventListener('focus', syncOnFocus);
    document.addEventListener('visibilitychange', syncOnFocus);
    return () => {
      window.removeEventListener('focus', syncOnFocus);
      document.removeEventListener('visibilitychange', syncOnFocus);
    };
  }, [firebaseUser, onPermissionChange]);

  return null;
};
