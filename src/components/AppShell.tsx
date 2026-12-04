import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Bell,
  FileUp,
  GitCommit,
  Languages,
  RefreshCw,
  User,
  Users,
} from 'lucide-react';
import { ROLE_LABELS } from '../types/models';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';

interface AppShellProps {
  onOpenGitSync: () => void;
  onOpenFileManager: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  onOpenGitSync,
  onOpenFileManager,
  children,
}) => {
  const {
    currentUser,
    activeRepo,
    currentRole,
    stage1,
    myPendingEdits,
    myQueuedDeletedFiles,
    isSyncingGitHub,
    gitHubError,
    gitHubWarning,
    refreshFromGitHub,
  } = useWorkspace();
  const { unreadTaskAlerts, notificationPermission, requestBrowserNotifications } = useToast();

  const pendingTotal = myPendingEdits.length + myQueuedDeletedFiles.length;
  const myActiveTasksCount = currentUser
    ? stage1.taskProgressList.filter(
        (tp) => tp.task.assigneeId === currentUser.id && !tp.isCompleted
      ).length
    : 0;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slatebg text-slate-50">
      {/* Top Desktop Header */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-outline bg-surfacelow px-3.5">
        <div className="flex items-center gap-4">
          {/* Brand */}
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-skycontainer text-skyaccent">
              <Languages className="h-4 w-4" />
            </div>
            <div className="hidden sm:flex sm:items-center sm:gap-2">
              <span className="font-display text-sm font-bold tracking-tight text-slate-50">
                MobileTranslit
              </span>
              {activeRepo && (
                <span className="rounded bg-surface px-1.5 py-0.5 font-mono-code text-[10px] text-slate-400">
                  {activeRepo.owner}/{activeRepo.repo}
                </span>
              )}
            </div>
          </div>

          {/* Main Navigation Tabs */}
          <nav className="flex items-center gap-1">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-skyaccent text-slate-950'
                    : 'text-slate-300 hover:bg-surface hover:text-white'
                }`
              }
            >
              <Languages className="h-3.5 w-3.5" />
              Редактор
            </NavLink>

            <NavLink
              to="/team"
              className={({ isActive }) =>
                `relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-skyaccent text-slate-950'
                    : 'text-slate-300 hover:bg-surface hover:text-white'
                }`
              }
            >
              <Users className="h-3.5 w-3.5" />
              Команда и задачи
              {(myActiveTasksCount > 0 || unreadTaskAlerts > 0) && (
                <span className="rounded-full bg-amberaccent px-1.5 py-0.2 font-mono-code text-[10px] font-bold text-slate-950">
                  {unreadTaskAlerts > 0 ? `+${unreadTaskAlerts}` : myActiveTasksCount}
                </span>
              )}
            </NavLink>

            <NavLink
              to="/profile"
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-skyaccent text-slate-950'
                    : 'text-slate-300 hover:bg-surface hover:text-white'
                }`
              }
            >
              <User className="h-3.5 w-3.5" />
              Профиль
            </NavLink>
          </nav>
        </div>

        {/* Right Quick Action Bar */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isSyncingGitHub}
            onClick={() => void refreshFromGitHub()}
            title={
              gitHubError
                ? `Ошибка GitHub: ${gitHubError}`
                : gitHubWarning
                  ? `Предупреждение GitHub: ${gitHubWarning}`
                  : 'Обновить файлы локализации из GitHub'
            }
            className={`relative inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all duration-200 active:scale-[0.97] disabled:opacity-50 ${
              gitHubError
                ? 'border-coralaccent/60 bg-coralcontainer/35 text-coraltext hover:border-coralaccent'
                : gitHubWarning
                  ? 'border-amberaccent/50 bg-ambercontainer/30 text-ambertext hover:border-amberaccent'
                  : 'border-outline bg-surface text-slate-200 hover:border-skyaccent/60 hover:text-skyaccent'
            }`}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncingGitHub ? 'animate-spin text-skyaccent' : ''}`} />
            <span className="hidden md:inline">Обновить</span>
          </button>

          <button
            type="button"
            onClick={onOpenFileManager}
            title="Загрузить файлы, обновить ключи и настроить категории"
            className="inline-flex items-center gap-1.5 rounded-lg border border-outline bg-surface px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-all duration-200 hover:border-skyaccent/60 hover:text-skyaccent active:scale-[0.97]"
          >
            <FileUp className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Файлы</span>
          </button>

          <button
            type="button"
            onClick={onOpenGitSync}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all duration-200 active:scale-[0.97] ${
              pendingTotal > 0
                ? 'bg-skyaccent text-slate-950 shadow-sm shadow-skyaccent/25 hover:bg-sky-300'
                : 'border border-outline bg-surface text-slate-200 hover:border-skyaccent/60'
            }`}
          >
            <GitCommit className="h-3.5 w-3.5" />
            <span>Коммит</span>
            {pendingTotal > 0 && (
              <span className="rounded-full bg-slate-950/20 px-1.5 font-mono-code text-[11px]">
                {pendingTotal}
              </span>
            )}
          </button>

          {notificationPermission === 'default' && (
            <button
              type="button"
              onClick={() => void requestBrowserNotifications()}
              title="Включить уведомления браузера о новых задачах"
              className="rounded-lg border border-outline bg-surface p-1.5 text-amberaccent hover:border-amberaccent"
            >
              <Bell className="h-4 w-4" />
            </button>
          )}

          {currentUser && (
            <NavLink
              to="/profile"
              className="hidden items-center gap-2 rounded-lg border border-outline bg-surface px-2.5 py-1 hover:border-skyaccent/60 xl:flex"
            >
              <span className="text-sm">{currentUser.avatarEmoji}</span>
              <div className="leading-tight">
                <p className="text-[11px] font-bold text-slate-100">@{currentUser.nickname}</p>
                <p className="text-[9.5px] text-slate-400">
                  #{currentUser.id} • {ROLE_LABELS[currentRole]}
                </p>
              </div>
            </NavLink>
          )}
        </div>
      </header>

      {/* Main Content Slot */}
      <div className="flex min-h-0 flex-1 overflow-hidden">{children}</div>
    </div>
  );
};
