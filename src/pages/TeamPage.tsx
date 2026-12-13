import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  BellRing,
  CheckCircle2,
  ClipboardList,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  Users,
} from 'lucide-react';
import {
  type MergedLocalizationEntry,
  ROLE_LABELS,
  TASK_TARGET_LABELS,
  TASK_TYPE_LABELS,
  type TaskProgressUi,
  type TaskTargetType,
  type TaskType,
  canReviewAndAssign,
  formatTaskLineRange,
  getUserRoleForRepo,
  hasTaskLineRange,
} from '../types/models';
import { sliceEntriesByLineRange } from '../engines/workspaceComputation';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';

export const TeamPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    currentUser,
    activeRepo,
    currentRole,
    members,
    ghFilesMap,
    stage1,
    virtualFolders,
    changeMemberRole,
    assignTask,
    removeTask,
    recalculateTeamStats,
    setSelectedFileName,
    setSelectedFolderId,
    setActiveLineRange,
  } = useWorkspace();
  const {
    notificationPermission,
    requestBrowserNotifications,
    clearUnreadTaskAlerts,
  } = useToast();

  const canManage = canReviewAndAssign(currentRole);
  const isAdmin = currentRole === 'ADMIN';

  const [taskFilter, setTaskFilter] = useState<'mine' | 'all'>(canManage ? 'all' : 'mine');
  const [assigneeId, setAssigneeId] = useState('');
  const [targetType, setTargetType] = useState<TaskTargetType>('FOLDER');
  const [targetId, setTargetId] = useState('');
  const [taskType, setTaskType] = useState<TaskType>('TRANSLATE');
  const [lineStartInput, setLineStartInput] = useState('');
  const [lineEndInput, setLineEndInput] = useState('');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [recalcBusy, setRecalcBusy] = useState(false);

  useEffect(() => {
    clearUnreadTaskAlerts();
  }, [clearUnreadTaskAlerts]);

  // Available target options based on targetType
  const targetOptions = useMemo(() => {
    if (targetType === 'FILE') {
      return stage1.fileSummaries
        .filter((f) => !f.isDeletedQueued)
        .map((f) => ({
          id: f.fileName,
          fileName: f.fileName,
          label: f.effectiveTitle,
          total: f.totalKeys,
          completed: f.translatedKeys,
        }));
    }
    if (targetType === 'VIRTUAL_FOLDER') {
      return stage1.virtualFoldersUi.map((vf) => ({
        id: vf.virtualFolderId,
        fileName: '',
        label: vf.label,
        total: vf.totalCount,
        completed: vf.translatedCount,
      }));
    }
    return stage1.categoryFolders.map((cf) => ({
      id: cf.id,
      fileName: stage1.effectiveActiveFile,
      label: `${cf.label} (${stage1.effectiveActiveFile})`,
      total: cf.totalCount,
      completed: cf.translatedCount,
    }));
  }, [targetType, stage1.fileSummaries, stage1.virtualFoldersUi, stage1.categoryFolders, stage1.effectiveActiveFile]);

  const effectiveAssigneeId = assigneeId || members[0]?.id || '';
  const effectiveTargetId = targetOptions.some((o) => o.id === targetId)
    ? targetId
    : targetOptions[0]?.id || '';

  // Entries belonging to the currently selected target so we can accurately validate & preview line range
  const chosenTargetEntries = useMemo<MergedLocalizationEntry[]>(() => {
    const chosen = targetOptions.find((o) => o.id === effectiveTargetId);
    if (!chosen) return [];
    if (targetType === 'FILE') {
      return stage1.entriesByFile.get(chosen.id) ?? [];
    }
    if (targetType === 'VIRTUAL_FOLDER') {
      const vf = virtualFolders.find((v) => v.id === chosen.id);
      return (vf?.entries ?? [])
        .map((ref) => stage1.entriesByCompositeId.get(`${ref.fileName}::${ref.entryKey}`))
        .filter((e): e is MergedLocalizationEntry => Boolean(e));
    }
    const scopedFile = chosen.fileName || stage1.effectiveActiveFile;
    return (stage1.entriesByFile.get(scopedFile) ?? []).filter((e) => e.categoryId === chosen.id);
  }, [
    targetOptions,
    effectiveTargetId,
    targetType,
    stage1.entriesByFile,
    stage1.entriesByCompositeId,
    stage1.effectiveActiveFile,
    virtualFolders,
  ]);

  const parsedLineStart = lineStartInput.trim() ? parseInt(lineStartInput.trim(), 10) || 0 : 0;
  const parsedLineEnd = lineEndInput.trim() ? parseInt(lineEndInput.trim(), 10) || 0 : 0;
  const chosenTotalCount =
    chosenTargetEntries.length || targetOptions.find((o) => o.id === effectiveTargetId)?.total || 0;

  const rangeValidationError = useMemo(() => {
    if (parsedLineStart === 0 && parsedLineEnd === 0) return null;
    if (parsedLineStart > 0 && parsedLineEnd > 0 && parsedLineStart > parsedLineEnd) {
      return 'Начальная строка не может быть больше конечной';
    }
    if (chosenTotalCount > 0 && parsedLineStart > chosenTotalCount) {
      return `Начальная строка больше общего числа строк (${chosenTotalCount})`;
    }
    return null;
  }, [parsedLineStart, parsedLineEnd, chosenTotalCount]);

  const slicedEntriesPreview = useMemo(() => {
    if (rangeValidationError) return [];
    return sliceEntriesByLineRange(chosenTargetEntries, parsedLineStart, parsedLineEnd);
  }, [chosenTargetEntries, parsedLineStart, parsedLineEnd, rangeValidationError]);

  const visibleTasks = useMemo(() => {
    if (taskFilter === 'mine' && currentUser) {
      return stage1.taskProgressList.filter((tp) => tp.task.assigneeId === currentUser.id);
    }
    return stage1.taskProgressList;
  }, [stage1.taskProgressList, taskFilter, currentUser]);

  const handleAssignTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const assignee = members.find((m) => m.id === effectiveAssigneeId);
    const chosen = targetOptions.find((o) => o.id === effectiveTargetId);
    if (!assignee || !chosen || rangeValidationError) return;

    const effectiveEntries =
      parsedLineStart > 0 || parsedLineEnd > 0 ? slicedEntriesPreview : chosenTargetEntries;
    const computedTotal =
      effectiveEntries.length > 0
        ? effectiveEntries.length
        : parsedLineStart > 0 || parsedLineEnd > 0
          ? 0
          : chosen.total;
    const computedCompleted =
      effectiveEntries.length > 0
        ? taskType === 'TRANSLATE'
          ? effectiveEntries.filter((e) => e.isDone).length
          : taskType === 'REVIEW'
            ? effectiveEntries.filter((e) => e.approved).length
            : effectiveEntries.filter((e) => !e.needsEdit && e.isDone).length
        : parsedLineStart > 0 || parsedLineEnd > 0
          ? 0
          : chosen.completed;

    setBusy(true);
    try {
      await assignTask({
        assignee,
        targetType,
        targetId: chosen.id,
        targetFileName: chosen.fileName,
        targetLabel: chosen.label,
        taskType,
        comment,
        totalLines: computedTotal,
        completedLines: computedCompleted,
        lineStart: parsedLineStart,
        lineEnd: parsedLineEnd,
      });
      setComment('');
      setLineStartInput('');
      setLineEndInput('');
    } finally {
      setBusy(false);
    }
  };

  const jumpToTaskTarget = (tp: TaskProgressUi) => {
    const t = tp.task;
    if (t.targetType === 'FILE') {
      setSelectedFileName(t.targetId);
      setSelectedFolderId(null);
    } else if (t.targetType === 'VIRTUAL_FOLDER') {
      const exists = virtualFolders.some((vf) => vf.id === t.targetId);
      setSelectedFolderId(exists ? `vf::${t.targetId}` : null);
    } else {
      if (t.targetFileName) setSelectedFileName(t.targetFileName);
      setSelectedFolderId(t.targetId);
    }
    if (hasTaskLineRange(t)) {
      setActiveLineRange({
        startLine: t.lineStart,
        endLine: t.lineEnd,
        label: formatTaskLineRange(t.lineStart, t.lineEnd),
      });
    } else {
      setActiveLineRange(null);
    }
    navigate('/');
  };

  return (
    <div className="animate-fade-in h-full flex-1 overflow-y-auto bg-slatebg px-6 py-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Top Browser Notification Banner */}
        {notificationPermission !== 'granted' && notificationPermission !== 'unsupported' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-skyaccent/40 bg-skycontainer/40 px-5 py-3.5">
            <div className="flex items-center gap-3">
              <BellRing className="h-5 w-5 text-skyaccent" />
              <div>
                <p className="text-sm font-semibold text-sky-100">
                  Включите уведомления браузера о новых задачах
                </p>
                <p className="text-xs text-sky-200/80">
                  Когда администратор или помощник назначит вам перевод или проверку, вы получите
                  мгновенное оповещение ОС и счётчик на вкладке.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void requestBrowserNotifications()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-skyaccent px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-300"
            >
              <Bell className="h-3.5 w-3.5" />
              Разрешить уведомления
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Tasks & Assignment */}
          <div className="space-y-6 lg:col-span-7">
            {/* Create Task Form (ADMIN / ASSISTANT) */}
            {canManage && (
              <form
                onSubmit={handleAssignTask}
                className="rounded-2xl border border-outline bg-surface p-5 space-y-4"
              >
                <div className="flex items-center gap-2">
                  <ClipboardList className="h-5 w-5 text-skyaccent" />
                  <h2 className="font-display text-base font-bold text-slate-50">
                    Назначить задачу участнику
                  </h2>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Исполнитель</label>
                    <select
                      value={effectiveAssigneeId}
                      onChange={(e) => setAssigneeId(e.target.value)}
                      className="w-full rounded-xl border border-outline bg-surfacelow px-3 py-2 text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
                    >
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.avatarEmoji} @{m.nickname} (#{m.id})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Тип работы</label>
                    <select
                      value={taskType}
                      onChange={(e) => setTaskType(e.target.value as TaskType)}
                      className="w-full rounded-xl border border-outline bg-surfacelow px-3 py-2 text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
                    >
                      <option value="TRANSLATE">Перевод</option>
                      <option value="REVIEW">Проверка и утверждение</option>
                      <option value="EDIT">Редактура</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Тип цели</label>
                    <select
                      value={targetType}
                      onChange={(e) => {
                        setTargetType(e.target.value as TaskTargetType);
                        setLineStartInput('');
                        setLineEndInput('');
                      }}
                      className="w-full rounded-xl border border-outline bg-surfacelow px-3 py-2 text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
                    >
                      <option value="FOLDER">Тематическая папка</option>
                      <option value="FILE">Файл локализации</option>
                      <option value="VIRTUAL_FOLDER">Виртуальная подборка</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Цель задачи</label>
                    <select
                      value={effectiveTargetId}
                      onChange={(e) => {
                        setTargetId(e.target.value);
                        setLineStartInput('');
                        setLineEndInput('');
                      }}
                      className="w-full rounded-xl border border-outline bg-surfacelow px-3 py-2 text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
                    >
                      {targetOptions.length === 0 ? (
                        <option value="">Нет доступных объектов</option>
                      ) : (
                        targetOptions.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.label} ({o.total} строк)
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                </div>

                {/* Optional Line Range Selector (works for FILE, FOLDER, VIRTUAL_FOLDER) */}
                <div className="rounded-xl border border-outline/80 bg-surfacelow/70 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-300">
                      Диапазон строк (необязательно)
                    </span>
                    <span
                      className={`font-mono-code text-[11px] ${
                        rangeValidationError ? 'text-coraltext' : 'text-sky-300'
                      }`}
                    >
                      {rangeValidationError
                        ? rangeValidationError
                        : parsedLineStart > 0 || parsedLineEnd > 0
                          ? `Выбрано: ${slicedEntriesPreview.length} из ${chosenTotalCount} строк (${formatTaskLineRange(parsedLineStart, parsedLineEnd)})`
                          : `Весь объект: ${chosenTotalCount} строк`}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">С строки</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={lineStartInput}
                        onChange={(e) => setLineStartInput(e.target.value.replace(/[^0-9]/g, ''))}
                        placeholder="1"
                        className="w-full rounded-lg border border-outline bg-surface px-3 py-1.5 font-mono-code text-xs text-slate-100 placeholder:text-slate-500 focus:border-skyaccent focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">По строку</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={lineEndInput}
                        onChange={(e) => setLineEndInput(e.target.value.replace(/[^0-9]/g, ''))}
                        placeholder={chosenTotalCount > 0 ? String(chosenTotalCount) : '100'}
                        className="w-full rounded-lg border border-outline bg-surface px-3 py-1.5 font-mono-code text-xs text-slate-100 placeholder:text-slate-500 focus:border-skyaccent focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Комментарий к задаче (необязательно)..."
                    className="flex-1 rounded-xl border border-outline bg-surfacelow px-3.5 py-2 text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={
                      busy ||
                      !effectiveAssigneeId ||
                      !effectiveTargetId ||
                      Boolean(rangeValidationError) ||
                      ((parsedLineStart > 0 || parsedLineEnd > 0) &&
                        slicedEntriesPreview.length === 0)
                    }
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-skyaccent px-4 py-2 text-xs font-bold text-slate-950 transition-all duration-200 hover:bg-sky-300 active:scale-[0.97] disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" />
                    {busy ? 'Создание...' : 'Назначить'}
                  </button>
                </div>
              </form>
            )}

            {/* Tasks Progress List */}
            <div className="rounded-2xl border border-outline bg-surface p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-slate-50">
                  Задачи и живой прогресс ({visibleTasks.length})
                </h2>
                <div className="flex rounded-lg bg-surfacelow p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setTaskFilter('mine')}
                    className={`rounded-md px-3 py-1 font-semibold ${
                      taskFilter === 'mine' ? 'bg-skyaccent text-slate-950' : 'text-slate-400'
                    }`}
                  >
                    Мои задачи
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaskFilter('all')}
                    className={`rounded-md px-3 py-1 font-semibold ${
                      taskFilter === 'all' ? 'bg-skyaccent text-slate-950' : 'text-slate-400'
                    }`}
                  >
                    Все задачи
                  </button>
                </div>
              </div>

              {visibleTasks.length === 0 ? (
                <div className="rounded-xl border border-dashed border-outline p-8 text-center text-xs text-slate-500">
                  Активных задач пока нет.
                </div>
              ) : (
                <div className="space-y-3">
                  {visibleTasks.map((tp) => {
                    const { task } = tp;
                    const rangeLabel = hasTaskLineRange(task)
                      ? formatTaskLineRange(task.lineStart, task.lineEnd)
                      : '';
                    return (
                      <div
                        key={task.id}
                        className={`rounded-xl border p-4 transition-all duration-200 ${
                          tp.isCompleted
                            ? 'border-emeraldaccent/40 bg-emeraldcontainer/15 hover:border-emeraldaccent/60'
                            : 'border-outline bg-surfacelow/80 hover:border-slate-600'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded bg-skycontainer/70 px-2 py-0.5 text-[10.5px] font-bold text-sky-200">
                                {TASK_TYPE_LABELS[task.taskType]}
                              </span>
                              <span className="rounded bg-surface px-2 py-0.5 text-[10.5px] text-slate-400">
                                {TASK_TARGET_LABELS[task.targetType]}
                              </span>
                              {rangeLabel && (
                                <span className="rounded border border-skyaccent/40 bg-skycontainer/40 px-2 py-0.5 font-mono-code text-[10.5px] font-semibold text-sky-200">
                                  {rangeLabel}
                                </span>
                              )}
                              {tp.isCompleted && (
                                <span className="inline-flex items-center gap-1 rounded bg-emeraldcontainer px-2 py-0.5 text-[10.5px] font-semibold text-emeraldtext">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Завершена
                                </span>
                              )}
                            </div>
                            <h3 className="mt-1.5 text-sm font-bold text-slate-100">
                              {task.targetLabel}
                            </h3>
                            <p className="mt-0.5 text-xs text-slate-400">
                              Исполнитель:{' '}
                              <strong className="text-slate-200">@{task.assigneeNickname}</strong> •
                              Назначил: @{task.assignedByNickname}
                            </p>
                            {task.comment && (
                              <p className="mt-1.5 rounded-lg bg-surface px-2.5 py-1.5 text-xs text-slate-300">
                                «{task.comment}»
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => jumpToTaskTarget(tp)}
                              className="inline-flex items-center gap-1 rounded-lg bg-skyaccent px-3 py-1.5 text-xs font-bold text-slate-950 transition-all duration-200 hover:bg-sky-300 active:scale-[0.97]"
                            >
                              Открыть
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => void removeTask(task.id)}
                                title="Удалить задачу"
                                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-coralcontainer/50 hover:text-coraltext"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Live Progress Bar */}
                        <div className="mt-3">
                          <div className="mb-1 flex items-center justify-between text-xs">
                            <span className="font-mono-code text-slate-300">
                              {tp.completedLines} / {tp.totalLines} строк
                            </span>
                            <span
                              className={`font-mono-code font-bold ${
                                tp.isCompleted ? 'text-emeraldaccent' : 'text-skyaccent'
                              }`}
                            >
                              {tp.progressPercent}%
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-surface">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ease-out ${
                                tp.isCompleted ? 'bg-emeraldaccent' : 'bg-skyaccent'
                              }`}
                              style={{ width: `${tp.progressPercent}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right: Team Roster & Roles */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-outline bg-surface p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-skyaccent" />
                  <h2 className="font-display text-base font-bold text-slate-50">
                    Команда проекта ({members.length})
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  {canManage && (
                    <button
                      type="button"
                      disabled={recalcBusy || ghFilesMap.size === 0}
                      onClick={() => {
                        setRecalcBusy(true);
                        void recalculateTeamStats().finally(() => setRecalcBusy(false));
                      }}
                      title="Пересчитать и сохранить точную статистику участников по уникальным строкам проекта"
                      className="inline-flex items-center gap-1 rounded-lg border border-outline bg-surfacelow px-2.5 py-1 text-[11px] font-semibold text-sky-300 transition hover:border-skyaccent/60 hover:bg-surfacevar disabled:opacity-40"
                    >
                      <RefreshCw className={`h-3 w-3 ${recalcBusy ? 'animate-spin' : ''}`} />
                      Пересчитать
                    </button>
                  )}
                  <span className="font-mono-code text-[11px] text-slate-400">
                    {activeRepo?.owner}/{activeRepo?.repo}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                {members.map((m) => {
                  const role = getUserRoleForRepo(m, activeRepo?.id ?? '');
                  const isMe = m.id === currentUser?.id;
                  const displayStats =
                    ghFilesMap.size > 0
                      ? (stage1.memberStatsByUserId.get(m.id) ?? m.stats)
                      : m.stats;
                  return (
                    <div
                      key={m.id}
                      className="rounded-xl border border-outline bg-surfacelow/80 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg"
                            style={{
                              backgroundColor: `${m.avatarColor}25`,
                              border: `2px solid ${m.avatarColor}`,
                            }}
                          >
                            {m.avatarEmoji}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-bold text-slate-100">
                                @{m.nickname}
                              </span>
                              <span className="font-mono-code text-[11px] text-slate-500">
                                #{m.id}
                              </span>
                              {isMe && (
                                <span className="rounded bg-skycontainer px-1.5 py-0.5 text-[10px] font-semibold text-sky-200">
                                  Вы
                                </span>
                              )}
                            </div>
                            {m.statusText && (
                              <p className="truncate text-xs text-slate-400">{m.statusText}</p>
                            )}
                          </div>
                        </div>

                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                            role === 'ADMIN'
                              ? 'bg-ambercontainer text-ambertext'
                              : role === 'ASSISTANT'
                                ? 'bg-skycontainer text-skytext'
                                : 'bg-surface text-slate-300'
                          }`}
                        >
                          {role === 'ADMIN' && <Shield className="h-3 w-3" />}
                          {ROLE_LABELS[role]}
                        </span>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-outline/60 pt-2.5 text-[11px] text-slate-400">
                        <div className="flex items-center gap-3">
                          <span>
                            Переводов: <strong className="text-slate-200">{displayStats.translatedCount}</strong>
                          </span>
                          <span>
                            Правок: <strong className="text-slate-200">{displayStats.editedCount}</strong>
                          </span>
                          <span>
                            Коммитов: <strong className="text-slate-200">{displayStats.commitsCount}</strong>
                          </span>
                        </div>

                        {isAdmin && role !== 'ADMIN' && !isMe && (
                          <button
                            type="button"
                            onClick={() =>
                              void changeMemberRole(
                                m.id,
                                role === 'ASSISTANT' ? 'TRANSLATOR' : 'ASSISTANT'
                              )
                            }
                            className="rounded-lg bg-surface px-2.5 py-1 font-semibold text-skyaccent hover:bg-surfacevar"
                          >
                            {role === 'ASSISTANT' ? 'Сделать Переводчиком' : 'Сделать Помощником'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
