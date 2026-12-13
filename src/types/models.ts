import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'ADMIN' | 'ASSISTANT' | 'TRANSLATOR';
export type TaskTargetType = 'FOLDER' | 'FILE' | 'VIRTUAL_FOLDER';
export type TaskType = 'TRANSLATE' | 'REVIEW' | 'EDIT';
export type TaskStatus = 'ACTIVE' | 'COMPLETED';

export type LocalizationFormat = 'json' | 'lang' | 'properties' | 'csv';
export type ParsedDialect =
  | 'JSON'
  | 'KEY_VALUE_EQ'
  | 'KEY_VALUE_COLON'
  | 'QUOTED_PAIR'
  | 'TSV'
  | 'CSV'
  | 'XML'
  | 'GETTEXT_PO';

export type EntryStatus =
  | 'UNTRANSLATED'
  | 'TRANSLATED'
  | 'TAG_ERROR'
  | 'PENDING_DRAFT'
  | 'TECHNICAL'
  | 'NEEDS_EDIT'
  | 'APPROVED';

export type StringFilterMode =
  | 'ALL'
  | 'UNTRANSLATED'
  | 'NEEDS_EDIT'
  | 'TAG_ERRORS'
  | 'TECHNICAL'
  | 'APPROVED'
  | 'DONE';

export type StringFilterTag =
  | 'UNTRANSLATED'
  | 'NEEDS_EDIT'
  | 'TAG_ERRORS'
  | 'TECHNICAL'
  | 'APPROVED'
  | 'MY_DRAFTS';

export type MultiFilterMatchMode = 'OR' | 'AND';

export const STRING_FILTER_LABELS: Record<StringFilterMode, string> = {
  ALL: 'Все',
  UNTRANSLATED: 'Неперевед.',
  NEEDS_EDIT: 'На редактуру',
  TAG_ERRORS: 'Ошибки тегов',
  TECHNICAL: 'Технические',
  APPROVED: 'Утверждённые',
  DONE: 'Готово',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Админ',
  ASSISTANT: 'Помощник',
  TRANSLATOR: 'Переводчик',
};

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  TRANSLATE: 'Перевод',
  REVIEW: 'Проверка',
  EDIT: 'Редактура',
};

export const TASK_TYPE_NOTIFICATION_ACTION: Record<TaskType, string> = {
  TRANSLATE: 'на перевод',
  REVIEW: 'на проверку',
  EDIT: 'на редактуру',
};

export const TASK_TARGET_LABELS: Record<TaskTargetType, string> = {
  FOLDER: 'Папка',
  FILE: 'Файл',
  VIRTUAL_FOLDER: 'Подборка',
};

export const DEFAULT_BRANCH = 'main';
export const DEFAULT_LANG_FOLDER = 'lang';

export const SUPPORTED_EXTENSIONS = new Set([
  'json',
  'lang',
  'properties',
  'csv',
  'po',
  'ini',
  'txt',
  'xml',
]);

export const AVATAR_EMOJIS = [
  '🦊',
  '🐉',
  '⚔️',
  '🛡️',
  '🎮',
  '📜',
  '🌙',
  '🔥',
  '⚡',
  '🧭',
  '🦉',
  '🐺',
  '💎',
  '🚀',
  '🎭',
  '🧩',
];

export const AVATAR_COLORS = [
  '#38BDF8',
  '#34D399',
  '#A78BFA',
  '#FBBF24',
  '#F87171',
  '#F472B6',
  '#2DD4BF',
  '#FB923C',
  '#60A5FA',
  '#818CF8',
];

export interface CategoryRule {
  id: string;
  prefix: string;
  label: string;
  iconKey: string;
}

