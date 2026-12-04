import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FileText,
  FileUp,
  FolderPlus,
  FolderTree,
  History,
  List,
  MessageSquarePlus,
  RefreshCw,
  Replace,
  Settings,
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
import { ChangesPanel } from '../components/ChangesPanel';
import { FocusedEntryEditor } from '../components/FocusedEntryEditor';
import {
  type ListSortMode,
  type SearchFieldScope,
  StringsListPanel,
} from '../components/StringsListPanel';
import { NavigatorDrawer } from '../components/NavigatorDrawer';
import { InlineEntryCard } from '../components/InlineEntryCard';
import { GlossaryDrawer } from '../components/GlossaryDrawer';
import { BulkReplaceModal } from '../components/BulkReplaceModal';
import { VirtualFolderBatchModal } from '../components/VirtualFolderBatchModal';

interface EditorPageProps {
  glossaryOpen: boolean;
  setGlossaryOpen: React.Dispatch<React.SetStateAction<boolean>>;
  bulkReplaceOpen: boolean;
  setBulkReplaceOpen: React.Dispatch<React.SetStateAction<boolean>>;
  onOpenGitSync: () => void;
  onOpenFileManager: () => void;
}

type EditorViewMode = 'focus' | 'list';

const VIEW_MODE_KEY = 'mt_editor_view_mode';
const PAGE_STEP = 80;

