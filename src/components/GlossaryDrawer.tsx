import React, { useMemo, useState } from 'react';
import { BookOpen, Edit3, Plus, PlusCircle, Search, Trash2, X } from 'lucide-react';
import { canReviewAndAssign, type GlossaryTermDoc } from '../types/models';
import { useWorkspace } from '../context/WorkspaceContext';

interface GlossaryDrawerProps {
  open: boolean;
  onClose: () => void;
  onInsertIntoActive: (translation: string) => void;
}

export const GlossaryDrawer: React.FC<GlossaryDrawerProps> = ({
  open,
  onClose,
  onInsertIntoActive,
}) => {
  const { glossaryTerms, currentRole, saveGlossaryTerm, removeGlossaryTerm } = useWorkspace();
  const canEdit = canReviewAndAssign(currentRole);

  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [term, setTerm] = useState('');
  const [translation, setTranslation] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return glossaryTerms;
    return glossaryTerms.filter(
      (t) =>
        t.termLower.includes(q) ||
        t.translation.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
    );
  }, [glossaryTerms, search]);

  if (!open) return null;

  const startCreate = () => {
    setEditingId(undefined);
    setTerm('');
    setTranslation('');
    setDescription('');
    setShowForm(true);
  };

  const startEdit = (item: GlossaryTermDoc) => {
    setEditingId(item.id);
    setTerm(item.term);
    setTranslation(item.translation);
    setDescription(item.description);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await saveGlossaryTerm({ existingId: editingId, term, translation, description });
      setShowForm(false);
      setEditingId(undefined);
      setTerm('');
      setTranslation('');
      setDescription('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <div
        className="animate-fade-in fixed inset-0 bg-slate-950/55 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <aside className="animate-slide-in-left relative z-10 ml-12 flex h-full w-80 max-w-[85vw] flex-col border-r border-outline bg-surfacelow shadow-2xl shadow-slate-950/70 sm:w-96">
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-outline px-4">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-skyaccent" />
            <h2 className="font-display text-sm font-bold text-slate-100">
              Глоссарий ({glossaryTerms.length})
            </h2>
          </div>
          <div className="flex items-center gap-1">
            {canEdit && (
              <button
                type="button"
                onClick={startCreate}
                className="inline-flex items-center gap-1 rounded-lg bg-skyaccent px-2.5 py-1 text-xs font-bold text-slate-950 transition-all duration-200 hover:bg-sky-300 active:scale-[0.97]"
              >
                <Plus className="h-3.5 w-3.5" />
                Термин
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-surface hover:text-slate-100"
              aria-label="Скрыть глоссарий"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

      {/* Search */}
      <div className="border-b border-outline/70 p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск термина или перевода..."
            className="w-full rounded-lg border border-outline bg-surface py-2 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-skyaccent focus:outline-none"
          />
        </div>
      </div>

      {/* Add / Edit Form */}
      {showForm && canEdit && (
        <form onSubmit={handleSubmit} className="animate-fade-up space-y-2.5 border-b border-outline bg-surface p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-skyaccent">
              {editingId ? 'Редактирование термина' : 'Новый термин глоссария'}
            </span>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs text-slate-400 hover:text-slate-200"
            >
              Отмена
            </button>
          </div>
          <input
            type="text"
            required
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Оригинал (например: Rogue Fusion)"
            className="w-full rounded-lg border border-outline bg-surfacelow px-3 py-1.5 text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
          />
          <input
            type="text"
            required
            value={translation}
            onChange={(e) => setTranslation(e.target.value)}
            placeholder="Утверждённый перевод"
            className="w-full rounded-lg border border-outline bg-surfacelow px-3 py-1.5 text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
          />
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Пояснение / лор / контекст (необязательно)"
            className="w-full rounded-lg border border-outline bg-surfacelow px-3 py-1.5 text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-skyaccent py-2 text-xs font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-50"
          >
            {busy ? 'Сохранение...' : editingId ? 'Сохранить изменения' : 'Добавить в глоссарий'}
          </button>
        </form>
      )}

      {/* Terms List */}
      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-outline p-6 text-center text-xs text-slate-500">
            {glossaryTerms.length === 0
              ? 'Глоссарий пока пуст. Администратор и помощники могут добавлять термины — они сразу подсветятся в оригинале.'
              : 'По вашему запросу терминов не найдено.'}
          </div>
        ) : (
          filtered.map((item) => (
            <div
              key={item.id}
              className="group rounded-xl border border-outline/80 bg-surface p-3 transition hover:border-skyaccent/40"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono-code text-xs font-semibold text-sky-300">{item.term}</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-50">{item.translation}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onInsertIntoActive(item.translation)}
                    title="Вставить в активное поле перевода"
                    className="rounded-md bg-skycontainer/70 p-1.5 text-sky-200 hover:bg-skyaccent hover:text-slate-950"
                  >
                    <PlusCircle className="h-3.5 w-3.5" />
                  </button>
                  {canEdit && (
                    <>
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        title="Редактировать"
                        className="rounded-md p-1.5 text-slate-400 hover:bg-surfacevar hover:text-slate-100"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeGlossaryTerm(item.id)}
                        title="Удалить термин"
                        className="rounded-md p-1.5 text-slate-400 hover:bg-coralcontainer/60 hover:text-coraltext"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
              {item.description && (
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{item.description}</p>
              )}
              {item.updatedByNickname && (
                <p className="mt-1.5 text-[10px] text-slate-500">@{item.updatedByNickname}</p>
              )}
            </div>
          ))
        )}
      </div>
    </aside>
    </div>
  );
};
