import {
  type CategoryRule,
  type LocalizationFormat,
  type ParsedDialect,
  type ParsedLocalizationFile,
  type TextRange,
  getPrefixTokens,
} from '../types/models';

export type ParseResult =
  | { ok: true; file: ParsedLocalizationFile }
  | { ok: false; message: string };

export interface DecodedText {
  text: string;
  charsetName: string;
}

export const TRANSLATION_SUFFIX = '_tr';

const TAG_REGEX_SOURCE =
  '(\\{[^}\\s]{1,32}\\}|%(?:\\d+\\$)?[-+#0 ,(]*\\d*(?:\\.\\d+)?[sdfxXoebBhHcCtTaA%]|\\\\n|\\\\t|\\\\r|§[0-9a-fk-orA-FK-OR]|</?[a-zA-Z][a-zA-Z0-9=#_-]{0,24}>)';

const SECTION_HEADER_REGEX = /^\s*\[([^[\]\r\n]+)\]\s*(?:[#;].*)?$/;
const QUOTED_PAIR_REGEX = /^(\s*)"((?:[^"\\]|\\.)+)"(\s+)"((?:[^"\\]|\\.)*)"(\s*,?\s*(?:\/\/.*)?)$/;
const COLON_LINE_REGEX = /^(\s*)("((?:[^"\\]|\\.)+)"|([^:=\s#/;!][^\r\n:=]*?))(\s*:\s*)(.*)$/;
const XML_CAT_OPEN_SRC =
  '<\\s*(?:CATEGORY|Category|category|Section|section)\\b[^>]*\\b(?:Name|name|id|ID)\\s*=\\s*["\']([^"\']+)["\'][^>]*>';
const XML_CAT_CLOSE_SRC = '</\\s*(?:CATEGORY|Category|category|Section|section)\\s*>';
const XML_ENTRY_SRC =
  '(<\\s*(?:Entry|entry|ENTRY|string|String|item|Item|text|Text|line|Line|l|row|Row|key|Key)\\b[^>]*\\b(?:Name|name|id|ID|key|Key|k)\\s*=\\s*["\']([^"\']+)["\'][^>]*>)(.*?)(</\\s*(?:Entry|entry|ENTRY|string|String|item|Item|text|Text|line|Line|l|row|Row|key|Key)\\s*>)';

export function formatFromFileName(fileName: string): LocalizationFormat | null {
  const dot = fileName.lastIndexOf('.');
  if (dot < 0) return null;
  const ext = fileName.slice(dot + 1).toLowerCase();
  if (ext === 'json') return 'json';
  if (ext === 'properties') return 'properties';
  if (ext === 'csv') return 'csv';
  if (['lang', 'po', 'ini', 'txt', 'xml'].includes(ext)) return 'lang';
  return null;
}

export function isTranslationCopyFileName(fileName: string): boolean {
  const dotIdx = fileName.lastIndexOf('.');
  const stem = dotIdx > 0 ? fileName.slice(0, dotIdx) : fileName;
  return stem.toLowerCase().endsWith(TRANSLATION_SUFFIX);
}

export function translationCopyFileNameFor(originalFileName: string): string {
  if (isTranslationCopyFileName(originalFileName)) return originalFileName;
  const dotIdx = originalFileName.lastIndexOf('.');
  return dotIdx > 0
    ? `${originalFileName.slice(0, dotIdx)}${TRANSLATION_SUFFIX}${originalFileName.slice(dotIdx)}`
    : `${originalFileName}${TRANSLATION_SUFFIX}`;
}

export function originalFileNameForTranslation(translationFileName: string): string | null {
  if (!isTranslationCopyFileName(translationFileName)) return null;
  const dotIdx = translationFileName.lastIndexOf('.');
  const stem = dotIdx > 0 ? translationFileName.slice(0, dotIdx) : translationFileName;
  const ext = dotIdx > 0 ? translationFileName.slice(dotIdx) : '';
  const baseStem = stem.slice(0, stem.length - TRANSLATION_SUFFIX.length);
  return baseStem ? `${baseStem}${ext}` : null;
}

export function createEmptyTranslationFile(
  sourceFile: ParsedLocalizationFile,
  targetFileName = translationCopyFileNameFor(sourceFile.fileName)
): ParsedLocalizationFile {
  const emptyEntries = new Map<string, string>();
  for (const key of sourceFile.entries.keys()) {
    emptyEntries.set(key, '');
  }
  const emptyRaw = serializeLocalizationFile(sourceFile, emptyEntries);
  return {
    fileName: targetFileName,
    format: sourceFile.format,
    encoding: sourceFile.encoding,
    rawContent: emptyRaw,
    entries: emptyEntries,
    originalColumnMap: new Map(sourceFile.entries),
    gitSha: '',
    dialect: sourceFile.dialect,
    csvDelimiter: sourceFile.csvDelimiter,
  };
}

export function decodeWithAutoCharset(bytes: Uint8Array): DecodedText {
  if (bytes.length === 0) return { text: '', charsetName: 'UTF-8' };

  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { text: new TextDecoder('utf-8').decode(bytes.subarray(3)), charsetName: 'UTF-8' };
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: new TextDecoder('utf-16le').decode(bytes.subarray(2)), charsetName: 'UTF-16LE' };
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { text: new TextDecoder('utf-16be').decode(bytes.subarray(2)), charsetName: 'UTF-16BE' };
  }

  if (bytes.length >= 4 && bytes.length % 2 === 0) {
    const sampleLen = Math.min(bytes.length, 512);
    const pairs = Math.floor(sampleLen / 2);
    let evenZeros = 0;
    let oddZeros = 0;
    for (let i = 0; i < pairs; i++) {
      if (bytes[i * 2] === 0) evenZeros++;
      if (bytes[i * 2 + 1] === 0) oddZeros++;
    }
    if (oddZeros > pairs * 0.35 && evenZeros < pairs * 0.05) {
      return { text: new TextDecoder('utf-16le').decode(bytes), charsetName: 'UTF-16LE' };
    }
    if (evenZeros > pairs * 0.35 && oddZeros < pairs * 0.05) {
      return { text: new TextDecoder('utf-16be').decode(bytes), charsetName: 'UTF-16BE' };
    }
  }

  try {
    const utf8 = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { text: utf8, charsetName: 'UTF-8' };
  } catch {
    try {
      const win1251 = new TextDecoder('windows-1251').decode(bytes);
      return { text: win1251, charsetName: 'windows-1251' };
    } catch {
      return { text: new TextDecoder('utf-8').decode(bytes), charsetName: 'UTF-8' };
    }
  }
}

