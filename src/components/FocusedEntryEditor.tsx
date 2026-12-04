import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Flag,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type { GlossaryTermDoc, MergedLocalizationEntry } from '../types/models';
import { HighlightedOriginalText } from './HighlightedOriginalText';

type ProblemsTab = 'all' | 'errors' | 'needs_edit';

interface FocusedEntryEditorProps {
  entry: MergedLocalizationEntry | null;
  entryIndex: number;
  totalEntries: number;
  scopeEntries: MergedLocalizationEntry[];
  glossaryTerms: GlossaryTermDoc[];
  currentUserId: string;
  canReview: boolean;
  registerInputRef: (el: HTMLTextAreaElement | null) => void;
  onNavigateDelta: (delta: -1 | 1) => void;
  onJumpToEntry: (entry: MergedLocalizationEntry) => void;
  onSaveTranslation: (
    entry: MergedLocalizationEntry,
    value: string,
    focusNext: boolean
  ) => Promise<void>;
  onToggleTechnical: (entry: MergedLocalizationEntry) => Promise<void>;
  onSetNeedsEdit: (
    entry: MergedLocalizationEntry,
    needsEdit: boolean,
    comment: string
  ) => Promise<void>;
  onSetApproved: (entry: MergedLocalizationEntry, approved: boolean) => Promise<void>;
  onSetContextNote: (entry: MergedLocalizationEntry, note: string) => Promise<void>;
  onRevertPending: (entry: MergedLocalizationEntry) => Promise<void>;
}

