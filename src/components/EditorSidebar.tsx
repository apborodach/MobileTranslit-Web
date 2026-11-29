import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileCode2,
  Filter,
  Folder,
  FolderHeart,
  Layers,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  STRING_FILTER_LABELS,
  type StringFilterMode,
  canReviewAndAssign,
} from '../types/models';
import { useWorkspace } from '../context/WorkspaceContext';

interface EditorSidebarProps {
  filterMode: StringFilterMode;
  onChangeFilterMode: (mode: StringFilterMode) => void;
}

const QUICK_FILTERS: StringFilterMode[] = [
  'ALL',
  'UNTRANSLATED',
  'NEEDS_EDIT',
  'TAG_ERRORS',
  'TECHNICAL',
  'APPROVED',
  'DONE',
];

export const EditorSidebar: React.FC<EditorSidebarProps> = ({
  filterMode,
  onChangeFilterMode,
}) => {
  const {
    activeRepo,
    userRepos,
    currentRole,
    stage1,
    selectedFolderId,
    setSelectedFileName,
    setSelectedFolderId,
    clearActiveLineRange,
    switchRepo,
    setFolderApprovedState,
    removeVirtualFolder,
  } = useWorkspace();

  const [navSearch, setNavSearch] = useState('');
  const [filesOpen, setFilesOpen] = useState(true);
  const canReview = canReviewAndAssign(currentRole);

  const queryLower = navSearch.trim().toLowerCase();

  const visibleFiles = useMemo(() => {
    const active = stage1.fileSummaries.filter((f) => !f.isDeletedQueued);
    if (!queryLower) return active;
    return active.filter(
      (f) =>
        f.fileName.toLowerCase().includes(queryLower) ||
        f.effectiveTitle.toLowerCase().includes(queryLower)
    );
  }, [stage1.fileSummaries, queryLower]);

  const visibleFolders = useMemo(() => {
    if (!queryLower) return stage1.allFolders;
    return stage1.allFolders.filter(
      (f) =>
        f.label.toLowerCase().includes(queryLower) ||
        f.prefixHint.toLowerCase().includes(queryLower)
    );
  }, [stage1.allFolders, queryLower]);

  return (
    <aside className="flex h-full w-72 shrink-0 flex-col border-r border-outline bg-surfacelow xl:w-80">
      {/* Repository Switcher */}
      <div className="border-b border-outline p-3">
        <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Активный проект
        </label>
        <select
          value={activeRepo?.id ?? ''}
          onChange={(e) => {
            if (e.target.value) void switchRepo(e.target.value);
          }}
          className="w-full rounded-lg border border-outline bg-surface px-2.5 py-2 text-xs font-semibold text-slate-100 focus:border-skyaccent focus:outline-none"
        >
          {userRepos.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name || `${r.owner}/${r.repo}`} ({r.branch})
            </option>
          ))}
          {userRepos.length === 0 && activeRepo && (
            <option value={activeRepo.id}>
              {activeRepo.name || `${activeRepo.owner}/${activeRepo.repo}`}
            </option>
          )}
        </select>

        {/* Sidebar Search */}
        <div className="relative mt-2.5">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            type="text"
            value={navSearch}
            onChange={(e) => setNavSearch(e.target.value)}
            placeholder="Поиск файлов и папок..."
            className="w-full rounded-lg border border-outline bg-surface py-1.5 pl-8 pr-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-skyaccent focus:outline-none"
          />
        </div>
      </div>

      {/* Quick Filters */}
      <div className="border-b border-outline/70 p-3">
        <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          <Filter className="h-3 w-3" />
          Быстрые фильтры
        </div>
        <div className="flex flex-wrap gap-1">
          {QUICK_FILTERS.map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => onChangeFilterMode(mode)}
              className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                filterMode === mode
                  ? 'bg-skyaccent font-bold text-slate-950'
                  : 'bg-surface text-slate-300 hover:bg-surfacevar'
              }`}
            >
              {STRING_FILTER_LABELS[mode]}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Tree: Files + Folders */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {/* Files Section */}
        <div>
          <button
            type="button"
            onClick={() => setFilesOpen((v) => !v)}
            className="mb-1.5 flex w-full items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-200"
          >
            <span className="inline-flex items-center gap-1.5">
              {filesOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              Файлы ({visibleFiles.length})
            </span>
          </button>

          {filesOpen && (
            <div className="space-y-1">
              {visibleFiles.map((file) => {
                const isActive = file.fileName === stage1.effectiveActiveFile;
                return (
                  <button
                    key={file.fileName}
                    type="button"
                    onClick={() => {
                      setSelectedFileName(file.fileName);
                      setSelectedFolderId(null);
                      clearActiveLineRange();
                    }}
                    className={`w-full rounded-lg border px-2.5 py-2 text-left transition-all duration-200 ${
                      isActive
                        ? 'border-skyaccent/70 bg-skycontainer/40 text-sky-100'
                        : file.approved
                          ? 'border-emeraldaccent/30 bg-emeraldcontainer/15 text-emerald-100 hover:bg-emeraldcontainer/25'
                          : 'border-transparent bg-surface/60 text-slate-300 hover:bg-surface'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="flex min-w-0 items-center gap-1.5 text-xs font-semibold">
                        <FileCode2
                          className={`h-3.5 w-3.5 shrink-0 ${
                            file.approved ? 'text-emeraldaccent' : 'text-skyaccent'
                          }`}
                        />
                        <span className="truncate" title={file.fileName}>
                          {file.effectiveTitle}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono-code text-[10px] text-slate-400">
                        {file.progressPercent}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-surfacelow">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ease-out ${
                          file.approved ? 'bg-emeraldaccent' : 'bg-skyaccent'
                        }`}
                        style={{ width: `${file.progressPercent}%` }}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
                      <span>
                        {file.translatedKeys}/{file.totalKeys}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {file.pendingCount > 0 && (
                          <span className="text-sky-300">+{file.pendingCount} черн.</span>
                        )}
                        {file.needsEditLinesCount > 0 && (
                          <span className="text-amberaccent">{file.needsEditLinesCount} ред.</span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Folders & Virtual Folders Section */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Папки и подборки ({visibleFolders.length})</span>
          </div>

          <div className="space-y-1">
            {/* All Strings item */}
            <button
              type="button"
              onClick={() => {
                setSelectedFolderId(null);
                clearActiveLineRange();
              }}
              className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-semibold transition-all duration-200 ${
                selectedFolderId === null
                  ? 'border-skyaccent/70 bg-skycontainer/40 text-sky-100'
                  : 'border-transparent bg-surface/60 text-slate-300 hover:bg-surface'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Layers className="h-3.5 w-3.5 text-skyaccent" />
                Все строки файла
              </span>
              <span className="font-mono-code text-[11px] text-slate-400">
                {stage1.allEntriesForActiveFile.length}
              </span>
            </button>

            {visibleFolders.map((folder) => {
              const isSelected = selectedFolderId === folder.id;
              return (
                <div
                  key={folder.id}
                  className={`group rounded-lg border transition-all duration-200 ${
                    isSelected
                      ? 'border-skyaccent/70 bg-skycontainer/40'
                      : folder.approved
                        ? 'border-emeraldaccent/30 bg-emeraldcontainer/15 hover:bg-emeraldcontainer/25'
                        : 'border-transparent bg-surface/60 hover:bg-surface'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 px-2.5 py-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFolderId(folder.id);
                        clearActiveLineRange();
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      {folder.isVirtual ? (
                        <FolderHeart
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: folder.virtualColorHex }}
                        />
                      ) : folder.iconKey === 'auto' ? (
                        <Sparkles className="h-3.5 w-3.5 shrink-0 text-amberaccent" />
                      ) : (
                        <Folder
                          className={`h-3.5 w-3.5 shrink-0 ${
                            folder.approved ? 'text-emeraldaccent' : 'text-sky-400'
                          }`}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p
                          className={`truncate text-xs font-semibold ${
                            folder.approved ? 'text-emeraldtext' : 'text-slate-200'
                          }`}
                        >
                          {folder.label}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2 text-[10px] text-slate-500">
                          <span>
                            {folder.translatedCount}/{folder.totalCount} ({folder.progressPercent}%)
                          </span>
                          {folder.needsEditCount > 0 && (
                            <span className="text-amberaccent">{folder.needsEditCount} ред.</span>
                          )}
                          {folder.errorCount > 0 && (
                            <span className="text-coraltext">{folder.errorCount} тег.</span>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-0.5 opacity-80 group-hover:opacity-100">
                      {canReview && (
                        <button
                          type="button"
                          onClick={() =>
                            void setFolderApprovedState(
                              folder.id,
                              !folder.approved,
                              folder.isVirtual,
                              folder.virtualFolderId
                            )
                          }
                          title={folder.approved ? 'Снять утверждение папки' : 'Утвердить папку'}
                          className={`rounded p-1 transition ${
                            folder.approved
                              ? 'text-emeraldaccent hover:bg-emeraldcontainer'
                              : 'text-slate-500 hover:bg-surfacevar hover:text-emeraldaccent'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {folder.isVirtual && canReview && (
                        <button
                          type="button"
                          onClick={() => void removeVirtualFolder(folder.virtualFolderId)}
                          title="Удалить виртуальную подборку"
                          className="rounded p-1 text-slate-500 hover:bg-coralcontainer/50 hover:text-coraltext"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
};