export function encodeWithCharset(content: string, encodingName: string): Uint8Array {
  const enc = encodingName.toLowerCase();
  if (enc === 'utf-16le') {
    const out = new Uint8Array(2 + content.length * 2);
    out[0] = 0xff;
    out[1] = 0xfe;
    for (let i = 0; i < content.length; i++) {
      const code = content.charCodeAt(i);
      out[2 + i * 2] = code & 0xff;
      out[2 + i * 2 + 1] = (code >> 8) & 0xff;
    }
    return out;
  }
  if (enc === 'utf-16be') {
    const out = new Uint8Array(2 + content.length * 2);
    out[0] = 0xfe;
    out[1] = 0xff;
    for (let i = 0; i < content.length; i++) {
      const code = content.charCodeAt(i);
      out[2 + i * 2] = (code >> 8) & 0xff;
      out[2 + i * 2 + 1] = code & 0xff;
    }
    return out;
  }
  return new TextEncoder().encode(content);
}

export function parseBytes(fileName: string, bytes: Uint8Array, gitSha = ''): ParseResult {
  const format = formatFromFileName(fileName);
  if (!format) {
    return {
      ok: false,
      message: 'Неподдерживаемое расширение. Допустимы: .lang, .json, .properties, .csv, .po, .ini, .txt, .xml',
    };
  }
  const decoded = decodeWithAutoCharset(bytes);
  return parseText(fileName, format, decoded.text, decoded.charsetName, gitSha);
}

export function parseText(
  fileName: string,
  format: LocalizationFormat,
  rawText: string,
  encoding = 'UTF-8',
  gitSha = ''
): ParseResult {
  const cleaned = rawText.replace(/^\uFEFF/, '');
  const trimmed = cleaned.trim();
  if (!trimmed) {
    const defaultDialect: ParsedDialect =
      format === 'json' ? 'JSON' : format === 'csv' ? 'CSV' : 'KEY_VALUE_EQ';
    return {
      ok: true,
      file: {
        fileName,
        format,
        encoding,
        rawContent: cleaned,
        entries: new Map(),
        originalColumnMap: new Map(),
        gitSha,
        dialect: defaultDialect,
        csvDelimiter: ',',
      },
    };
  }

  try {
    if (format === 'json' || trimmed.startsWith('{')) {
      const jsonRes = parseJson(fileName, format, cleaned, encoding, gitSha);
      if (format === 'json' || jsonRes.ok) return jsonRes;
    }

    if (trimmed.startsWith('<') && trimmed.includes('</')) {
      const xmlRes = parseXml(fileName, format, cleaned, encoding, gitSha);
      if (xmlRes.ok && xmlRes.file.entries.size > 0) return xmlRes;
    }

    if (isGettextPo(cleaned)) {
      const poRes = parseGettextPo(fileName, format, cleaned, encoding, gitSha);
      if (poRes.ok && poRes.file.entries.size > 0) return poRes;
    }

    if (format === 'csv') {
      return parseCsv(fileName, cleaned, encoding, gitSha);
    }

    const detected = detectLineDialect(cleaned, format);
    let result: ParseResult;
    switch (detected) {
      case 'QUOTED_PAIR':
        result = parseQuotedPairs(fileName, format, cleaned, encoding, gitSha);
        break;
      case 'TSV':
        result = parseTsv(fileName, format, cleaned, encoding, gitSha);
        break;
      case 'KEY_VALUE_COLON':
        result = parseKeyValueColon(fileName, format, cleaned, encoding, gitSha);
        break;
      default:
        result = parseKeyValueEq(fileName, format, cleaned, encoding, gitSha, format === 'properties');
        break;
    }

    if (result.ok && result.file.entries.size > 0) return result;

    const fallbacks: Array<() => ParseResult> = [
      () => parseKeyValueEq(fileName, format, cleaned, encoding, gitSha, false),
      () => parseQuotedPairs(fileName, format, cleaned, encoding, gitSha),
      () => parseTsv(fileName, format, cleaned, encoding, gitSha),
      () => parseKeyValueColon(fileName, format, cleaned, encoding, gitSha),
      () => parseXml(fileName, format, cleaned, encoding, gitSha),
    ];
    for (const attempt of fallbacks) {
      const res = attempt();
      if (res.ok && res.file.entries.size > 0) return res;
    }

    return {
      ok: false,
      message: `Не удалось распознать ключи в ${fileName} (кодировка ${encoding}). Поддерживаются: key=value, [Section] INI, "key" "value", key: value, TSV, JSON, XML, PO.`,
    };
  } catch (e) {
    return {
      ok: false,
      message: `Ошибка разбора ${fileName} (${format.toUpperCase()}): ${e instanceof Error ? e.message : 'неверный формат'}`,
    };
  }
}

function isCommentOrStructuralLine(trimmed: string): boolean {
  return (
    !trimmed ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith(';') ||
    trimmed.startsWith('!') ||
    trimmed.startsWith('--') ||
    trimmed === '{' ||
    trimmed === '}' ||
    SECTION_HEADER_REGEX.test(trimmed)
  );
}

