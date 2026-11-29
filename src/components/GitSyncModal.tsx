import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Clock,
  Eye,
  GitCommit,
  History,
  RotateCcw,
  Trash2,
  UploadCloud,
  Users,
  X,
} from 'lucide-react';
import type { ChangeSummaryItem, GitCommitTimelineItem } from '../types/models';
import { useWorkspace } from '../context/WorkspaceContext';

interface GitSyncModalProps {
  open: boolean;
  onClose: () => void;
}

export const GitSyncModal: React.FC<GitSyncModalProps> = ({ open, onClose }) => {
  const {
    activeRepo,
    stage1,
    myPendingEdits,
    teamPendingEdits,
    myQueuedDeletedFiles,
    teamQueuedDeletedFiles,
    prefillCommitMessage,
    setPrefillCommitMessage,
    publishPendingToGitHub,
    revertSinglePendingEdit,
    restoreQueuedLangFile,
    queueCommitRollback,
  } = useWorkspace();

  const [tab, setTab] = useState<'mine' | 'team' | 'history'>('mine');
  const [commitTitle, setCommitTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedSha, setExpandedSha] = useState<string | null>(null);
  const [selectedRollbackKeys, setSelectedRollbackKeys] = useState<Record<string, Set<number>>>({});

  useEffect(() => {
    if (prefillCommitMessage) {
      setCommitTitle(prefillCommitMessage);
    }
  }, [prefillCommitMessage]);

  if (!open) return null;

  const myPendingCount = myPendingEdits.length;
  const myDeletedCount = myQueuedDeletedFiles.length;
  const myTotalCount = myPendingCount + myDeletedCount;

  const teamPendingCount = teamPendingEdits.length;
  const teamDeletedCount = teamQueuedDeletedFiles.length;
  const teamTotalCount = teamPendingCount + teamDeletedCount;

  const hasToken = Boolean(
    activeRepo?.githubToken && activeRepo.githubToken !== 'YOUR_GITHUB_TOKEN_HERE'
  );

  const handlePublish = async () => {
    setError(null);
    setBusy(true);
    try {
      await publishPendingToGitHub(commitTitle);
      setCommitTitle('');
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка публикации в GitHub');
    } finally {
      setBusy(false);
    }
  };

  const toggleRollbackIdx = (sha: string, idx: number) => {
    setSelectedRollbackKeys((prev) => {
      const next = new Set(prev[sha] ?? []);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return { ...prev, [sha]: next };
    });
  };

  const handleRollback = async (commit: GitCommitTimelineItem, selective: boolean) => {
    setError(null);
    setBusy(true);
    try {
      let chosen: ChangeSummaryItem[] | null = null;
      if (selective) {
        const idxSet = selectedRollbackKeys[commit.sha];
        chosen = commit.changes.filter((_, idx) => idxSet?.has(idx));
        if (chosen.length === 0) {
          setError('Отметьте хотя бы одну строку для выборочного отката.');
          setBusy(false);
          return;
        }
      }
      await queueCommitRollback(commit, chosen);
      setSelectedRollbackKeys((prev) => ({ ...prev, [commit.sha]: new Set() }));
      setTab('mine');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка подготовки отката');
    } finally {
      setBusy(false);
    }
  };

  const formatDate = (ms: number) => {
    if (!ms) return '';
    return new Date(ms).toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-pop flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-outline bg-surface shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-outline px-5 py-4">
          <div className="flex items-center gap-2.5">
            <GitCommit className="h-5 w-5 text-skyaccent" />
            <div>
              <h2 className="font-display text-lg font-bold text-slate-50">Коммиты</h2>
              <p className="font-mono-code text-xs text-slate-400">
                {activeRepo?.owner}/{activeRepo?.repo} • ветка {activeRepo?.branch} •{' '}
                {activeRepo?.langFolder}/
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-surfacevar hover:text-white"
            aria-label="Закрыть окно коммитов"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 3-Tab Switcher */}
        <div className="flex flex-wrap items-center gap-2 border-b border-outline bg-surfacelow px-5 py-2.5">
          <button
            type="button"
            onClick={() => setTab('mine')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 active:scale-[0.97] ${
              tab === 'mine'
                ? 'bg-skyaccent text-slate-950 shadow-sm shadow-skyaccent/20'
                : 'text-slate-400 hover:bg-surface hover:text-slate-100'
            }`}
          >
            <UploadCloud className="h-3.5 w-3.5" />
            Мои черновики ({myTotalCount})
          </button>

          <button
            type="button"
            onClick={() => setTab('team')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 active:scale-[0.97] ${
              tab === 'team'
                ? 'bg-skyaccent text-slate-950 shadow-sm shadow-skyaccent/20'
                : 'text-slate-400 hover:bg-surface hover:text-slate-100'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Черновики команды ({teamTotalCount})
          </button>

          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 active:scale-[0.97] ${
              tab === 'history'
                ? 'bg-skyaccent text-slate-950 shadow-sm shadow-skyaccent/20'
                : 'text-slate-400 hover:bg-surface hover:text-slate-100'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            История и откат ({stage1.commitTimeline.length})
          </button>
        </div>

        {error && (
          <div className="animate-fade-up mx-5 mt-3 flex items-center gap-2 rounded-xl border border-coralaccent/50 bg-coralcontainer/40 px-3.5 py-2 text-xs text-coraltext">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'mine' ? (
            <div key="tab-mine" className="animate-fade-up space-y-4">
              {!hasToken && (
                <div className="rounded-xl border border-amberaccent/40 bg-ambercontainer/30 p-3 text-xs text-ambertext">
                  GitHub-токен не задан в настройках проекта. Администратор может указать токен в
                  разделе <strong>Профиль → Настройки репозитория</strong>.
                </div>
              )}

              {myTotalCount > 0 ? (
                <>
                  <div className="rounded-xl border border-outline bg-surfacelow p-4">
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-slate-300">
                        Сообщение коммита
                      </label>
                      <span className="text-[11px] text-slate-400">
                        В коммит попадут только ваши личные правки ({myTotalCount})
                      </span>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={commitTitle}
                        onChange={(e) => {
                          setCommitTitle(e.target.value);
                          if (prefillCommitMessage) setPrefillCommitMessage('');
                        }}
                        placeholder={`Обновление локализации (${myPendingCount} строк)`}
                        className="flex-1 rounded-xl border border-outline bg-surface px-3.5 py-2.5 text-sm text-slate-100 transition-colors focus:border-skyaccent focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={busy || !hasToken}
                        onClick={() => void handlePublish()}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-skyaccent px-5 py-2.5 text-sm font-bold text-slate-950 transition-all duration-200 hover:bg-sky-300 active:scale-[0.98] disabled:opacity-50"
                      >
                        <UploadCloud className="h-4 w-4" />
                        {busy ? 'Публикация...' : 'Опубликовать в GitHub'}
                      </button>
                    </div>
                  </div>

                  {/* My queued file deletions */}
                  {myDeletedCount > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-coraltext">
                        Мои файлы на удаление ({myDeletedCount})
                      </h3>
                      {myQueuedDeletedFiles.map((del) => (
                        <div
                          key={del.id}
                          className="flex items-center justify-between rounded-xl border border-coralaccent/40 bg-coralcontainer/20 px-3.5 py-2.5 text-xs transition-colors hover:border-coralaccent/70"
                        >
                          <div>
                            <span className="font-mono-code font-semibold text-coraltext">
                              {del.fileName}
                            </span>
                            <span className="ml-2 text-slate-400">(@{del.deletedByName})</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => void restoreQueuedLangFile(del.fileName)}
                            className="rounded-lg bg-surface px-2.5 py-1 font-medium text-slate-200 transition-colors hover:bg-surfacevar"
                          >
                            Восстановить
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* My pending line edits */}
                  {myPendingCount > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                        Мои ожидающие правки строк ({myPendingCount})
                      </h3>
                      {myPendingEdits.map((edit) => (
                        <div
                          key={edit.id}
                          className="rounded-xl border border-outline bg-surfacelow/80 p-3 transition-colors hover:border-slate-600"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="font-mono-code text-xs font-semibold text-sky-300">
                                {edit.entryKey}
                              </span>
                              <span className="ml-2 rounded bg-surface px-1.5 py-0.5 font-mono-code text-[10px] text-slate-400">
                                {edit.fileName}
                              </span>
                              <span className="ml-2 text-[11px] text-slate-400">
                                @{edit.editorNickname}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => void revertSinglePendingEdit(edit.id)}
                              title="Удалить свой черновик"
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-400 transition-colors hover:bg-coralcontainer/40 hover:text-coraltext"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Отменить
                            </button>
                          </div>
                          <div className="mt-2 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                            <div className="rounded-lg bg-coralcontainer/20 px-2.5 py-1.5 text-slate-300">
                              <span className="block text-[10px] uppercase text-coraltext/80">
                                Было в GitHub:
                              </span>
                              <span className="break-words">
                                {edit.previousValue || <em className="text-slate-500">(пусто)</em>}
                              </span>
                            </div>
                            <div className="rounded-lg bg-emeraldcontainer/20 px-2.5 py-1.5 text-emerald-100">
                              <span className="block text-[10px] uppercase text-emeraldaccent/80">
                                Станет:
                              </span>
                              <span className="break-words">
                                {edit.translatedValue || (
                                  <em className="text-slate-500">(пусто)</em>
                                )}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="rounded-xl border border-dashed border-outline p-10 text-center text-sm text-slate-400">
                  У вас нет неопубликованных черновиков. Все ваши правки синхронизированы с GitHub!
                  {teamTotalCount > 0 && (
                    <p className="mt-2 text-xs text-slate-500">
                      У других участников сейчас есть черновики ({teamTotalCount}) — их можно
                      посмотреть во вкладке «Черновики команды».
                    </p>
                  )}
                </div>
              )}
            </div>
          ) : tab === 'team' ? (
            <div key="tab-team" className="animate-fade-up space-y-4">
              <div className="flex items-start gap-2.5 rounded-xl border border-skyaccent/30 bg-skycontainer/25 px-4 py-3 text-xs text-sky-200">
                <Eye className="mt-0.5 h-4 w-4 shrink-0 text-skyaccent" />
                <p className="leading-relaxed">
                  <strong>Только чтение.</strong> Здесь отображаются неопубликованные черновики
                  других участников команды. При публикации вашего коммита чужие черновики не
                  затрагиваются — каждый участник коммитит свои правки отдельно.
                </p>
              </div>

              {teamTotalCount === 0 ? (
                <div className="rounded-xl border border-dashed border-outline p-10 text-center text-sm text-slate-400">
                  У других участников сейчас нет неопубликованных черновиков.
                </div>
              ) : (
                <>
                  {teamDeletedCount > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-coraltext">
                        Файлы на удаление у команды ({teamDeletedCount})
                      </h3>
                      {teamQueuedDeletedFiles.map((del) => (
                        <div
                          key={del.id}
                          className="flex items-center justify-between rounded-xl border border-coralaccent/30 bg-coralcontainer/15 px-3.5 py-2.5 text-xs"
                        >
                          <div>
                            <span className="font-mono-code font-semibold text-coraltext">
                              {del.fileName}
                            </span>
                            <span className="ml-2 text-slate-400">(@{del.deletedByName})</span>
                          </div>
                          <span className="rounded-md bg-surface px-2 py-0.5 text-[10px] text-slate-400">
                            только чтение
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {teamPendingCount > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                        Ожидающие правки участников ({teamPendingCount})
                      </h3>
                      {teamPendingEdits.map((edit) => (
                        <div
                          key={edit.id}
                          className="rounded-xl border border-outline/80 bg-surfacelow/60 p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex min-w-0 flex-wrap items-center gap-2">
                              <span className="font-mono-code text-xs font-semibold text-sky-300">
                                {edit.entryKey}
                              </span>
                              <span className="rounded bg-surface px-1.5 py-0.5 font-mono-code text-[10px] text-slate-400">
                                {edit.fileName}
                              </span>
                            </div>
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: edit.editorColorHex || '#38BDF8' }}
                              />
                              @{edit.editorNickname}
                            </span>
                          </div>
                          <div className="mt-2 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                            <div className="rounded-lg bg-coralcontainer/15 px-2.5 py-1.5 text-slate-300">
                              <span className="block text-[10px] uppercase text-coraltext/80">
                                Было в GitHub:
                              </span>
                              <span className="break-words">
                                {edit.previousValue || <em className="text-slate-500">(пусто)</em>}
                              </span>
                            </div>
                            <div className="rounded-lg bg-emeraldcontainer/15 px-2.5 py-1.5 text-emerald-100">
                              <span className="block text-[10px] uppercase text-emeraldaccent/80">
                                Черновик участника:
                              </span>
                              <span className="break-words">
                                {edit.translatedValue || (
                                  <em className="text-slate-500">(пусто)</em>
                                )}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            <div key="tab-history" className="animate-fade-up space-y-3">
              {stage1.commitTimeline.length === 0 ? (
                <div className="rounded-xl border border-dashed border-outline p-10 text-center text-sm text-slate-400">
                  История коммитов пока пуста.
                </div>
              ) : (
                stage1.commitTimeline.map((commit) => {
                  const isExpanded = expandedSha === commit.sha;
                  const editChanges = commit.changes.filter(
                    (c) => c.action === 'edit' && c.entryKey && c.entryKey !== '*'
                  );
                  const selectedSet = selectedRollbackKeys[commit.sha] ?? new Set<number>();

                  return (
                    <div
                      key={commit.sha}
                      className="overflow-hidden rounded-xl border border-outline bg-surfacelow/80 transition-colors hover:border-slate-600"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 p-3.5">
                        <button
                          type="button"
                          onClick={() => setExpandedSha(isExpanded ? null : commit.sha)}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition-transform" />
                          ) : (
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform" />
                          )}
                          <span className="rounded bg-skycontainer/60 px-2 py-0.5 font-mono-code text-xs font-semibold text-sky-300">
                            {commit.shortSha}
                          </span>
                          <span className="truncate text-sm font-semibold text-slate-100">
                            {commit.title}
                          </span>
                        </button>

                        <div className="flex items-center gap-2 text-xs text-slate-400">
                          {commit.authorNicknames.length > 0 && (
                            <span>@{commit.authorNicknames.join(', @')}</span>
                          )}
                          {commit.timestampMillis > 0 && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                              <Clock className="h-3 w-3" />
                              {formatDate(commit.timestampMillis)}
                            </span>
                          )}
                          {editChanges.length > 0 && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleRollback(commit, false)}
                              className="inline-flex items-center gap-1 rounded-lg border border-amberaccent/40 bg-ambercontainer/40 px-2.5 py-1 text-xs font-semibold text-ambertext transition-all duration-200 hover:bg-amberaccent hover:text-slate-950 active:scale-[0.97]"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Откатить коммит
                            </button>
                          )}
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="animate-fade-up border-t border-outline/70 bg-surface/50 p-3.5">
                          {commit.changes.length === 0 ? (
                            <p className="text-xs text-slate-500">
                              Коммит загружен напрямую из GitHub без сохранённого постраничного диффа
                              MobileTranslit.
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {editChanges.length > 0 && (
                                <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                                  <span className="text-xs text-slate-400">
                                    Отметьте нужные строки для выборочного отката в ваши черновики:
                                  </span>
                                  <button
                                    type="button"
                                    disabled={busy || selectedSet.size === 0}
                                    onClick={() => void handleRollback(commit, true)}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-skyaccent px-3 py-1.5 text-xs font-bold text-slate-950 transition-all duration-200 hover:bg-sky-300 active:scale-[0.97] disabled:opacity-40"
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    Выборочный откат ({selectedSet.size})
                                  </button>
                                </div>
                              )}
                              {commit.changes.map((ch, idx) => {
                                const isEditable = ch.action === 'edit' && ch.entryKey !== '*';
                                return (
                                  <div
                                    key={`${ch.fileName}_${ch.entryKey}_${idx}`}
                                    className="flex items-start gap-2.5 rounded-lg border border-outline/60 bg-surfacelow p-2.5 text-xs"
                                  >
                                    {isEditable && (
                                      <input
                                        type="checkbox"
                                        checked={selectedSet.has(idx)}
                                        onChange={() => toggleRollbackIdx(commit.sha, idx)}
                                        className="mt-0.5 h-4 w-4 cursor-pointer rounded border-outline bg-surface text-skyaccent"
                                      />
                                    )}
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-2">
                                        <span className="font-mono-code font-semibold text-sky-300">
                                          {ch.entryKey}
                                        </span>
                                        <span className="font-mono-code text-[10px] text-slate-500">
                                          {ch.fileName}
                                        </span>
                                        {ch.author && (
                                          <span className="text-[10px] text-slate-400">
                                            @{ch.author}
                                          </span>
                                        )}
                                      </div>
                                      <div className="mt-1 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                                        <p className="rounded bg-coralcontainer/20 px-2 py-1 text-slate-300">
                                          <span className="text-coraltext">− </span>
                                          {ch.oldValue || '(пусто)'}
                                        </p>
                                        <p className="rounded bg-emeraldcontainer/20 px-2 py-1 text-emerald-100">
                                          <span className="text-emeraldaccent">+ </span>
                                          {ch.newValue || '(пусто)'}
                                        </p>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
