import React, { useMemo, useState } from 'react';
import { BookOpen, PlusCircle } from 'lucide-react';
import type { GlossaryTermDoc, TextRange } from '../types/models';
import { findGlossaryMatches } from '../engines/glossaryMatcher';

interface HighlightedOriginalTextProps {
  text: string;
  tagRanges: TextRange[];
  glossaryTerms: GlossaryTermDoc[];
  onInsertGlossaryTerm: (translation: string) => void;
  onInsertTag?: (tag: string) => void;
}

type Segment =
  | { type: 'plain'; text: string; start: number }
  | { type: 'tag'; text: string; start: number }
  | { type: 'glossary'; text: string; start: number; termDoc: GlossaryTermDoc };

export const HighlightedOriginalText: React.FC<HighlightedOriginalTextProps> = ({
  text,
  tagRanges,
  glossaryTerms,
  onInsertGlossaryTerm,
  onInsertTag,
}) => {
  const [openPopoverKey, setOpenPopoverKey] = useState<string | null>(null);

  const segments = useMemo<Segment[]>(() => {
    if (!text) return [];
    const glossaryMatches = findGlossaryMatches(text, glossaryTerms, tagRanges);

    type Marker =
      | { start: number; end: number; type: 'tag' }
      | { start: number; end: number; type: 'glossary'; termDoc: GlossaryTermDoc };

    const markers: Marker[] = [
      ...tagRanges.map((r) => ({ start: r.start, end: r.end, type: 'tag' as const })),
      ...glossaryMatches.map((m) => ({
        start: m.start,
        end: m.end,
        type: 'glossary' as const,
        termDoc: m.termDoc,
      })),
    ].sort((a, b) => a.start - b.start);

    const out: Segment[] = [];
    let cursor = 0;
    for (const m of markers) {
      if (m.start < cursor) continue;
      if (m.start > cursor) {
        out.push({ type: 'plain', text: text.slice(cursor, m.start), start: cursor });
      }
      if (m.type === 'tag') {
        out.push({ type: 'tag', text: text.slice(m.start, m.end), start: m.start });
      } else {
        out.push({
          type: 'glossary',
          text: text.slice(m.start, m.end),
          start: m.start,
          termDoc: m.termDoc,
        });
      }
      cursor = m.end;
    }
    if (cursor < text.length) {
      out.push({ type: 'plain', text: text.slice(cursor), start: cursor });
    }
    return out;
  }, [text, tagRanges, glossaryTerms]);

  if (!text) {
    return <span className="italic text-slate-500">(Пустая строка оригинала)</span>;
  }

  return (
    <div className="relative whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-slate-200">
      {segments.map((seg) => {
        if (seg.type === 'plain') {
          return <React.Fragment key={`p_${seg.start}`}>{seg.text}</React.Fragment>;
        }
        if (seg.type === 'tag') {
          return (
            <button
              key={`t_${seg.start}`}
              type="button"
              onClick={() => onInsertTag?.(seg.text)}
              title="Нажмите, чтобы вставить тег в перевод"
              className="mx-0.5 inline-flex items-center rounded bg-tagbg px-1.5 py-0.5 font-mono-code text-[11.5px] font-semibold text-tagtext transition hover:bg-violet-700"
            >
              {seg.text}
            </button>
          );
        }

        const popKey = `g_${seg.start}`;
        const isOpen = openPopoverKey === popKey;
        return (
          <span
            key={popKey}
            className="relative inline-block"
            onMouseEnter={() => setOpenPopoverKey(popKey)}
            onMouseLeave={() => setOpenPopoverKey((cur) => (cur === popKey ? null : cur))}
          >
            <button
              type="button"
              onClick={() => setOpenPopoverKey((cur) => (cur === popKey ? null : popKey))}
              className="rounded border-b-2 border-skyaccent bg-skycontainer/60 px-1 py-0.5 font-medium text-sky-200 transition hover:bg-skyaccent/25"
            >
              {seg.text}
            </button>
            {isOpen && (
              <div className="absolute left-0 top-full z-40 mt-1.5 w-72 rounded-xl border border-skyaccent/50 bg-surfacelow p-3 text-left shadow-2xl">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-skyaccent">
                    <BookOpen className="h-3.5 w-3.5" />
                    Глоссарий
                  </span>
                  <span className="font-mono-code text-[11px] text-slate-400">
                    {seg.termDoc.term}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-bold text-slate-50">{seg.termDoc.translation}</p>
                {seg.termDoc.description && (
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    {seg.termDoc.description}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onInsertGlossaryTerm(seg.termDoc.translation);
                    setOpenPopoverKey(null);
                  }}
                  className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg bg-skyaccent px-2.5 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-sky-300"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  Вставить «{seg.termDoc.translation}»
                </button>
              </div>
            )}
          </span>
        );
      })}
    </div>
  );
};
