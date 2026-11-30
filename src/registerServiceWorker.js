import { registerSW } from 'virtual:pwa-register';

let deferredPrompt = null;
const installListeners = new Set();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    installListeners.forEach(listener => listener(true));
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    installListeners.forEach(listener => listener(false));
  });
}

export function subscribeToInstallPrompt(callback) {
  installListeners.add(callback);
  callback(Boolean(deferredPrompt));
  return () => installListeners.delete(callback);
}

export async function promptPWAInstall() {
  if (!deferredPrompt) return false;
  try {
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    deferredPrompt = null;
    installListeners.forEach(listener => listener(false));
    return outcome === 'accepted';
  } catch (err) {
    console.warn('PWA install prompt error:', err);
    return false;
  }
}

const UPDATE_PROMPT_BY_LANG = {
  en: 'A new version of CHW Toolkit is available. Reload now to update?',
  hi: 'CHW टूलकिट का नया संस्करण उपलब्ध है। अपडेट करने के लिए अभी रीलोड करें?',
  kn: 'CHW ಟೂಲ್‌ಕಿಟ್‌ನ ಹೊಸ ಆವೃತ್ತಿ ಲಭ್ಯವಿದೆ. ನವೀಕರಿಸಲು ಈಗಲೇ ಮರುಲೋಡ್ ಮಾಡುವುದೇ?',
  mr: 'CHW टूलकिटची नवीन आवृत्ती उपलब्ध आहे. अद्यतनित करण्यासाठी आता रीलोड करायचे का?'
};

export function initPWA() {
  if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          console.info('CHW Toolkit update ready.');
          const lang = (window.localStorage && window.localStorage.getItem('chw_app_language')) || 'en';
          const promptText = UPDATE_PROMPT_BY_LANG[lang] || UPDATE_PROMPT_BY_LANG.en;
          if (typeof window !== 'undefined' && window.confirm(promptText)) {
            updateSW(true);
          }
        },
        onOfflineReady() {
          console.info('CHW Toolkit ready to work offline.');
        }
      });
    } catch (e) {
      console.warn('PWA registration notice:', e);
    }
  }
}
