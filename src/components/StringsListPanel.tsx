import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownWideNarrow,
  CheckCircle2,
  CheckSquare,
  Flag,
  FolderPlus,
  MessageSquarePlus,
  Search,
  SkipForward,
  Square,
  Wrench,
  X,
} from 'lucide-react';
import type {
  MergedLocalizationEntry,
  MultiFilterMatchMode,
  StringFilterTag,
} from '../types/models';

export type SearchFieldScope = 'all' | 'key' | 'original' | 'translation' | 'line';
export type ListSortMode = 'file_order' | 'priority';

export interface SelectedBatchSummary {
  count: number;
  allTechnical: boolean;
  anyNeedsEdit: boolean;
  allApproved: boolean;
}

interface StringsListPanelProps {
  title: string;
  entries: MergedLocalizationEntry[];
  totalInScope: number;
  activeCompositeId: string | null;
  searchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  searchScope: SearchFieldScope;
  onChangeSearchScope: (scope: SearchFieldScope) => void;
  sortMode: ListSortMode;
  onToggleSortMode: () => void;
  activeFilterTags: Set<StringFilterTag>;
  filterMatchMode: MultiFilterMatchMode;
  onToggleFilterTag: (tag: StringFilterTag) => void;
  onClearFilterTags: () => void;
  onToggleFilterMatchMode: () => void;
  myDraftsCountInScope: number;
  needsEditCountInScope: number;
  tagErrorsCountInScope: number;
  approvedCountInScope: number;
  multiSelectMode: boolean;
  onToggleMultiSelectMode: () => void;
  selectedIds: Set<string>;
  selectedSummary: SelectedBatchSummary;
  canReview: boolean;
  onSelectEntry: (entry: MergedLocalizationEntry) => void;
  onJumpNextUntranslated: () => void;
  onToggleSelect: (compositeId: string, shiftKey: boolean) => void;
  onSelectAllFiltered: () => void;
  onClearSelection: () => void;
  onBatchSetTechnical: (technical: boolean) => Promise<void>;
  onBatchSetNeedsEdit: (needsEdit: boolean, comment: string) => Promise<void>;
  onBatchSetApproved: (approved: boolean) => Promise<void>;
  onOpenBatchContext: () => void;
  onOpenBatchVirtualFolder: () => void;
}

const SEARCH_SCOPES: Array<{ id: SearchFieldScope; label: string }> = [
  { id: 'all', label: 'Всё' },
  { id: 'translation', label: 'Перевод' },
  { id: 'original', label: 'Ориг.' },
  { id: 'key', label: 'Ключ' },
  { id: 'line', label: '#Строка' },
];

const CHUNK_SIZE = 140;

function statusDotClass(entry: MergedLocalizationEntry): string {
  if (!entry.technical && entry.missingTags.length > 0) return 'bg-coralaccent';
  if (entry.needsEdit) return 'bg-amberaccent';
  if (entry.approved) return 'bg-violet-400 ring-2 ring-violet-400/35';
  if (entry.isPendingDraft) return 'bg-skyaccent';
  if (entry.technical) return 'bg-slate-400';
  if (entry.currentTranslation.trim().length > 0) return 'bg-emeraldaccent';
  return 'bg-slate-600';
}

function statusTooltip(entry: MergedLocalizationEntry): string {
  if (!entry.technical && entry.missingTags.length > 0) {
    return `Ошибка тегов (${entry.missingTags.length})`;
  }
  if (entry.needsEdit) return 'Требует редактуры';
  if (entry.approved) return 'Утверждено';
  if (entry.isPendingDraft) return 'Неопубликованный черновик';
  if (entry.technical) return 'Техническая строка';
  if (entry.currentTranslation.trim().length > 0) return 'Переведено';
  return 'Не переведено';
}

function renderHighlightedPreview(text: string, rawQuery: string): React.ReactNode {
  const q = rawQuery.trim();
  if (!q || q.startsWith('#') || q.length < 2) return text;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx < 0) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded bg-skyaccent/30 px-0.5 text-sky-100">
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  );
}

