import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  CheckSquare,
  FolderPlus,
  MessageSquarePlus,
  RefreshCw,
  Replace,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  type MergedLocalizationEntry,
  type StringFilterMode,
  type VirtualFolderEntryRef,
  canReviewAndAssign,
} from '../types/models';
import {
  filterAndSortEntries,
  indexAndSliceByLineRange,
} from '../engines/workspaceComputation';
import { useWorkspace } from '../context/WorkspaceContext';
import { EditorSidebar } from '../components/EditorSidebar';
import { InlineEntryCard } from '../components/InlineEntryCard';
import { GlossaryDrawer } from '../components/GlossaryDrawer';
import { BulkReplaceModal } from '../components/BulkReplaceModal';
import { VirtualFolderBatchModal } from '../components/VirtualFolderBatchModal';

interface EditorPageProps {
  glossaryOpen: boolean;
  setGlossaryOpen: React.Dispatch<React.SetStateAction<boolean>>;
  bulkReplaceOpen: boolean;
  setBulkReplaceOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

const PAGE_STEP = 80;

export const EditorPage: React.FC<EditorPageProps> = ({
  glossaryOpen,
  setGlossaryOpen,
  bulkReplaceOpen,
  setBulkReplaceOpen,
}) => {
  const {
    currentUser,
    stage1,
    myPendingEdits,
    currentRole,
    glossaryTerms,
    virtualFolders,
    isSyncingGitHub,
    gitHubError,
    selectedFolderId,
    setSelectedFolderId,
    activeLineRange,
    clearActiveLineRange,
    refreshFromGitHub,
    saveTranslation,
    toggleTechnical,
    setEntryNeedsEdit,
    setEntryApproved,
    setEntryContextNote,
    revertSinglePendingEdit,
    applyBatchApproved,
  } = useWorkspace();

  const canReview = canReviewAndAssign(currentRole);

  const [filterMode, setFilterMode] = useState<StringFilterMode>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_STEP);
  const [activeCompositeId, setActiveCompositeId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const lastClickedIndexRef = useRef<number | null>(null);
  const inputRefsMap = useRef<Map<string, HTMLTextAreaElement>>(new Map());

  const [batchModal, setBatchModal] = useState<{
    open: boolean;
    mode: 'virtual_folder' | 'context_note';
  }>({ open: false, mode: 'virtual_folder' });

  // Resolve entries belonging to active file or selected category/virtual folder
  const { baseEntries, activeScopeLabel } = useMemo(() => {
    if (!selectedFolderId) {
      const fileSummary = stage1.fileSummaries.find(
        (f) => f.fileName === stage1.effectiveActiveFile
      );
      return {
        baseEntries: stage1.allEntriesForActiveFile,
        activeScopeLabel: fileSummary?.effectiveTitle || stage1.effectiveActiveFile || 'Нет файла',
      };
    }

    if (selectedFolderId.startsWith('vf::')) {
      const vfId = selectedFolderId.slice(4);
      const vf = virtualFolders.find((v) => v.id === vfId);
      const entries = (vf?.entries ?? [])
        .map((ref) => stage1.entriesByCompositeId.get(`${ref.fileName}::${ref.entryKey}`))
        .filter((e): e is MergedLocalizationEntry => Boolean(e));
      return {
        baseEntries: entries,
        activeScopeLabel: vf ? `Подборка: ${vf.name}` : 'Виртуальная подборка',
      };
    }

    const folderCluster = stage1.allFolders.find((f) => f.id === selectedFolderId);
    const entries = stage1.allEntriesForActiveFile.filter((e) => e.categoryId === selectedFolderId);
    return {
      baseEntries: entries,
      activeScopeLabel: folderCluster?.label || selectedFolderId,
    };
  }, [
    selectedFolderId,
    stage1.allEntriesForActiveFile,
    stage1.fileSummaries,
    stage1.effectiveActiveFile,
    stage1.entriesByCompositeId,
    stage1.allFolders,
    virtualFolders,
  ]);

  const rangedBaseEntries = useMemo(
    () =>
      indexAndSliceByLineRange(
        baseEntries,
        activeLineRange?.startLine ?? 0,
        activeLineRange?.endLine ?? 0
      ),
    [baseEntries, activeLineRange]
  );

  const filteredEntries = useMemo(
    () => filterAndSortEntries(rangedBaseEntries, filterMode, searchQuery.trim().toLowerCase()),
    [rangedBaseEntries, filterMode, searchQuery]
  );

  const visibleEntries = useMemo(
    () => filteredEntries.slice(0, visibleLimit),
    [filteredEntries, visibleLimit]
  );

  const registerInputRef = useCallback((cid: string, el: HTMLTextAreaElement | null) => {
    if (el) inputRefsMap.current.set(cid, el);
    else inputRefsMap.current.delete(cid);
  }, []);

  const handleToggleSelect = useCallback(
    (compositeId: string, shiftKey: boolean) => {
      const clickedIdx = filteredEntries.findIndex((e) => e.compositeId === compositeId);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (shiftKey && lastClickedIndexRef.current !== null && clickedIdx >= 0) {
          const from = Math.min(lastClickedIndexRef.current, clickedIdx);
          const to = Math.max(lastClickedIndexRef.current, clickedIdx);
          for (let i = from; i <= to; i++) {
            next.add(filteredEntries[i].compositeId);
          }
        } else {
          if (next.has(compositeId)) next.delete(compositeId);
          else next.add(compositeId);
        }
        return next;
      });
      if (clickedIdx >= 0) lastClickedIndexRef.current = clickedIdx;
    },
    [filteredEntries]
  );

  const handleSaveAndMaybeAdvance = useCallback(
    async (entry: MergedLocalizationEntry, newValue: string, focusNext: boolean) => {
      await saveTranslation(entry, newValue);
      if (focusNext) {
        const curIdx = filteredEntries.findIndex((e) => e.compositeId === entry.compositeId);
        const nextEntry = curIdx >= 0 ? filteredEntries[curIdx + 1] : null;
        if (nextEntry) {
          if (curIdx + 1 >= visibleLimit) {
            setVisibleLimit((lim) => lim + PAGE_STEP);
          }
          requestAnimationFrame(() => {
            const nextEl = inputRefsMap.current.get(nextEntry.compositeId);
            if (nextEl) {
              nextEl.focus();
              nextEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          });
        }
      }
    },
    [saveTranslation, filteredEntries, visibleLimit]
  );

  const handleRevertPending = useCallback(
    async (entry: MergedLocalizationEntry) => {
      const pending = myPendingEdits.find(
        (p) => p.fileName === entry.fileName && p.entryKey === entry.key
      );
      if (pending) await revertSinglePendingEdit(pending.id);
    },
    [myPendingEdits, revertSinglePendingEdit]
  );

  const handleInsertGlossaryIntoActive = useCallback(
    (translation: string) => {
      const targetId = activeCompositeId || visibleEntries[0]?.compositeId;
      if (!targetId) return;
      const el = inputRefsMap.current.get(targetId);
      if (!el) return;
      const start = el.selectionStart ?? el.value.length;
      const end = el.selectionEnd ?? el.value.length;
      const nextVal = el.value.slice(0, start) + translation + el.value.slice(end);
      // Trigger React controlled textarea onChange cleanly
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLTextAreaElement.prototype,
        'value'
      )?.set;
      setter?.call(el, nextVal);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.focus();
      requestAnimationFrame(() => {
        const pos = start + translation.length;
        el.setSelectionRange(pos, pos);
      });
    },
    [activeCompositeId, visibleEntries]
  );

  const selectedEntryRefs = useMemo<VirtualFolderEntryRef[]>(() => {
    const refs: VirtualFolderEntryRef[] = [];
    for (const cid of selectedIds) {
      const entry = stage1.entriesByCompositeId.get(cid);
      if (entry) refs.push({ fileName: entry.fileName, entryKey: entry.key });
    }
    return refs;
  }, [selectedIds, stage1.entriesByCompositeId]);

  const selectAllVisible = () => {
    setSelectedIds(new Set(filteredEntries.map((e) => e.compositeId)));
  };

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden">
      {/* Left Column: Sidebar */}
      <EditorSidebar
        filterMode={filterMode}
        onChangeFilterMode={(mode) => {
          setFilterMode(mode);
          setVisibleLimit(PAGE_STEP);
        }}
      />

      {/* Center Column: Inline Cards Workspace */}
      <main className="animate-fade-in relative flex min-w-0 flex-1 flex-col overflow-hidden bg-slatebg">
        {/* Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline bg-surface/60 px-5 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate font-display text-base font-bold text-slate-50">
                {activeScopeLabel}
              </h1>
              {selectedFolderId && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFolderId(null);
                    clearActiveLineRange();
                  }}
                  className="rounded-md bg-surfacevar px-2 py-0.5 text-[11px] text-slate-300 transition-colors hover:bg-slate-600"
                >
                  Показать все строки
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              Показано {filteredEntries.length} из {rangedBaseEntries.length}
              {activeLineRange ? ` (диапазон из ${baseEntries.length})` : ''} •{' '}
              <span className="font-mono-code text-slate-300">Ctrl+Enter</span> сохранить и далее •{' '}
              <span className="font-mono-code text-slate-300">Alt+T</span> тех. •{' '}
              <span className="font-mono-code text-slate-300">Alt+E</span> редактура
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setVisibleLimit(PAGE_STEP);
                }}
                placeholder="Поиск по ключу, тексту, контексту..."
                className="w-full rounded-xl border border-outline bg-surfacelow py-2 pl-8 pr-7 text-xs text-slate-100 placeholder:text-slate-500 focus:border-skyaccent focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-2 text-slate-500 hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={selectAllVisible}
              title="Выделить все отфильтрованные строки"
              className="inline-flex items-center gap-1.5 rounded-xl border border-outline bg-surfacelow px-3 py-2 text-xs font-medium text-slate-300 hover:border-skyaccent/60 hover:text-white"
            >
              <CheckSquare className="h-3.5 w-3.5" />
              Выбрать все
            </button>

            <button
              type="button"
              onClick={() => setBulkReplaceOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-outline bg-surfacelow px-3 py-2 text-xs font-medium text-slate-200 hover:border-skyaccent/60 hover:text-skyaccent"
            >
              <Replace className="h-3.5 w-3.5" />
              Замена
            </button>

            <button
              type="button"
              onClick={() => setGlossaryOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                glossaryOpen
                  ? 'border-skyaccent bg-skycontainer/60 text-sky-200'
                  : 'border-outline bg-surfacelow text-slate-200 hover:border-skyaccent/60'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Глоссарий
            </button>
          </div>
        </div>

        {/* Active Task Line Range Filter Banner */}
        {activeLineRange && (
          <div className="animate-fade-up flex flex-wrap items-center justify-between gap-2 border-b border-skyaccent/40 bg-skycontainer/40 px-5 py-2 text-xs">
            <div className="flex items-center gap-2 text-sky-100">
              <span className="rounded-md bg-skyaccent px-2 py-0.5 font-mono-code text-[11px] font-bold text-slate-950">
                {activeLineRange.label}
              </span>
              <span className="text-sky-200">
                Открыт диапазон строк по задаче ({rangedBaseEntries.length} из {baseEntries.length})
              </span>
            </div>
            <button
              type="button"
              onClick={clearActiveLineRange}
              className="inline-flex items-center gap-1 rounded-lg bg-surface px-2.5 py-1 text-xs font-semibold text-slate-200 transition-colors hover:bg-surfacevar"
            >
              <X className="h-3.5 w-3.5" />
              Показать все строки
            </button>
          </div>
        )}

        {/* Multi-Select Batch Action Bar */}
        {selectedIds.size > 0 && (
          <div className="animate-fade-up flex flex-wrap items-center justify-between gap-2 border-b border-skyaccent/40 bg-skycontainer/50 px-5 py-2.5 text-xs">
            <div className="flex items-center gap-2 font-semibold text-sky-100">
              <span>Выбрано строк: {selectedIds.size}</span>
              <span className="text-[11px] font-normal text-sky-200/80">
                (Shift+Клик для диапазона)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setBatchModal({ open: true, mode: 'virtual_folder' })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 font-semibold text-white hover:bg-violet-500"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                В виртуальную папку
              </button>
              <button
                type="button"
                onClick={() => setBatchModal({ open: true, mode: 'context_note' })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-skyaccent px-3 py-1.5 font-bold text-slate-950 hover:bg-sky-300"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                Задать контекст
              </button>
              {canReview && (
                <button
                  type="button"
                  onClick={async () => {
                    await applyBatchApproved(selectedEntryRefs, true);
                    setSelectedIds(new Set());
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emeraldaccent px-3 py-1.5 font-bold text-slate-950 hover:bg-emerald-300"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Утвердить все
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="rounded-lg bg-surface/80 px-2.5 py-1.5 text-slate-200 hover:bg-surface"
              >
                Снять
              </button>
            </div>
          </div>
        )}

        {/* GitHub Error Banner */}
        {gitHubError && (
          <div className="mx-5 mt-3 flex items-center justify-between gap-2 rounded-xl border border-coralaccent/50 bg-coralcontainer/30 px-4 py-2.5 text-xs text-coraltext">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {gitHubError}
            </span>
            <button
              type="button"
              onClick={() => void refreshFromGitHub()}
              className="rounded-lg bg-surface px-2.5 py-1 text-slate-200 hover:bg-surfacevar"
            >
              Повторить
            </button>
          </div>
        )}

        {/* Entries Scroll Area */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {isSyncingGitHub && stage1.allEntriesForActiveFile.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-slate-400">
              <RefreshCw className="h-8 w-8 animate-spin text-skyaccent" />
              <p className="mt-3 text-sm font-medium">Загрузка файлов локализации из GitHub...</p>
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="mx-auto mt-10 max-w-md rounded-2xl border border-dashed border-outline p-8 text-center">
              <Sparkles className="mx-auto h-8 w-8 text-slate-500" />
              <p className="mt-3 text-sm font-semibold text-slate-200">
                {baseEntries.length === 0
                  ? 'В этом проекте или файле пока нет строк'
                  : 'По выбранному фильтру и поиску строк не найдено'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {baseEntries.length === 0
                  ? 'Загрузите файл локализации через меню «Файлы» или проверьте путь к папке в настройках репозитория.'
                  : 'Попробуйте сбросить фильтр или изменить поисковый запрос.'}
              </p>
            </div>
          ) : (
            <div className="mx-auto max-w-6xl space-y-2.5 pb-12">
              {visibleEntries.map((entry) => (
                <InlineEntryCard
                  key={entry.compositeId}
                  entry={entry}
                  glossaryTerms={glossaryTerms}
                  currentUserId={currentUser?.id ?? ''}
                  canReview={canReview}
                  isSelected={selectedIds.has(entry.compositeId)}
                  isActive={activeCompositeId === entry.compositeId}
                  registerInputRef={registerInputRef}
                  onFocusCard={(e) => setActiveCompositeId(e.compositeId)}
                  onToggleSelect={handleToggleSelect}
                  onSaveTranslation={handleSaveAndMaybeAdvance}
                  onToggleTechnical={toggleTechnical}
                  onSetNeedsEdit={setEntryNeedsEdit}
                  onSetApproved={setEntryApproved}
                  onSetContextNote={setEntryContextNote}
                  onRevertPending={handleRevertPending}
                />
              ))}

              {visibleLimit < filteredEntries.length && (
                <div className="flex justify-center pt-4">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((lim) => lim + PAGE_STEP)}
                    className="rounded-xl border border-outline bg-surface px-5 py-2.5 text-xs font-semibold text-skyaccent hover:border-skyaccent hover:bg-surfacevar"
                  >
                    Загрузить ещё ({filteredEntries.length - visibleLimit} осталось)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Right Slide-Over Collapsible Glossary Drawer */}
      <GlossaryDrawer
        open={glossaryOpen}
        onClose={() => setGlossaryOpen(false)}
        onInsertIntoActive={handleInsertGlossaryIntoActive}
      />

      {/* Modals */}
      <BulkReplaceModal
        open={bulkReplaceOpen}
        onClose={() => setBulkReplaceOpen(false)}
        currentFolderEntries={baseEntries}
        currentFolderLabel={activeScopeLabel}
      />

      <VirtualFolderBatchModal
        open={batchModal.open}
        mode={batchModal.mode}
        selectedEntries={selectedEntryRefs}
        onClose={() => setBatchModal((m) => ({ ...m, open: false }))}
        onCompleted={() => setSelectedIds(new Set())}
      />
    </div>
  );
};
