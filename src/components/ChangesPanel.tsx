import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  GitCommit,
  History,
  RefreshCw,
  RotateCcw,
  Trash2,
  Undo2,
  Users,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';

interface ChangesPanelProps {
  activeCompositeId: string | null;
  onSelectEntry: (fileName: string, entryKey: string) => void;
  onOpenCommitHistory: () => void;
}

export const ChangesPanel: React.FC<ChangesPanelProps> = ({
  activeCompositeId,
  onSelectEntry,
  onOpenCommitHistory,
}) => {
  const {
    myPendingEdits,
    teamPendingEdits,
    myQueuedDeletedFiles,
    teamQueuedDeletedFiles,
    prefillCommitMessage,
    publishPendingToGitHub,
    revertSinglePendingEdit,
    restoreQueuedLangFile,
  } = useWorkspace();

  const [commitTitle, setCommitTitle] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (prefillCommitMessage) {
      setCommitTitle(prefillCommitMessage);
    }
  }, [prefillCommitMessage]);

  const myTotal = myPendingEdits.length + myQueuedDeletedFiles.length;
  const teamTotal = teamPendingEdits.length + teamQueuedDeletedFiles.length;

  const formatChangesLabel = (count: number) => {
    const mod10 = count % 10;
    const mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) return `${count} изменение`;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} изменения`;
    return `${count} изменений`;
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (myTotal === 0 || publishing) return;
    setError(null);
    setPublishing(true);
    try {
      await publishPendingToGitHub(commitTitle);
      setCommitTitle('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка отправки коммита');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <aside className="flex h-full w-60 shrink-0 flex-col border-r border-outline bg-surfacelow lg:w-64 xl:w-72">
      {/* Header */}
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-outline px-3">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
          ИЗМЕНЕНИЯ ({myTotal})
        </span>
        <button
          type="button"
          onClick={onOpenCommitHistory}
          title="История коммитов и черновики команды"
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-slate-400 transition-colors hover:bg-surface hover:text-skyaccent"
        >
          <History className="h-3.5 w-3.5" />
          {teamTotal > 0 && (
            <span className="inline-flex items-center gap-0.5 rounded bg-violet-950/80 px-1 font-mono-code text-[10px] text-violet-200">
              <Users className="h-2.5 w-2.5" />
              {teamTotal}
            </span>
          )}
        </button>
      </div>

      {/* Pending Edits List */}
      <div className="flex-1 overflow-y-auto">
        {myTotal === 0 ? (
          <div className="flex h-full flex-col items-center justify-start px-4 pt-12 text-center">
            <p className="text-xs font-medium text-slate-500">Нет элементов</p>
            {teamTotal > 0 && (
              <button
                type="button"
                onClick={onOpenCommitHistory}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-violet-500/30 bg-violet-950/40 px-2.5 py-1.5 text-[11px] text-violet-200 transition-colors hover:border-violet-400/60 hover:bg-violet-950/70"
              >
                <Users className="h-3 w-3" />
                Правки команды: {teamTotal}
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-outline/40">
            {myQueuedDeletedFiles.map((del) => (
              <div
                key={`del-${del.fileName}`}
                className="group flex items-center justify-between gap-2 bg-coralcontainer/15 px-3 py-2 text-xs transition-colors hover:bg-coralcontainer/25"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Trash2 className="h-3.5 w-3.5 shrink-0 text-coralaccent" />
                  <div className="min-w-0">
                    <p className="truncate font-mono-code text-[11px] font-semibold text-coraltext">
                      {del.fileName}
                    </p>
                    <p className="text-[10px] text-slate-400">Удаление файла</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void restoreQueuedLangFile(del.fileName)}
                  title="Отменить удаление файла"
                  className="rounded p-1 text-slate-400 transition-colors hover:bg-surface hover:text-emeraldaccent"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}

            {myPendingEdits.map((edit) => {
              const cid = `${edit.fileName}::${edit.entryKey}`;
              const isSelected = activeCompositeId === cid;
              const preview = edit.translatedValue.trim() || edit.entryKey;
              return (
                <div
                  key={edit.id}
                  onClick={() => onSelectEntry(edit.fileName, edit.entryKey)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectEntry(edit.fileName, edit.entryKey);
                    }
                  }}
                  className={`group flex cursor-pointer items-start justify-between gap-2 px-3 py-2 text-left transition-colors ${
                    isSelected
                      ? 'border-l-2 border-l-skyaccent bg-skycontainer/35'
                      : 'border-l-2 border-l-transparent hover:bg-surface/65'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="h-2 w-2 shrink-0 rounded-full bg-skyaccent" />
                      <p className="truncate text-xs font-medium text-slate-100" title={preview}>
                        {preview}
                      </p>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 pl-3.5">
                      <span className="truncate font-mono-code text-[10px] text-slate-500">
                        {edit.entryKey}
                      </span>
                      <span className="shrink-0 rounded bg-surface px-1 py-0.2 font-mono-code text-[9.5px] text-slate-400">
                        {edit.fileName}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void revertSinglePendingEdit(edit.id);
                    }}
                    title="Отменить эту правку"
                    className="shrink-0 rounded p-1 text-slate-500 opacity-0 transition-all hover:bg-coralcontainer/50 hover:text-coraltext group-hover:opacity-100 focus:opacity-100"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pinned Bottom Commit Box (Screenshot 2 inspired) */}
      <form
        onSubmit={handlePublish}
        className="shrink-0 space-y-2 border-t border-outline bg-surfacelow/95 p-3"
      >
        <div className="flex items-center justify-between">
          <span
            className={`text-xs font-bold ${
              myTotal > 0 ? 'text-skyaccent' : 'text-coralaccent/80'
            }`}
          >
            {formatChangesLabel(myTotal)}
          </span>
          {teamTotal > 0 && (
            <button
              type="button"
              onClick={onOpenCommitHistory}
              className="text-[10.5px] text-slate-400 transition-colors hover:text-violet-300"
              title="Чужие черновики не попадут в ваш коммит"
            >
              +{teamTotal} у команды
            </button>
          )}
        </div>

        {error && (
          <div className="animate-fade-up flex items-start gap-1.5 rounded-lg border border-coralaccent/40 bg-coralcontainer/35 px-2.5 py-1.5 text-[11px] text-coraltext">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="leading-snug">{error}</span>
          </div>
        )}

        <input
          type="text"
          value={commitTitle}
          onChange={(e) => setCommitTitle(e.target.value)}
          placeholder="Название коммита"
          className="w-full rounded-lg border border-outline bg-slatebg px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 transition-colors focus:border-skyaccent focus:outline-none"
        />

        <button
          type="submit"
          disabled={myTotal === 0 || publishing}
          className={`flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all duration-200 active:scale-[0.98] ${
            myTotal > 0
              ? 'bg-skyaccent text-slate-950 shadow-sm shadow-skyaccent/25 hover:bg-sky-300'
              : 'cursor-not-allowed bg-surfacevar/70 text-slate-500'
          }`}
        >
          {publishing ? (
            <>
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              Отправка...
            </>
          ) : (
            <>
              <GitCommit className="h-3.5 w-3.5" />
              Отправить коммит
            </>
          )}
        </button>
      </form>
    </aside>
  );
};
