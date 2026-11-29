import React, { useState } from 'react';
import { FolderPlus, MessageSquarePlus, X } from 'lucide-react';
import { AVATAR_COLORS, type VirtualFolderEntryRef } from '../types/models';
import { useWorkspace } from '../context/WorkspaceContext';

interface VirtualFolderBatchModalProps {
  open: boolean;
  mode: 'virtual_folder' | 'context_note';
  selectedEntries: VirtualFolderEntryRef[];
  onClose: () => void;
  onCompleted: () => void;
}

export const VirtualFolderBatchModal: React.FC<VirtualFolderBatchModalProps> = ({
  open,
  mode,
  selectedEntries,
  onClose,
  onCompleted,
}) => {
  const {
    virtualFolders,
    createNewVirtualFolder,
    addToExistingVirtualFolder,
    applyBatchContextNote,
  } = useWorkspace();

  const [subMode, setSubMode] = useState<'new' | 'existing'>(
    virtualFolders.length > 0 ? 'existing' : 'new'
  );
  const [targetVfId, setTargetVfId] = useState(virtualFolders[0]?.id ?? '');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [colorHex, setColorHex] = useState('#A78BFA');
  const [contextNote, setContextNote] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === 'context_note') {
        await applyBatchContextNote(selectedEntries, contextNote);
      } else if (subMode === 'existing' && targetVfId) {
        await addToExistingVirtualFolder(targetVfId, selectedEntries);
      } else {
        await createNewVirtualFolder({
          name,
          description,
          colorHex,
          entries: selectedEntries,
        });
      }
      onCompleted();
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
      <form
        onSubmit={handleSubmit}
        className="animate-modal-pop w-full max-w-md rounded-2xl border border-outline bg-surface p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {mode === 'context_note' ? (
              <MessageSquarePlus className="h-5 w-5 text-skyaccent" />
            ) : (
              <FolderPlus className="h-5 w-5 text-violet-400" />
            )}
            <h3 className="font-display text-base font-bold text-slate-50">
              {mode === 'context_note'
                ? `Массовый контекст (${selectedEntries.length} строк)`
                : `Виртуальная подборка (${selectedEntries.length} строк)`}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-surfacevar hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {mode === 'context_note' ? (
          <div>
            <label className="mb-1.5 block text-xs text-slate-300">
              Контекстная заметка (персонаж, сцена, кнопка UI)
            </label>
            <input
              type="text"
              value={contextNote}
              onChange={(e) => setContextNote(e.target.value)}
              placeholder="Например: Диалог с Кузнецом в таверне"
              className="w-full rounded-xl border border-outline bg-surfacelow px-3.5 py-2.5 text-sm text-slate-100 focus:border-skyaccent focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Оставьте пустым, чтобы очистить контекст у выбранных строк.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {virtualFolders.length > 0 && (
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-surfacelow p-1">
                <button
                  type="button"
                  onClick={() => setSubMode('existing')}
                  className={`rounded-lg py-1.5 text-xs font-semibold ${
                    subMode === 'existing' ? 'bg-skyaccent text-slate-950' : 'text-slate-400'
                  }`}
                >
                  В существующую
                </button>
                <button
                  type="button"
                  onClick={() => setSubMode('new')}
                  className={`rounded-lg py-1.5 text-xs font-semibold ${
                    subMode === 'new' ? 'bg-skyaccent text-slate-950' : 'text-slate-400'
                  }`}
                >
                  Создать новую
                </button>
              </div>
            )}

            {subMode === 'existing' && virtualFolders.length > 0 ? (
              <div>
                <label className="mb-1 block text-xs text-slate-300">Выберите подборку</label>
                <select
                  value={targetVfId}
                  onChange={(e) => setTargetVfId(e.target.value)}
                  className="w-full rounded-xl border border-outline bg-surfacelow px-3 py-2.5 text-sm text-slate-100 focus:border-skyaccent focus:outline-none"
                >
                  {virtualFolders.map((vf) => (
                    <option key={vf.id} value={vf.id}>
                      {vf.name} ({vf.entries.length} строк)
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">Название подборки *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Например: Глава 2 — Боссы"
                    className="w-full rounded-xl border border-outline bg-surfacelow px-3.5 py-2 text-sm text-slate-100 focus:border-skyaccent focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">Описание</label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Краткая заметка для команды..."
                    className="w-full rounded-xl border border-outline bg-surfacelow px-3.5 py-2 text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs text-slate-300">Цвет метки</label>
                  <div className="flex flex-wrap gap-2">
                    {AVATAR_COLORS.map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setColorHex(col)}
                        className={`h-6 w-6 rounded-full ${
                          colorHex === col ? 'ring-2 ring-white ring-offset-2 ring-offset-surface' : ''
                        }`}
                        style={{ backgroundColor: col }}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-surfacevar px-4 py-2 text-xs font-semibold text-slate-300"
          >
            Отмена
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-skyaccent px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-50"
          >
            {busy ? 'Сохранение...' : 'Применить'}
          </button>
        </div>
      </form>
    </div>
  );
};
