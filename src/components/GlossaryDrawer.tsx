import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Edit3,
  Plus,
  PlusCircle,
  ScrollText,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  GUIDELINE_CATEGORIES,
  canReviewAndAssign,
  type GlossaryTermDoc,
  type TranslatorGuideline,
} from '../types/models';
import { useWorkspace } from '../context/WorkspaceContext';

export type GlossaryDrawerTab = 'glossary' | 'guidelines';

interface GlossaryDrawerProps {
  open: boolean;
  initialTab?: GlossaryDrawerTab;
  onClose: () => void;
  onInsertIntoActive: (translation: string) => void;
}

export const GlossaryDrawer: React.FC<GlossaryDrawerProps> = ({
  open,
  initialTab = 'glossary',
  onClose,
  onInsertIntoActive,
}) => {
  const {
    glossaryTerms,
    guidelines,
    currentRole,
    saveGlossaryTerm,
    removeGlossaryTerm,
    saveGuideline,
    removeGuideline,
  } = useWorkspace();
  const canEdit = canReviewAndAssign(currentRole);

  const [activeTab, setActiveTab] = useState<GlossaryDrawerTab>(initialTab);

  // Glossary state
  const [search, setSearch] = useState('');
  const [showTermForm, setShowTermForm] = useState(false);
  const [editingTermId, setEditingTermId] = useState<string | undefined>(undefined);
  const [term, setTerm] = useState('');
  const [translation, setTranslation] = useState('');
  const [description, setDescription] = useState('');
  const [busyTerm, setBusyTerm] = useState(false);

  // Guidelines state
  const [guideSearch, setGuideSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [showGuideForm, setShowGuideForm] = useState(false);
  const [editingGuideId, setEditingGuideId] = useState<string | undefined>(undefined);
  const [guideTitle, setGuideTitle] = useState('');
  const [guideCategory, setGuideCategory] = useState<string>(GUIDELINE_CATEGORIES[0]);
  const [guideBody, setGuideBody] = useState('');
  const [guideDo, setGuideDo] = useState('');
  const [guideDont, setGuideDont] = useState('');
  const [busyGuide, setBusyGuide] = useState(false);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  const filteredTerms = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return glossaryTerms;
    return glossaryTerms.filter(
      (t) =>
        t.termLower.includes(q) ||
        t.translation.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
    );
  }, [glossaryTerms, search]);

  const filteredGuidelines = useMemo(() => {
    const q = guideSearch.trim().toLowerCase();
    return guidelines.filter((g) => {
      if (selectedCategory !== 'ALL' && g.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q) ||
        g.body.toLowerCase().includes(q) ||
        g.doExample.toLowerCase().includes(q) ||
        g.dontExample.toLowerCase().includes(q)
      );
    });
  }, [guidelines, guideSearch, selectedCategory]);

  if (!open) return null;

  const startCreateTerm = () => {
    setEditingTermId(undefined);
    setTerm('');
    setTranslation('');
    setDescription('');
    setShowTermForm(true);
  };

  const startEditTerm = (item: GlossaryTermDoc) => {
    setEditingTermId(item.id);
    setTerm(item.term);
    setTranslation(item.translation);
    setDescription(item.description);
    setShowTermForm(true);
  };

  const handleSubmitTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyTerm(true);
    try {
      await saveGlossaryTerm({ existingId: editingTermId, term, translation, description });
      setShowTermForm(false);
      setEditingTermId(undefined);
      setTerm('');
      setTranslation('');
      setDescription('');
    } finally {
      setBusyTerm(false);
    }
  };

  const startCreateGuide = () => {
    setEditingGuideId(undefined);
    setGuideTitle('');
    setGuideCategory(
      selectedCategory !== 'ALL' ? selectedCategory : GUIDELINE_CATEGORIES[0]
    );
    setGuideBody('');
    setGuideDo('');
    setGuideDont('');
    setShowGuideForm(true);
  };

  const startEditGuide = (item: TranslatorGuideline) => {
    setEditingGuideId(item.id);
    setGuideTitle(item.title);
    setGuideCategory(item.category || 'Общее');
    setGuideBody(item.body);
    setGuideDo(item.doExample);
    setGuideDont(item.dontExample);
    setShowGuideForm(true);
  };

  const handleSubmitGuide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guideTitle.trim()) return;
    setBusyGuide(true);
    try {
      await saveGuideline({
        existingId: editingGuideId,
        title: guideTitle,
        category: guideCategory,
        body: guideBody,
        doExample: guideDo,
        dontExample: guideDont,
      });
      setShowGuideForm(false);
      setEditingGuideId(undefined);
      setGuideTitle('');
      setGuideBody('');
      setGuideDo('');
      setGuideDont('');
    } finally {
      setBusyGuide(false);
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
      <aside className="animate-slide-in-left relative z-10 ml-12 flex h-full w-80 max-w-[85vw] flex-col border-r border-outline bg-surfacelow shadow-2xl shadow-slate-950/70 sm:w-[420px]">
        {/* Header */}
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-outline px-3.5">
          <div className="flex items-center gap-2">
            {activeTab === 'glossary' ? (
              <BookOpen className="h-4 w-4 text-skyaccent" />
            ) : (
              <ScrollText className="h-4 w-4 text-skyaccent" />
            )}
            <h2 className="font-display text-sm font-bold text-slate-100">
              {activeTab === 'glossary'
                ? `Глоссарий (${glossaryTerms.length})`
                : `Гайдлайны (${guidelines.length})`}
            </h2>
          </div>
          <div className="flex items-center gap-1">
            {canEdit && (
              <button
                type="button"
                onClick={activeTab === 'glossary' ? startCreateTerm : startCreateGuide}
                className="inline-flex items-center gap-1 rounded-lg bg-skyaccent px-2.5 py-1 text-xs font-bold text-slate-950 transition-all duration-200 hover:bg-sky-300 active:scale-[0.97]"
              >
                <Plus className="h-3.5 w-3.5" />
                {activeTab === 'glossary' ? 'Термин' : 'Правило'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-surface hover:text-slate-100"
              aria-label="Скрыть панель"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Segmented Tab Switch: Глоссарий | Гайдлайны */}
        <div className="border-b border-outline/70 px-3 py-2">
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-outline bg-surface p-1">
            <button
              type="button"
              onClick={() => setActiveTab('glossary')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition-all ${
                activeTab === 'glossary'
                  ? 'bg-skyaccent text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Глоссарий
              <span
                className={`rounded-full px-1.5 py-0.2 font-mono-code text-[10px] ${
                  activeTab === 'glossary'
                    ? 'bg-slate-950/20 text-slate-950'
                    : 'bg-surfacelow text-slate-400'
                }`}
              >
                {glossaryTerms.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('guidelines')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition-all ${
                activeTab === 'guidelines'
                  ? 'bg-skyaccent text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <ScrollText className="h-3.5 w-3.5" />
              Гайдлайны
              <span
                className={`rounded-full px-1.5 py-0.2 font-mono-code text-[10px] ${
                  activeTab === 'guidelines'
                    ? 'bg-slate-950/20 text-slate-950'
                    : 'bg-surfacelow text-slate-400'
                }`}
              >
                {guidelines.length}
              </span>
            </button>
          </div>
        </div>

        {activeTab === 'glossary' ? (
          <>
            {/* Glossary Search */}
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

            {/* Glossary Add / Edit Form */}
            {showTermForm && canEdit && (
              <form
                onSubmit={handleSubmitTerm}
                className="animate-fade-up space-y-2.5 border-b border-outline bg-surface p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-skyaccent">
                    {editingTermId ? 'Редактирование термина' : 'Новый термин глоссария'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowTermForm(false)}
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
                  disabled={busyTerm}
                  className="w-full rounded-lg bg-skyaccent py-2 text-xs font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-50"
                >
                  {busyTerm
                    ? 'Сохранение...'
                    : editingTermId
                      ? 'Сохранить изменения'
                      : 'Добавить в глоссарий'}
                </button>
              </form>
            )}

            {/* Terms List */}
            <div className="flex-1 space-y-2 overflow-y-auto p-3">
              {filteredTerms.length === 0 ? (
                <div className="rounded-xl border border-dashed border-outline p-6 text-center text-xs text-slate-500">
                  {glossaryTerms.length === 0
                    ? 'Глоссарий пока пуст. Администратор и помощники могут добавлять термины — они сразу подсветятся в оригинале.'
                    : 'По вашему запросу терминов не найдено.'}
                </div>
              ) : (
                filteredTerms.map((item) => (
                  <div
                    key={item.id}
                    className="group rounded-xl border border-outline/80 bg-surface p-3 transition hover:border-skyaccent/40"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono-code text-xs font-semibold text-sky-300">
                          {item.term}
                        </p>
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
                              onClick={() => startEditTerm(item)}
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
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                        {item.description}
                      </p>
                    )}
                    {item.updatedByNickname && (
                      <p className="mt-1.5 text-[10px] text-slate-500">
                        @{item.updatedByNickname}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </>
        ) : (
          <>
            {/* Guidelines Search & Category Filter */}
            <div className="space-y-2 border-b border-outline/70 p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
                <input
                  type="text"
                  value={guideSearch}
                  onChange={(e) => setGuideSearch(e.target.value)}
                  placeholder="Поиск по правилам, регистру, примерам..."
                  className="w-full rounded-lg border border-outline bg-surface py-2 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-skyaccent focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('ALL')}
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                    selectedCategory === 'ALL'
                      ? 'bg-skyaccent text-slate-950'
                      : 'bg-surface text-slate-400 hover:text-slate-100'
                  }`}
                >
                  Все
                </button>
                {GUIDELINE_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                      selectedCategory === cat
                        ? 'bg-skyaccent text-slate-950'
                        : 'bg-surface text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Guideline Add / Edit Form */}
            {showGuideForm && canEdit && (
              <form
                onSubmit={handleSubmitGuide}
                className="animate-fade-up max-h-[60%] space-y-2.5 overflow-y-auto border-b border-outline bg-surface p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-skyaccent">
                    {editingGuideId ? 'Редактирование правила' : 'Новое правило гайдлайна'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowGuideForm(false)}
                    className="text-xs text-slate-400 hover:text-slate-200"
                  >
                    Отмена
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={guideTitle}
                  onChange={(e) => setGuideTitle(e.target.value)}
                  placeholder="Заголовок (например: Регистр названий предметов)"
                  className="w-full rounded-lg border border-outline bg-surfacelow px-3 py-1.5 text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
                />
                <div className="flex flex-wrap gap-1">
                  {GUIDELINE_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setGuideCategory(cat)}
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                        guideCategory === cat
                          ? 'bg-skycontainer text-sky-200 ring-1 ring-skyaccent'
                          : 'bg-surfacelow text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={3}
                  value={guideBody}
                  onChange={(e) => setGuideBody(e.target.value)}
                  placeholder="Подробное описание правила: что писать с заглавной/строчной, кавычки, тире, обращения..."
                  className="w-full rounded-lg border border-outline bg-surfacelow px-3 py-1.5 text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
                />
                <input
                  type="text"
                  value={guideDo}
                  onChange={(e) => setGuideDo(e.target.value)}
                  placeholder="Как надо ✓ (например: Зелье лечения, «Стабилизатор»)"
                  className="w-full rounded-lg border border-emeraldaccent/40 bg-emeraldcontainer/15 px-3 py-1.5 text-xs text-emeraldtext placeholder:text-slate-500 focus:border-emeraldaccent focus:outline-none"
                />
                <input
                  type="text"
                  value={guideDont}
                  onChange={(e) => setGuideDont(e.target.value)}
                  placeholder='Как не надо ✕ (например: Зелье Лечения, "Стабилизатор")'
                  className="w-full rounded-lg border border-coralaccent/40 bg-coralcontainer/15 px-3 py-1.5 text-xs text-coraltext placeholder:text-slate-500 focus:border-coralaccent focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busyGuide || !guideTitle.trim()}
                  className="w-full rounded-lg bg-skyaccent py-2 text-xs font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-50"
                >
                  {busyGuide
                    ? 'Сохранение...'
                    : editingGuideId
                      ? 'Сохранить правило'
                      : 'Добавить правило'}
                </button>
              </form>
            )}

            {/* Guidelines Cards List */}
            <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
              {filteredGuidelines.length === 0 ? (
                <div className="rounded-xl border border-dashed border-outline p-6 text-center text-xs text-slate-500">
                  {guidelines.length === 0
                    ? 'Гайдлайны переводчика пока пусты. Администратор и помощники могут описать здесь правила регистра, пунктуации и оформления перевода.'
                    : 'По вашему фильтру правил не найдено.'}
                </div>
              ) : (
                filteredGuidelines.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-outline/80 bg-surface p-3.5 transition hover:border-skyaccent/40"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="inline-block rounded-md bg-skycontainer/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-sky-200">
                          {item.category || 'Общее'}
                        </span>
                        <h3 className="mt-1.5 text-sm font-bold text-slate-50">{item.title}</h3>
                      </div>
                      {canEdit && (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEditGuide(item)}
                            title="Редактировать правило"
                            className="rounded-md p-1.5 text-slate-400 hover:bg-surfacevar hover:text-slate-100"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void removeGuideline(item.id)}
                            title="Удалить правило"
                            className="rounded-md p-1.5 text-slate-400 hover:bg-coralcontainer/60 hover:text-coraltext"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {item.body && (
                      <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-300">
                        {item.body}
                      </p>
                    )}

                    {(item.doExample || item.dontExample) && (
                      <div className="mt-2.5 space-y-1.5">
                        {item.doExample && (
                          <div className="rounded-lg border border-emeraldaccent/35 bg-emeraldcontainer/20 px-2.5 py-1.5">
                            <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-emeraldaccent">
                              <Check className="h-3 w-3" />
                              Как надо
                            </p>
                            <p className="mt-0.5 whitespace-pre-wrap text-xs text-emeraldtext">
                              {item.doExample}
                            </p>
                          </div>
                        )}
                        {item.dontExample && (
                          <div className="rounded-lg border border-coralaccent/35 bg-coralcontainer/20 px-2.5 py-1.5">
                            <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-coralaccent">
                              <X className="h-3 w-3" />
                              Как не надо
                            </p>
                            <p className="mt-0.5 whitespace-pre-wrap text-xs text-coraltext">
                              {item.dontExample}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {item.updatedByNickname && (
                      <p className="mt-2 text-[10px] text-slate-500">
                        Обновил @{item.updatedByNickname}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </aside>
    </div>
  );
};
