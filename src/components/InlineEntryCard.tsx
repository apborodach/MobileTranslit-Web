import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Flag,
  MessageSquarePlus,
  RotateCcw,
  Save,
  Wrench,
} from 'lucide-react';
import type { GlossaryTermDoc, MergedLocalizationEntry } from '../types/models';
import { findMissingTags } from '../engines/localizationParser';
import { HighlightedOriginalText } from './HighlightedOriginalText';

interface InlineEntryCardProps {
  entry: MergedLocalizationEntry;
  glossaryTerms: GlossaryTermDoc[];
  currentUserId: string;
  canReview: boolean;
  isSelected: boolean;
  isActive: boolean;
  registerInputRef: (compositeId: string, el: HTMLTextAreaElement | null) => void;
  onFocusCard: (entry: MergedLocalizationEntry) => void;
  onToggleSelect: (compositeId: string, shiftKey: boolean) => void;
  onSaveTranslation: (entry: MergedLocalizationEntry, value: string, focusNext: boolean) => Promise<void>;
  onToggleTechnical: (entry: MergedLocalizationEntry) => Promise<void>;
  onSetNeedsEdit: (entry: MergedLocalizationEntry, needsEdit: boolean, comment: string) => Promise<void>;
  onSetApproved: (entry: MergedLocalizationEntry, approved: boolean) => Promise<void>;
  onSetContextNote: (entry: MergedLocalizationEntry, note: string) => Promise<void>;
  onRevertPending?: (entry: MergedLocalizationEntry) => Promise<void>;
}

