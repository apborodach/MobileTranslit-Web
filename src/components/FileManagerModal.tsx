import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FilePlus2,
  FileUp,
  FolderCog,
  Plus,
  RefreshCw,
  RotateCcw,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  type CategoryRule,
  DEFAULT_UNIVERSAL_CATEGORY_RULES,
  type FileUpdatePreview,
  canReviewAndAssign,
} from '../types/models';
import { useWorkspace } from '../context/WorkspaceContext';

interface FileManagerModalProps {
  open: boolean;
  onClose: () => void;
}

export const FileManagerModal: React.FC<FileManagerModalProps> = ({ open, onClose }) => {
  const {
    stage1,
    currentRole,
    uploadNewLangFile,
    buildFileMergePreview,
    applyFileKeyMerge,
    setReferenceFile,
    saveFileTitle,
    setFileApprovedState,
    deleteLangFileQueued,
    restoreQueuedLangFile,
    saveCategoryRules,
  } = useWorkspace();

  const canManage = canReviewAndAssign(currentRole);

  const [tab, setTab] = useState<'files' | 'rules'>('files');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [createTrCopy, setCreateTrCopy] = useState(true);

  const [mergeTarget, setMergeTarget] = useState('');
  const [mergeFile, setMergeFile] = useState<File | null>(null);
  const [mergePreview, setMergePreview] = useState<FileUpdatePreview | null>(null);
  const [overwriteConflicts, setOverwriteConflicts] = useState(false);

  const [editingTitleFile, setEditingTitleFile] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState('');

  const [rulesDraft, setRulesDraft] = useState<CategoryRule[]>(stage1.categoryRules);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleUploadNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) return;
    setError(null);
    setBusy(true);
    try {
      await uploadNewLangFile({
        file: uploadFile,
        displayTitle: uploadTitle,
        createTranslationCopy: createTrCopy,
      });
      setUploadFile(null);
      setUploadTitle('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки файла');
    } finally {
      setBusy(false);
    }
  };

  const handleBuildMergePreview = async (target: string, file: File) => {
    setError(null);
    setMergeTarget(target);
    setMergeFile(file);
    try {
      const prev = await buildFileMergePreview(target, file);
      setMergePreview(prev);
    } catch (err) {
      setMergePreview(null);
      setError(err instanceof Error ? err.message : 'Ошибка анализа файла');
    }
  };

  const handleApplyMerge = async () => {
    if (!mergeTarget || !mergeFile) return;
    setError(null);
    setBusy(true);
    try {
      await applyFileKeyMerge(mergeTarget, mergeFile, overwriteConflicts);
      setMergeFile(null);
      setMergePreview(null);
      setMergeTarget('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка обновления ключей');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRules = async () => {
    setError(null);
    setBusy(true);
    try {
      const cleaned = rulesDraft.filter((r) => r.id.trim() && r.label.trim());
      await saveCategoryRules(cleaned);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения правил');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-pop flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-outline bg-surface shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-outline px-5 py-4">
          <div className="flex items-center gap-2.5">
            <FileUp className="h-5 w-5 text-skyaccent" />
            <div>
              <h2 className="font-display text-lg font-bold text-slate-50">
                Управление файлами и папками локализации
              </h2>
              <p className="text-xs text-slate-400">
                Загрузка новых файлов, слияние обновлённых ключей в GitHub и настройка категорий
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-surfacevar hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 border-b border-outline bg-surfacelow px-5 py-2.5">
          <button
            type="button"
            onClick={() => setTab('files')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
              tab === 'files'
                ? 'bg-skyaccent text-slate-950'
                : 'text-slate-400 hover:bg-surface hover:text-slate-100'
            }`}
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            Файлы проекта ({stage1.fileSummaries.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setRulesDraft(stage1.categoryRules);
              setTab('rules');
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
              tab === 'rules'
                ? 'bg-skyaccent text-slate-950'
                : 'text-slate-400 hover:bg-surface hover:text-slate-100'
            }`}
          >
            <FolderCog className="h-3.5 w-3.5" />
            Правила папок ({stage1.categoryRules.length})
          </button>
        </div>

        {error && (
          <div className="mx-5 mt-3 flex items-center gap-2 rounded-xl border border-coralaccent/50 bg-coralcontainer/40 px-3.5 py-2 text-xs text-coraltext">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'files' ? (
            <div className="space-y-6">
              {/* Upload New File Card */}
              <form
                onSubmit={handleUploadNew}
                className="rounded-xl border border-outline bg-surfacelow p-4 space-y-3"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
                  <FilePlus2 className="h-4 w-4 text-skyaccent" />
                  Загрузить новый файл локализации в GitHub
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">
                      Файл (.json, .lang, .properties, .csv, .po, .ini, .txt, .xml)
                    </label>
                    <input
                      type="file"
                      accept=".json,.lang,.properties,.csv,.po,.ini,.txt,.xml"
                      onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                      className="w-full rounded-lg border border-outline bg-surface px-3 py-1.5 text-xs text-slate-200 file:mr-3 file:rounded-md file:border-0 file:bg-skyaccent file:px-2.5 file:py-1 file:text-xs file:font-bold file:text-slate-950"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">
                      Отображаемое название (необязательно)
                    </label>
                    <input
                      type="text"
                      value={uploadTitle}
                      onChange={(e) => setUploadTitle(e.target.value)}
                      placeholder="Например: Основная локализация"
                      className="w-full rounded-lg border border-outline bg-surface px-3 py-2 text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={createTrCopy}
                      onChange={(e) => setCreateTrCopy(e.target.checked)}
                      className="rounded border-outline bg-surface text-skyaccent"
                    />
                    Автоматически создать пустую парную копию{' '}
                    <code className="font-mono-code text-sky-300">*_tr.*</code> для перевода
                  </label>
                  <button
                    type="submit"
                    disabled={busy || !uploadFile}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-skyaccent px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-40"
                  >
                    <FileUp className="h-3.5 w-3.5" />
                    {busy ? 'Загрузка...' : 'Загрузить в GitHub'}
                  </button>
                </div>
              </form>

              {/* Merge / Update Keys Card */}
              <div className="rounded-xl border border-outline bg-surfacelow p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
                  <RefreshCw className="h-4 w-4 text-emeraldaccent" />
                  Обновить и слить ключи существующего файла (патч игры)
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Целевой файл в проекте</label>
                    <select
                      value={mergeTarget}
                      onChange={(e) => {
                        setMergeTarget(e.target.value);
                        if (mergeFile && e.target.value) {
                          void handleBuildMergePreview(e.target.value, mergeFile);
                        }
                      }}
                      className="w-full rounded-lg border border-outline bg-surface px-3 py-2 text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
                    >
                      <option value="">— Выберите файл —</option>
                      {stage1.fileSummaries
                        .filter((f) => !f.isDeletedQueued)
                        .map((f) => (
                          <option key={f.fileName} value={f.fileName}>
                            {f.effectiveTitle} ({f.fileName})
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">
                      Новый файл с обновлёнными ключами
                    </label>
                    <input
                      type="file"
                      accept=".json,.lang,.properties,.csv,.po,.ini,.txt,.xml"
                      disabled={!mergeTarget}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f && mergeTarget) void handleBuildMergePreview(mergeTarget, f);
                      }}
                      className="w-full rounded-lg border border-outline bg-surface px-3 py-1.5 text-xs text-slate-200 file:mr-3 file:rounded-md file:border-0 file:bg-emeraldaccent file:px-2.5 file:py-1 file:text-xs file:font-bold file:text-slate-950 disabled:opacity-50"
                    />
                  </div>
                </div>

                {mergePreview && (
                  <div className="rounded-xl border border-emeraldaccent/40 bg-emeraldcontainer/20 p-3.5 text-xs space-y-2.5">
                    <div className="flex flex-wrap gap-4">
                      <span>
                        Новых ключей: <strong className="text-emeraldaccent">+{mergePreview.newKeys.size}</strong>
                      </span>
                      <span>
                        Конфликтующих значений:{' '}
                        <strong className="text-amberaccent">
                          {mergePreview.conflictingTranslatedKeys.size}
                        </strong>
                      </span>
                      <span>
                        Без изменений: <strong className="text-slate-300">{mergePreview.unchangedCount}</strong>
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-slate-200">
                        <input
                          type="checkbox"
                          checked={overwriteConflicts}
                          onChange={(e) => setOverwriteConflicts(e.target.checked)}
                          className="rounded border-outline bg-surface text-amberaccent"
                        />
                        Перезаписать конфликтующие значения из нового файла
                      </label>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleApplyMerge()}
                        className="rounded-lg bg-emeraldaccent px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-300"
                      >
                        {busy ? 'Слияние...' : 'Обновить ключи в GitHub'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Existing Files List */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Текущие файлы в репозитории
                </h3>
                {stage1.fileSummaries.map((f) => {
                  const isRef = stage1.referenceFileName === f.fileName;
                  return (
                    <div
                      key={f.fileName}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-xs ${
                        f.isDeletedQueued
                          ? 'border-coralaccent/40 bg-coralcontainer/20'
                          : f.approved
                            ? 'border-emeraldaccent/40 bg-emeraldcontainer/15'
                            : 'border-outline bg-surfacelow/80'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        {editingTitleFile === f.fileName ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={titleDraft}
                              onChange={(e) => setTitleDraft(e.target.value)}
                              className="rounded-md border border-skyaccent bg-surface px-2 py-1 text-xs text-slate-100"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                await saveFileTitle(f.fileName, titleDraft);
                                setEditingTitleFile(null);
                              }}
                              className="rounded-md bg-skyaccent px-2 py-1 font-bold text-slate-950"
                            >
                              OK
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-slate-100">{f.effectiveTitle}</span>
                            {f.displayTitle && (
                              <span className="font-mono-code text-[11px] text-slate-400">
                                ({f.fileName})
                              </span>
                            )}
                            <span className="rounded bg-surface px-1.5 py-0.5 font-mono-code text-[10px] uppercase text-slate-400">
                              {f.format} • {f.encoding}
                            </span>
                            {isRef && (
                              <span className="rounded bg-skycontainer px-1.5 py-0.5 text-[10px] font-semibold text-sky-200">
                                Эталон оригинала
                              </span>
                            )}
                          </div>
                        )}
                        <p className="mt-1 text-[11px] text-slate-400">
                          Переведено: {f.translatedKeys}/{f.totalKeys} ({f.progressPercent}%)
                          {f.pairedFileName && ` • Пара: ${f.pairedFileName}`}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {!f.isDeletedQueued && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTitleFile(f.fileName);
                                setTitleDraft(f.displayTitle);
                              }}
                              className="rounded-lg bg-surface px-2.5 py-1 text-slate-300 hover:bg-surfacevar"
                            >
                              Название
                            </button>
                            <button
                              type="button"
                              onClick={() => void setReferenceFile(isRef ? '' : f.fileName)}
                              title="Назначить эталонным файлом оригинала"
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 ${
                                isRef
                                  ? 'bg-skyaccent font-bold text-slate-950'
                                  : 'bg-surface text-slate-300 hover:bg-surfacevar'
                              }`}
                            >
                              <Star className="h-3 w-3" />
                              Эталон
                            </button>
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => void setFileApprovedState(f.fileName, !f.approved)}
                                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 ${
                                  f.approved
                                    ? 'bg-emeraldcontainer text-emeraldtext'
                                    : 'bg-surface text-slate-300 hover:bg-surfacevar'
                                }`}
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                {f.approved ? 'Утверждён' : 'Утвердить'}
                              </button>
                            )}
                            {currentRole === 'ADMIN' && (
                              <button
                                type="button"
                                onClick={() => void deleteLangFileQueued(f.fileName)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-coralcontainer/50 hover:text-coraltext"
                                title="Пометить файл на удаление"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </>
                        )}
                        {f.isDeletedQueued && (
                          <button
                            type="button"
                            onClick={() => void restoreQueuedLangFile(f.fileName)}
                            className="inline-flex items-center gap-1 rounded-lg bg-surface px-2.5 py-1 text-slate-200 hover:bg-surfacevar"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Отменить удаление
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Category Rules Editor */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-400">
                  Строки автоматически распределяются по тематическим папкам по префиксам ключей.
                  Несовпавшие частые префиксы (≥2 строк) также собираются в автопапки.
                </p>
                {canManage && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRulesDraft(DEFAULT_UNIVERSAL_CATEGORY_RULES)}
                      className="rounded-lg bg-surfacevar px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-600"
                    >
                      Сбросить на 13 стандартных
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setRulesDraft((prev) => [
                          ...prev,
                          {
                            id: `cat_${Date.now().toString(36)}`,
                            label: 'Новая папка',
                            prefix: 'custom',
                            iconKey: 'folder',
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-skycontainer px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-skyaccent hover:text-slate-950"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Добавить правило
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                {rulesDraft.map((rule, idx) => (
                  <div
                    key={`${rule.id}_${idx}`}
                    className="grid grid-cols-1 gap-2 rounded-xl border border-outline bg-surfacelow p-3 sm:grid-cols-12"
                  >
                    <input
                      type="text"
                      disabled={!canManage}
                      value={rule.label}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRulesDraft((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, label: val } : r))
                        );
                      }}
                      placeholder="Название папки"
                      className="rounded-lg border border-outline bg-surface px-2.5 py-1.5 text-xs text-slate-100 sm:col-span-4"
                    />
                    <input
                      type="text"
                      disabled={!canManage}
                      value={rule.prefix}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRulesDraft((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, prefix: val } : r))
                        );
                      }}
                      placeholder="Префиксы через запятую (ui,hud,btn)"
                      className="rounded-lg border border-outline bg-surface px-2.5 py-1.5 font-mono-code text-xs text-sky-300 sm:col-span-7"
                    />
                    {canManage && (
                      <div className="flex items-center justify-end sm:col-span-1">
                        <button
                          type="button"
                          onClick={() => setRulesDraft((prev) => prev.filter((_, i) => i !== idx))}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-coralcontainer/40 hover:text-coraltext"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {canManage && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSaveRules()}
                    className="rounded-xl bg-skyaccent px-5 py-2 text-xs font-bold text-slate-950 hover:bg-sky-300"
                  >
                    {busy ? 'Сохранение...' : 'Сохранить правила папок'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
