import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getFirestore, type Firestore } from 'firebase/firestore';

/**
 * ============================================================================
 * КОНФИГУРАЦИЯ FIREBASE ДЛЯ MOBILETRANSLIT WEB
 * ============================================================================
 *
 * Как получить эти значения за 1 минуту:
 * 1. Откройте Firebase Console: https://console.firebase.google.com/
 * 2. Выберите ТОТ ЖЕ проект Firebase, который используется в Android-приложении
 *    MobileTranslit (чтобы веб и Android работали с одной базой Firestore (default)).
 * 3. Нажмите на шестерёнку (Настройки проекта / Project settings) -> вкладка "Общие".
 * 4. В разделе "Ваши приложения" добавьте веб-приложение (иконка </> Web),
 *    если его ещё нет, и скопируйте поля из объекта firebaseConfig ниже.
 * 5. Сохраните файл и выполните `npm run build` (или закоммитьте в main для GitHub Pages).
 *
 * ВАЖНО:
 * - Используется стандартная база Cloud Firestore `(default)` без кастомного имени.
 * - Эти ключи безопасны для публикации в клиентском коде на GitHub Pages;
 *   доступ к данным контролируется правилами безопасности Firestore (firestore.rules).
 */
export const firebaseConfig = {
  apiKey: "AIzaSyBJ_eqwUHmn3q0p9NR9_O0C13Qhp0JKQSA",
  authDomain: "mobiletranslit.firebaseapp.com",
  projectId: "mobiletranslit",
  storageBucket: "mobiletranslit.firebasestorage.app",
  messagingSenderId: "771358365641",
  appId: "1:771358365641:web:014cdb65f5740d30017a18",
  measurementId: "G-20PEW0K4YY"
};

const LOCAL_OVERRIDE_KEY = 'mobiletranslit_firebase_config_override';

export interface FirebaseConfigValues {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export function getEffectiveFirebaseConfig(): FirebaseConfigValues {
  try {
    const saved = localStorage.getItem(LOCAL_OVERRIDE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<FirebaseConfigValues>;
      if (parsed.apiKey && parsed.projectId && parsed.appId) {
        return {
          apiKey: parsed.apiKey.trim(),
          authDomain: (parsed.authDomain || `${parsed.projectId}.firebaseapp.com`).trim(),
          projectId: parsed.projectId.trim(),
          storageBucket: (parsed.storageBucket || `${parsed.projectId}.firebasestorage.app`).trim(),
          messagingSenderId: (parsed.messagingSenderId || '').trim(),
          appId: parsed.appId.trim(),
        };
      }
    }
  } catch {
    // Ignore malformed local override
  }
  return firebaseConfig;
}

export function saveLocalFirebaseConfigOverride(cfg: FirebaseConfigValues): void {
  localStorage.setItem(LOCAL_OVERRIDE_KEY, JSON.stringify(cfg));
}

export function clearLocalFirebaseConfigOverride(): void {
  localStorage.removeItem(LOCAL_OVERRIDE_KEY);
}

export function isFirebaseConfigured(): boolean {
  const cfg = getEffectiveFirebaseConfig();
  return (
    Boolean(cfg.apiKey) &&
    !cfg.apiKey.startsWith('YOUR_') &&
    Boolean(cfg.projectId) &&
    !cfg.projectId.startsWith('YOUR_') &&
    Boolean(cfg.appId) &&
    !cfg.appId.startsWith('YOUR_')
  );
}

let cachedApp: FirebaseApp | null = null;
let cachedDb: Firestore | null = null;

/**
 * Возвращает стандартный инстанс Firebase Cloud Firestore (база `(default)`),
 * полностью совместимый с Android-версией (`Firebase.firestore`).
 */
export function getDb(): Firestore {
  if (cachedDb) return cachedDb;
  if (!isFirebaseConfigured()) {
    throw new Error(
      'Firebase не настроен. Вставьте данные Web App в src/firebaseConfig.ts или введите их на экране настройки.'
    );
  }
  const existing = getApps();
  cachedApp = existing.length > 0 ? existing[0] : initializeApp(getEffectiveFirebaseConfig());
  cachedDb = getFirestore(cachedApp);
  return cachedDb;
}