export const DEFAULT_UNIVERSAL_CATEGORY_RULES: CategoryRule[] = [
  {
    id: 'ui',
    prefix: 'ui,hud,btn,label,toast,tooltip,gui,interface',
    label: 'Интерфейс (UI)',
    iconKey: 'widgets',
  },
  {
    id: 'dialog',
    prefix: 'dialog,dialogue,npc,chat,speech,talk,voice,quote,line',
    label: 'Диалоги и NPC',
    iconKey: 'forum',
  },
  {
    id: 'move',
    prefix: 'move,moves,skill,skills,ability,abilities,attack,spell,combat,battle,talent,power,technique,passive,action',
    label: 'Приёмы и навыки',
    iconKey: 'fire',
  },
  {
    id: 'achievement',
    prefix: 'achievement,achievements,ach,trophy,trophies,advancement,advancements,badge,award,medal',
    label: 'Ачивки и достижения',
    iconKey: 'trophy',
  },
  {
    id: 'item',
    prefix: 'item,items,inv,inventory,equip,equipment,weapon,armor,loot,gear,consumable,artifact,relic',
    label: 'Предметы',
    iconKey: 'backpack',
  },
  {
    id: 'quest',
    prefix: 'quest,quests,mission,story,chapter,objective,journal,task,event',
    label: 'Квесты и сюжет',
    iconKey: 'auto_stories',
  },
  {
    id: 'monster',
    prefix: 'monster,monsters,enemy,enemies,boss,creature,mob,species,character,char,hero,unit,class,pet,beast,pokemon,pal,tape',
    label: 'Персонажи и существа',
    iconKey: 'pets',
  },
  {
    id: 'status',
    prefix: 'status,buff,debuff,effect,effects,state,stat,stats,type,element,trait,perk,modifier',
    label: 'Эффекты и статусы',
    iconKey: 'bolt',
  },
  {
    id: 'location',
    prefix: 'location,loc,map,zone,area,region,world,biome,dungeon,town,city,place,room,stage,level',
    label: 'Локации и мир',
    iconKey: 'map',
  },
  {
    id: 'menu',
    prefix: 'menu,settings,options,title,pause,credits,screen,config,keybind,control,controls',
    label: 'Меню и настройки',
    iconKey: 'tune',
  },
  {
    id: 'audio',
    prefix: 'audio,sound,sfx,music,bgm,track,subtitle,sub',
    label: 'Звуки и субтитры',
    iconKey: 'audio',
  },
  {
    id: 'tutorial',
    prefix: 'tutorial,tut,hint,tip,tips,help,guide,info,lore,codex,encyclopedia,glossary',
    label: 'Обучение и справка',
    iconKey: 'school',
  },
  {
    id: 'shop',
    prefix: 'shop,store,trade,craft,recipe,market,buy,sell,upgrade,currency',
    label: 'Магазин и крафт',
    iconKey: 'store',
  },
];

const LEGACY_V2_DEFAULT_IDS = ['ui', 'dialog', 'item', 'quest', 'menu'];

export function isLegacyFiveRuleDefault(rules: CategoryRule[]): boolean {
  if (rules.length !== LEGACY_V2_DEFAULT_IDS.length) return false;
  return (
    rules.map((r) => r.id).join(',') === LEGACY_V2_DEFAULT_IDS.join(',') &&
    rules[0]?.prefix === 'ui,hud,btn,label,toast,tooltip'
  );
}

export function getPrefixTokens(rule: CategoryRule): string[] {
  return rule.prefix
    .split(/[,;\s]+/)
    .map((t) =>
      t
        .trim()
        .toLowerCase()
        .replace(/\.\*$/, '')
        .replace(/\.$/, '')
    )
    .filter(Boolean);
}

export interface ParsedGitHubRepo {
  owner: string;
  repo: string;
  normalizedUrl: string;
  canonicalUrl: string;
}

export function parseGitHubUrl(rawInput: string): ParsedGitHubRepo | null {
  let cleaned = rawInput.trim();
  if (!cleaned) return null;

  cleaned = cleaned
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/+$/, '');

  if (cleaned.toLowerCase().startsWith('github.com/')) {
    cleaned = cleaned.slice('github.com/'.length);
  } else if (cleaned.includes('://') || cleaned.includes('.')) {
    const firstSegment = cleaned.split('/')[0] ?? '';
    if (firstSegment.toLowerCase() !== 'github.com' && firstSegment.includes('.')) {
      return null;
    }
  }

  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length < 2) return null;

  const owner = parts[0].trim();
  const repo = parts[1].trim().replace(/\.git$/i, '');
  const validSeg = /^[A-Za-z0-9._-]{1,100}$/;
  if (!validSeg.test(owner) || !validSeg.test(repo)) return null;

  return {
    owner,
    repo,
    canonicalUrl: `https://github.com/${owner}/${repo}`,
    normalizedUrl: `https://github.com/${owner.toLowerCase()}/${repo.toLowerCase()}`,
  };
}

export function normalizeLangFolder(rawFolder: string): string {
  const cleaned = rawFolder.trim().replace(/^\/+|\/+$/g, '');
  return cleaned || DEFAULT_LANG_FOLDER;
}

export function normalizeRole(raw?: string | null): UserRole {
  const upper = (raw ?? '').trim().toUpperCase();
  if (upper === 'ADMIN') return 'ADMIN';
  if (upper === 'ASSISTANT') return 'ASSISTANT';
  return 'TRANSLATOR';
}

