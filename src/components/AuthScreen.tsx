import React, { useState } from 'react';
import {
  AlertCircle,
  GitBranch,
  KeyRound,
  Languages,
  Lock,
  LogIn,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { AVATAR_COLORS, AVATAR_EMOJIS, DEFAULT_BRANCH, DEFAULT_LANG_FOLDER } from '../types/models';
import { useWorkspace } from '../context/WorkspaceContext';

type AuthTab = 'login' | 'register_member' | 'register_admin';

export const AuthScreen: React.FC = () => {
  const { login, registerAdmin, registerMember } = useWorkspace();

  const [tab, setTab] = useState<AuthTab>('login');
  const [nickname, setNickname] = useState('');
  const [password, setPassword] = useState('');
  const [githubRepoUrl, setGithubRepoUrl] = useState('');
  const [projectName, setProjectName] = useState('');
  const [branch, setBranch] = useState(DEFAULT_BRANCH);
  const [langFolder, setLangFolder] = useState(DEFAULT_LANG_FOLDER);
  const [githubToken, setGithubToken] = useState('');
  const [avatarEmoji, setAvatarEmoji] = useState('🦊');
  const [avatarColor, setAvatarColor] = useState('#38BDF8');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (tab === 'login') {
        await login(nickname, password);
      } else if (tab === 'register_member') {
        await registerMember({
          nickname,
          password,
          githubRepoUrl,
          avatarColor,
          avatarEmoji,
        });
      } else {
        await registerAdmin({
          nickname,
          password,
          projectName,
          githubRepoUrl,
          branch,
          langFolder,
          githubToken,
          avatarColor,
          avatarEmoji,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Неизвестная ошибка авторизации');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slatebg px-4 py-10">
      <div className="grid w-full max-w-4xl grid-cols-1 overflow-hidden rounded-2xl border border-outline bg-surface shadow-2xl lg:grid-cols-12">
        {/* Left brand panel */}
        <div className="flex flex-col justify-between border-b border-outline bg-surfacelow p-8 lg:col-span-5 lg:border-b-0 lg:border-r">
          <div>
            <div className="inline-flex items-center gap-2.5 rounded-xl border border-skyaccent/30 bg-skycontainer/40 px-3 py-1.5 text-skyaccent">
              <Languages className="h-5 w-5" />
              <span className="font-display text-sm font-bold tracking-wide">MobileTranslit Web</span>
            </div>

            <h1 className="mt-6 font-display text-3xl font-bold leading-tight text-slate-50">
              Командная локализация игр на ПК
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-400">
              Единая база Cloud Firestore с Android-приложением. Входите под своим аккаунтом или
              присоединяйтесь к закрытому GitHub-репозиторию команды.
            </p>

            <div className="mt-8 space-y-3.5 text-xs text-slate-300">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 rounded-lg bg-surface p-1.5 text-skyaccent">
                  <Lock className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-semibold text-slate-100">Закрытые проекты по ссылке</p>
                  <p className="text-slate-400">
                    Никакого публичного каталога — участники подключаются только по точной ссылке на
                    GitHub-репозиторий.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="mt-0.5 rounded-lg bg-surface p-1.5 text-emeraldaccent">
                  <GitBranch className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-semibold text-slate-100">Прямая синхронизация с GitHub</p>
                  <p className="text-slate-400">
                    Атомарные коммиты, откат строк и коммитов, массовая замена и проверка игровых
                    тегов.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="mt-0.5 rounded-lg bg-surface p-1.5 text-amberaccent">
                  <KeyRound className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-semibold text-slate-100">Совместимость с Android (SHA-256)</p>
                  <p className="text-slate-400">
                    Один логин, пароль, #ID, задачи, глоссарий и черновики между ПК и смартфоном.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 border-t border-outline/60 pt-4 text-[11px] text-slate-500">
            Горячие клавиши: <span className="font-mono-code text-slate-300">Ctrl+Enter</span> —
            сохранить • <span className="font-mono-code text-slate-300">Alt+T</span> — техническая •{' '}
            <span className="font-mono-code text-slate-300">Alt+E</span> — на редактуру
          </div>
        </div>

        {/* Right auth form */}
        <div className="p-8 lg:col-span-7">
          {/* Mode selector */}
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-surfacelow p-1">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2.5 text-xs font-semibold transition ${
                tab === 'login'
                  ? 'bg-skyaccent text-slate-950 shadow'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <LogIn className="h-3.5 w-3.5" />
              Вход
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register_member');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2.5 text-xs font-semibold transition ${
                tab === 'register_member'
                  ? 'bg-skyaccent text-slate-950 shadow'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Участник
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register_admin');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2.5 text-xs font-semibold transition ${
                tab === 'register_admin'
                  ? 'bg-skyaccent text-slate-950 shadow'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Владелец
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Никнейм</label>
                <input
                  type="text"
                  required
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="translator_pro"
                  autoComplete="username"
                  className="w-full rounded-xl border border-outline bg-surfacelow px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-skyaccent focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Пароль</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={tab === 'login' ? '••••••••' : 'Минимум 6 символов'}
                  autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                  className="w-full rounded-xl border border-outline bg-surfacelow px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-skyaccent focus:outline-none"
                />
              </div>
            </div>

            {tab !== 'login' && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Точная ссылка на GitHub-репозиторий *
                  </label>
                  <input
                    type="text"
                    required
                    value={githubRepoUrl}
                    onChange={(e) => setGithubRepoUrl(e.target.value)}
                    placeholder="https://github.com/owner/game-localization"
                    className="w-full rounded-xl border border-outline bg-surfacelow px-3.5 py-2.5 font-mono-code text-xs text-slate-100 placeholder:text-slate-500 focus:border-skyaccent focus:outline-none"
                  />
                  {tab === 'register_member' && (
                    <p className="mt-1 text-[11px] text-slate-400">
                      Введите точную ссылку репозитория, уже подключённого администратором. Вы
                      получите роль <span className="text-skyaccent font-semibold">Переводчик</span>.
                    </p>
                  )}
                </div>

                {tab === 'register_admin' && (
                  <div className="space-y-3 rounded-xl border border-outline bg-surfacelow/60 p-4">
                    <p className="text-xs font-semibold text-skyaccent">
                      Настройки нового проекта (вы станете Главным администратором)
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">
                          Название проекта
                        </label>
                        <input
                          type="text"
                          value={projectName}
                          onChange={(e) => setProjectName(e.target.value)}
                          placeholder="Моя игра RU"
                          className="w-full rounded-lg border border-outline bg-surfacelow px-3 py-2 text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">Ветка</label>
                        <input
                          type="text"
                          value={branch}
                          onChange={(e) => setBranch(e.target.value)}
                          placeholder="main"
                          className="w-full rounded-lg border border-outline bg-surfacelow px-3 py-2 font-mono-code text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">
                          Папка локализации
                        </label>
                        <input
                          type="text"
                          value={langFolder}
                          onChange={(e) => setLangFolder(e.target.value)}
                          placeholder="lang"
                          className="w-full rounded-lg border border-outline bg-surfacelow px-3 py-2 font-mono-code text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">
                        GitHub Personal Access Token (для коммитов и приватных репо)
                      </label>
                      <input
                        type="password"
                        value={githubToken}
                        onChange={(e) => setGithubToken(e.target.value)}
                        placeholder="ghp_... или github_pat_..."
                        className="w-full rounded-lg border border-outline bg-surfacelow px-3 py-2 font-mono-code text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {/* Avatar customization */}
                <div className="rounded-xl border border-outline bg-surfacelow/50 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-300">Аватар профиля</span>
                    <div
                      className="flex h-9 w-9 items-center justify-center rounded-full text-lg shadow-inner"
                      style={{ backgroundColor: `${avatarColor}30`, border: `2px solid ${avatarColor}` }}
                    >
                      {avatarEmoji}
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {AVATAR_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setAvatarEmoji(em)}
                        className={`flex h-8 w-8 items-center justify-center rounded-lg text-base transition ${
                          avatarEmoji === em
                            ? 'bg-skyaccent/25 ring-2 ring-skyaccent'
                            : 'bg-surface hover:bg-surfacevar'
                        }`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {AVATAR_COLORS.map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setAvatarColor(col)}
                        className={`h-6 w-6 rounded-full transition ${
                          avatarColor === col ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-surfacelow' : ''
                        }`}
                        style={{ backgroundColor: col }}
                        aria-label={`Выбрать цвет ${col}`}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-coralaccent/40 bg-coralcontainer/40 px-3.5 py-2.5 text-xs text-coraltext">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-skyaccent px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-sky-300 disabled:opacity-50"
            >
              {tab === 'login' ? (
                <>
                  <LogIn className="h-4 w-4" />
                  {busy ? 'Выполняется вход...' : 'Войти в аккаунт'}
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" />
                  {busy
                    ? 'Создание аккаунта...'
                    : tab === 'register_admin'
                      ? 'Создать проект и стать Администратором'
                      : 'Зарегистрироваться и присоединиться'}
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