function detectLineDialect(text: string, format: LocalizationFormat): ParsedDialect {
  if (format === 'properties') return 'KEY_VALUE_EQ';
  let eqScore = 0;
  let quotedPairScore = 0;
  let tabScore = 0;
  let colonScore = 0;
  let inspected = 0;
  let inBlockComment = false;

  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  for (const rawLine of lines) {
    if (inspected >= 250) break;
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (inBlockComment) {
      if (trimmed.includes('*/')) inBlockComment = false;
      continue;
    }
    if (trimmed.startsWith('/*')) {
      if (!trimmed.includes('*/')) inBlockComment = true;
      continue;
    }
    if (isCommentOrStructuralLine(trimmed)) continue;
    inspected++;

    const eqIdx = findKeyValueEqualsIndex(rawLine);
    const tabIdx = rawLine.indexOf('\t');
    const isQuoted = QUOTED_PAIR_REGEX.test(rawLine);

    if (isQuoted && (eqIdx < 0 || rawLine.indexOf('"') < eqIdx)) {
      quotedPairScore += 2;
    } else if (eqIdx > 0) {
      eqScore += 2;
    } else if (tabIdx > 0 && rawLine.slice(0, tabIdx).trim().length > 0) {
      tabScore += 2;
    } else {
      const m = rawLine.match(COLON_LINE_REGEX);
      if (m) {
        const keyPart = (m[3] || m[4] || '').trim();
        if (keyPart && !keyPart.toLowerCase().startsWith('http')) {
          colonScore += 2;
        }
      }
    }
  }

  if (eqScore > 0 && eqScore >= quotedPairScore && eqScore >= tabScore && eqScore >= colonScore) {
    return 'KEY_VALUE_EQ';
  }
  if (quotedPairScore > 0 && quotedPairScore >= tabScore && quotedPairScore >= colonScore) {
    return 'QUOTED_PAIR';
  }
  if (tabScore > 0 && tabScore >= colonScore) return 'TSV';
  if (colonScore > 0) return 'KEY_VALUE_COLON';
  return 'KEY_VALUE_EQ';
}

function sanitizeJsonText(input: string): string {
  let out = '';
  let i = 0;
  let inString = false;
  let escaped = false;
  while (i < input.length) {
    const c = input[i];
    if (inString) {
      out += c;
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') inString = false;
      i++;
    } else if (c === '"') {
      inString = true;
      out += c;
      i++;
    } else if (c === '/' && input[i + 1] === '/') {
      i += 2;
      while (i < input.length && input[i] !== '\n') i++;
    } else if (c === '/' && input[i + 1] === '*') {
      i += 2;
      while (i + 1 < input.length && !(input[i] === '*' && input[i + 1] === '/')) i++;
      i += 2;
    } else {
      out += c;
      i++;
    }
  }
  return out.replace(/,(\s*[}\]])/g, '$1');
}