export function canReviewAndAssign(role: UserRole): boolean {
  return role === 'ADMIN' || role === 'ASSISTANT';
}

export function getUserRoleForRepo(user: UserProfile | null, repoId: string): UserRole {
  if (!user) return 'TRANSLATOR';
  if (repoId && user.repoRoles && user.repoRoles[repoId]) {
    return normalizeRole(user.repoRoles[repoId]);
  }
  return normalizeRole(user.role);
}

export function getTimestampMillis(ts: Timestamp | { toMillis?: () => number; seconds?: number } | number | null | undefined): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  return 0;
}

export interface UserStats {
  translatedCount: number;
  editedCount: number;
  commitsCount: number;
}

export interface UserProfile {
  docId: string;
  id: string;
  nickname: string;
  nicknameLower: string;
  passwordHash: string;
  activeRepoId: string;
  repoIds: string[];
  repoRoles: Record<string, UserRole>;
  role: UserRole;
  avatarColor: string;
  avatarEmoji: string;
  statusText: string;
  stats: UserStats;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export const GUIDELINE_CATEGORIES = [
  'Регистр',
  'Оформление',
  'Стиль',
  'Теги',
  'Общее',
] as const;

export type GuidelineCategory = (typeof GUIDELINE_CATEGORIES)[number];

export interface TranslatorGuideline {
  id: string;
  title: string;
  category: string;
  body: string;
  doExample: string;
  dontExample: string;
  updatedByNickname: string;
  updatedAtMillis: number;
}

export interface MemberProjectStats {
  translatedCount: number;
  editedCount: number;
  commitsCount: number;
}

export interface RepositoryDoc {
  id: string;
  name: string;
  githubRepoUrl: string;
  normalizedUrl: string;
  owner: string;
  repo: string;
  branch: string;
  langFolder: string;
  githubToken: string;
  adminUserId: string;
  referenceFileName: string;
  categoryRules: CategoryRule[];
  fileTitles: Record<string, string>;
  approvedFolderIds: string[];
  translatorGuidelines: TranslatorGuideline[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export function getEffectiveCategoryRules(repo: RepositoryDoc | null): CategoryRule[] {
  if (!repo || !Array.isArray(repo.categoryRules) || repo.categoryRules.length === 0) {
    return DEFAULT_UNIVERSAL_CATEGORY_RULES;
  }
  const valid = repo.categoryRules.filter((r) => r && r.id && r.label);
  if (valid.length === 0 || isLegacyFiveRuleDefault(valid)) {
    return DEFAULT_UNIVERSAL_CATEGORY_RULES;
  }
  return valid;
}

export interface LangFileDoc {
  id: string;
  repoId: string;
  fileName: string;
  format: string;
  encoding: string;
  gitSha: string;
  deleted: boolean;
  deletedById: string;
  deletedByName: string;
  backupContent: string;
  totalKeys: number;
  translatedKeys: number;
  approved: boolean;
  needsEdit: boolean;
  needsEditComment: string;
  createdById: string;
  createdByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StringEditDoc {
  id: string;
  repoId: string;
  fileName: string;
  entryKey: string;
  categoryId: string;
  originalValue: string;
  previousValue: string;
  translatedValue: string;
  editorUserId: string;
  editorNickname: string;
  editorColorHex: string;
  firstTranslatorUserId: string;
  firstTranslatorNickname: string;
  status: 'pending' | 'committed';
  commitSha: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StringMetadataDoc {
  id: string;
  repoId: string;
  fileName: string;
  entryKey: string;
  approved: boolean;
  technical: boolean;
  needsEdit: boolean;
  needsEditComment: string;
  contextNote: string;
  editedAfterNeedsEdit: boolean;
  updatedById: string;
  updatedByNickname: string;
  updatedAt?: Timestamp | null;
}

export interface VirtualFolderEntryRef {
  fileName: string;
  entryKey: string;
}

export interface VirtualFolderDoc {
  id: string;
  repoId: string;
  name: string;
  description: string;
  colorHex: string;
  entries: VirtualFolderEntryRef[];
  approved: boolean;
  createdById: string;
  createdByNickname: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface TaskDoc {
  id: string;
  repoId: string;
  assigneeId: string;
  assigneeNickname: string;
  assignedById: string;
  assignedByNickname: string;
  targetType: TaskTargetType;
  targetId: string;
  targetFileName: string;
  targetLabel: string;
  taskType: TaskType;
  comment: string;
  totalLines: number;
  completedLines: number;
  lineStart: number; // 1-based inclusive, 0 = from beginning
  lineEnd: number; // 1-based inclusive, 0 = to end
  status: TaskStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export function hasTaskLineRange(task: Pick<TaskDoc, 'lineStart' | 'lineEnd'>): boolean {
  return task.lineStart > 0 || task.lineEnd > 0;
}

export function formatTaskLineRange(lineStart: number, lineEnd: number): string {
  if (lineStart > 0 && lineEnd > 0) return `Строки ${lineStart}–${lineEnd}`;
  if (lineStart > 0) return `Со строки ${lineStart}`;
  if (lineEnd > 0) return `По строку ${lineEnd}`;
  return '';
}

export interface ActiveLineRangeFilter {
  startLine: number;
  endLine: number;
  label: string;
}

export interface GlossaryTermDoc {
  id: string;
  repoId: string;
  term: string;
  termLower: string;
  translation: string;
  description: string;
  updatedById: string;
  updatedByNickname: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface GlossaryMatchSpan {
  start: number;
  end: number; // exclusive
  termDoc: GlossaryTermDoc;
}

export interface ChangeSummaryItem {
  fileName: string;
  entryKey: string;
  author: string;
  oldValue: string;
  newValue: string;
  action: string;
}

export interface RollbackLineRequest {
  fileName: string;
  entryKey: string;
  categoryId: string;
  originalValue: string;
  currentValue: string;
  restoreValue: string;
}

export interface CommitLogDoc {
  id: string;
  repoId: string;
  commitSha: string;
  shortSha: string;
  title: string;
  actionType: string;
  authorNicknames: string[];
  authorColors: string[];
  changesCount: number;
  changeSummaries: ChangeSummaryItem[];
  createdById: string;
  createdAt?: Timestamp | null;
}

export interface TextRange {
  start: number; // inclusive
  end: number;   // exclusive
}

export interface ParsedLocalizationFile {
  fileName: string;
  format: LocalizationFormat;
  encoding: string;
  rawContent: string;
  entries: Map<string, string>;
  originalColumnMap: Map<string, string>;
  gitSha: string;
  dialect: ParsedDialect;
  csvDelimiter: string;
  parseWarning?: string;
}

export interface MergedLocalizationEntry {
  compositeId: string;
  fileName: string;
  key: string;
  categoryId: string;
  categoryLabel: string;
  originalText: string;
  gitCommittedValue: string;
  currentTranslation: string;
  missingTags: string[];
  extractedTags: string[];
  originalTagRanges: TextRange[];
  searchBlob: string;
  isPendingDraft: boolean;
  lastEditorUserId: string;
  lastEditorNickname: string;
  lastEditorColorHex: string;
  lastEditedAtMillis: number;
  lineNumber: number;
  approved: boolean;
  technical: boolean;
  needsEdit: boolean;
  needsEditComment: string;
  contextNote: string;
  editedAfterNeedsEdit: boolean;
  status: EntryStatus;
  isDone: boolean;
}

export interface FolderCluster {
  id: string;
  label: string;
  iconKey: string;
  prefixHint: string;
  totalCount: number;
  translatedCount: number;
  untranslatedCount: number;
  errorCount: number;
  pendingCount: number;
  needsEditCount: number;
  approvedCount: number;
  isVirtual: boolean;
  virtualFolderId: string;
  virtualColorHex: string;
  approved: boolean;
  progressPercent: number;
}

export interface FileSummaryUi {
  fileName: string;
  displayTitle: string;
  effectiveTitle: string;
  format: string;
  encoding: string;
  gitSha: string;
  totalKeys: number;
  translatedKeys: number;
  pendingCount: number;
  isDeletedQueued: boolean;
  deletedByName: string;
  isTranslationCopy: boolean;
  isOriginalSource: boolean;
  pairedFileName: string;
  pairedDisplayTitle: string;
  approved: boolean;
  needsEdit: boolean;
  needsEditComment: string;
  needsEditLinesCount: number;
  progressPercent: number;
}

export interface TaskProgressUi {
  task: TaskDoc;
  totalLines: number;
  completedLines: number;
  isCompleted: boolean;
  progressPercent: number;
}

export interface GitCommitTimelineItem {
  sha: string;
  shortSha: string;
  title: string;
  authorNicknames: string[];
  authorColors: string[];
  timestampMillis: number;
  actionType: string;
  changesCount: number;
  changes: ChangeSummaryItem[];
  fromGitHubOnly: boolean;
}

export interface FileUpdatePreview {
  sourceFileName: string;
  encoding: string;
  newKeys: Map<string, string>;
  conflictingTranslatedKeys: Map<string, { existing: string; incoming: string }>;
  unchangedCount: number;
}
