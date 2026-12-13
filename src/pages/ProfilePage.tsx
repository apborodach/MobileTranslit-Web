import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  GitBranch,
  Link2,
  LogOut,
  PlusCircle,
  Save,
  Settings,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  AVATAR_COLORS,
  AVATAR_EMOJIS,
  DEFAULT_BRANCH,
  DEFAULT_LANG_FOLDER,
  ROLE_LABELS,
  getUserRoleForRepo,
} from '../types/models';
import { useWorkspace } from '../context/WorkspaceContext';

export const ProfilePage: React.FC = () => {
  const {
    currentUser,
    activeRepo,
    userRepos,
    currentRole,
    ghFilesMap,
    stage1,
    saveProfile,
    switchRepo,
    joinRepoByUrl,
    connectNewRepo,
    saveRepoSettings,
    logout,
  } = useWorkspace();

  const [nickname, setNickname] = useState(currentUser?.nickname ?? '');
  const [statusText, setStatusText] = useState(currentUser?.statusText ?? '');
  const [avatarEmoji, setAvatarEmoji] = useState(currentUser?.avatarEmoji ?? '🦊');
  const [avatarColor, setAvatarColor] = useState(currentUser?.avatarColor ?? '#38BDF8');

  const [joinUrl, setJoinUrl] = useState('');
  const [showNewRepo, setShowNewRepo] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newRepoUrl, setNewRepoUrl] = useState('');
  const [newBranch, setNewBranch] = useState(DEFAULT_BRANCH);
  const [newLangFolder, setNewLangFolder] = useState(DEFAULT_LANG_FOLDER);
  const [newToken, setNewToken] = useState('');

  // Admin settings for active repo
  const [editProjectName, setEditProjectName] = useState('');
  const [editRepoUrl, setEditRepoUrl] = useState('');
  const [editBranch, setEditBranch] = useState('');
  const [editLangFolder, setEditLangFolder] = useState('');
  const [editToken, setEditToken] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (currentUser) {
      setNickname(currentUser.nickname);
      setStatusText(currentUser.statusText);
      setAvatarEmoji(currentUser.avatarEmoji);
      setAvatarColor(currentUser.avatarColor);
    }
  }, [currentUser]);

  useEffect(() => {
    if (activeRepo) {
      setEditProjectName(activeRepo.name);
      setEditRepoUrl(activeRepo.githubRepoUrl);
      setEditBranch(activeRepo.branch);
      setEditLangFolder(activeRepo.langFolder);
      setEditToken('');
    }
  }, [activeRepo]);

  if (!currentUser) return null;

  const runAction = async (fn: () => Promise<void>) => {
    setError(null);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка операции');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="animate-fade-in h-full flex-1 overflow-y-auto bg-slatebg px-6 py-6">
      <div className="mx-auto max-w-5xl space-y-6">
        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-coralaccent/50 bg-coralcontainer/40 px-4 py-3 text-xs text-coraltext">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Top User Hero & Stats */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-outline bg-surface p-6">
          <div className="flex items-center gap-4">
            <div
              className="flex h-16 w-16 items-center justify-center rounded-2xl text-3xl shadow-inner"
              style={{
                backgroundColor: `${currentUser.avatarColor}25`,
                border: `2px solid ${currentUser.avatarColor}`,
              }}
            >
              {currentUser.avatarEmoji}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-bold text-slate-50">
                  @{currentUser.nickname}
                </h1>
                <span className="rounded-lg bg-surfacelow px-2 py-0.5 font-mono-code text-xs font-semibold text-sky-300">
                  #{currentUser.id}
                </span>
                <span className="rounded-full bg-skycontainer px-2.5 py-0.5 text-xs font-bold text-skytext">
                  {ROLE_LABELS[currentRole]}
                </span>
              </div>
              {currentUser.statusText && (
                <p className="mt-1 text-sm text-slate-400">{currentUser.statusText}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {(() => {
              const displayStats =
                ghFilesMap.size > 0
                  ? (stage1.memberStatsByUserId.get(currentUser.id) ?? currentUser.stats)
                  : currentUser.stats;
              return (
                <>
                  <div className="rounded-xl border border-outline bg-surfacelow px-4 py-2.5 text-center">
                    <p className="font-mono-code text-lg font-bold text-skyaccent">
                      {displayStats.translatedCount}
                    </p>
                    <p className="text-[11px] text-slate-400">Переводов</p>
                  </div>
                  <div className="rounded-xl border border-outline bg-surfacelow px-4 py-2.5 text-center">
                    <p className="font-mono-code text-lg font-bold text-emeraldaccent">
                      {displayStats.editedCount}
                    </p>
                    <p className="text-[11px] text-slate-400">Правок</p>
                  </div>
                  <div className="rounded-xl border border-outline bg-surfacelow px-4 py-2.5 text-center">
                    <p className="font-mono-code text-lg font-bold text-amberaccent">
                      {displayStats.commitsCount}
                    </p>
                    <p className="text-[11px] text-slate-400">Коммитов</p>
                  </div>
                </>
              );
            })()}
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-coralaccent/40 bg-coralcontainer/30 px-4 py-3 text-xs font-bold text-coraltext hover:bg-coralaccent hover:text-slate-950"
            >
              <LogOut className="h-4 w-4" />
              Выйти
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Profile Customization */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(() =>
                saveProfile({ newNickname: nickname, avatarColor, avatarEmoji, statusText })
              );
            }}
            className="rounded-2xl border border-outline bg-surface p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <User className="h-5 w-5 text-skyaccent" />
              <h2 className="font-display text-base font-bold text-slate-50">Настройки профиля</h2>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Никнейм</label>
                <input
                  type="text"
                  required
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  className="w-full rounded-xl border border-outline bg-surfacelow px-3.5 py-2 text-sm text-slate-100 focus:border-skyaccent focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Статус</label>
                <input
                  type="text"
                  value={statusText}
                  onChange={(e) => setStatusText(e.target.value)}
                  placeholder="Например: Перевожу диалоги главы 3"
                  className="w-full rounded-xl border border-outline bg-surfacelow px-3.5 py-2 text-sm text-slate-100 focus:border-skyaccent focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs text-slate-400">Эмодзи аватара</label>
                <div className="flex flex-wrap gap-1.5">
                  {AVATAR_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setAvatarEmoji(em)}
                      className={`flex h-8 w-8 items-center justify-center rounded-lg text-base ${
                        avatarEmoji === em
                          ? 'bg-skyaccent/25 ring-2 ring-skyaccent'
                          : 'bg-surfacelow hover:bg-surfacevar'
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs text-slate-400">Цвет аватара</label>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_COLORS.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setAvatarColor(col)}
                      className={`h-6 w-6 rounded-full ${
                        avatarColor === col
                          ? 'ring-2 ring-white ring-offset-2 ring-offset-surface'
                          : ''
                      }`}
                      style={{ backgroundColor: col }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-skyaccent px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-300"
            >
              <Save className="h-4 w-4" />
              Сохранить профиль
            </button>
          </form>

          {/* Repositories & Join/Connect */}
          <div className="rounded-2xl border border-outline bg-surface p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GitBranch className="h-5 w-5 text-skyaccent" />
                <h2 className="font-display text-base font-bold text-slate-50">
                  Мои проекты ({userRepos.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowNewRepo((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg bg-skycontainer px-2.5 py-1 text-xs font-semibold text-sky-200 hover:bg-skyaccent hover:text-slate-950"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                Создать свой
              </button>
            </div>

            {/* Repo List */}
            <div className="space-y-2">
              {userRepos.map((repo) => {
                const isActive = repo.id === activeRepo?.id;
                const rRole = getUserRoleForRepo(currentUser, repo.id);
                return (
                  <button
                    key={repo.id}
                    type="button"
                    onClick={() => void switchRepo(repo.id)}
                    className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                      isActive
                        ? 'border-skyaccent bg-skycontainer/40'
                        : 'border-outline bg-surfacelow/80 hover:border-slate-600'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-100">
                        {repo.name || `${repo.owner}/${repo.repo}`}
                      </p>
                      <p className="truncate font-mono-code text-[11px] text-slate-400">
                        {repo.owner}/{repo.repo} • {repo.branch} • {repo.langFolder}/
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="rounded bg-surface px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                        {ROLE_LABELS[rRole]}
                      </span>
                      {isActive && <CheckCircle2 className="h-4 w-4 text-skyaccent" />}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Join Existing Repo by Exact URL */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await joinRepoByUrl(joinUrl);
                  setJoinUrl('');
                });
              }}
              className="border-t border-outline/70 pt-3.5 space-y-2"
            >
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                <Link2 className="h-3.5 w-3.5 text-skyaccent" />
                Присоединиться к проекту по точной ссылке GitHub
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={joinUrl}
                  onChange={(e) => setJoinUrl(e.target.value)}
                  placeholder="https://github.com/owner/repo"
                  className="flex-1 rounded-xl border border-outline bg-surfacelow px-3 py-2 font-mono-code text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-skyaccent px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-300"
                >
                  Войти
                </button>
              </div>
            </form>

            {/* Connect Own New Repo */}
            {showNewRepo && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await connectNewRepo({
                      projectName: newProjectName,
                      githubRepoUrl: newRepoUrl,
                      branch: newBranch,
                      langFolder: newLangFolder,
                      githubToken: newToken,
                    });
                    setShowNewRepo(false);
                    setNewProjectName('');
                    setNewRepoUrl('');
                    setNewToken('');
                  });
                }}
                className="animate-fade-up rounded-xl border border-skyaccent/40 bg-surfacelow p-3.5 space-y-2.5"
              >
                <p className="text-xs font-bold text-skyaccent">Подключить новый репозиторий (ADMIN)</p>
                <input
                  type="text"
                  required
                  value={newRepoUrl}
                  onChange={(e) => setNewRepoUrl(e.target.value)}
                  placeholder="https://github.com/owner/repo"
                  className="w-full rounded-lg border border-outline bg-surface px-3 py-2 font-mono-code text-xs text-slate-100"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={newProjectName}
                    onChange={(e) => setNewProjectName(e.target.value)}
                    placeholder="Название"
                    className="rounded-lg border border-outline bg-surface px-2.5 py-1.5 text-xs text-slate-100"
                  />
                  <input
                    type="text"
                    value={newBranch}
                    onChange={(e) => setNewBranch(e.target.value)}
                    placeholder="main"
                    className="rounded-lg border border-outline bg-surface px-2.5 py-1.5 font-mono-code text-xs text-slate-100"
                  />
                  <input
                    type="text"
                    value={newLangFolder}
                    onChange={(e) => setNewLangFolder(e.target.value)}
                    placeholder="lang"
                    className="rounded-lg border border-outline bg-surface px-2.5 py-1.5 font-mono-code text-xs text-slate-100"
                  />
                </div>
                <input
                  type="password"
                  value={newToken}
                  onChange={(e) => setNewToken(e.target.value)}
                  placeholder="GitHub Personal Access Token"
                  className="w-full rounded-lg border border-outline bg-surface px-3 py-2 font-mono-code text-xs text-slate-100"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-skyaccent py-2 text-xs font-bold text-slate-950"
                >
                  Зарегистрировать репозиторий
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Admin GitHub Repository Settings */}
        {currentRole === 'ADMIN' && activeRepo && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(() =>
                saveRepoSettings({
                  projectName: editProjectName,
                  githubRepoUrl: editRepoUrl,
                  branch: editBranch,
                  langFolder: editLangFolder,
                  githubToken: editToken,
                })
              );
            }}
            className="rounded-2xl border border-amberaccent/40 bg-surface p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Settings className="h-5 w-5 text-amberaccent" />
                <h2 className="font-display text-base font-bold text-slate-50">
                  Настройки GitHub активного репозитория (Только Администратор)
                </h2>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-ambercontainer px-2.5 py-0.5 text-[11px] font-semibold text-ambertext">
                <ShieldCheck className="h-3.5 w-3.5" />
                ADMIN
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Название проекта</label>
                <input
                  type="text"
                  value={editProjectName}
                  onChange={(e) => setEditProjectName(e.target.value)}
                  className="w-full rounded-xl border border-outline bg-surfacelow px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">URL репозитория</label>
                <input
                  type="text"
                  value={editRepoUrl}
                  onChange={(e) => setEditRepoUrl(e.target.value)}
                  className="w-full rounded-xl border border-outline bg-surfacelow px-3 py-2 font-mono-code text-xs text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Ветка</label>
                <input
                  type="text"
                  value={editBranch}
                  onChange={(e) => setEditBranch(e.target.value)}
                  className="w-full rounded-xl border border-outline bg-surfacelow px-3 py-2 font-mono-code text-xs text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Папка локализации</label>
                <input
                  type="text"
                  value={editLangFolder}
                  onChange={(e) => setEditLangFolder(e.target.value)}
                  className="w-full rounded-xl border border-outline bg-surfacelow px-3 py-2 font-mono-code text-xs text-slate-100"
                />
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label className="mb-1 block text-xs text-slate-400">
                  Новый GitHub Token (оставьте пустым, чтобы сохранить текущий:{' '}
                  {activeRepo.githubToken ? 'настроен ✓' : 'не задан'})
                </label>
                <input
                  type="password"
                  value={editToken}
                  onChange={(e) => setEditToken(e.target.value)}
                  placeholder="ghp_... или github_pat_..."
                  className="w-full rounded-xl border border-outline bg-surfacelow px-3 py-2 font-mono-code text-xs text-slate-100"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amberaccent px-5 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-300"
              >
                <Save className="h-4 w-4" />
                Обновить настройки GitHub
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