function flattenJson(prefix: string, obj: Record<string, unknown>, out: Map<string, string>): void {
  for (const [k, val] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${k}` : k;
    if (val === null || val === undefined) {
      out.set(fullKey, '');
    } else if (Array.isArray(val)) {
      val.forEach((item, idx) => {
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          flattenJson(`${fullKey}.${idx}`, item as Record<string, unknown>, out);
        } else {
          out.set(`${fullKey}.${idx}`, item == null ? '' : String(item));
        }
      });
    } else if (typeof val === 'object') {
      flattenJson(fullKey, val as Record<string, unknown>, out);
    } else {
      out.set(fullKey, String(val));
    }
  }
}

function parseJson(
  fileName: string,
  format: LocalizationFormat,
  rawText: string,
  encoding: string,
  gitSha: string
): ParseResult {
  const sanitized = sanitizeJsonText(rawText).trim();
  if (!sanitized) {
    return {
      ok: true,
      file: {
        fileName,
        format,
        encoding,
        rawContent: '{}',
        entries: new Map(),
        originalColumnMap: new Map(),
        gitSha,
        dialect: 'JSON',
        csvDelimiter: ',',
      },
    };
  }
  if (!sanitized.startsWith('{')) {
    return { ok: false, message: "JSON-файл локализации должен начинаться с объекта '{ ... }'" };
  }
  try {
    const root = JSON.parse(sanitized) as Record<string, unknown>;
    const map = new Map<string, string>();
    flattenJson('', root, map);
    return {
      ok: true,
      file: {
        fileName,
        format,
        encoding,
        rawContent: rawText,
        entries: map,
        originalColumnMap: new Map(),
        gitSha,
        dialect: 'JSON',
        csvDelimiter: ',',
      },
    };
  } catch (e) {
    return {
      ok: false,
      message: `Ошибка синтаксиса JSON: ${e instanceof Error ? e.message : 'неверный JSON'}`,
    };
  }
}

function findKeyValueEqualsIndex(line: string): number {
  let inQuotes = false;
  let quoteChar = '"';
  let escaped = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quoteChar) inQuotes = false;
    } else if (ch === '"' || ch === "'") {
      inQuotes = true;
      quoteChar = ch;
    } else if (ch === '=') {
      return i;
    }
  }
  return -1;
}

function findPropertiesSeparatorIndex(line: string): number {
  let escaped = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (ch === '=' || ch === ':') return i;
  }
  return -1;
}

function findClosingQuoteIndex(s: string): number {
  let escaped = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (escaped) escaped = false;
    else if (c === '\\') escaped = true;
    else if (c === '"') return i;
  }
  return -1;
}

function unescapeQuotedString(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c === '\\' && i + 1 < raw.length) {
      const next = raw[i + 1];
      if (next === '"') {
        out += '"';
        i++;
      } else if (next === '\\') {
        out += '\\';
        i++;
      } else {
        out += c + next;
        i++;
      }
    } else {
      out += c;
    }
  }
  return out;
}

function escapeQuotedString(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r\n/g, '\\n')
    .replace(/\n/g, '\\n');
}

function unquoteKey(raw: string): string {
  if (
    raw.length >= 2 &&
    ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'")))
  ) {
    return unescapeQuotedString(raw.slice(1, -1)).trim();
  }
  return raw;
}

function unquoteValueIfWrapped(raw: string): string {
  const t = raw.trim();
  if (t.length >= 2 && t.startsWith('"') && t.endsWith('"')) {
    return unescapeQuotedString(t.slice(1, -1));
  }
  return raw;
}

function unescapePropertiesValue(raw: string): string {
  return raw.replace(/\\\\/g, '\\');
}

function escapePropertiesValue(value: string): string {
  return value.replace(/\r\n/g, '\\n').replace(/\n/g, '\\n');
}

function parseKeyValueEq(
  fileName: string,
  format: LocalizationFormat,
  rawText: string,
  encoding: string,
  gitSha: string,
  unescapeProps: boolean
): ParseResult {
  const map = new Map<string, string>();
  const lines = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  let currentSection = '';
  let inBlockComment = false;
  let continuationKey: string | null = null;
  let inMultilineQuote = false;

  for (const rawLine of lines) {
    if (continuationKey !== null) {
      if (inMultilineQuote) {
        const endIdx = findClosingQuoteIndex(rawLine);
        if (endIdx >= 0) {
          const tail = rawLine.slice(0, endIdx);
          map.set(continuationKey, `${map.get(continuationKey) ?? ''}\n${unescapeQuotedString(tail)}`);
          continuationKey = null;
          inMultilineQuote = false;
        } else {
          map.set(continuationKey, `${map.get(continuationKey) ?? ''}\n${unescapeQuotedString(rawLine)}`);
        }
        continue;
      } else {
        const trimmedCont = rawLine.trimStart();
        const endsWithSlash = trimmedCont.endsWith('\\') && !trimmedCont.endsWith('\\\\');
        const piece = endsWithSlash ? trimmedCont.slice(0, -1) : trimmedCont;
        const processed = unescapeProps ? unescapePropertiesValue(piece) : piece;
        map.set(continuationKey, (map.get(continuationKey) ?? '') + processed);
        if (!endsWithSlash) continuationKey = null;
        continue;
      }
    }

    const trimmed = rawLine.trim();
    if (inBlockComment) {
      if (trimmed.includes('*/')) inBlockComment = false;
      continue;
    }
    if (trimmed.startsWith('/*')) {
      if (!trimmed.includes('*/')) inBlockComment = true;
      continue;
    }
    if (
      !trimmed ||
      trimmed.startsWith('#') ||
      trimmed.startsWith('//') ||
      trimmed.startsWith(';') ||
      trimmed.startsWith('!') ||
      trimmed.startsWith('--')
    ) {
      continue;
    }

    const secMatch = trimmed.match(SECTION_HEADER_REGEX);
    if (secMatch) {
      currentSection = secMatch[1].trim();
      continue;
    }

    const sepIdx = unescapeProps ? findPropertiesSeparatorIndex(rawLine) : findKeyValueEqualsIndex(rawLine);
    if (sepIdx <= 0) continue;

    const rawLeft = rawLine.slice(0, sepIdx);
    const rawKey = unquoteKey(rawLeft.trim());
    if (!rawKey) continue;

    const fullKey =
      currentSection && !rawKey.startsWith(`${currentSection}.`)
        ? `${currentSection}.${rawKey}`
        : rawKey;

    const rawRight = rawLine.slice(sepIdx + 1);
    const hasSpaceBeforeEq = rawLeft.endsWith(' ') || rawLeft.endsWith('\t');
    const rightCandidate = unescapeProps || hasSpaceBeforeEq ? rawRight.trimStart() : rawRight;
    const rightTrimmed = rawRight.trim();

    if (
      rightTrimmed.startsWith('"') &&
      (rightTrimmed.length === 1 || findClosingQuoteIndex(rightTrimmed.slice(1)) < 0)
    ) {
      map.set(fullKey, unescapeQuotedString(rightTrimmed.slice(1)));
      continuationKey = fullKey;
      inMultilineQuote = true;
    } else if (rightTrimmed.length >= 2 && rightTrimmed.startsWith('"') && rightTrimmed.endsWith('"')) {
      map.set(fullKey, unescapeQuotedString(rightTrimmed.slice(1, -1)));
    } else if (rightCandidate.endsWith('\\') && !rightCandidate.endsWith('\\\\')) {
      const piece = rightCandidate.slice(0, -1);
      map.set(fullKey, unescapeProps ? unescapePropertiesValue(piece) : piece);
      continuationKey = fullKey;
      inMultilineQuote = false;
    } else {
      map.set(fullKey, unescapeProps ? unescapePropertiesValue(rightCandidate) : rightCandidate);
    }
  }

  return {
    ok: true,
    file: {
      fileName,
      format,
      encoding,
      rawContent: rawText,
      entries: map,
      originalColumnMap: new Map(),
      gitSha,
      dialect: 'KEY_VALUE_EQ',
      csvDelimiter: ',',
    },
  };
}

function parseQuotedPairs(
  fileName: string,
  format: LocalizationFormat,
  rawText: string,
  encoding: string,
  gitSha: string
): ParseResult {
  const map = new Map<string, string>();
  const lines = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  for (const rawLine of lines) {
    if (isCommentOrStructuralLine(rawLine.trim())) continue;
    const m = rawLine.match(QUOTED_PAIR_REGEX);
    if (!m) continue;
    const key = unescapeQuotedString(m[2]).trim();
    const val = unescapeQuotedString(m[4]);
    if (key) map.set(key, val);
  }
  return {
    ok: true,
    file: {
      fileName,
      format,
      encoding,
      rawContent: rawText,
      entries: map,
      originalColumnMap: new Map(),
      gitSha,
      dialect: 'QUOTED_PAIR',
      csvDelimiter: ',',
    },
  };
}

function parseKeyValueColon(
  fileName: string,
  format: LocalizationFormat,
  rawText: string,
  encoding: string,
  gitSha: string
): ParseResult {
  const map = new Map<string, string>();
  const lines = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  let currentSection = '';
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//') || trimmed.startsWith(';')) continue;
    const secMatch = trimmed.match(SECTION_HEADER_REGEX);
    if (secMatch) {
      currentSection = secMatch[1].trim();
      continue;
    }
    const m = rawLine.match(COLON_LINE_REGEX);
    if (!m) continue;
    const rawKey = m[3] ? unescapeQuotedString(m[3]).trim() : (m[4] ?? '').trim();
    if (!rawKey) continue;
    const fullKey =
      currentSection && !rawKey.startsWith(`${currentSection}.`)
        ? `${currentSection}.${rawKey}`
        : rawKey;
    map.set(fullKey, unquoteValueIfWrapped((m[6] ?? '').trimEnd()));
  }
  return {
    ok: true,
    file: {
      fileName,
      format,
      encoding,
      rawContent: rawText,
      entries: map,
      originalColumnMap: new Map(),
      gitSha,
      dialect: 'KEY_VALUE_COLON',
      csvDelimiter: ',',
    },
  };
}

function parseTsv(
  fileName: string,
  format: LocalizationFormat,
  rawText: string,
  encoding: string,
  gitSha: string
): ParseResult {
  const map = new Map<string, string>();
  const originals = new Map<string, string>();
  const lines = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  let checkedHeader = false;
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//') || trimmed.startsWith(';')) continue;
    const cols = rawLine.split('\t');
    if (cols.length < 2) continue;
    const key = cols[0].trim();
    if (!key) continue;
    if (!checkedHeader) {
      checkedHeader = true;
      if (['key', 'id', 'string_key', 'ключ'].includes(key.toLowerCase())) continue;
    }
    if (cols.length >= 3) {
      originals.set(key, unquoteValueIfWrapped(cols[1]));
      map.set(key, unquoteValueIfWrapped(cols[2]));
    } else {
      map.set(key, unquoteValueIfWrapped(cols[1]));
    }
  }
  return {
    ok: true,
    file: {
      fileName,
      format,
      encoding,
      rawContent: rawText,
      entries: map,
      originalColumnMap: originals,
      gitSha,
      dialect: 'TSV',
      csvDelimiter: ',',
    },
  };
}

function unescapeXmlBody(body: string): string {
  const trimmed = body.trim();
  if (trimmed.startsWith('<![CDATA[') && trimmed.endsWith(']]>')) {
    return trimmed.slice(9, -3);
  }
  return body
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function escapeXmlBody(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function parseXml(
  fileName: string,
  format: LocalizationFormat,
  rawText: string,
  encoding: string,
  gitSha: string
): ParseResult {
  const map = new Map<string, string>();
  const categoryStack: string[] = [];
  const tokenRegex = new RegExp(`${XML_CAT_OPEN_SRC}|${XML_CAT_CLOSE_SRC}|${XML_ENTRY_SRC}`, 'gs');
  const catOpenRegex = new RegExp(`^${XML_CAT_OPEN_SRC}$`, 's');
  const catCloseRegex = new RegExp(`^${XML_CAT_CLOSE_SRC}$`, 's');
  const entryRegex = new RegExp(`^${XML_ENTRY_SRC}$`, 's');

  for (const match of rawText.matchAll(tokenRegex)) {
    const token = match[0];
    const catOpen = token.match(catOpenRegex);
    if (catOpen) {
      categoryStack.push(catOpen[1].trim());
      continue;
    }
    if (catCloseRegex.test(token)) {
      categoryStack.pop();
      continue;
    }
    const entryMatch = token.match(entryRegex);
    if (!entryMatch) continue;
    const rawKey = entryMatch[2].trim();
    if (!rawKey) continue;
    const prefix = categoryStack[categoryStack.length - 1] ?? '';
    const fullKey = prefix && !rawKey.startsWith(`${prefix}.`) ? `${prefix}.${rawKey}` : rawKey;
    map.set(fullKey, unescapeXmlBody(entryMatch[3]));
  }

  return {
    ok: true,
    file: {
      fileName,
      format,
      encoding,
      rawContent: rawText,
      entries: map,
      originalColumnMap: new Map(),
      gitSha,
      dialect: 'XML',
      csvDelimiter: ',',
    },
  };
}

function isGettextPo(text: string): boolean {
  return /^\s*msgid\s+"/m.test(text) && /^\s*msgstr\s+"/m.test(text);
}

function extractPoQuoted(raw: string): string {
  const t = raw.trim();
  if (t.length >= 2 && t.startsWith('"') && t.endsWith('"')) {
    return unescapeQuotedString(t.slice(1, -1));
  }
  return t;
}

function parseGettextPo(
  fileName: string,
  format: LocalizationFormat,
  rawText: string,
  encoding: string,
  gitSha: string
): ParseResult {
  const map = new Map<string, string>();
  const originals = new Map<string, string>();
  const lines = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  let currentField = '';
  let ctxBuf = '';
  let idBuf = '';
  let strBuf = '';
  let hasId = false;

  const flush = () => {
    if (hasId && idBuf) {
      const key = ctxBuf ? `${ctxBuf}.${idBuf}` : idBuf;
      originals.set(key, idBuf);
      map.set(key, strBuf);
    }
    ctxBuf = '';
    idBuf = '';
    strBuf = '';
    hasId = false;
    currentField = '';
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flush();
      continue;
    }
    if (trimmed.startsWith('#')) continue;
    if (trimmed.startsWith('msgctxt ')) {
      if (hasId) flush();
      currentField = 'msgctxt';
      ctxBuf += extractPoQuoted(trimmed.slice(8));
    } else if (trimmed.startsWith('msgid ')) {
      if (hasId && currentField === 'msgstr') flush();
      currentField = 'msgid';
      hasId = true;
      idBuf += extractPoQuoted(trimmed.slice(6));
    } else if (trimmed.startsWith('msgstr ')) {
      currentField = 'msgstr';
      strBuf += extractPoQuoted(trimmed.slice(7));
    } else if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
      const part = extractPoQuoted(trimmed);
      if (currentField === 'msgctxt') ctxBuf += part;
      else if (currentField === 'msgid') idBuf += part;
      else if (currentField === 'msgstr') strBuf += part;
    }
  }
  flush();

  return {
    ok: true,
    file: {
      fileName,
      format,
      encoding,
      rawContent: rawText,
      entries: map,
      originalColumnMap: originals,
      gitSha,
      dialect: 'GETTEXT_PO',
      csvDelimiter: ',',
    },
  };
}

function detectCsvDelimiter(text: string): string {
  const sampleLines = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0)
    .slice(0, 10);
  let comma = 0;
  let semi = 0;
  for (const line of sampleLines) {
    for (const ch of line) {
      if (ch === ',') comma++;
      if (ch === ';') semi++;
    }
  }
  return semi > comma ? ';' : ',';
}

function parseCsvRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField);
      currentField = '';
      if (currentRow.some((c) => c.trim().length > 0)) rows.push(currentRow);
      currentRow = [];
    } else {
      currentField += ch;
    }
  }
  if (currentField || currentRow.length > 0) {
    currentRow.push(currentField);
    if (currentRow.some((c) => c.trim().length > 0)) rows.push(currentRow);
  }
  return rows;
}

function parseCsv(fileName: string, rawText: string, encoding: string, gitSha: string): ParseResult {
  const delimiter = detectCsvDelimiter(rawText);
  const map = new Map<string, string>();
  const originals = new Map<string, string>();
  const rows = parseCsvRows(rawText, delimiter);
  if (rows.length > 0) {
    const firstKey = (rows[0][0] ?? '').trim().toLowerCase();
    const hasHeader = ['key', 'id', 'string_key', 'ключ'].includes(firstKey);
    const dataRows = hasHeader ? rows.slice(1) : rows;
    for (const row of dataRows) {
      const key = (row[0] ?? '').trim();
      if (!key) continue;
      if (row.length >= 3) {
        originals.set(key, row[1]);
        map.set(key, row[2]);
      } else if (row.length === 2) {
        map.set(key, row[1]);
      } else {
        map.set(key, '');
      }
    }
  }
  return {
    ok: true,
    file: {
      fileName,
      format: 'csv',
      encoding,
      rawContent: rawText,
      entries: map,
      originalColumnMap: originals,
      gitSha,
      dialect: 'CSV',
      csvDelimiter: delimiter,
    },
  };
}

// --- SERIALIZATION ---

export function serializeLocalizationFile(
  baseFile: ParsedLocalizationFile,
  updatedEntries: Map<string, string>
): string {
  switch (baseFile.dialect) {
    case 'JSON':
      return serializeJson(baseFile.rawContent, updatedEntries);
    case 'KEY_VALUE_EQ':
      return serializeKeyValueEq(baseFile.rawContent, updatedEntries, baseFile.format === 'properties');
    case 'KEY_VALUE_COLON':
      return serializeKeyValueColon(baseFile.rawContent, updatedEntries);
    case 'QUOTED_PAIR':
      return serializeQuotedPairs(baseFile.rawContent, updatedEntries);
    case 'TSV':
      return serializeTsv(updatedEntries, baseFile.originalColumnMap);
    case 'CSV':
      return serializeCsv(updatedEntries, baseFile.originalColumnMap, baseFile.csvDelimiter);
    case 'XML':
      return serializeXml(baseFile.rawContent, updatedEntries);
    case 'GETTEXT_PO':
      return serializeGettextPo(baseFile.rawContent, updatedEntries);
  }
}

function serializeJson(rawBase: string, entries: Map<string, string>): string {
  let wasNested = false;
  try {
    const trimmed = sanitizeJsonText(rawBase).trim();
    if (trimmed.startsWith('{')) {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      wasNested = Object.values(obj).some((v) => v !== null && typeof v === 'object' && !Array.isArray(v));
    }
  } catch {
    wasNested = false;
  }

  const root: Record<string, unknown> = {};
  if (!wasNested) {
    for (const [k, v] of entries.entries()) {
      root[k] = v;
    }
  } else {
    for (const [k, v] of entries.entries()) {
      const segs = k.split('.');
      let cursor = root;
      for (let i = 0; i < segs.length - 1; i++) {
        const seg = segs[i];
        const existing = cursor[seg];
        if (existing && typeof existing === 'object' && !Array.isArray(existing)) {
          cursor = existing as Record<string, unknown>;
        } else {
          const next: Record<string, unknown> = {};
          cursor[seg] = next;
          cursor = next;
        }
      }
      cursor[segs[segs.length - 1]] = v;
    }
  }
  return `${JSON.stringify(root, null, 2)}\n`;
}

function serializeKeyValueEq(
  rawBase: string,
  entries: Map<string, string>,
  escapeProps: boolean
): string {
  const seenKeys = new Set<string>();
  const outLines: string[] = [];
  const baseLines = rawBase.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  let currentSection = '';
  let inBlockComment = false;
  let skippingContinuation = false;
  let skippingMultilineQuote = false;

  for (const line of baseLines) {
    if (skippingContinuation) {
      if (skippingMultilineQuote) {
        if (findClosingQuoteIndex(line) >= 0) {
          skippingContinuation = false;
          skippingMultilineQuote = false;
        }
      } else {
        const t = line.trimStart();
        if (!t.endsWith('\\') || t.endsWith('\\\\')) skippingContinuation = false;
      }
      continue;
    }

    const trimmed = line.trim();
    if (inBlockComment) {
      outLines.push(line);
      if (trimmed.includes('*/')) inBlockComment = false;
      continue;
    }
    if (trimmed.startsWith('/*')) {
      outLines.push(line);
      if (!trimmed.includes('*/')) inBlockComment = true;
      continue;
    }
    if (
      !trimmed ||
      trimmed.startsWith('#') ||
      trimmed.startsWith('//') ||
      trimmed.startsWith(';') ||
      trimmed.startsWith('!') ||
      trimmed.startsWith('--')
    ) {
      outLines.push(line);
      continue;
    }
    const secMatch = trimmed.match(SECTION_HEADER_REGEX);
    if (secMatch) {
      currentSection = secMatch[1].trim();
      outLines.push(line);
      continue;
    }

    const sepIdx = escapeProps ? findPropertiesSeparatorIndex(line) : findKeyValueEqualsIndex(line);
    if (sepIdx <= 0) {
      outLines.push(line);
      continue;
    }

    const rawLeft = line.slice(0, sepIdx);
    const sepChar = line[sepIdx];
    const rawKey = unquoteKey(rawLeft.trim());
    const fullKey =
      currentSection && !rawKey.startsWith(`${currentSection}.`)
        ? `${currentSection}.${rawKey}`
        : rawKey;

    const rawRight = line.slice(sepIdx + 1);
    const rightTrimmed = rawRight.trim();
    const wasQuoted =
      rightTrimmed.startsWith('"') &&
      ((rightTrimmed.length >= 2 && rightTrimmed.endsWith('"')) ||
        rightTrimmed.length === 1 ||
        findClosingQuoteIndex(rightTrimmed.slice(1)) < 0);

    if (
      rightTrimmed.startsWith('"') &&
      (rightTrimmed.length === 1 || findClosingQuoteIndex(rightTrimmed.slice(1)) < 0)
    ) {
      skippingContinuation = true;
      skippingMultilineQuote = true;
    } else if (rawRight.trimEnd().endsWith('\\') && !rawRight.trimEnd().endsWith('\\\\')) {
      skippingContinuation = true;
      skippingMultilineQuote = false;
    }

    if (entries.has(fullKey)) {
      const newVal = entries.get(fullKey) ?? '';
      const leadingSpace = rawRight.match(/^[ \t]*/)?.[0] ?? '';
      const formattedVal = wasQuoted
        ? `"${escapeQuotedString(newVal)}"`
        : escapeProps
          ? escapePropertiesValue(newVal)
          : newVal.replace(/\r\n/g, '\\n').replace(/\n/g, '\\n');
      outLines.push(`${rawLeft}${sepChar}${leadingSpace}${formattedVal}`);
      seenKeys.add(fullKey);
    }
  }

  for (const [k, v] of entries.entries()) {
    if (!seenKeys.has(k)) {
      const formatted = escapeProps
        ? escapePropertiesValue(v)
        : v.replace(/\r\n/g, '\\n').replace(/\n/g, '\\n');
      outLines.push(`${k}=${formatted}`);
    }
  }
  return `${outLines.join('\n').replace(/\n+$/, '')}\n`;
}

function serializeKeyValueColon(rawBase: string, entries: Map<string, string>): string {
  const seenKeys = new Set<string>();
  const outLines: string[] = [];
  const baseLines = rawBase.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  let currentSection = '';

  for (const line of baseLines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//') || trimmed.startsWith(';')) {
      outLines.push(line);
      continue;
    }
    const secMatch = trimmed.match(SECTION_HEADER_REGEX);
    if (secMatch) {
      currentSection = secMatch[1].trim();
      outLines.push(line);
      continue;
    }
    const m = line.match(COLON_LINE_REGEX);
    if (!m) {
      outLines.push(line);
      continue;
    }
    const rawKey = m[3] ? unescapeQuotedString(m[3]).trim() : (m[4] ?? '').trim();
    const fullKey =
      currentSection && !rawKey.startsWith(`${currentSection}.`)
        ? `${currentSection}.${rawKey}`
        : rawKey;
    if (entries.has(fullKey)) {
      const newVal = entries.get(fullKey) ?? '';
      const rawVal = (m[6] ?? '').trim();
      const wasQuoted = rawVal.length >= 2 && rawVal.startsWith('"') && rawVal.endsWith('"');
      const formatted = wasQuoted
        ? `"${escapeQuotedString(newVal)}"`
        : newVal.replace(/\n/g, '\\n');
      outLines.push(`${m[1]}${m[2]}${m[5]}${formatted}`);
      seenKeys.add(fullKey);
    }
  }
  for (const [k, v] of entries.entries()) {
    if (!seenKeys.has(k)) outLines.push(`${k}: ${v.replace(/\n/g, '\\n')}`);
  }
  return `${outLines.join('\n').replace(/\n+$/, '')}\n`;
}

function serializeQuotedPairs(rawBase: string, entries: Map<string, string>): string {
  const seenKeys = new Set<string>();
  const outLines: string[] = [];
  const baseLines = rawBase.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');

  for (const line of baseLines) {
    const m = line.match(QUOTED_PAIR_REGEX);
    if (!m) {
      outLines.push(line);
      continue;
    }
    const key = unescapeQuotedString(m[2]).trim();
    if (entries.has(key)) {
      outLines.push(`${m[1]}"${m[2]}"${m[3]}"${escapeQuotedString(entries.get(key) ?? '')}"${m[5]}`);
      seenKeys.add(key);
    } else {
      outLines.push(line);
    }
  }
  for (const [k, v] of entries.entries()) {
    if (!seenKeys.has(k)) {
      outLines.push(`"${escapeQuotedString(k)}" "${escapeQuotedString(v)}"`);
    }
  }
  return `${outLines.join('\n').replace(/\n+$/, '')}\n`;
}

function serializeTsv(entries: Map<string, string>, originals: Map<string, string>): string {
  const out: string[] = [];
  if (originals.size > 0) {
    out.push('key\toriginal\ttranslation');
    for (const [k, v] of entries.entries()) {
      out.push(`${k}\t${(originals.get(k) ?? '').replace(/\t/g, ' ')}\t${v.replace(/\t/g, ' ')}`);
    }
  } else {
    for (const [k, v] of entries.entries()) {
      out.push(`${k}\t${v.replace(/\t/g, ' ')}`);
    }
  }
  return `${out.join('\n')}\n`;
}

function csvEscape(value: string, delimiter: string): string {
  if (value.includes(delimiter) || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function serializeCsv(
  entries: Map<string, string>,
  originals: Map<string, string>,
  delimiter: string
): string {
  const out: string[] = [];
  if (originals.size > 0) {
    out.push(`key${delimiter}original${delimiter}translation`);
    for (const [k, v] of entries.entries()) {
      out.push(
        `${csvEscape(k, delimiter)}${delimiter}${csvEscape(originals.get(k) ?? '', delimiter)}${delimiter}${csvEscape(v, delimiter)}`
      );
    }
  } else {
    out.push(`key${delimiter}value`);
    for (const [k, v] of entries.entries()) {
      out.push(`${csvEscape(k, delimiter)}${delimiter}${csvEscape(v, delimiter)}`);
    }
  }
  return `${out.join('\n')}\n`;
}

function serializeXml(rawBase: string, entries: Map<string, string>): string {
  const categoryStack: string[] = [];
  const tokenRegex = new RegExp(`${XML_CAT_OPEN_SRC}|${XML_CAT_CLOSE_SRC}|${XML_ENTRY_SRC}`, 'gs');
  const catOpenRegex = new RegExp(`^${XML_CAT_OPEN_SRC}$`, 's');
  const catCloseRegex = new RegExp(`^${XML_CAT_CLOSE_SRC}$`, 's');
  const entryRegex = new RegExp(`^${XML_ENTRY_SRC}$`, 's');

  return rawBase.replace(tokenRegex, (token) => {
    const catOpen = token.match(catOpenRegex);
    if (catOpen) {
      categoryStack.push(catOpen[1].trim());
      return token;
    }
    if (catCloseRegex.test(token)) {
      categoryStack.pop();
      return token;
    }
    const entryMatch = token.match(entryRegex);
    if (!entryMatch) return token;
    const rawKey = entryMatch[2].trim();
    const prefix = categoryStack[categoryStack.length - 1] ?? '';
    const fullKey = prefix && !rawKey.startsWith(`${prefix}.`) ? `${prefix}.${rawKey}` : rawKey;
    if (!entries.has(fullKey)) return token;
    const newVal = entries.get(fullKey) ?? '';
    const encodedBody = entryMatch[3].trim().startsWith('<![CDATA[')
      ? `<![CDATA[${newVal}]]>`
      : escapeXmlBody(newVal);
    return `${entryMatch[1]}${encodedBody}${entryMatch[4]}`;
  });
}

function serializeGettextPo(rawBase: string, entries: Map<string, string>): string {
  const lines = rawBase.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const out: string[] = [];
  let currentField = '';
  let ctxBuf = '';
  let idBuf = '';
  let skippingOldMsgstr = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (skippingOldMsgstr) {
      if (trimmed.startsWith('"') && trimmed.endsWith('"')) continue;
      skippingOldMsgstr = false;
    }
    if (!trimmed) {
      ctxBuf = '';
      idBuf = '';
      currentField = '';
      out.push(rawLine);
      continue;
    }
    if (trimmed.startsWith('#')) {
      out.push(rawLine);
      continue;
    }
    if (trimmed.startsWith('msgctxt ')) {
      ctxBuf = extractPoQuoted(trimmed.slice(8));
      currentField = 'msgctxt';
      out.push(rawLine);
    } else if (trimmed.startsWith('msgid ')) {
      idBuf = extractPoQuoted(trimmed.slice(6));
      currentField = 'msgid';
      out.push(rawLine);
    } else if (trimmed.startsWith('msgstr ')) {
      currentField = 'msgstr';
      const key = ctxBuf ? `${ctxBuf}.${idBuf}` : idBuf;
      if (idBuf && entries.has(key)) {
        out.push(`msgstr "${escapeQuotedString(entries.get(key) ?? '')}"`);
        skippingOldMsgstr = true;
      } else {
        out.push(rawLine);
      }
    } else if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
      const part = extractPoQuoted(trimmed);
      if (currentField === 'msgctxt') ctxBuf += part;
      else if (currentField === 'msgid') idBuf += part;
      out.push(rawLine);
    } else {
      out.push(rawLine);
    }
  }
  return `${out.join('\n').replace(/\n+$/, '')}\n`;
}

// --- TAG EXTRACTION & VALIDATION ---

function mayContainTag(text: string): boolean {
  return /[{%\u00A7<\\]/.test(text);
}

export function extractTags(text: string): string[] {
  if (!text || !mayContainTag(text)) return [];
  const regex = new RegExp(TAG_REGEX_SOURCE, 'g');
  const seen = new Set<string>();
  const result: string[] = [];
  for (const m of text.matchAll(regex)) {
    if (!seen.has(m[0])) {
      seen.add(m[0]);
      result.push(m[0]);
    }
  }
  return result;
}

export function findAllTagRanges(text: string): TextRange[] {
  if (!text || !mayContainTag(text)) return [];
  const regex = new RegExp(TAG_REGEX_SOURCE, 'g');
  const ranges: TextRange[] = [];
  for (const m of text.matchAll(regex)) {
    if (typeof m.index === 'number') {
      ranges.push({ start: m.index, end: m.index + m[0].length });
    }
  }
  return ranges;
}

export function findMissingTags(original: string, translation: string): string[] {
  if (!original || !translation.trim() || !mayContainTag(original)) return [];
  const expected = extractTags(original);
  return expected.filter((tag) => !translation.includes(tag));
}

// --- SMART KEY PREFIX CLUSTERING ---

export function extractFirstPrefix(key: string): string {
  const m = key.match(/^([^._/:-]+)[._/:-]/);
  return m ? m[1].toLowerCase() : '';
}

export function computeAutoClusterPrefixes(keys: Iterable<string>, rules: CategoryRule[]): Set<string> {
  const mappedTokens = new Set<string>();
  for (const r of rules) {
    for (const t of getPrefixTokens(r)) mappedTokens.add(t);
  }
  const counts = new Map<string, number>();
  for (const key of keys) {
    const prefix = extractFirstPrefix(key);
    if (prefix.length >= 2 && !mappedTokens.has(prefix)) {
      counts.set(prefix, (counts.get(prefix) ?? 0) + 1);
    }
  }
  const result = new Set<string>();
  for (const [prefix, count] of counts.entries()) {
    if (count >= 2) result.add(prefix);
  }
  return result;
}

export function resolveCategoryForKey(
  key: string,
  rules: CategoryRule[],
  autoClusterPrefixes: Set<string>
): { id: string; label: string } {
  const firstSeg = extractFirstPrefix(key);
  const lowerKey = key.toLowerCase();

  for (const rule of rules) {
    const tokens = getPrefixTokens(rule);
    if (
      tokens.some(
        (token) =>
          firstSeg === token ||
          lowerKey.startsWith(`${token}.`) ||
          lowerKey.startsWith(`${token}_`) ||
          lowerKey.startsWith(`${token}/`) ||
          lowerKey.startsWith(`${token}:`) ||
          lowerKey.startsWith(`${token}-`)
      )
    ) {
      return { id: rule.id, label: rule.label };
    }
  }

  if (firstSeg && autoClusterPrefixes.has(firstSeg)) {
    const niceLabel = firstSeg.charAt(0).toUpperCase() + firstSeg.slice(1);
    return { id: `auto_${firstSeg}`, label: niceLabel };
  }

  return { id: 'other', label: 'Прочее' };
}