function matchesRichSearch(
  entry: MergedLocalizationEntry,
  rawQuery: string,
  scope: SearchFieldScope
): boolean {
  const trimmed = rawQuery.trim();
  if (!trimmed) return true;

  // Support quick line number or range syntax like "#42", "42", "10-50", "#10-50"
  const lineRangeMatch = trimmed.match(/^#?(\d+)\s*[-–]\s*#?(\d+)$/);
  if (lineRangeMatch && (scope === 'line' || trimmed.startsWith('#'))) {
    const start = Number(lineRangeMatch[1]);
    const end = Number(lineRangeMatch[2]);
    const lo = Math.min(start, end);
    const hi = Math.max(start, end);
    return entry.lineNumber >= lo && entry.lineNumber <= hi;
  }

  const exactLineMatch = trimmed.match(/^#(\d+)$/);
  if (exactLineMatch) {
    return entry.lineNumber === Number(exactLineMatch[1]);
  }

  if (scope === 'line') {
    const num = Number(trimmed.replace(/^#/, ''));
    if (!Number.isNaN(num) && num > 0) {
      return entry.lineNumber === num || String(entry.lineNumber).includes(trimmed.replace(/^#/, ''));
    }
    return false;
  }

  const q = trimmed.toLowerCase();
  switch (scope) {
    case 'key':
      return entry.key.toLowerCase().includes(q);
    case 'original':
      return entry.originalText.toLowerCase().includes(q);
    case 'translation':
      return entry.currentTranslation.toLowerCase().includes(q);
    case 'all':
    default:
      return (
        entry.searchBlob.includes(q) ||
        entry.needsEditComment.toLowerCase().includes(q) ||
        String(entry.lineNumber) === q
      );
  }
}

export const EditorPage: React.FC<EditorPageProps> = ({
  glossaryOpen,
  setGlossaryOpen,
  bulkReplaceOpen,
  setBulkReplaceOpen,
  onOpenGitSync,
  onOpenFileManager,
}) => {
  const {
    currentUser,
    activeRepo,
    repoLoading,
    ghFilesMap,
    stage1,
    myPendingEdits,
    teamPendingEdits,
    currentRole,
    glossaryTerms,
    virtualFolders,
    isSyncingGitHub,
    gitHubError,
    gitHubWarning,
    selectedFolderId,
    setSelectedFileName,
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

  const activeFileWarning = stage1.effectiveActiveFile
    ? ghFilesMap.get(stage1.effectiveActiveFile)?.parseWarning ?? null
    : null;

  const canReview = canReviewAndAssign(currentRole);

  const [viewMode, setViewMode] = useState<EditorViewMode>(() => {
    try {
      return localStorage.getItem(VIEW_MODE_KEY) === 'list' ? 'list' : 'focus';
    } catch {
      return 'focus';
    }
  });

  const [navigatorOpen, setNavigatorOpen] = useState(false);
  const [filterMode, setFilterMode] = useState<StringFilterMode>('ALL');
  const [onlyMyDrafts, setOnlyMyDrafts] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState<SearchFieldScope>('all');
  const [sortMode, setSortMode] = useState<ListSortMode>('file_order');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_STEP);
  const [activeCompositeId, setActiveCompositeId] = useState<string | null>(null);
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const lastClickedIndexRef = useRef<number | null>(null);
  const listInputRefsMap = useRef<Map<string, HTMLTextAreaElement>>(new Map());
  const focusInputRef = useRef<HTMLTextAreaElement | null>(null);

  const [batchModal, setBatchModal] = useState<{
    open: boolean;
    mode: 'virtual_folder' | 'context_note';
  }>({ open: false, mode: 'virtual_folder' });

  const handleChangeViewMode = (mode: EditorViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem(VIEW_MODE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  };

  // Resolve entries belonging to active file or selected category/virtual folder
  const { baseEntries, activeFileTitle, activeFolderLabel } = useMemo(() => {
    const fileSummary = stage1.fileSummaries.find(
      (f) => f.fileName === stage1.effectiveActiveFile
    );
    const fileTitle = fileSummary?.effectiveTitle || stage1.effectiveActiveFile || 'Нет файла';

    if (!selectedFolderId) {
      return {
        baseEntries: stage1.allEntriesForActiveFile,
        activeFileTitle: fileTitle,
        activeFolderLabel: null as string | null,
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
        activeFileTitle: fileTitle,
        activeFolderLabel: vf ? `Подборка: ${vf.name}` : 'Виртуальная подборка',
      };
    }

    const folderCluster = stage1.allFolders.find((f) => f.id === selectedFolderId);
    const entries = stage1.allEntriesForActiveFile.filter((e) => e.categoryId === selectedFolderId);
    return {
      baseEntries: entries,
      activeFileTitle: fileTitle,
      activeFolderLabel: folderCluster?.label || selectedFolderId,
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

  const activeScopeLabel = activeFolderLabel
    ? `${activeFileTitle} / ${activeFolderLabel}`
    : activeFileTitle;

  const rangedBaseEntries = useMemo(
    () =>
      indexAndSliceByLineRange(
        baseEntries,
        activeLineRange?.startLine ?? 0,
        activeLineRange?.endLine ?? 0
      ),
    [baseEntries, activeLineRange]
  );

  // Scope stats for right panel filter badges
  const myPendingCompositeSet = useMemo(
    () => new Set(myPendingEdits.map((p) => `${p.fileName}::${p.entryKey}`)),
    [myPendingEdits]
  );

  const { myDraftsCountInScope, needsEditCountInScope, tagErrorsCountInScope } = useMemo(() => {
    let myDrafts = 0;
    let needsEdit = 0;
    let tagErrors = 0;
    for (const e of rangedBaseEntries) {
      if (myPendingCompositeSet.has(e.compositeId)) myDrafts++;
      if (e.needsEdit) needsEdit++;
      if (!e.technical && e.missingTags.length > 0) tagErrors++;
    }
    return {
      myDraftsCountInScope: myDrafts,
      needsEditCountInScope: needsEdit,
      tagErrorsCountInScope: tagErrors,
    };
  }, [rangedBaseEntries, myPendingCompositeSet]);

  const filteredEntries = useMemo(() => {
    const statusFiltered = onlyMyDrafts
      ? rangedBaseEntries.filter((e) => myPendingCompositeSet.has(e.compositeId))
      : filterAndSortEntries(rangedBaseEntries, filterMode, '');

    const searched = searchQuery.trim()
      ? statusFiltered.filter((e) => matchesRichSearch(e, searchQuery, searchScope))
      : statusFiltered;

    if (sortMode === 'file_order') {
      return [...searched].sort((a, b) => a.lineNumber - b.lineNumber);
    }
    return searched;
  }, [
    rangedBaseEntries,
    onlyMyDrafts,
    myPendingCompositeSet,
    filterMode,
    searchQuery,
    searchScope,
    sortMode,
  ]);

  const visibleListEntries = useMemo(
    () => filteredEntries.slice(0, visibleLimit),
    [filteredEntries, visibleLimit]
  );

  // Keep activeCompositeId pointing to a valid entry in filteredEntries
  useEffect(() => {
    if (filteredEntries.length === 0) {
      return;
    }
    const stillVisible = activeCompositeId
      ? filteredEntries.some((e) => e.compositeId === activeCompositeId)
      : false;
    if (!stillVisible) {
      setActiveCompositeId(filteredEntries[0].compositeId);
    }
  }, [filteredEntries, activeCompositeId]);

  const activeEntryIndex = useMemo(() => {
    if (!activeCompositeId) return filteredEntries.length > 0 ? 0 : -1;
    return filteredEntries.findIndex((e) => e.compositeId === activeCompositeId);
  }, [filteredEntries, activeCompositeId]);

  const activeEntry = useMemo(() => {
    if (activeEntryIndex >= 0) return filteredEntries[activeEntryIndex];
    if (activeCompositeId) return stage1.entriesByCompositeId.get(activeCompositeId) ?? null;
    return null;
  }, [activeEntryIndex, filteredEntries, activeCompositeId, stage1.entriesByCompositeId]);

  const registerListInputRef = useCallback((cid: string, el: HTMLTextAreaElement | null) => {
    if (el) listInputRefsMap.current.set(cid, el);
    else listInputRefsMap.current.delete(cid);
  }, []);

  const registerFocusInputRef = useCallback((el: HTMLTextAreaElement | null) => {
    focusInputRef.current = el;
  }, []);

  const handleSelectEntry = useCallback(
    (entry: MergedLocalizationEntry) => {
      setActiveCompositeId(entry.compositeId);
      if (viewMode === 'list') {
        const idx = filteredEntries.findIndex((e) => e.compositeId === entry.compositeId);
        if (idx >= visibleLimit) {
          setVisibleLimit(idx + PAGE_STEP);
        }
        requestAnimationFrame(() => {
          const el = listInputRefsMap.current.get(entry.compositeId);
          if (el) {
            el.focus();
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        });
      }
    },
    [viewMode, filteredEntries, visibleLimit]
  );

  const handleSelectFromChangesPanel = useCallback(
    (fileName: string, entryKey: string) => {
      const cid = `${fileName}::${entryKey}`;
      if (fileName && fileName !== stage1.effectiveActiveFile) {
        setSelectedFileName(fileName);
        setSelectedFolderId(null);
        clearActiveLineRange();
      }
      // If current filter/search hides this entry, relax filters so it becomes visible
      const inCurrent = filteredEntries.some((e) => e.compositeId === cid);
      if (!inCurrent) {
        setSelectedFolderId(null);
        clearActiveLineRange();
        setFilterMode('ALL');
        setOnlyMyDrafts(false);
        setSearchQuery('');
      }
      setActiveCompositeId(cid);
    },
    [
      stage1.effectiveActiveFile,
      setSelectedFileName,
      setSelectedFolderId,
      clearActiveLineRange,
      filteredEntries,
    ]
  );

  const handleJumpToProblem = useCallback(
    (entry: MergedLocalizationEntry) => {
      const inFiltered = filteredEntries.some((e) => e.compositeId === entry.compositeId);
      if (!inFiltered) {
        setFilterMode('ALL');
        setOnlyMyDrafts(false);
        setSearchQuery('');
      }
      setActiveCompositeId(entry.compositeId);
      requestAnimationFrame(() => {
        focusInputRef.current?.focus();
      });
    },
    [filteredEntries]
  );

  const handleNavigateDelta = useCallback(
    (delta: -1 | 1) => {
      if (filteredEntries.length === 0) return;
      const cur = activeEntryIndex >= 0 ? activeEntryIndex : 0;
      const nextIdx = Math.max(0, Math.min(filteredEntries.length - 1, cur + delta));
      const next = filteredEntries[nextIdx];
      if (next) {
        setActiveCompositeId(next.compositeId);
        requestAnimationFrame(() => focusInputRef.current?.focus());
      }
    },
    [filteredEntries, activeEntryIndex]
  );

  const handleJumpNextUntranslated = useCallback(() => {
    if (filteredEntries.length === 0) return;
    const start = activeEntryIndex >= 0 ? activeEntryIndex + 1 : 0;
    const found =
      filteredEntries.slice(start).find((e) => !e.isDone) ??
      filteredEntries.slice(0, start).find((e) => !e.isDone);
    if (found) {
      setActiveCompositeId(found.compositeId);
      requestAnimationFrame(() => focusInputRef.current?.focus());
    }
  }, [filteredEntries, activeEntryIndex]);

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
          setActiveCompositeId(nextEntry.compositeId);
          if (viewMode === 'list') {
            if (curIdx + 1 >= visibleLimit) {
              setVisibleLimit((lim) => lim + PAGE_STEP);
            }
            requestAnimationFrame(() => {
              const nextEl = listInputRefsMap.current.get(nextEntry.compositeId);
              if (nextEl) {
                nextEl.focus();
                nextEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }
            });
          } else {
            requestAnimationFrame(() => {
              focusInputRef.current?.focus();
            });
          }
        }
      }
    },
    [saveTranslation, filteredEntries, visibleLimit, viewMode]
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
      const el =
        viewMode === 'focus'
          ? focusInputRef.current
          : listInputRefsMap.current.get(activeCompositeId || visibleListEntries[0]?.compositeId || '');
      if (!el) return;
      const start = el.selectionStart ?? el.value.length;
      const end = el.selectionEnd ?? el.value.length;
      const nextVal = el.value.slice(0, start) + translation + el.value.slice(end);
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
    [viewMode, activeCompositeId, visibleListEntries]
  );

  const selectedEntryRefs = useMemo<VirtualFolderEntryRef[]>(() => {
    const refs: VirtualFolderEntryRef[] = [];
    for (const cid of selectedIds) {
      const entry = stage1.entriesByCompositeId.get(cid);
      if (entry) refs.push({ fileName: entry.fileName, entryKey: entry.key });
    }
    return refs;
  }, [selectedIds, stage1.entriesByCompositeId]);

  const selectAllFiltered = useCallback(() => {
    setSelectedIds(new Set(filteredEntries.map((e) => e.compositeId)));
  }, [filteredEntries]);

  const toggleNavigator = () => {
    setNavigatorOpen((prev) => {
      const next = !prev;
      if (next) setGlossaryOpen(false);
      return next;
    });
  };

  const toggleGlossary = () => {
    setGlossaryOpen((prev) => {
      const next = !prev;
      if (next) setNavigatorOpen(false);
      return next;
    });
  };

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden bg-slatebg">
      {/* Compact Vertical Icon Rail (48px) — Files/Folders, Glossary, Tools without cluttering */}
      <nav
        aria-label="Инструменты редактора"
        className="z-50 flex h-full w-12 shrink-0 flex-col items-center justify-between border-r border-outline bg-surfacelow py-2.5"
      >
        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={toggleNavigator}
            title="Файлы, папки и виртуальные подборки"
            className={`relative flex h-9 w-9 items-center justify-center rounded-xl transition-all ${
              navigatorOpen
                ? 'bg-skyaccent text-slate-950 shadow-sm shadow-skyaccent/30'
                : 'text-slate-400 hover:bg-surface hover:text-slate-100'
            }`}
          >
            <FolderTree className="h-[18px] w-[18px]" />
            {selectedFolderId && !navigatorOpen && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-skyaccent" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleGlossary}
            title={`Глоссарий (${glossaryTerms.length})`}
            className={`relative flex h-9 w-9 items-center justify-center rounded-xl transition-all ${
              glossaryOpen
                ? 'bg-skyaccent text-slate-950 shadow-sm shadow-skyaccent/30'
                : 'text-slate-400 hover:bg-surface hover:text-slate-100'
            }`}
          >
            <BookOpen className="h-[18px] w-[18px]" />
            {glossaryTerms.length > 0 && !glossaryOpen && (
              <span className="absolute -right-0.5 -top-0.5 rounded-full bg-surfacevar px-1 font-mono-code text-[9px] font-bold text-sky-300">
                {glossaryTerms.length > 99 ? '99+' : glossaryTerms.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setBulkReplaceOpen(true)}
            title="Массовая замена слов с предпросмотром"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition-all hover:bg-surface hover:text-skyaccent"
          >
            <Replace className="h-[18px] w-[18px]" />
          </button>

          <button
            type="button"
            onClick={onOpenGitSync}
            title="История коммитов и черновики команды"
            className="relative flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition-all hover:bg-surface hover:text-skyaccent"
          >
            <History className="h-[18px] w-[18px]" />
            {teamPendingEdits.length > 0 && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-violet-400" />
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenFileManager}
          title="Загрузка файлов, ключи и правила категорий"
          className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition-all hover:bg-surface hover:text-skyaccent"
        >
          <FileUp className="h-[18px] w-[18px]" />
        </button>
      </nav>

      {/* PANE 1 (Left): Personal Pending Changes + Pinned Commit Bar (Screenshot 2) */}
      <ChangesPanel
        activeCompositeId={activeCompositeId}
        onSelectEntry={handleSelectFromChangesPanel}
        onOpenCommitHistory={onOpenGitSync}
      />

      {/* PANE 2 (Center): Focused Single-String Editor (Screenshot 1) or Card List */}
      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-slatebg">
        {/* Clean Minimalist Context Bar */}
        <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-outline bg-surfacelow/70 px-4">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={toggleNavigator}
              title="Открыть файлы и папки"
              className="inline-flex min-w-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold text-slate-200 transition-colors hover:bg-surface hover:text-skyaccent"
            >
              <FolderTree className="h-3.5 w-3.5 shrink-0 text-skyaccent" />
              <span className="truncate">{activeScopeLabel}</span>
            </button>

            {selectedFolderId && (
              <button
                type="button"
                onClick={() => {
                  setSelectedFolderId(null);
                  clearActiveLineRange();
                }}
                title="Сбросить папку и показать все строки файла"
                className="inline-flex shrink-0 items-center gap-1 rounded-md bg-surface px-1.5 py-0.5 text-[10.5px] text-slate-400 transition-colors hover:bg-surfacevar hover:text-slate-100"
              >
                <X className="h-3 w-3" />
                Все строки
              </button>
            )}

            {activeLineRange && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-skycontainer/70 px-2 py-0.5 font-mono-code text-[10.5px] font-semibold text-sky-200">
                {activeLineRange.label}
                <button
                  type="button"
                  onClick={clearActiveLineRange}
                  className="ml-0.5 rounded hover:text-white"
                  title="Сбросить диапазон задачи"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isSyncingGitHub && stage1.allEntriesForActiveFile.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-md bg-skycontainer/45 px-2 py-0.5 text-[10.5px] font-medium text-sky-200">
                <RefreshCw className="h-3 w-3 animate-spin text-skyaccent" />
                Синхронизация...
              </span>
            )}

            {/* Center View Mode Switcher: 1 строка | Список */}
            <div className="flex shrink-0 items-center rounded-lg border border-outline bg-surfacelow p-0.5">
              <button
                type="button"
                onClick={() => handleChangeViewMode('focus')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                  viewMode === 'focus'
                    ? 'bg-skyaccent text-slate-950'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
                title="Режим одной выбранной строки"
              >
                <FileText className="h-3 w-3" />
                1 строка
              </button>
              <button
                type="button"
                onClick={() => handleChangeViewMode('list')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                  viewMode === 'list'
                    ? 'bg-skyaccent text-slate-950'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
                title="Режим списка карточек"
              >
                <List className="h-3 w-3" />
                Список
              </button>
            </div>
          </div>
        </div>

        {/* Multi-Select Batch Action Bar (appears only when lines are selected) */}
        {selectedIds.size > 0 && (
          <div className="animate-fade-up flex flex-wrap items-center justify-between gap-2 border-b border-skyaccent/40 bg-skycontainer/45 px-4 py-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-sky-100">
              <span>Выбрано строк: {selectedIds.size}</span>
              <span className="hidden text-[11px] font-normal text-sky-200/80 sm:inline">
                (Shift+Клик для диапазона)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setBatchModal({ open: true, mode: 'virtual_folder' })}
                className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-violet-500"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                В подборку
              </button>
              <button
                type="button"
                onClick={() => setBatchModal({ open: true, mode: 'context_note' })}
                className="inline-flex items-center gap-1 rounded-lg bg-skyaccent px-2.5 py-1 text-xs font-bold text-slate-950 hover:bg-sky-300"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                Контекст
              </button>
              {canReview && (
                <button
                  type="button"
                  onClick={async () => {
                    await applyBatchApproved(selectedEntryRefs, true);
                    setSelectedIds(new Set());
                  }}
                  title="Утвердить выбранные строки (строки «На редактуру» будут пропущены)"
                  className="inline-flex items-center gap-1 rounded-lg bg-emeraldaccent px-2.5 py-1 text-xs font-bold text-slate-950 hover:bg-emerald-300"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Утвердить
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSelectedIds(new Set());
                  setMultiSelectMode(false);
                }}
                className="rounded-lg bg-surface/80 px-2 py-1 text-slate-200 hover:bg-surface"
              >
                Снять
              </button>
            </div>
          </div>
        )}

        {/* GitHub Error / Warning Banners */}
        {gitHubError && ghFilesMap.size > 0 && (
          <div className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-xl border border-coralaccent/50 bg-coralcontainer/30 px-4 py-2 text-xs text-coraltext">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {gitHubError}
            </span>
            <button
              type="button"
              onClick={() => void refreshFromGitHub()}
              className="shrink-0 rounded-lg bg-surface px-2.5 py-1 text-slate-200 hover:bg-surfacevar"
            >
              Повторить
            </button>
          </div>
        )}

        {!gitHubError && (gitHubWarning || activeFileWarning) && (
          <div className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-xl border border-amberaccent/45 bg-ambercontainer/25 px-4 py-2 text-xs text-ambertext">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amberaccent" />
              {activeFileWarning || gitHubWarning}
            </span>
            <button
              type="button"
              onClick={() => void refreshFromGitHub()}
              className="shrink-0 rounded-lg bg-surface px-2.5 py-1 text-slate-200 hover:bg-surfacevar"
            >
              Обновить
            </button>
          </div>
        )}

        {/* Center Content */}
        {(repoLoading || isSyncingGitHub) && stage1.allEntriesForActiveFile.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-4 text-center text-slate-400">
            <RefreshCw className="h-8 w-8 animate-spin text-skyaccent" />
            <p className="mt-3 text-sm font-medium text-slate-200">
              {repoLoading
                ? 'Подключение к проекту в Firestore...'
                : 'Загрузка файлов локализации из GitHub...'}
            </p>
            {activeRepo && (
              <p className="mt-1 font-mono-code text-xs text-slate-500">
                {activeRepo.owner}/{activeRepo.repo} • {activeRepo.branch} • {activeRepo.langFolder}/
              </p>
            )}
          </div>
        ) : !repoLoading && !isSyncingGitHub && (!activeRepo || ghFilesMap.size === 0) ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <div className="w-full max-w-lg rounded-2xl border border-outline bg-surfacelow/90 p-6 text-center shadow-xl">
              <div
                className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${
                  gitHubError
                    ? 'bg-coralcontainer/60 text-coralaccent'
                    : 'bg-skycontainer/50 text-skyaccent'
                }`}
              >
                {gitHubError ? (
                  <AlertCircle className="h-6 w-6" />
                ) : (
                  <FolderTree className="h-6 w-6" />
                )}
              </div>

              <h3 className="mt-4 font-display text-base font-bold text-slate-100">
                {!activeRepo
                  ? 'Активный репозиторий не выбран'
                  : gitHubError
                    ? 'Не удалось загрузить файлы из GitHub'
                    : 'В репозитории не найдено файлов локализации'}
              </h3>

              {activeRepo && (
                <p className="mt-1.5 font-mono-code text-[11.5px] text-slate-400">
                  {activeRepo.owner || '—'}/{activeRepo.repo || '—'} • ветка{' '}
                  {activeRepo.branch || 'main'} • папка {activeRepo.langFolder || 'lang'}/ • токен:{' '}
                  {activeRepo.githubToken && activeRepo.githubToken !== 'YOUR_GITHUB_TOKEN_HERE'
                    ? 'задан'
                    : 'не задан'}
                </p>
              )}

              <p className="mt-3 text-xs leading-relaxed text-slate-300">
                {gitHubError ||
                  (!activeRepo
                    ? 'Подключите репозиторий или выберите проект в разделе «Профиль».'
                    : `Проверьте, что в папке «${activeRepo.langFolder || 'lang'}» есть файлы (.json, .lang, .properties, .csv, .po, .ini, .txt, .xml), либо загрузите новый файл.`)}
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                {activeRepo && (
                  <button
                    type="button"
                    onClick={() => void refreshFromGitHub()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-skyaccent px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-sky-300"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Повторить загрузку из GitHub
                  </button>
                )}
                <Link
                  to="/profile"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-outline bg-surface px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-skyaccent/60 hover:text-skyaccent"
                >
                  <Settings className="h-3.5 w-3.5" />
                  Настройки репозитория
                </Link>
                {activeRepo && (
                  <button
                    type="button"
                    onClick={onOpenFileManager}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-outline bg-surface px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-skyaccent/60 hover:text-skyaccent"
                  >
                    <FileUp className="h-3.5 w-3.5" />
                    Загрузить файл
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : viewMode === 'focus' ? (
          <FocusedEntryEditor
            entry={activeEntry}
            entryIndex={activeEntryIndex}
            totalEntries={filteredEntries.length}
            scopeEntries={rangedBaseEntries}
            glossaryTerms={glossaryTerms}
            currentUserId={currentUser?.id ?? ''}
            canReview={canReview}
            registerInputRef={registerFocusInputRef}
            onNavigateDelta={handleNavigateDelta}
            onJumpToEntry={handleJumpToProblem}
            onSaveTranslation={handleSaveAndMaybeAdvance}
            onToggleTechnical={toggleTechnical}
            onSetNeedsEdit={setEntryNeedsEdit}
            onSetApproved={setEntryApproved}
            onSetContextNote={setEntryContextNote}
            onRevertPending={handleRevertPending}
          />
        ) : (
          <div className="flex-1 overflow-y-auto px-4 py-4">
            {filteredEntries.length === 0 ? (
              <div className="mx-auto mt-10 max-w-md rounded-2xl border border-dashed border-outline p-8 text-center">
                <Sparkles className="mx-auto h-8 w-8 text-slate-500" />
                <p className="mt-3 text-sm font-semibold text-slate-200">
                  {baseEntries.length === 0
                    ? 'В этом проекте или файле пока нет строк'
                    : 'По выбранному фильтру и поиску строк не найдено'}
                </p>
              </div>
            ) : (
              <div className="mx-auto max-w-5xl space-y-2.5 pb-12">
                {visibleListEntries.map((entry) => (
                  <InlineEntryCard
                    key={entry.compositeId}
                    entry={entry}
                    glossaryTerms={glossaryTerms}
                    currentUserId={currentUser?.id ?? ''}
                    canReview={canReview}
                    isSelected={selectedIds.has(entry.compositeId)}
                    isActive={activeCompositeId === entry.compositeId}
                    registerInputRef={registerListInputRef}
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
                  <div className="flex justify-center pt-3">
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((lim) => lim + PAGE_STEP)}
                      className="rounded-xl border border-outline bg-surface px-5 py-2 text-xs font-semibold text-skyaccent hover:border-skyaccent hover:bg-surfacevar"
                    >
                      Загрузить ещё ({filteredEntries.length - visibleLimit} осталось)
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* PANE 3 (Right): Dense Strings List + Rich Search & Filters (Screenshot 3) */}
      <StringsListPanel
        title={activeFolderLabel ? activeFolderLabel.toUpperCase() : 'ВСЕ СТРОКИ'}
        entries={filteredEntries}
        totalInScope={rangedBaseEntries.length}
        activeCompositeId={activeCompositeId}
        searchQuery={searchQuery}
        onChangeSearchQuery={(q) => {
          setSearchQuery(q);
          setVisibleLimit(PAGE_STEP);
        }}
        searchScope={searchScope}
        onChangeSearchScope={setSearchScope}
        sortMode={sortMode}
        onToggleSortMode={() =>
          setSortMode((m) => (m === 'file_order' ? 'priority' : 'file_order'))
        }
        filterMode={filterMode}
        onChangeFilterMode={(mode) => {
          setFilterMode(mode);
          setVisibleLimit(PAGE_STEP);
        }}
        onlyMyDrafts={onlyMyDrafts}
        onToggleOnlyMyDrafts={() => setOnlyMyDrafts((v) => !v)}
        myDraftsCountInScope={myDraftsCountInScope}
        needsEditCountInScope={needsEditCountInScope}
        tagErrorsCountInScope={tagErrorsCountInScope}
        multiSelectMode={multiSelectMode}
        onToggleMultiSelectMode={() => {
          setMultiSelectMode((prev) => {
            if (prev) setSelectedIds(new Set());
            return !prev;
          });
        }}
        selectedIds={selectedIds}
        onSelectEntry={handleSelectEntry}
        onJumpNextUntranslated={handleJumpNextUntranslated}
        onToggleSelect={handleToggleSelect}
        onSelectAllFiltered={selectAllFiltered}
      />

      {/* Slide-Over Drawers (triggered from Icon Rail) */}
      <NavigatorDrawer
        open={navigatorOpen}
        onClose={() => setNavigatorOpen(false)}
        onOpenFileManager={onOpenFileManager}
      />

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
        onCompleted={() => {
          setSelectedIds(new Set());
          setMultiSelectMode(false);
        }}
      />
    </div>
  );
};