function formatDateTime(millis: number): string {
  if (!millis) return '';
  try {
    return new Intl.DateTimeFormat('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(millis));
  } catch {
    return '';
  }
}

export const FocusedEntryEditor: React.FC<FocusedEntryEditorProps> = ({
  entry,
  entryIndex,
  totalEntries,
  scopeEntries,
  glossaryTerms,
  currentUserId,
  canReview,
  registerInputRef,
  onNavigateDelta,
  onJumpToEntry,
  onSaveTranslation,
  onToggleTechnical,
  onSetNeedsEdit,
  onSetApproved,
  onSetContextNote,
  onRevertPending,
}) => {
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  const [contextDraft, setContextDraft] = useState('');
  const [savingContext, setSavingContext] = useState(false);

  const [showNeedsEditBox, setShowNeedsEditBox] = useState(false);
  const [needsEditComment, setNeedsEditComment] = useState('');

  const [copiedKey, setCopiedKey] = useState(false);

  // Collapsible bottom "Проблемы" bar state (inspired by Screenshot 1)
  const [problemsOpen, setProblemsOpen] = useState(false);
  const [problemsTab, setProblemsTab] = useState<ProblemsTab>('all');

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const needsEditInputRef = useRef<HTMLInputElement | null>(null);

  // Isolate sync effects per field so remote metadata changes never wipe unsaved translation typing
  useEffect(() => {
    setDraft(entry?.currentTranslation ?? '');
    setJustSaved(false);
  }, [entry?.compositeId, entry?.currentTranslation]);

  useEffect(() => {
    setContextDraft(entry?.contextNote ?? '');
  }, [entry?.compositeId, entry?.contextNote]);

  useEffect(() => {
    setNeedsEditComment(entry?.needsEditComment ?? '');
    setShowNeedsEditBox(Boolean(entry?.needsEdit));
  }, [entry?.compositeId, entry?.needsEdit, entry?.needsEditComment]);

  // Compute scope problems for the bottom bar
  const { errorEntries, needsEditEntries, allProblemEntries } = useMemo(() => {
    const errors: MergedLocalizationEntry[] = [];
    const edits: MergedLocalizationEntry[] = [];
    const seen = new Set<string>();
    const combined: MergedLocalizationEntry[] = [];

    for (const item of scopeEntries) {
      const hasErr = !item.technical && item.missingTags.length > 0;
      const hasEdit = item.needsEdit;
      if (hasErr) errors.push(item);
      if (hasEdit) edits.push(item);
      if ((hasErr || hasEdit) && !seen.has(item.compositeId)) {
        seen.add(item.compositeId);
        combined.push(item);
      }
    }
    return {
      errorEntries: errors,
      needsEditEntries: edits,
      allProblemEntries: combined,
    };
  }, [scopeEntries]);

  const visibleProblemEntries = useMemo(() => {
    if (problemsTab === 'errors') return errorEntries;
    if (problemsTab === 'needs_edit') return needsEditEntries;
    return allProblemEntries;
  }, [problemsTab, errorEntries, needsEditEntries, allProblemEntries]);

  const isDirty = Boolean(entry && draft !== entry.currentTranslation);
  const isContextDirty = Boolean(entry && contextDraft.trim() !== entry.contextNote.trim());
  const liveMissingTags = useMemo(() => {
    if (!entry || entry.technical || !draft.trim() || entry.extractedTags.length === 0) return [];
    return entry.extractedTags.filter((tag) => !draft.includes(tag));
  }, [entry, draft]);

  const insertAtCursor = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      setDraft((prev) => (prev ? `${prev} ${snippet}` : snippet));
      return;
    }
    const start = el.selectionStart ?? draft.length;
    const end = el.selectionEnd ?? draft.length;
    const next = draft.slice(0, start) + snippet + draft.slice(end);
    setDraft(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const triggerSave = async (focusNext: boolean) => {
    if (!entry) return;
    if (!isDirty) {
      if (focusNext) onNavigateDelta(1);
      return;
    }
    setSaving(true);
    try {
      await onSaveTranslation(entry, draft, focusNext);
      setJustSaved(true);
      window.setTimeout(() => setJustSaved(false), 1800);
    } finally {
      setSaving(false);
    }
  };

  const triggerSaveContext = async () => {
    if (!entry || !isContextDirty) return;
    setSavingContext(true);
    try {
      await onSetContextNote(entry, contextDraft);
    } finally {
      setSavingContext(false);
    }
  };

  const handleKeyDown = async (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!entry) return;
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      await triggerSave(true);
    } else if (e.altKey && e.key === 'ArrowDown') {
      e.preventDefault();
      if (isDirty) await triggerSave(false);
      onNavigateDelta(1);
    } else if (e.altKey && e.key === 'ArrowUp') {
      e.preventDefault();
      if (isDirty) await triggerSave(false);
      onNavigateDelta(-1);
    } else if (e.altKey && (e.key.toLowerCase() === 't' || e.code === 'KeyT')) {
      e.preventDefault();
      await onToggleTechnical(entry);
    } else if (e.altKey && (e.key.toLowerCase() === 'e' || e.code === 'KeyE')) {
      e.preventDefault();
      setShowNeedsEditBox(true);
      requestAnimationFrame(() => needsEditInputRef.current?.focus());
    }
  };

  const isMyPendingDraft = Boolean(
    entry?.isPendingDraft && (!entry.lastEditorUserId || entry.lastEditorUserId === currentUserId)
  );
  const isTeammateDraft = Boolean(entry?.isPendingDraft && !isMyPendingDraft);

  const translationAccentClass = !entry
    ? 'border-l-outline'
    : liveMissingTags.length > 0
      ? 'border-l-coralaccent'
      : entry.needsEdit
        ? 'border-l-amberaccent'
        : entry.approved
          ? 'border-l-violet-400'
          : entry.isDone
            ? 'border-l-emeraldaccent'
            : 'border-l-skyaccent';

  const openProblemsWithTab = (tab: ProblemsTab) => {
    if (problemsOpen && problemsTab === tab) {
      setProblemsOpen(false);
    } else {
      setProblemsTab(tab);
      setProblemsOpen(true);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-slatebg">
      {/* Main Scrollable Editor Form */}
      <div className="flex-1 overflow-y-auto px-5 py-4 lg:px-7 lg:py-5">
        {!entry ? (
          <div className="mx-auto mt-16 max-w-md rounded-2xl border border-dashed border-outline p-8 text-center">
            <Sparkles className="mx-auto h-8 w-8 text-slate-500" />
            <p className="mt-3 text-sm font-semibold text-slate-200">
              Выберите строку из списка справа
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Здесь откроется сфокусированный редактор оригинала, перевода, комментария и статусов.
            </p>
          </div>
        ) : (
          <div key={entry.compositeId} className="animate-fade-in mx-auto max-w-4xl space-y-4 pb-6">
            {/* Key Header Row */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-[11px] font-medium text-slate-400">
                  <span>Ключ</span>
                  {entry.lineNumber > 0 && (
                    <span className="rounded bg-surfacelow px-1.5 py-0.5 font-mono-code text-[10px] font-semibold text-slate-300">
                      #{entry.lineNumber}
                    </span>
                  )}
                  <span className="rounded bg-surface px-1.5 py-0.5 text-[10.5px] text-slate-300">
                    {entry.categoryLabel}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <code className="break-all font-mono-code text-[13px] font-semibold text-slate-100">
                    {entry.key}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(entry.key);
                      setCopiedKey(true);
                      window.setTimeout(() => setCopiedKey(false), 1200);
                    }}
                    title="Скопировать ключ"
                    className="shrink-0 rounded p-1 text-slate-500 transition-colors hover:bg-surface hover:text-skyaccent"
                  >
                    {copiedKey ? (
                      <Check className="h-3.5 w-3.5 text-emeraldaccent" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Prev / Next Row Switcher */}
              <div className="flex shrink-0 items-center gap-1.5">
                <span className="mr-1 font-mono-code text-[11px] text-slate-500">
                  {entryIndex >= 0 ? `${entryIndex + 1} / ${totalEntries}` : `— / ${totalEntries}`}
                </span>
                <button
                  type="button"
                  disabled={entryIndex <= 0}
                  onClick={() => {
                    if (isDirty) void triggerSave(false);
                    onNavigateDelta(-1);
                  }}
                  title="Предыдущая строка (Alt+↑)"
                  className="rounded-lg border border-outline bg-surfacelow p-1.5 text-slate-300 transition-colors hover:border-skyaccent/60 hover:text-white disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={entryIndex < 0 || entryIndex >= totalEntries - 1}
                  onClick={() => {
                    if (isDirty) void triggerSave(false);
                    onNavigateDelta(1);
                  }}
                  title="Следующая строка (Alt+↓)"
                  className="rounded-lg border border-outline bg-surfacelow p-1.5 text-slate-300 transition-colors hover:border-skyaccent/60 hover:text-white disabled:opacity-35"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Original Text Block (Screenshot 1 inspired) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-slate-200">Оригинал</span>
                  <span className="text-[11px] font-semibold text-coralaccent/90">[оригинал]</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDraft(entry.originalText);
                    textareaRef.current?.focus();
                  }}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-slate-400 transition-colors hover:bg-surface hover:text-skyaccent"
                  title="Скопировать оригинал в поле перевода"
                >
                  <Copy className="h-3 w-3" />
                  Копировать в перевод
                </button>
              </div>
              <div className="min-h-[76px] rounded-xl border border-outline/85 bg-surfacelow/90 px-3.5 py-3">
                <HighlightedOriginalText
                  text={entry.originalText}
                  tagRanges={entry.originalTagRanges}
                  glossaryTerms={glossaryTerms}
                  onInsertGlossaryTerm={insertAtCursor}
                  onInsertTag={insertAtCursor}
                />
              </div>
            </div>

            {/* Translation Block with Left Colored Accent Bar (Screenshot 1 inspired) */}
            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-200">Перевод</span>
                  {entry.approved && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/40 bg-violet-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-violet-200">
                      <CheckCircle2 className="h-3 w-3 text-violet-300" />
                      Утверждено
                    </span>
                  )}
                  {entry.needsEdit && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-ambercontainer px-2 py-0.5 text-[10.5px] font-semibold text-ambertext">
                      <Flag className="h-3 w-3" />
                      На редактуру
                    </span>
                  )}
                  {entry.technical && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-surfacevar px-2 py-0.5 text-[10.5px] font-semibold text-slate-300">
                      <Wrench className="h-3 w-3" />
                      Техническая
                    </span>
                  )}
                  {isMyPendingDraft && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-skycontainer px-2 py-0.5 text-[10.5px] font-semibold text-skytext">
                      Мой черновик
                    </span>
                  )}
                  {isTeammateDraft && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-violet-500/40 bg-violet-950/60 px-2 py-0.5 text-[10.5px] font-semibold text-violet-200">
                      Черновик @{entry.lastEditorNickname || 'команды'}
                    </span>
                  )}
                </div>

                {isMyPendingDraft && (
                  <button
                    type="button"
                    onClick={() => void onRevertPending(entry)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-slate-400 transition-colors hover:bg-coralcontainer/40 hover:text-coraltext"
                    title="Отменить локальный черновик и вернуть значение из GitHub"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Откатить черновик
                  </button>
                )}
              </div>

              <textarea
                ref={(el) => {
                  textareaRef.current = el;
                  registerInputRef(el);
                }}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={handleKeyDown}
                onBlur={() => {
                  if (isDirty) void triggerSave(false);
                }}
                rows={Math.max(
                  4,
                  Math.min(10, Math.ceil(Math.max(draft.length, entry.originalText.length) / 72) + 1)
                )}
                placeholder={
                  entry.technical
                    ? 'Техническая строка — перевод не требуется...'
                    : 'Введите перевод... (Ctrl+Enter — сохранить и перейти к следующей)'
                }
                className={`w-full resize-y rounded-xl border border-outline border-l-[3px] bg-surfacelow px-3.5 py-3 text-[14px] leading-relaxed text-slate-50 placeholder:text-slate-500 transition-colors focus:border-skyaccent focus:outline-none ${translationAccentClass}`}
              />

              {/* Missing Tags Quick Insert Strip */}
              {liveMissingTags.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-lg border border-coralaccent/40 bg-coralcontainer/25 px-3 py-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-coralaccent" />
                  <span className="text-[11px] font-semibold text-coraltext">
                    Пропущены игровые теги:
                  </span>
                  {liveMissingTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => insertAtCursor(tag)}
                      className="rounded bg-coralcontainer/80 px-1.5 py-0.5 font-mono-code text-[11px] font-semibold text-coraltext transition-colors hover:bg-coralaccent hover:text-slate-950"
                    >
                      + {tag}
                    </button>
                  ))}
                </div>
              )}

              {/* Author + Timestamp & Save Controls Footer (Screenshot 1 inspired) */}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[11.5px] text-slate-400">
                    {entry.lastEditorNickname ? (
                      <>
                        Изменено:{' '}
                        <span className="font-semibold text-slate-200">
                          @{entry.lastEditorNickname}
                        </span>
                        {entry.lastEditedAtMillis > 0 && (
                          <span className="text-slate-500">
                            , {formatDateTime(entry.lastEditedAtMillis)}
                          </span>
                        )}
                        {isMyPendingDraft && (
                          <span className="text-sky-400"> — в очереди коммита</span>
                        )}
                      </>
                    ) : (
                      <span className="text-slate-500">Изменений в MobileTranslit пока нет</span>
                    )}
                  </p>
                  {isMyPendingDraft && entry.gitCommittedValue !== entry.currentTranslation && (
                    <p
                      className="truncate text-[11px] text-slate-500"
                      title={entry.gitCommittedValue || '(пусто)'}
                    >
                      Было в Git:{' '}
                      <span className="font-mono-code text-slate-400">
                        {entry.gitCommittedValue || '(пусто)'}
                      </span>
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {justSaved && !isDirty && (
                    <span className="animate-fade-in inline-flex items-center gap-1 text-xs font-medium text-emeraldaccent">
                      <Check className="h-3.5 w-3.5" />
                      Сохранено
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={saving || !isDirty}
                    onClick={() => void triggerSave(false)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all active:scale-[0.98] ${
                      isDirty
                        ? 'bg-surfacevar text-slate-100 hover:bg-slate-600'
                        : 'bg-surfacevar/50 text-slate-500'
                    }`}
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saving ? '...' : 'Сохранить'}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void triggerSave(true)}
                    title="Сохранить и перейти к следующей строке (Ctrl+Enter)"
                    className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition-all active:scale-[0.98] ${
                      isDirty
                        ? 'bg-skyaccent text-slate-950 shadow-sm shadow-skyaccent/20 hover:bg-sky-300'
                        : 'border border-outline bg-surfacelow text-slate-300 hover:border-skyaccent/60 hover:text-skyaccent'
                    }`}
                  >
                    <span>Далее</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Needs-Edit Comment Box (shown when flagged or user clicks "На редактуру") */}
            {showNeedsEditBox && (
              <div className="animate-fade-up rounded-xl border border-amberaccent/45 bg-ambercontainer/20 p-3">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ambertext">
                    <Flag className="h-3.5 w-3.5 text-amberaccent" />
                    Комментарий редактуры
                  </span>
                  {entry.needsEdit && (
                    <span className="text-[10.5px] text-ambertext/75">
                      Флаг защищён от авто-сброса
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={needsEditInputRef}
                    type="text"
                    value={needsEditComment}
                    onChange={(e) => setNeedsEditComment(e.target.value)}
                    placeholder="Что нужно поправить или проверить?"
                    className="min-w-[200px] flex-1 rounded-lg border border-amberaccent/40 bg-surfacelow px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amberaccent focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await onSetNeedsEdit(entry, true, needsEditComment);
                    }}
                    className="rounded-lg bg-amberaccent px-3 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-300"
                  >
                    {entry.needsEdit ? 'Обновить' : 'Пометить'}
                  </button>
                  {entry.needsEdit ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await onSetNeedsEdit(entry, false, '');
                        setShowNeedsEditBox(false);
                      }}
                      className="rounded-lg border border-coralaccent/40 bg-coralcontainer/40 px-3 py-2 text-xs font-semibold text-coraltext transition-colors hover:bg-coralcontainer/70"
                    >
                      Снять флаг
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowNeedsEditBox(false)}
                      className="rounded-lg bg-surfacevar px-2.5 py-2 text-xs text-slate-300 hover:bg-slate-600"
                    >
                      Отмена
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Comment / Context Block (Screenshot 1 inspired) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200">Комментарий / Контекст</span>
                {isContextDirty && (
                  <button
                    type="button"
                    disabled={savingContext}
                    onClick={() => void triggerSaveContext()}
                    className="text-[11px] font-semibold text-skyaccent hover:text-sky-300"
                  >
                    {savingContext ? 'Сохранение...' : 'Сохранить комментарий'}
                  </button>
                )}
              </div>
              <textarea
                rows={2}
                value={contextDraft}
                onChange={(e) => setContextDraft(e.target.value)}
                onBlur={() => {
                  if (isContextDirty) void triggerSaveContext();
                }}
                placeholder="Комментарий к строке: персонаж, сцена, кнопка интерфейса или пояснение для команды..."
                className="w-full resize-y rounded-xl border border-outline/85 bg-surfacelow/90 px-3.5 py-2.5 text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 transition-colors focus:border-skyaccent focus:outline-none"
              />
            </div>

            {/* Compact Status & Tags Row (Screenshot 1 inspired) */}
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-slate-300">
                Статусы и теги
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void onToggleTechnical(entry)}
                  title="Техническая строка (Alt+T)"
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
                    entry.technical
                      ? 'border-skyaccent/60 bg-skycontainer/60 text-sky-200'
                      : 'border-outline bg-surfacelow text-slate-300 hover:border-slate-500 hover:text-white'
                  }`}
                >
                  <Wrench className="h-3.5 w-3.5" />
                  Техническая
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowNeedsEditBox((v) => (entry.needsEdit ? true : !v));
                    requestAnimationFrame(() => needsEditInputRef.current?.focus());
                  }}
                  title="Флаг «На редактуру» (Alt+E)"
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
                    entry.needsEdit
                      ? 'border-amberaccent/70 bg-ambercontainer/70 text-ambertext'
                      : 'border-outline bg-surfacelow text-slate-300 hover:border-amberaccent/60 hover:text-ambertext'
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  {entry.needsEdit ? 'На редактуре ✓' : 'На редактуру'}
                </button>

                {canReview && (
                  <button
                    type="button"
                    onClick={() => void onSetApproved(entry, !entry.approved)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
                      entry.approved
                        ? 'border-violet-400/70 bg-violet-500/25 text-violet-100'
                        : 'border-outline bg-surfacelow text-slate-300 hover:border-violet-400/60 hover:text-violet-200'
                    }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {entry.approved ? 'Утверждена ✓' : 'Утвердить'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Docked Bottom "Проблемы" Bar (Screenshot 1 inspired) */}
      <div className="shrink-0 border-t border-outline bg-surfacelow">
        {problemsOpen && (
          <div className="animate-fade-up max-h-52 overflow-y-auto border-b border-outline/70 bg-slatebg/95">
            {visibleProblemEntries.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-slate-500">
                В текущем разделе проблем не найдено
              </div>
            ) : (
              <div className="divide-y divide-outline/40">
                {visibleProblemEntries.slice(0, 120).map((item) => {
                  const isErr = !item.technical && item.missingTags.length > 0;
                  const isCurrent = entry?.compositeId === item.compositeId;
                  return (
                    <button
                      key={item.compositeId}
                      type="button"
                      onClick={() => onJumpToEntry(item)}
                      className={`flex w-full items-center justify-between gap-3 px-4 py-2 text-left text-xs transition-colors ${
                        isCurrent ? 'bg-skycontainer/35' : 'hover:bg-surface/65'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {isErr ? (
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-coralaccent" />
                        ) : (
                          <Flag className="h-3.5 w-3.5 shrink-0 text-amberaccent" />
                        )}
                        <span className="shrink-0 font-mono-code text-[11px] text-slate-400">
                          #{item.lineNumber}
                        </span>
                        <span className="truncate font-mono-code text-[11px] font-semibold text-sky-300">
                          {item.key}
                        </span>
                        <span className="truncate text-slate-400">
                          {isErr
                            ? `Нет тегов: ${item.missingTags.join(', ')}`
                            : item.needsEditComment || 'Помечено «На редактуру»'}
                        </span>
                      </div>
                      <span className="shrink-0 text-[10.5px] text-slate-500">Перейти →</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
          <button
            type="button"
            onClick={() => setProblemsOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200 transition-colors hover:text-skyaccent"
          >
            {problemsOpen ? (
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
            )}
            Проблемы
          </button>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => openProblemsWithTab('all')}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                problemsOpen && problemsTab === 'all'
                  ? 'bg-skyaccent text-slate-950'
                  : allProblemEntries.length > 0
                    ? 'bg-coralaccent/90 text-slate-950 hover:bg-coralaccent'
                    : 'bg-surface text-slate-300 hover:bg-surfacevar'
              }`}
            >
              Все ({allProblemEntries.length})
            </button>

            <button
              type="button"
              onClick={() => openProblemsWithTab('errors')}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                problemsOpen && problemsTab === 'errors'
                  ? 'bg-coralaccent text-slate-950'
                  : 'bg-surface text-slate-300 hover:bg-surfacevar hover:text-coraltext'
              }`}
            >
              Ошибки ({errorEntries.length})
            </button>

            <button
              type="button"
              onClick={() => openProblemsWithTab('needs_edit')}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                problemsOpen && problemsTab === 'needs_edit'
                  ? 'bg-amberaccent text-slate-950'
                  : 'bg-surface text-slate-300 hover:bg-surfacevar hover:text-ambertext'
              }`}
            >
              На редактуру ({needsEditEntries.length})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
