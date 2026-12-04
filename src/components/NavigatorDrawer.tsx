import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileCode2,
  FileUp,
  Flag,
  Folder,
  FolderHeart,
  FolderTree,
  Layers,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { canReviewAndAssign } from '../types/models';
import { useWorkspace } from '../context/WorkspaceContext';

type NavTab = 'folders' | 'files' | 'virtual';

interface NavigatorDrawerProps {
  open: boolean;
  onClose: () => void;
  onOpenFileManager: () => void;
}

export const NavigatorDrawer: React.FC<NavigatorDrawerProps> = ({
  open,
  onClose,
  onOpenFileManager,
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
    setFileApprovedState,
    removeVirtualFolder,
  } = useWorkspace();

  const [tab, setTab] = useState<NavTab>('folders');
  const [navSearch, setNavSearch] = useState('');
  const [onlyWithNeedsEdit, setOnlyWithNeedsEdit] = useState(false);
  const canReview = canReviewAndAssign(currentRole);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const queryLower = navSearch.trim().toLowerCase();

  const activeFiles = useMemo(
    () => stage1.fileSummaries.filter((f) => !f.isDeletedQueued),
    [stage1.fileSummaries]
  );

  const visibleFiles = useMemo(() => {
    if (!queryLower) return activeFiles;
    return activeFiles.filter(
      (f) =>
        f.fileName.toLowerCase().includes(queryLower) ||
        f.effectiveTitle.toLowerCase().includes(queryLower)
    );
  }, [activeFiles, queryLower]);

  const categoryFolders = useMemo(
    () => stage1.allFolders.filter((f) => !f.isVirtual),
    [stage1.allFolders]
  );

  const virtualFoldersList = useMemo(
    () => stage1.allFolders.filter((f) => f.isVirtual),
    [stage1.allFolders]
  );

  const visibleFolders = useMemo(() => {
    const base = tab === 'virtual' ? virtualFoldersList : categoryFolders;
    return base.filter((f) => {
      if (onlyWithNeedsEdit && f.needsEditCount === 0) return false;
      if (!queryLower) return true;
      return (
        f.label.toLowerCase().includes(queryLower) ||
        f.prefixHint.toLowerCase().includes(queryLower)
      );
    });
  }, [tab, categoryFolders, virtualFoldersList, onlyWithNeedsEdit, queryLower]);

  const foldersWithNeedsEditCount = useMemo(
    () => categoryFolders.filter((f) => f.needsEditCount > 0).length,
    [categoryFolders]
  );

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex">
      {/* Backdrop */}
      <div
        className="animate-fade-in fixed inset-0 bg-slate-950/55 backdrop-blur-[1px]"
        onClick={onClose}
      />

      {/* Slide-over Panel next to the 48px icon rail */}
      <aside className="animate-slide-in-left relative z-10 ml-12 flex h-full w-80 max-w-[85vw] flex-col border-r border-outline bg-surfacelow shadow-2xl shadow-slate-950/70 sm:w-96">
        {/* Header */}
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-outline px-4">
          <div className="flex items-center gap-2">
            <FolderTree className="h-4 w-4 text-skyaccent" />
            <h2 className="font-display text-sm font-bold text-slate-100">
              Навигация проекта
            </h2>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFileManager();
              }}
              title="Загрузить файлы, обновить ключи и настроить категории"
              className="inline-flex items-center gap-1 rounded-lg border border-outline bg-surface px-2 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:border-skyaccent/60 hover:text-skyaccent"
            >
              <FileUp className="h-3.5 w-3.5" />
              Загрузить
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-surface hover:text-slate-100"
              aria-label="Закрыть панель навигации"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Project Switcher + Search + Tabs */}
        <div className="shrink-0 space-y-2.5 border-b border-outline p-3">
          <div>
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Активный проект
            </label>
            <select
              value={activeRepo?.id ?? ''}
              onChange={(e) => {
                if (e.target.value) void switchRepo(e.target.value);
              }}
              className="w-full rounded-lg border border-outline bg-surface px-2.5 py-1.5 text-xs font-semibold text-slate-100 focus:border-skyaccent focus:outline-none"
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
          </div>

          {/* Segmented Tabs: Папки | Файлы | Подборки */}
          <div className="grid grid-cols-3 gap-1 rounded-lg border border-outline bg-slatebg p-1">
            <button
              type="button"
              onClick={() => setTab('folders')}
              className={`rounded-md py-1.5 text-[11px] font-semibold transition-colors ${
                tab === 'folders'
                  ? 'bg-skyaccent text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Папки ({categoryFolders.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('files')}
              className={`rounded-md py-1.5 text-[11px] font-semibold transition-colors ${
                tab === 'files'
                  ? 'bg-skyaccent text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Файлы ({activeFiles.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('virtual')}
              className={`rounded-md py-1.5 text-[11px] font-semibold transition-colors ${
                tab === 'virtual'
                  ? 'bg-skyaccent text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Подборки ({virtualFoldersList.length})
            </button>
          </div>

          {/* Search Input */}
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                value={navSearch}
                onChange={(e) => setNavSearch(e.target.value)}
                placeholder={
                  tab === 'files'
                    ? 'Поиск файла...'
                    : tab === 'virtual'
                      ? 'Поиск подборки...'
                      : 'Поиск папки по названию или префиксу...'
                }
                className="w-full rounded-lg border border-outline bg-surface py-1.5 pl-8 pr-7 text-xs text-slate-100 placeholder:text-slate-500 focus:border-skyaccent focus:outline-none"
              />
              {navSearch && (
                <button
                  type="button"
                  onClick={() => setNavSearch('')}
                  className="absolute right-2 top-1.5 text-slate-500 hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {tab === 'folders' && foldersWithNeedsEditCount > 0 && (
              <button
                type="button"
                onClick={() => setOnlyWithNeedsEdit((v) => !v)}
                title="Показать только папки со строками на редактуре"
                className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                  onlyWithNeedsEdit
                    ? 'border-amberaccent bg-ambercontainer/80 text-ambertext'
                    : 'border-outline bg-surface text-slate-400 hover:border-amberaccent/60 hover:text-ambertext'
                }`}
              >
                <Flag className="h-3 w-3" />
                {foldersWithNeedsEditCount}
              </button>
            )}
          </div>
        </div>

        {/* Tab Body */}
        <div className="flex-1 space-y-1.5 overflow-y-auto p-3">
          {tab === 'files' ? (
            visibleFiles.length === 0 ? (
              <div className="rounded-xl border border-dashed border-outline p-6 text-center text-xs text-slate-500">
                Файлы не найдены
              </div>
            ) : (
              visibleFiles.map((file) => {
                const isActive = file.fileName === stage1.effectiveActiveFile;
                return (
                  <div
                    key={file.fileName}
                    className={`group rounded-lg border transition-all duration-200 ${
                      isActive
                        ? 'border-skyaccent/70 bg-skycontainer/40 text-sky-100'
                        : file.approved
                          ? 'border-emeraldaccent/30 bg-emeraldcontainer/15 text-emerald-100 hover:bg-emeraldcontainer/25'
                          : 'border-transparent bg-surface/60 text-slate-300 hover:bg-surface'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1 px-2.5 py-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFileName(file.fileName);
                          setSelectedFolderId(null);
                          clearActiveLineRange();
                          onClose();
                        }}
                        className="min-w-0 flex-1 text-left"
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
                              <span className="text-amberaccent">
                                {file.needsEditLinesCount} ред.
                              </span>
                            )}
                          </div>
                        </div>
                      </button>

                      {canReview && (
                        <button
                          type="button"
                          onClick={() => void setFileApprovedState(file.fileName, !file.approved)}
                          title={
                            file.approved
                              ? 'Снять утверждение файла'
                              : 'Утвердить файл (строки «На редактуру» будут пропущены)'
                          }
                          className={`mt-0.5 rounded p-1 transition ${
                            file.approved
                              ? 'text-emeraldaccent hover:bg-emeraldcontainer'
                              : 'text-slate-500 hover:bg-surfacevar hover:text-emeraldaccent'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )
          ) : (
            <>
              {tab === 'folders' && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFolderId(null);
                    clearActiveLineRange();
                    onClose();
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
              )}

              {visibleFolders.length === 0 ? (
                <div className="rounded-xl border border-dashed border-outline p-6 text-center text-xs text-slate-500">
                  {tab === 'virtual'
                    ? 'Виртуальных подборок пока нет. Выделите нужные строки в правом списке и нажмите «В подборку».'
                    : 'Папки по фильтру не найдены'}
                </div>
              ) : (
                visibleFolders.map((folder) => {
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
                            onClose();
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
                                {folder.translatedCount}/{folder.totalCount} (
                                {folder.progressPercent}%)
                              </span>
                              {folder.needsEditCount > 0 && (
                                <span className="font-semibold text-amberaccent">
                                  {folder.needsEditCount} ред.
                                </span>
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
                              title={
                                folder.approved
                                  ? 'Снять утверждение папки'
                                  : 'Утвердить папку (строки «На редактуру» будут пропущены)'
                              }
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
                })
              )}
            </>
          )}
        </div>
      </aside>
    </div>
  );
};
