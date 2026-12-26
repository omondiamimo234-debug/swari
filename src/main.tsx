import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { installGlobalApiFetchBridge } from './utils/apiConfig.ts';
import './index.css';

installGlobalApiFetchBridge();

if (import.meta.env.DEV && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => {
      for (const reg of regs) {
        void reg.unregister();
      }
    })
    .catch(() => {});
} else if (import.meta.env.PROD) {
  let reloadingForSwUpdate = false;
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloadingForSwUpdate) return;
      reloadingForSwUpdate = true;
      window.location.reload();
    });
  }
  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      void registration.update();
      const checkUpdate = () => {
        void registration.update().catch(() => {});
      };
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            checkUpdate();
          }
        });
      }
      window.setInterval(checkUpdate, 60_000);
    },
  });
}

const rootEl = document.getElementById('root');

function showFatalRecovery(message: string) {
  if (!rootEl) return;
  rootEl.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.style.cssText =
    'min-height:100vh;display:flex;align-items:center;justify-content:center;background:#071426;color:#FFFFFF;font-family:system-ui,sans-serif;padding:24px;';
  const card = document.createElement('div');
  card.style.cssText =
    'max-width:380px;width:100%;background:#101F33;border:1px solid #30445F;border-radius:16px;padding:24px;text-align:center;';
  const title = document.createElement('h1');
  title.style.cssText = 'font-size:18px;font-weight:700;margin:0 0 8px;color:#FFFFFF;';
  title.textContent = 'Connection interrupted';
  const msg = document.createElement('p');
  msg.style.cssText = 'font-size:13px;color:#AAB6C8;margin:0 0 18px;line-height:1.5;';
  msg.textContent = message;
  const btn = document.createElement('button');
  btn.textContent = 'Reload App';
  btn.style.cssText =
    'background:#A3F500;color:#071426;border:none;border-radius:10px;padding:10px 18px;font-weight:800;font-size:13px;cursor:pointer;';
  btn.onclick = () => window.location.reload();
  card.append(title, msg, btn);
  wrap.appendChild(card);
  rootEl.appendChild(wrap);
}

try {
  if (rootEl) {
    createRoot(rootEl).render(
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    );
  }
} catch (err) {
  showFatalRecovery(
    err instanceof Error ? err.message : 'Unable to start app. Please tap Reload.'
  );
}
