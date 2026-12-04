import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownWideNarrow, CheckSquare, Search, SkipForward, Square, X } from 'lucide-react';
import type { MergedLocalizationEntry, StringFilterMode } from '../types/models';

export type SearchFieldScope = 'all' | 'key' | 'original' | 'translation' | 'line';
export type ListSortMode = 'file_order' | 'priority';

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
  filterMode: StringFilterMode;
  onChangeFilterMode: (mode: StringFilterMode) => void;
  onlyMyDrafts: boolean;
  onToggleOnlyMyDrafts: () => void;
  myDraftsCountInScope: number;
  needsEditCountInScope: number;
  tagErrorsCountInScope: number;
  multiSelectMode: boolean;
  onToggleMultiSelectMode: () => void;
  selectedIds: Set<string>;
  onSelectEntry: (entry: MergedLocalizationEntry) => void;
  onJumpNextUntranslated: () => void;
  onToggleSelect: (compositeId: string, shiftKey: boolean) => void;
  onSelectAllFiltered: () => void;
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
  if (entry.approved) return 'bg-emeraldaccent';
  if (entry.isPendingDraft) return 'bg-skyaccent';
  if (entry.technical) return 'bg-slate-400';
  if (entry.currentTranslation.trim().length > 0) return 'bg-emeraldaccent/85';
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
  filterMode,
  onChangeFilterMode,
  onlyMyDrafts,
  onToggleOnlyMyDrafts,
  myDraftsCountInScope,
  needsEditCountInScope,
  tagErrorsCountInScope,
  multiSelectMode,
  onToggleMultiSelectMode,
  selectedIds,
  onSelectEntry,
  onJumpNextUntranslated,
  onToggleSelect,
  onSelectAllFiltered,
}) => {
  const [visibleLimit, setVisibleLimit] = useState(CHUNK_SIZE);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  useEffect(() => {
    setVisibleLimit(CHUNK_SIZE);
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [searchQuery, searchScope, sortMode, filterMode, onlyMyDrafts, title]);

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

  const quickFilters: Array<{
    id: StringFilterMode;
    label: string;
    badge?: number;
    accent?: 'amber' | 'coral';
  }> = [
    { id: 'ALL', label: 'Все' },
    { id: 'UNTRANSLATED', label: 'Пустые' },
    { id: 'NEEDS_EDIT', label: 'Редактура', badge: needsEditCountInScope, accent: 'amber' },
    { id: 'TAG_ERRORS', label: 'Ошибки', badge: tagErrorsCountInScope, accent: 'coral' },
    { id: 'APPROVED', label: 'Утв.' },
    { id: 'TECHNICAL', label: 'Тех.' },
  ];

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
          {multiSelectMode && entries.length > 0 && (
            <button
              type="button"
              onClick={onSelectAllFiltered}
              className="rounded px-1.5 py-0.5 text-[10.5px] font-semibold text-skyaccent transition-colors hover:bg-surface"
            >
              Все
            </button>
          )}
          <button
            type="button"
            onClick={onToggleMultiSelectMode}
            title={multiSelectMode ? 'Выключить режим выделения' : 'Выделить несколько строк'}
            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium transition-colors ${
              multiSelectMode || selectedIds.size > 0
                ? 'bg-skycontainer/70 text-sky-200'
                : 'text-slate-400 hover:bg-surface hover:text-slate-200'
            }`}
          >
            {multiSelectMode ? (
              <CheckSquare className="h-3.5 w-3.5" />
            ) : (
              <Square className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Strong Search & Filter Bar */}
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

        {/* Compact Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-1">
          {quickFilters.map((f) => {
            const active = !onlyMyDrafts && filterMode === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  if (onlyMyDrafts) onToggleOnlyMyDrafts();
                  onChangeFilterMode(f.id);
                }}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                  active
                    ? 'bg-skyaccent text-slate-950'
                    : 'bg-surface text-slate-300 hover:bg-surfacevar'
                }`}
              >
                <span>{f.label}</span>
                {f.badge !== undefined && f.badge > 0 && (
                  <span
                    className={`rounded-full px-1 font-mono-code text-[9.5px] ${
                      active
                        ? 'bg-slate-950/20 text-slate-950'
                        : f.accent === 'coral'
                          ? 'bg-coralcontainer/80 text-coraltext'
                          : 'bg-ambercontainer/80 text-ambertext'
                    }`}
                  >
                    {f.badge}
                  </span>
                )}
              </button>
            );
          })}

          {myDraftsCountInScope > 0 && (
            <button
              type="button"
              onClick={onToggleOnlyMyDrafts}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                onlyMyDrafts
                  ? 'bg-skyaccent text-slate-950'
                  : 'bg-skycontainer/50 text-sky-200 hover:bg-skycontainer/80'
              }`}
            >
              Мои ({myDraftsCountInScope})
            </button>
          )}
        </div>
      </div>

      {/* Dense Scrollable String Rows (Screenshot 3 inspired + dot + translation + #lineNumber) */}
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
            {visibleEntries.map((entry) => {
              const isActive = activeCompositeId === entry.compositeId;
              const isSelected = selectedIds.has(entry.compositeId);
              const hasTranslation = entry.currentTranslation.trim().length > 0;
              const displayText = hasTranslation
                ? entry.currentTranslation
                : entry.originalText.trim() || entry.key;

              return (
                <div
                  key={entry.compositeId}
                  ref={(el) => {
                    if (el) rowRefs.current.set(entry.compositeId, el);
                    else rowRefs.current.delete(entry.compositeId);
                  }}
                  onClick={(e) => {
                    if (multiSelectMode) {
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
                  className={`flex cursor-pointer items-center gap-2 px-3 py-2 text-left transition-colors ${
                    isActive
                      ? 'border-l-2 border-l-skyaccent bg-skycontainer/45 text-white'
                      : isSelected
                        ? 'border-l-2 border-l-violet-400 bg-violet-950/35 text-slate-100'
                        : 'border-l-2 border-l-transparent hover:bg-surface/65'
                  }`}
                >
                  {multiSelectMode && (
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleSelect(entry.compositeId, e.shiftKey);
                      }}
                      onChange={() => {}}
                      className="h-3.5 w-3.5 shrink-0 cursor-pointer rounded border-outline bg-slatebg text-skyaccent focus:ring-skyaccent"
                    />
                  )}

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
            })}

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
    </aside>
  );
};
