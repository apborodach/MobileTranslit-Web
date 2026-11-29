import React, { useState } from 'react';
import { Database, ExternalLink, KeyRound, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  type FirebaseConfigValues,
  saveLocalFirebaseConfigOverride,
} from '../firebaseConfig';

export const FirebaseSetupScreen: React.FC = () => {
  const [rawSnippet, setRawSnippet] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [authDomain, setAuthDomain] = useState('');
  const [projectId, setProjectId] = useState('');
  const [storageBucket, setStorageBucket] = useState('');
  const [messagingSenderId, setMessagingSenderId] = useState('');
  const [appId, setAppId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const parseSnippet = (text: string) => {
    setRawSnippet(text);
    const extract = (key: string) => {
      const m = text.match(new RegExp(`["']?${key}["']?\\s*:\\s*["']([^"']+)["']`));
      return m ? m[1].trim() : '';
    };
    const ak = extract('apiKey');
    const ad = extract('authDomain');
    const pid = extract('projectId');
    const sb = extract('storageBucket');
    const ms = extract('messagingSenderId');
    const aid = extract('appId');
    if (ak) setApiKey(ak);
    if (ad) setAuthDomain(ad);
    if (pid) setProjectId(pid);
    if (sb) setStorageBucket(sb);
    if (ms) setMessagingSenderId(ms);
    if (aid) setAppId(aid);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!apiKey.trim() || !projectId.trim() || !appId.trim()) {
      setError('Заполните как минимум apiKey, projectId и appId из Firebase Console.');
      return;
    }
    const cfg: FirebaseConfigValues = {
      apiKey: apiKey.trim(),
      authDomain: authDomain.trim() || `${projectId.trim()}.firebaseapp.com`,
      projectId: projectId.trim(),
      storageBucket: storageBucket.trim() || `${projectId.trim()}.firebasestorage.app`,
      messagingSenderId: messagingSenderId.trim(),
      appId: appId.trim(),
    };
    saveLocalFirebaseConfigOverride(cfg);
    window.location.reload();
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slatebg px-4 py-10">
      <div className="w-full max-w-2xl rounded-2xl border border-outline bg-surface p-8 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-skycontainer text-skyaccent">
            <Database className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-50">
              Подключение Firebase Cloud Firestore
            </h1>
            <p className="text-sm text-slate-400">
              Укажите Web App конфигурацию того же проекта Firebase, что и в Android-приложении
            </p>
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-skyaccent/30 bg-skycontainer/30 p-4 text-sm text-sky-100">
          <p className="font-semibold">Постоянная настройка для GitHub Pages:</p>
          <p className="mt-1 text-xs leading-relaxed text-sky-200/90">
            Вставьте поля <code className="font-mono-code text-skyaccent">apiKey</code>,{' '}
            <code className="font-mono-code text-skyaccent">projectId</code>,{' '}
            <code className="font-mono-code text-skyaccent">appId</code> и остальные ключи в файл{' '}
            <code className="rounded bg-surfacelow px-1.5 py-0.5 font-mono-code text-sky-200">
              src/firebaseConfig.ts
            </code>{' '}
            и выполните пуш в ветку <code className="font-mono-code">main</code>. Либо введите их ниже
            прямо сейчас для локального запуска в браузере.
          </p>
          <a
            href="https://console.firebase.google.com/"
            target="_blank"
            rel="noreferrer"
            className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-skyaccent hover:underline"
          >
            Открыть Firebase Console <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        <form onSubmit={handleSave} className="mt-6 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Быстрая вставка объекта firebaseConfig (необязательно)
            </label>
            <textarea
              rows={3}
              value={rawSnippet}
              onChange={(e) => parseSnippet(e.target.value)}
              placeholder={'Вставьте сюда фрагмент const firebaseConfig = { apiKey: "...", projectId: "...", ... } — поля заполнятся автоматически'}
              className="w-full rounded-xl border border-outline bg-surfacelow px-3 py-2 font-mono-code text-xs text-slate-200 placeholder:text-slate-500 focus:border-skyaccent focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">apiKey *</label>
              <input
                type="text"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full rounded-lg border border-outline bg-surfacelow px-3 py-2 font-mono-code text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">projectId *</label>
              <input
                type="text"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                placeholder="my-localization-project"
                className="w-full rounded-lg border border-outline bg-surfacelow px-3 py-2 font-mono-code text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">appId *</label>
              <input
                type="text"
                value={appId}
                onChange={(e) => setAppId(e.target.value)}
                placeholder="1:123456:web:abcdef"
                className="w-full rounded-lg border border-outline bg-surfacelow px-3 py-2 font-mono-code text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">authDomain</label>
              <input
                type="text"
                value={authDomain}
                onChange={(e) => setAuthDomain(e.target.value)}
                placeholder="project-id.firebaseapp.com"
                className="w-full rounded-lg border border-outline bg-surfacelow px-3 py-2 font-mono-code text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">storageBucket</label>
              <input
                type="text"
                value={storageBucket}
                onChange={(e) => setStorageBucket(e.target.value)}
                placeholder="project-id.firebasestorage.app"
                className="w-full rounded-lg border border-outline bg-surfacelow px-3 py-2 font-mono-code text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                messagingSenderId
              </label>
              <input
                type="text"
                value={messagingSenderId}
                onChange={(e) => setMessagingSenderId(e.target.value)}
                placeholder="1234567890"
                className="w-full rounded-lg border border-outline bg-surfacelow px-3 py-2 font-mono-code text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-coralaccent/40 bg-coralcontainer/40 px-3 py-2 text-xs text-coraltext">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-skyaccent px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-sky-300"
          >
            <CheckCircle2 className="h-4 w-4" />
            Сохранить в браузере и подключиться к Firestore (default)
          </button>

          <p className="flex items-center justify-center gap-1.5 text-center text-xs text-slate-500">
            <KeyRound className="h-3.5 w-3.5" />
            Используется стандартная база Firestore (default) с полной совместимостью с Android
          </p>
        </form>
      </div>
    </div>
  );
};
