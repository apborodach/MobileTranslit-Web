import type { MergedLocalizationEntry } from '../types/models';
import { findAllTagRanges } from './localizationParser';

export type BulkReplaceScope = 'CURRENT_FOLDER' | 'ACTIVE_FILE' | 'ALL_FILES';

export const BULK_REPLACE_SCOPE_LABELS: Record<BulkReplaceScope, string> = {
  CURRENT_FOLDER: 'Текущая папка',
  ACTIVE_FILE: 'Текущий файл',
  ALL_FILES: 'Все файлы',
};

export interface BulkReplaceOptions {
  ignoreCase: boolean;
  wholeWordOnly: boolean;
  preserveTags: boolean;
  skipApproved: boolean;
}

export interface BulkReplaceItem {
  entry: MergedLocalizationEntry;
  oldTranslation: string;
  newTranslation: string;
  matchCount: number;
  wouldBreakTags: boolean;
}

export interface BulkReplacePreview {
  findQuery: string;
  replaceWith: string;
  scope: BulkReplaceScope;
  options: BulkReplaceOptions;
  scannedEntriesCount: number;
  items: BulkReplaceItem[];
  affectedEntriesCount: number;
  totalReplacementsCount: number;
  tagWarningCount: number;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function compileRegex(findQuery: string, ignoreCase: boolean, wholeWordOnly: boolean): RegExp {
  const escaped = escapeRegExp(findQuery);
  const pattern = wholeWordOnly
    ? `(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`
    : escaped;
  const flags = ignoreCase ? 'giu' : 'gu';
  return new RegExp(pattern, flags);
}

export function replaceInText(
  text: string,
  regex: RegExp,
  replacement: string,
  preserveTags: boolean
): { updated: string; count: number } {
  const tagRanges = preserveTags ? findAllTagRanges(text) : [];
  regex.lastIndex = 0;

  const validMatches: Array<{ start: number; end: number }> = [];
  for (const m of text.matchAll(regex)) {
    if (typeof m.index !== 'number' || m[0].length === 0) continue;
    const start = m.index;
    const end = start + m[0].length;
    const overlapsTag = tagRanges.some((tag) => start < tag.end && end > tag.start);
    if (!overlapsTag) {
      validMatches.push({ start, end });
    }
  }

  if (validMatches.length === 0) return { updated: text, count: 0 };

  let out = '';
  let cursor = 0;
  for (const m of validMatches) {
    out += text.slice(cursor, m.start) + replacement;
    cursor = m.end;
  }
  out += text.slice(cursor);
  return { updated: out, count: validMatches.length };
}

export function buildBulkReplacePreview(
  candidates: MergedLocalizationEntry[],
  findQuery: string,
  replaceWith: string,
  scope: BulkReplaceScope,
  options: BulkReplaceOptions
): BulkReplacePreview {
  if (!findQuery || candidates.length === 0) {
    return {
      findQuery,
      replaceWith,
      scope,
      options,
      scannedEntriesCount: candidates.length,
      items: [],
      affectedEntriesCount: 0,
      totalReplacementsCount: 0,
      tagWarningCount: 0,
    };
  }

  const regex = compileRegex(findQuery, options.ignoreCase, options.wholeWordOnly);
  const items: BulkReplaceItem[] = [];
  let totalReplacementsCount = 0;
  let tagWarningCount = 0;

  for (const entry of candidates) {
    if (entry.technical) continue;
    if (options.skipApproved && entry.approved) continue;
    const current = entry.currentTranslation;
    if (!current) continue;

    const { updated, count } = replaceInText(current, regex, replaceWith, options.preserveTags);
    if (count > 0 && updated !== current) {
      const wouldBreakTags = entry.extractedTags.some((tag) => !updated.includes(tag));
      if (wouldBreakTags) tagWarningCount++;
      totalReplacementsCount += count;
      items.push({
        entry,
        oldTranslation: current,
        newTranslation: updated,
        matchCount: count,
        wouldBreakTags,
      });
    }
  }

  return {
    findQuery,
    replaceWith,
    scope,
    options,
    scannedEntriesCount: candidates.length,
    items,
    affectedEntriesCount: items.length,
    totalReplacementsCount,
    tagWarningCount,
  };
}