interface StringsListRowProps {
  entry: MergedLocalizationEntry;
  isActive: boolean;
  isSelected: boolean;
  showCheckboxAlways: boolean;
  multiSelectMode: boolean;
  searchQuery: string;
  registerRowRef: (compositeId: string, el: HTMLDivElement | null) => void;
  onSelectEntry: (entry: MergedLocalizationEntry) => void;
  onToggleSelect: (compositeId: string, shiftKey: boolean) => void;
}

const StringsListRow: React.FC<StringsListRowProps> = React.memo(
  ({
    entry,
    isActive,
    isSelected,
    showCheckboxAlways,
    multiSelectMode,
    searchQuery,
    registerRowRef,
    onSelectEntry,
    onToggleSelect,
  }) => {
    const hasTranslation = entry.currentTranslation.trim().length > 0;
    const displayText = hasTranslation
      ? entry.currentTranslation
      : entry.originalText.trim() || entry.key;

    return (
      <div
        ref={(el) => registerRowRef(entry.compositeId, el)}
        onClick={(e) => {
          if (multiSelectMode || e.ctrlKey || e.metaKey || e.shiftKey) {
            e.preventDefault();
            onToggleSelect(entry.compositeId, e.shiftKey);
          } else {
            onSelectEntry(entry);
          }
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectEntry(entry);
          }
        }}
        className={`group flex cursor-pointer select-none items-center gap-2 px-2.5 py-2 text-left transition-colors ${
          isSelected
            ? 'border-l-2 border-l-violet-400 bg-violet-950/40 text-slate-50'
            : isActive
              ? 'border-l-2 border-l-skyaccent bg-skycontainer/45 text-white'
              : 'border-l-2 border-l-transparent hover:bg-surface/65'
        }`}
      >
        <input
          type="checkbox"
          checked={isSelected}
          aria-label={`Выделить строку #${entry.lineNumber}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(entry.compositeId, e.shiftKey);
          }}
          onChange={() => {}}
          title="Выделить строку (Shift+Клик для диапазона)"
          className={`h-3.5 w-3.5 shrink-0 cursor-pointer rounded border-outline bg-slatebg text-violet-400 transition-opacity focus:ring-violet-400 ${
            showCheckboxAlways || isSelected
              ? 'opacity-100'
              : 'w-0 opacity-0 group-hover:w-3.5 group-hover:opacity-100'
          }`}
        />

        <span
          className={`h-2 w-2 shrink-0 rounded-full ${statusDotClass(entry)}`}
          title={statusTooltip(entry)}
        />

        <span
          className={`min-w-0 flex-1 truncate text-[12.5px] leading-snug ${
            hasTranslation
              ? isActive
                ? 'font-medium text-slate-50'
                : 'text-slate-200'
              : 'italic text-slate-400'
          }`}
          title={`${entry.key}\n${displayText}`}
        >
          {renderHighlightedPreview(displayText, searchQuery)}
        </span>

        {entry.lineNumber > 0 && (
          <span className="shrink-0 font-mono-code text-[10px] text-slate-500">
            #{entry.lineNumber}
          </span>
        )}
      </div>
    );
  }
);

export const StringsListPanel: React.FC<StringsListPanelProps> = ({
  title,
  entries,
  totalInScope,
  activeCompositeId,
  searchQuery,
  onChangeSearchQuery,
  searchScope,
  onChangeSearchScope,
  sortMode,
  onToggleSortMode,
  activeFilterTags,
  filterMatchMode,
  onToggleFilterTag,
  onClearFilterTags,
  onToggleFilterMatchMode,
  myDraftsCountInScope,
  needsEditCountInScope,
  tagErrorsCountInScope,
  approvedCountInScope,
  multiSelectMode,
  onToggleMultiSelectMode,
  selectedIds,
  selectedSummary,
  canReview,
  onSelectEntry,
  onJumpNextUntranslated,
  onToggleSelect,
  onSelectAllFiltered,
  onClearSelection,
  onBatchSetTechnical,
  onBatchSetNeedsEdit,
  onBatchSetApproved,
  onOpenBatchContext,
  onOpenBatchVirtualFolder,
}) => {
  const [visibleLimit, setVisibleLimit] = useState(CHUNK_SIZE);
  const [batchBusy, setBatchBusy] = useState(false);
  const [showBatchNeedsEditInput, setShowBatchNeedsEditInput] = useState(false);
  const [batchNeedsEditComment, setBatchNeedsEditComment] = useState('');

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const activeTagsKey = useMemo(
    () => Array.from(activeFilterTags).sort().join(','),
    [activeFilterTags]
  );

  const selectedStatusTagCount = useMemo(() => {
    let count = 0;
    for (const tag of activeFilterTags) {
      if (tag !== 'MY_DRAFTS') count++;
    }
    return count;
  }, [activeFilterTags]);

  useEffect(() => {
    setVisibleLimit(CHUNK_SIZE);
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [searchQuery, searchScope, sortMode, activeTagsKey, filterMatchMode, title]);

  useEffect(() => {
    if (selectedIds.size === 0) {
      setShowBatchNeedsEditInput(false);
      setBatchNeedsEditComment('');
    }
  }, [selectedIds.size]);

  useEffect(() => {
    if (!activeCompositeId) return;
    const idx = entries.findIndex((e) => e.compositeId === activeCompositeId);
    if (idx < 0) return;
    if (idx + 20 > visibleLimit) {
      setVisibleLimit(idx + CHUNK_SIZE);
    }
    requestAnimationFrame(() => {
      const el = rowRefs.current.get(activeCompositeId);
      el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }, [activeCompositeId, entries, visibleLimit]);

  const registerRowRef = useCallback((compositeId: string, el: HTMLDivElement | null) => {
    if (el) rowRefs.current.set(compositeId, el);
    else rowRefs.current.delete(compositeId);
  }, []);

  const visibleEntries = useMemo(
    () => entries.slice(0, visibleLimit),
    [entries, visibleLimit]
  );

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (
      visibleLimit < entries.length &&
      el.scrollHeight - el.scrollTop - el.clientHeight < 360
    ) {
      setVisibleLimit((prev) => Math.min(entries.length, prev + CHUNK_SIZE));
    }
  };

  const runBatchAction = async (fn: () => Promise<void>) => {
    setBatchBusy(true);
    try {
      await fn();
    } finally {
      setBatchBusy(false);
    }
  };

  const statusFilterPills: Array<{
    id: Exclude<StringFilterTag, 'MY_DRAFTS'>;
    label: string;
    badge?: number;
    accent: 'sky' | 'amber' | 'coral' | 'violet' | 'slate';
    dotClass?: string;
  }> = [
    { id: 'UNTRANSLATED', label: 'Пустые', accent: 'sky' },
    {
      id: 'NEEDS_EDIT',
      label: 'Редактура',
      badge: needsEditCountInScope,
      accent: 'amber',
      dotClass: 'bg-amberaccent',
    },
    {
      id: 'TAG_ERRORS',
      label: 'Ошибки',
      badge: tagErrorsCountInScope,
      accent: 'coral',
      dotClass: 'bg-coralaccent',
    },
    {
      id: 'APPROVED',
      label: 'Утв.',
      badge: approvedCountInScope,
      accent: 'violet',
      dotClass: 'bg-violet-400',
    },
    { id: 'TECHNICAL', label: 'Тех.', accent: 'slate', dotClass: 'bg-slate-400' },
  ];

  const pillActiveStyle = (accent: 'sky' | 'amber' | 'coral' | 'violet' | 'slate'): string => {
    switch (accent) {
      case 'amber':
        return 'bg-amberaccent text-slate-950 ring-1 ring-amber-300/70';
      case 'coral':
        return 'bg-coralaccent text-slate-950 ring-1 ring-rose-300/70';
      case 'violet':
        return 'bg-violet-400 text-slate-950 ring-1 ring-violet-300/70';
      case 'slate':
        return 'bg-slate-200 text-slate-950 ring-1 ring-slate-100/70';
      case 'sky':
      default:
        return 'bg-skyaccent text-slate-950 ring-1 ring-sky-300/70';
    }
  };

  const showCheckboxAlways = multiSelectMode || selectedIds.size > 0;

  return (
    <aside className="flex h-full w-72 shrink-0 flex-col border-l border-outline bg-surfacelow lg:w-80 xl:w-[368px]">
      {/* Header (Screenshot 3 inspired) */}
      <div className="flex h-10 shrink-0 items-center justify-between gap-1.5 border-b border-outline px-3">
        <span className="truncate text-[11px] font-bold uppercase tracking-wider text-slate-300">
          {title} ({entries.length}
          {entries.length !== totalInScope ? ` / ${totalInScope}` : ''})
        </span>
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={onJumpNextUntranslated}
            title="Перейти к следующей непереведённой строке"
            className="rounded-md p-1 text-slate-400 transition-colors hover:bg-surface hover:text-skyaccent"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleSortMode}
            title={
              sortMode === 'file_order'
                ? 'Порядок файла (#1..N) — нажмите, чтобы поднять строки на редактуре'
                : 'Сначала редактура — нажмите, чтобы вернуть порядок файла (#1..N)'
            }
            className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-1 text-[10px] font-semibold transition-colors ${
              sortMode === 'priority'
                ? 'bg-ambercontainer/70 text-ambertext'
                : 'text-slate-400 hover:bg-surface hover:text-slate-200'
            }`}
          >
            <ArrowDownWideNarrow className="h-3 w-3" />
            <span>{sortMode === 'file_order' ? '1→N' : 'Ред.'}</span>
          </button>
          {showCheckboxAlways && entries.length > 0 && (
            <button
              type="button"
              onClick={onSelectAllFiltered}
              className="rounded px-1.5 py-0.5 text-[10.5px] font-semibold text-violet-300 transition-colors hover:bg-surface"
            >
              Все
            </button>
          )}
          <button
            type="button"
            onClick={onToggleMultiSelectMode}
            title={
              multiSelectMode
                ? 'Выключить режим выделения'
                : 'Выделить несколько строк для выдачи тегов (или Ctrl/Shift+клик)'
            }
            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium transition-colors ${
              showCheckboxAlways
                ? 'bg-violet-500/25 text-violet-200'
                : 'text-slate-400 hover:bg-surface hover:text-slate-200'
            }`}
          >
            {showCheckboxAlways ? (
              <CheckSquare className="h-3.5 w-3.5" />
            ) : (
              <Square className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Strong Search & Multi-Tag Filter Bar */}
      <div className="shrink-0 space-y-2 border-b border-outline/80 bg-surfacelow/95 p-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onChangeSearchQuery(e.target.value)}
            placeholder={
              searchScope === 'line'
                ? 'Номер строки (например: 125 или 10-50)...'
                : 'Поиск строк (#номер, текст, ключ)...'
            }
            className="w-full rounded-lg border border-outline bg-slatebg py-1.5 pl-8 pr-7 text-xs text-slate-100 placeholder:text-slate-500 transition-colors focus:border-skyaccent focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onChangeSearchQuery('')}
              className="absolute right-2 top-1.5 text-slate-500 transition-colors hover:text-slate-200"
              aria-label="Очистить поиск"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Search Field Scope Selector */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {SEARCH_SCOPES.map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => onChangeSearchScope(sc.id)}
              className={`shrink-0 rounded-md px-2 py-0.5 text-[10.5px] font-medium transition-colors ${
                searchScope === sc.id
                  ? 'bg-surfacevar text-sky-200 ring-1 ring-skyaccent/40'
                  : 'text-slate-400 hover:bg-surface hover:text-slate-200'
              }`}
            >
              {sc.label}
            </button>
          ))}
        </div>

        {/* Multi-Select Filter Tags (click multiple tags simultaneously!) */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={onClearFilterTags}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
              activeFilterTags.size === 0
                ? 'bg-skyaccent text-slate-950'
                : 'bg-surface text-slate-300 hover:bg-surfacevar'
            }`}
          >
            Все
          </button>

          {statusFilterPills.map((f) => {
            const active = activeFilterTags.has(f.id);
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onToggleFilterTag(f.id)}
                title="Можно выбирать несколько тегов сразу"
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                  active
                    ? pillActiveStyle(f.accent)
                    : 'bg-surface text-slate-300 hover:bg-surfacevar'
                }`}
              >
                {f.dotClass && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-slate-950/75' : f.dotClass}`}
                  />
                )}
                <span>{f.label}</span>
                {f.badge !== undefined && f.badge > 0 && (
                  <span
                    className={`rounded-full px-1 font-mono-code text-[9.5px] ${
                      active
                        ? 'bg-slate-950/20 text-slate-950'
                        : f.accent === 'coral'
                          ? 'bg-coralcontainer/80 text-coraltext'
                          : f.accent === 'violet'
                            ? 'bg-violet-500/20 text-violet-200'
                            : 'bg-ambercontainer/80 text-ambertext'
                    }`}
                  >
                    {f.badge}
                  </span>
                )}
              </button>
            );
          })}

          {(myDraftsCountInScope > 0 || activeFilterTags.has('MY_DRAFTS')) && (
            <button
              type="button"
              onClick={() => onToggleFilterTag('MY_DRAFTS')}
              title="Показать только мои черновики (комбинируется с другими тегами)"
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                activeFilterTags.has('MY_DRAFTS')
                  ? 'bg-skyaccent text-slate-950 ring-1 ring-sky-300/70'
                  : 'bg-skycontainer/50 text-sky-200 hover:bg-skycontainer/80'
              }`}
            >
              Мои ({myDraftsCountInScope})
            </button>
          )}

          {selectedStatusTagCount >= 2 && (
            <button
              type="button"
              onClick={onToggleFilterMatchMode}
              title={
                filterMatchMode === 'OR'
                  ? 'Режим «ИЛИ»: строка подходит под любой из выбранных тегов. Нажмите для режима «И».'
                  : 'Режим «И»: строка должна иметь все выбранные теги сразу. Нажмите для режима «ИЛИ».'
              }
              className="ml-auto rounded-md border border-outline bg-slatebg px-1.5 py-0.5 font-mono-code text-[9.5px] font-bold text-sky-300 transition-colors hover:border-skyaccent hover:text-sky-100"
            >
              {filterMatchMode === 'OR' ? 'ИЛИ' : 'И'}
            </button>
          )}
        </div>
      </div>

      {/* Dense Scrollable String Rows (dot + translation + #lineNumber + hover/multi checkbox) */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 divide-y divide-outline/35 overflow-y-auto"
      >
        {entries.length === 0 ? (
          <div className="px-4 py-12 text-center text-xs text-slate-500">
            Строки по фильтру не найдены
          </div>
        ) : (
          <>
            {visibleEntries.map((entry) => (
              <StringsListRow
                key={entry.compositeId}
                entry={entry}
                isActive={activeCompositeId === entry.compositeId}
                isSelected={selectedIds.has(entry.compositeId)}
                showCheckboxAlways={showCheckboxAlways}
                multiSelectMode={multiSelectMode}
                searchQuery={searchQuery}
                registerRowRef={registerRowRef}
                onSelectEntry={onSelectEntry}
                onToggleSelect={onToggleSelect}
              />
            ))}

            {visibleLimit < entries.length && (
              <div className="p-2 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + CHUNK_SIZE)}
                  className="w-full rounded-lg border border-outline bg-surface py-1.5 text-[11px] font-semibold text-skyaccent transition-colors hover:border-skyaccent hover:bg-surfacevar"
                >
                  Показать ещё ({entries.length - visibleLimit})
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Contextual Batch Tag Assignment Panel — appears automatically when rows are selected */}
      {selectedIds.size > 0 && (
        <div className="animate-fade-up shrink-0 border-t border-violet-500/45 bg-slatebg/95 p-2.5 shadow-[0_-6px_20px_rgba(0,0,0,0.35)]">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-violet-200">
              Выбрано строк: {selectedSummary.count}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onSelectAllFiltered}
                className="rounded px-1.5 py-0.5 text-[10.5px] font-semibold text-skyaccent transition-colors hover:bg-surface"
              >
                Все ({entries.length})
              </button>
              <button
                type="button"
                onClick={onClearSelection}
                className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-400 transition-colors hover:bg-surface hover:text-slate-100"
              >
                <X className="h-3 w-3" />
                Снять
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={batchBusy}
              onClick={() =>
                void runBatchAction(() => onBatchSetTechnical(!selectedSummary.allTechnical))
              }
              title={
                selectedSummary.allTechnical
                  ? 'Снять тег «Техническая» со всех выбранных строк'
                  : 'Выдать тег «Техническая» выбранным строкам'
              }
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                selectedSummary.allTechnical
                  ? 'border-slate-400/60 bg-slate-200/15 text-slate-100'
                  : 'border-outline bg-surface text-slate-200 hover:border-slate-400 hover:bg-surfacevar'
              }`}
            >
              <Wrench className="h-3 w-3" />
              {selectedSummary.allTechnical ? 'Снять Тех.' : 'Тех.'}
            </button>

            <button
              type="button"
              disabled={batchBusy}
              onClick={() => setShowBatchNeedsEditInput((v) => !v)}
              title="Выдать или снять тег «На редактуру» для выбранных строк"
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                showBatchNeedsEditInput || selectedSummary.anyNeedsEdit
                  ? 'border-amberaccent/65 bg-ambercontainer/60 text-ambertext'
                  : 'border-outline bg-surface text-ambertext hover:border-amberaccent/60 hover:bg-ambercontainer/30'
              }`}
            >
              <Flag className="h-3 w-3" />
              На редактуру
            </button>

            {canReview && (
              <button
                type="button"
                disabled={batchBusy}
                onClick={() =>
                  void runBatchAction(() => onBatchSetApproved(!selectedSummary.allApproved))
                }
                title={
                  selectedSummary.allApproved
                    ? 'Снять утверждение с выбранных строк'
                    : 'Утвердить выбранные строки (строки «На редактуру» будут пропущены)'
                }
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                  selectedSummary.allApproved
                    ? 'border-violet-400/70 bg-violet-500/25 text-violet-100'
                    : 'border-violet-400/50 bg-violet-500/15 text-violet-200 hover:bg-violet-500/30'
                }`}
              >
                <CheckCircle2 className="h-3 w-3" />
                {selectedSummary.allApproved ? 'Снять утв.' : 'Утвердить'}
              </button>
            )}

            <button
              type="button"
              disabled={batchBusy}
              onClick={onOpenBatchContext}
              className="inline-flex items-center gap-1 rounded-lg border border-outline bg-surface px-2 py-1 text-[11px] font-semibold text-sky-200 transition-colors hover:border-skyaccent/60 hover:bg-skycontainer/40 disabled:opacity-50"
            >
              <MessageSquarePlus className="h-3 w-3" />
              Контекст
            </button>

            <button
              type="button"
              disabled={batchBusy}
              onClick={onOpenBatchVirtualFolder}
              className="inline-flex items-center gap-1 rounded-lg border border-outline bg-surface px-2 py-1 text-[11px] font-semibold text-violet-200 transition-colors hover:border-violet-400/60 hover:bg-violet-950/60 disabled:opacity-50"
            >
              <FolderPlus className="h-3 w-3" />
              В подборку
            </button>
          </div>

          {showBatchNeedsEditInput && (
            <div className="mt-2 space-y-1.5 rounded-lg border border-amberaccent/40 bg-ambercontainer/15 p-2">
              <input
                type="text"
                value={batchNeedsEditComment}
                onChange={(e) => setBatchNeedsEditComment(e.target.value)}
                placeholder="Комментарий редактуры (необязательно)..."
                className="w-full rounded-md border border-outline bg-surfacelow px-2.5 py-1.5 text-[11.5px] text-slate-100 placeholder:text-slate-500 focus:border-amberaccent focus:outline-none"
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={batchBusy}
                  onClick={() =>
                    void runBatchAction(async () => {
                      await onBatchSetNeedsEdit(true, batchNeedsEditComment);
                      setShowBatchNeedsEditInput(false);
                      setBatchNeedsEditComment('');
                    })
                  }
                  className="flex-1 rounded-md bg-amberaccent px-2.5 py-1 text-[11px] font-bold text-slate-950 transition-colors hover:bg-amber-300 disabled:opacity-50"
                >
                  Пометить ({selectedSummary.count})
                </button>
                {selectedSummary.anyNeedsEdit && (
                  <button
                    type="button"
                    disabled={batchBusy}
                    onClick={() =>
                      void runBatchAction(async () => {
                        await onBatchSetNeedsEdit(false, '');
                        setShowBatchNeedsEditInput(false);
                        setBatchNeedsEditComment('');
                      })
                    }
                    className="rounded-md border border-coralaccent/45 bg-coralcontainer/35 px-2.5 py-1 text-[11px] font-semibold text-coraltext transition-colors hover:bg-coralcontainer/60 disabled:opacity-50"
                  >
                    Снять флаг
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </aside>
  );
};
