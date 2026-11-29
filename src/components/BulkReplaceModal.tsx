import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Replace, X } from 'lucide-react';
import {
  BULK_REPLACE_SCOPE_LABELS,
  type BulkReplaceOptions,
  type BulkReplaceScope,
  buildBulkReplacePreview,
} from '../engines/bulkReplaceEngine';
import type { MergedLocalizationEntry } from '../types/models';
import { useWorkspace } from '../context/WorkspaceContext';

interface BulkReplaceModalProps {
  open: boolean;
  onClose: () => void;
  currentFolderEntries: MergedLocalizationEntry[];
  currentFolderLabel: string;
}

export const BulkReplaceModal: React.FC<BulkReplaceModalProps> = ({
  open,
  onClose,
  currentFolderEntries,
  currentFolderLabel,
}) => {
  const { stage1, applyBulkReplace } = useWorkspace();

  const [findQuery, setFindQuery] = useState('');
  const [replaceWith, setReplaceWith] = useState('');
  const [scope, setScope] = useState<BulkReplaceScope>('ACTIVE_FILE');
  const [options, setOptions] = useState<BulkReplaceOptions>({
    ignoreCase: true,
    wholeWordOnly: false,
    preserveTags: true,
    skipApproved: false,
  });
  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const candidates = useMemo(() => {
    if (scope === 'CURRENT_FOLDER') return currentFolderEntries;
    if (scope === 'ACTIVE_FILE') return stage1.allEntriesForActiveFile;
    return Array.from(stage1.entriesByCompositeId.values());
  }, [scope, currentFolderEntries, stage1.allEntriesForActiveFile, stage1.entriesByCompositeId]);

  const preview = useMemo(
    () => buildBulkReplacePreview(candidates, findQuery, replaceWith, scope, options),
    [candidates, findQuery, replaceWith, scope, options]
  );

  const selectedItems = useMemo(
    () => preview.items.filter((i) => !excludedIds.has(i.entry.compositeId)),
    [preview.items, excludedIds]
  );

  if (!open) return null;

  const toggleItem = (cid: string) => {
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(cid)) next.delete(cid);
      else next.add(cid);
      return next;
    });
  };

  const handleApply = async () => {
    if (selectedItems.length === 0) return;
    setBusy(true);
    try {
      await applyBulkReplace(selectedItems);
      setExcludedIds(new Set());
      onClose();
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
      <div className="animate-modal-pop flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-outline bg-surface shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-outline px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Replace className="h-5 w-5 text-skyaccent" />
            <div>
              <h2 className="font-display text-lg font-bold text-slate-50">
                Массовая замена слов с предпросмотром
              </h2>
              <p className="text-xs text-slate-400">
                Область: {BULK_REPLACE_SCOPE_LABELS[scope]}
                {scope === 'CURRENT_FOLDER' ? ` (${currentFolderLabel})` : ''} • Проверено строк:{' '}
                {preview.scannedEntriesCount}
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

        {/* Controls */}
        <div className="space-y-3 border-b border-outline bg-surfacelow p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Найти в переводах
              </label>
              <input
                type="text"
                value={findQuery}
                onChange={(e) => {
                  setFindQuery(e.target.value);
                  setExcludedIds(new Set());
                }}
                placeholder="Например: Фьюжн"
                className="w-full rounded-xl border border-outline bg-surface px-3.5 py-2 text-sm text-slate-100 focus:border-skyaccent focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Заменить на</label>
              <input
                type="text"
                value={replaceWith}
                onChange={(e) => setReplaceWith(e.target.value)}
                placeholder="Например: Слияние"
                className="w-full rounded-xl border border-outline bg-surface px-3.5 py-2 text-sm text-slate-100 focus:border-skyaccent focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Scope chips */}
            <div className="flex flex-wrap gap-1.5">
              {(['CURRENT_FOLDER', 'ACTIVE_FILE', 'ALL_FILES'] as BulkReplaceScope[]).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => {
                    setScope(sc);
                    setExcludedIds(new Set());
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    scope === sc
                      ? 'bg-skyaccent text-slate-950'
                      : 'bg-surface text-slate-300 hover:bg-surfacevar'
                  }`}
                >
                  {BULK_REPLACE_SCOPE_LABELS[sc]}
                </button>
              ))}
            </div>

            {/* Option checkboxes */}
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={options.ignoreCase}
                  onChange={(e) => setOptions((o) => ({ ...o, ignoreCase: e.target.checked }))}
                  className="rounded border-outline bg-surface text-skyaccent"
                />
                Без регистра
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={options.wholeWordOnly}
                  onChange={(e) => setOptions((o) => ({ ...o, wholeWordOnly: e.target.checked }))}
                  className="rounded border-outline bg-surface text-skyaccent"
                />
                Целые слова
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={options.preserveTags}
                  onChange={(e) => setOptions((o) => ({ ...o, preserveTags: e.target.checked }))}
                  className="rounded border-outline bg-surface text-skyaccent"
                />
                Защита тегов
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={options.skipApproved}
                  onChange={(e) => setOptions((o) => ({ ...o, skipApproved: e.target.checked }))}
                  className="rounded border-outline bg-surface text-skyaccent"
                />
                Пропустить утвержд.
              </label>
            </div>
          </div>
        </div>

        {/* Live Diff Preview List */}
        <div className="flex-1 overflow-y-auto p-5">
          {!findQuery ? (
            <div className="rounded-xl border border-dashed border-outline p-10 text-center text-sm text-slate-400">
              Введите слово или фразу для поиска — здесь мгновенно появится список всех затрагиваемых
              строк с предпросмотром «было → стало».
            </div>
          ) : preview.items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-outline p-10 text-center text-sm text-slate-400">
              Совпадений в переведённых строках не найдено.
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <span>
                  Найдено строк: <strong className="text-slate-100">{preview.affectedEntriesCount}</strong> •
                  Всего замен: <strong className="text-skyaccent">{preview.totalReplacementsCount}</strong>
                </span>
                {preview.tagWarningCount > 0 && (
                  <span className="inline-flex items-center gap-1 text-coraltext">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Предупреждений по тегам: {preview.tagWarningCount}
                  </span>
                )}
              </div>

              {preview.items.slice(0, 200).map((item) => {
                const checked = !excludedIds.has(item.entry.compositeId);
                return (
                  <div
                    key={item.entry.compositeId}
                    className={`rounded-xl border p-3 text-xs transition ${
                      checked
                        ? 'border-outline bg-surfacelow/90'
                        : 'border-outline/40 bg-surfacelow/30 opacity-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex min-w-0 cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleItem(item.entry.compositeId)}
                          className="h-4 w-4 rounded border-outline bg-surface text-skyaccent"
                        />
                        <span className="truncate font-mono-code font-semibold text-sky-300">
                          {item.entry.key}
                        </span>
                        <span className="rounded bg-surface px-1.5 py-0.5 font-mono-code text-[10px] text-slate-400">
                          {item.entry.fileName}
                        </span>
                      </label>
                      <div className="flex items-center gap-1.5">
                        {item.wouldBreakTags && (
                          <span className="rounded bg-coralcontainer px-1.5 py-0.5 text-[10px] font-semibold text-coraltext">
                            Потеря тега!
                          </span>
                        )}
                        <span className="rounded bg-skycontainer/50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200">
                          ×{item.matchCount}
                        </span>
                      </div>
                    </div>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="rounded-lg bg-coralcontainer/20 px-2.5 py-1.5 text-slate-300">
                        <span className="text-coraltext">− </span>
                        {item.oldTranslation}
                      </div>
                      <div className="rounded-lg bg-emeraldcontainer/20 px-2.5 py-1.5 text-emerald-100">
                        <span className="text-emeraldaccent">+ </span>
                        {item.newTranslation}
                      </div>
                    </div>
                  </div>
                );
              })}
              {preview.items.length > 200 && (
                <p className="text-center text-xs text-slate-400">
                  Показаны первые 200 строк из {preview.items.length}. При нажатии «Применить»
                  обработаются все выбранные строки.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-outline bg-surfacelow px-5 py-3.5">
          <span className="text-xs text-slate-400">
            Выбрано к замене: <strong className="text-slate-100">{selectedItems.length}</strong> строк
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-surface px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-surfacevar"
            >
              Отмена
            </button>
            <button
              type="button"
              disabled={busy || selectedItems.length === 0}
              onClick={() => void handleApply()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-skyaccent px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-40"
            >
              <CheckCircle2 className="h-4 w-4" />
              {busy ? 'Применение...' : `Применить замену (${selectedItems.length})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