export const InlineEntryCard: React.FC<InlineEntryCardProps> = React.memo(
  ({
    entry,
    glossaryTerms,
    currentUserId,
    canReview,
    isSelected,
    isActive,
    registerInputRef,
    onFocusCard,
    onToggleSelect,
    onSaveTranslation,
    onToggleTechnical,
    onSetNeedsEdit,
    onSetApproved,
    onSetContextNote,
    onRevertPending,
  }) => {
    const [draft, setDraft] = useState(entry.currentTranslation);
    const [saving, setSaving] = useState(false);
    const [justSaved, setJustSaved] = useState(false);
    const [editingNeedsEdit, setEditingNeedsEdit] = useState(false);
    const [needsEditComment, setNeedsEditComment] = useState(entry.needsEditComment);
    const [editingContext, setEditingContext] = useState(false);
    const [contextDraft, setContextDraft] = useState(entry.contextNote);
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);

    // Sync local draft when remote Firestore/GitHub value changes (if user isn't actively holding unsaved edits)
    useEffect(() => {
      setDraft(entry.currentTranslation);
    }, [entry.currentTranslation]);

    useEffect(() => {
      setNeedsEditComment(entry.needsEditComment);
    }, [entry.needsEditComment]);

    useEffect(() => {
      setContextDraft(entry.contextNote);
    }, [entry.contextNote]);

    const isDirty = draft !== entry.currentTranslation;
    const liveMissingTags = entry.technical
      ? []
      : findMissingTags(entry.originalText, draft);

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
      if (!isDirty && !focusNext) return;
      setSaving(true);
      try {
        await onSaveTranslation(entry, draft, focusNext);
        setJustSaved(true);
        window.setTimeout(() => setJustSaved(false), 1800);
      } finally {
        setSaving(false);
      }
    };

    const handleKeyDown = async (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        await triggerSave(true);
      } else if (e.altKey && (e.key.toLowerCase() === 't' || e.code === 'KeyT')) {
        e.preventDefault();
        await onToggleTechnical(entry);
      } else if (e.altKey && (e.key.toLowerCase() === 'e' || e.code === 'KeyE')) {
        e.preventDefault();
        if (entry.needsEdit && !editingNeedsEdit) {
          await onSetNeedsEdit(entry, false, '');
        } else {
          setEditingNeedsEdit((v) => !v);
        }
      }
    };

    const borderStyle = entry.needsEdit
      ? 'border-amberaccent/60 bg-ambercontainer/15'
      : entry.approved
        ? 'border-emeraldaccent/35 bg-emeraldcontainer/10'
        : liveMissingTags.length > 0
          ? 'border-coralaccent/60 bg-coralcontainer/10'
          : isActive
            ? 'border-skyaccent/70 bg-surface'
            : 'border-outline/80 bg-surface/90 hover:border-slate-600';

    const isMyPendingDraft =
      entry.isPendingDraft && (!entry.lastEditorUserId || entry.lastEditorUserId === currentUserId);
    const isTeammateDraft = entry.isPendingDraft && !isMyPendingDraft;

    return (
      <div
        className={`rounded-xl border p-3.5 transition-all duration-200 ${borderStyle} ${
          isSelected ? 'ring-2 ring-skyaccent/60' : ''
        }`}
      >
        {/* Top Metadata Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <input
              type="checkbox"
              checked={isSelected}
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelect(entry.compositeId, e.shiftKey);
              }}
              onChange={() => {}}
              title="Выделить (Shift+Клик для диапазона)"
              className="h-4 w-4 cursor-pointer rounded border-outline bg-surfacelow text-skyaccent focus:ring-skyaccent"
            />
            {entry.lineNumber > 0 && (
              <span
                className="shrink-0 rounded bg-surfacelow px-1.5 py-0.5 font-mono-code text-[10px] font-semibold text-slate-400"
                title={`Строка #${entry.lineNumber}`}
              >
                #{entry.lineNumber}
              </span>
            )}
            <span
              className="truncate font-mono-code text-xs font-semibold text-sky-300"
              title={entry.key}
            >
              {entry.key}
            </span>
            <span className="rounded-md bg-surfacelow px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
              {entry.categoryLabel}
            </span>
            {entry.contextNote && !editingContext && (
              <button
                type="button"
                onClick={() => setEditingContext(true)}
                className="inline-flex items-center gap-1 rounded-md border border-skyaccent/30 bg-skycontainer/50 px-2 py-0.5 text-[11px] font-medium text-sky-200 hover:bg-skycontainer"
                title="Нажмите, чтобы изменить контекст"
              >
                <MessageSquarePlus className="h-3 w-3" />
                {entry.contextNote}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {entry.approved && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emeraldcontainer px-2 py-0.5 text-[10.5px] font-semibold text-emeraldtext">
                <CheckCircle2 className="h-3 w-3" />
                Утверждено
              </span>
            )}
            {entry.technical && (
              <span className="inline-flex items-center gap-1 rounded-full bg-surfacevar px-2 py-0.5 text-[10.5px] font-semibold text-slate-300">
                <Wrench className="h-3 w-3" />
                Техническая
              </span>
            )}
            {entry.needsEdit && (
              <span className="inline-flex items-center gap-1 rounded-full bg-ambercontainer px-2 py-0.5 text-[10.5px] font-semibold text-ambertext">
                <Flag className="h-3 w-3" />
                На редактуру
              </span>
            )}
            {isMyPendingDraft && (
              <span className="inline-flex items-center gap-1 rounded-full bg-skycontainer px-2 py-0.5 text-[10.5px] font-semibold text-skytext">
                Мой черновик
              </span>
            )}
            {isTeammateDraft && (
              <span
                className="inline-flex items-center gap-1 rounded-full border border-violet-500/40 bg-violet-950/60 px-2 py-0.5 text-[10.5px] font-semibold text-violet-200"
                title="Неопубликованный черновик другого участника"
              >
                Черновик @{entry.lastEditorNickname || 'команды'}
              </span>
            )}
            {liveMissingTags.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-coralcontainer px-2 py-0.5 text-[10.5px] font-semibold text-coraltext">
                <AlertTriangle className="h-3 w-3" />
                Нет тегов: {liveMissingTags.length}
              </span>
            )}
            {entry.lastEditorNickname && (
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: entry.lastEditorColorHex || '#38BDF8' }}
                />
                @{entry.lastEditorNickname}
              </span>
            )}
          </div>
        </div>

        {/* Needs Edit Comment Banner */}
        {entry.needsEdit && entry.needsEditComment && (
          <div className="mt-2 rounded-lg border border-amberaccent/40 bg-ambercontainer/40 px-3 py-1.5 text-xs text-ambertext">
            <span className="font-semibold">Комментарий редактора:</span> {entry.needsEditComment}
          </div>
        )}

        {/* Inline Original + Translation Grid */}
        <div className="mt-2.5 grid grid-cols-1 gap-3 lg:grid-cols-12">
          {/* Original English Panel */}
          <div className="rounded-lg border border-outline/70 bg-surfacelow/80 p-2.5 lg:col-span-5">
            <div className="mb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <span>Оригинал</span>
              <button
                type="button"
                onClick={() => {
                  setDraft(entry.originalText);
                  textareaRef.current?.focus();
                }}
                className="inline-flex items-center gap-1 text-slate-400 hover:text-skyaccent"
                title="Скопировать оригинал в поле перевода"
              >
                <Copy className="h-3 w-3" />
                Копировать
              </button>
            </div>
            <HighlightedOriginalText
              text={entry.originalText}
              tagRanges={entry.originalTagRanges}
              glossaryTerms={glossaryTerms}
              onInsertGlossaryTerm={insertAtCursor}
              onInsertTag={insertAtCursor}
            />
          </div>

          {/* Quick Inline Translation Textarea */}
          <div className="flex flex-col lg:col-span-7">
            <textarea
              ref={(el) => {
                textareaRef.current = el;
                registerInputRef(entry.compositeId, el);
              }}
              value={draft}
              onFocus={() => onFocusCard(entry)}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleKeyDown}
              onBlur={() => {
                if (isDirty) void triggerSave(false);
              }}
              rows={Math.max(2, Math.min(6, Math.ceil(Math.max(draft.length, entry.originalText.length) / 68)))}
              placeholder={
                entry.technical
                  ? 'Техническая строка (перевод не требуется, но можно оставить заметку)...'
                  : 'Введите перевод... (Ctrl+Enter — сохранить и далее)'
              }
              className={`w-full resize-y rounded-lg border bg-surfacelow px-3 py-2 text-[13.5px] leading-relaxed text-slate-50 placeholder:text-slate-500 focus:outline-none ${
                liveMissingTags.length > 0
                  ? 'border-coralaccent/70 focus:border-coralaccent'
                  : isDirty
                    ? 'border-skyaccent/80 focus:border-skyaccent'
                    : 'border-outline focus:border-skyaccent'
              }`}
            />

            {/* Missing Tags 1-Click Insertion Bar */}
            {liveMissingTags.length > 0 && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-coraltext">Вставить тег:</span>
                {liveMissingTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => insertAtCursor(tag)}
                    className="rounded bg-coralcontainer/70 px-1.5 py-0.5 font-mono-code text-[11px] font-semibold text-coraltext hover:bg-coralaccent hover:text-slate-950"
                  >
                    + {tag}
                  </button>
                ))}
              </div>
            )}

            {/* Quick Action Bar */}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => void onToggleTechnical(entry)}
                  title="Техническая строка (Alt+T) — учитывается в прогрессе, не накручивает статистику"
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                    entry.technical
                      ? 'bg-surfacevar text-skyaccent ring-1 ring-skyaccent/40'
                      : 'text-slate-400 hover:bg-surfacevar hover:text-slate-200'
                  }`}
                >
                  <Wrench className="h-3.5 w-3.5" />
                  Тех.
                </button>

                <button
                  type="button"
                  onClick={() => setEditingNeedsEdit((v) => !v)}
                  title="Требует редактуры (Alt+E)"
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                    entry.needsEdit
                      ? 'bg-ambercontainer/70 text-ambertext'
                      : 'text-slate-400 hover:bg-surfacevar hover:text-ambertext'
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  Редактура
                </button>

                {canReview && (
                  <button
                    type="button"
                    onClick={() => void onSetApproved(entry, !entry.approved)}
                    title="Утвердить перевод строки"
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                      entry.approved
                        ? 'bg-emeraldcontainer/80 text-emeraldtext'
                        : 'text-slate-400 hover:bg-surfacevar hover:text-emeraldtext'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {entry.approved ? 'Утверждена' : 'Утвердить'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setEditingContext((v) => !v)}
                  title="Добавить контекст (персонаж / сцена)"
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-400 hover:bg-surfacevar hover:text-sky-200"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  Контекст
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                {isMyPendingDraft && onRevertPending && (
                  <button
                    type="button"
                    onClick={() => void onRevertPending(entry)}
                    title="Отменить свой локальный черновик и вернуть значение из GitHub"
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-slate-400 transition-colors hover:bg-coralcontainer/40 hover:text-coraltext active:scale-[0.97]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Откатить
                  </button>
                )}
                {justSaved && !isDirty && (
                  <span className="animate-fade-in inline-flex items-center gap-1 text-[11px] font-medium text-emeraldaccent">
                    <Check className="h-3.5 w-3.5" />
                    Сохранено
                  </span>
                )}
                <button
                  type="button"
                  disabled={saving || !isDirty}
                  onClick={() => void triggerSave(false)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all duration-200 active:scale-[0.97] ${
                    isDirty
                      ? 'bg-skyaccent text-slate-950 hover:bg-sky-300'
                      : 'bg-surfacevar/60 text-slate-500'
                  }`}
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? '...' : 'Сохранить'}
                </button>
              </div>
            </div>

            {/* Inline Needs-Edit Comment Input */}
            {editingNeedsEdit && (
              <div className="animate-fade-up mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-amberaccent/40 bg-surfacelow p-2">
                <input
                  type="text"
                  value={needsEditComment}
                  onChange={(e) => setNeedsEditComment(e.target.value)}
                  placeholder="Причина правки (например: сверить термин по глоссарию)..."
                  className="min-w-[200px] flex-1 rounded-md border border-outline bg-surface px-2.5 py-1.5 text-xs text-slate-100 focus:border-amberaccent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await onSetNeedsEdit(entry, true, needsEditComment);
                    setEditingNeedsEdit(false);
                  }}
                  className="rounded-md bg-amberaccent px-2.5 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-300"
                >
                  Пометить
                </button>
                {entry.needsEdit && (
                  <button
                    type="button"
                    onClick={async () => {
                      await onSetNeedsEdit(entry, false, '');
                      setEditingNeedsEdit(false);
                    }}
                    className="rounded-md bg-surfacevar px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:bg-slate-600"
                  >
                    Снять
                  </button>
                )}
              </div>
            )}

            {/* Inline Context Note Input */}
            {editingContext && (
              <div className="animate-fade-up mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-skyaccent/40 bg-surfacelow p-2">
                <input
                  type="text"
                  value={contextDraft}
                  onChange={(e) => setContextDraft(e.target.value)}
                  placeholder="Контекст: персонаж, локация, кнопка меню..."
                  className="min-w-[200px] flex-1 rounded-md border border-outline bg-surface px-2.5 py-1.5 text-xs text-slate-100 focus:border-skyaccent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await onSetContextNote(entry, contextDraft);
                    setEditingContext(false);
                  }}
                  className="rounded-md bg-skyaccent px-2.5 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-sky-300"
                >
                  Сохранить
                </button>
                <button
                  type="button"
                  onClick={() => setEditingContext(false)}
                  className="rounded-md bg-surfacevar px-2.5 py-1.5 text-xs text-slate-300 transition-colors hover:bg-slate-600"
                >
                  Отмена
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }
);
