import {
  type CategoryRule,
  type ChangeSummaryItem,
  type CommitLogDoc,
  type EntryStatus,
  type FileSummaryUi,
  type FolderCluster,
  type GitCommitTimelineItem,
  type LangFileDoc,
  type MemberProjectStats,
  type MergedLocalizationEntry,
  type MultiFilterMatchMode,
  type ParsedLocalizationFile,
  type RepositoryDoc,
  type RollbackLineRequest,
  type StringEditDoc,
  type StringFilterMode,
  type StringFilterTag,
  type StringMetadataDoc,
  type TaskDoc,
  type TaskProgressUi,
  type TextRange,
  type UserProfile,
  type VirtualFolderDoc,
  getEffectiveCategoryRules,
  getPrefixTokens,
  getTimestampMillis,
} from '../types/models';
import {
  computeAutoClusterPrefixes,
  extractTags,
  findAllTagRanges,
  isTranslationCopyFileName,
  originalFileNameForTranslation,
  resolveCategoryForKey,
  translationCopyFileNameFor,
} from './localizationParser';

export interface BaseEntryTemplate {
  compositeId: string;
  fileName: string;
  key: string;
  lineNumber: number;
  gitCommittedValue: string;
  originalText: string;
  extractedTags: string[];
  originalTagRanges: TextRange[];
  categoryId: string;
  categoryLabel: string;
  baseSearchPrefix: string; // `${keyLower}\n${originalLower}`
  gitValLower: string;
}

export interface StaticBaseWorkspace {
  rules: CategoryRule[];
  allKnownNames: string[];
  activeNonDeletedNames: string[];
  activeNameSet: Set<string>;
  pairedOrigByFile: Map<string, string | null>;
  pairedTrByFile: Map<string, string | null>;
  baseEntriesByFile: Map<string, BaseEntryTemplate[]>;
}

interface CachedEntryRecord {
  base: BaseEntryTemplate;
  pending: StringEditDoc | undefined;
  latest: StringEditDoc | undefined;
  meta: StringMetadataDoc | undefined;
  entry: MergedLocalizationEntry;
}

interface CachedFileListRecord {
  baseList: BaseEntryTemplate[];
  entries: MergedLocalizationEntry[];
  translatedKeys: number;
  needsEditLines: number;
}

export interface WorkspaceEntryCache {
  entries: Map<string, CachedEntryRecord>;
  files: Map<string, CachedFileListRecord>;
}

export function createWorkspaceEntryCache(): WorkspaceEntryCache {
  return {
    entries: new Map(),
    files: new Map(),
  };
}

export interface Stage1ComputedData {
  effectiveActiveFile: string;
  referenceFileName: string;
  fileTitles: Record<string, string>;
  categoryRules: CategoryRule[];
  fileSummaries: FileSummaryUi[];
  activeFileCount: number;
  entriesByFile: Map<string, MergedLocalizationEntry[]>;
  entriesByCompositeId: Map<string, MergedLocalizationEntry>;
  allEntriesForActiveFile: MergedLocalizationEntry[];
  categoryFolders: FolderCluster[];
  virtualFoldersUi: FolderCluster[];
  allFolders: FolderCluster[];
  pendingEdits: StringEditDoc[];
  queuedDeletedFiles: LangFileDoc[];
  taskProgressList: TaskProgressUi[];
  commitTimeline: GitCommitTimelineItem[];
  memberStatsByUserId: Map<string, MemberProjectStats>;
}

export function folderApprovalKey(fileName: string, categoryId: string): string {
  return `${fileName}::${categoryId}`;
}

export function matchCategoryRule(key: string, rules: CategoryRule[]): CategoryRule | null {
  const lower = key.toLowerCase();
  for (const rule of rules) {
    for (const token of getPrefixTokens(rule)) {
      if (
        lower === token ||
        lower.startsWith(`${token}.`) ||
        lower.startsWith(`${token}_`) ||
        lower.startsWith(`${token}/`) ||
        lower.startsWith(`${token}:`) ||
        lower.startsWith(`${token}-`)
      ) {
        return rule;
      }
    }
  }
  return null;
}

/**
 * Heavy static indexing pass (tag RegExp extraction, category rule resolution, auto-clustering,
 * lowercased search prefixes). Runs ONLY when GitHub files, category rules, reference file, or
 * file list change — NEVER when saving translations or toggling metadata flags.
 */
export function computeStaticBaseWorkspace(params: {
  ghFilesMap: Map<string, ParsedLocalizationFile>;
  langDocs: LangFileDoc[];
  referenceFileName: string;
  rules: CategoryRule[];
}): StaticBaseWorkspace {
  const { ghFilesMap, langDocs, referenceFileName, rules } = params;
  const langDocsByName = new Map(langDocs.map((d) => [d.fileName, d]));

  const allKnownSet = new Set<string>([...ghFilesMap.keys(), ...langDocsByName.keys()]);
  const allKnownNames = Array.from(allKnownSet).sort((a, b) => a.localeCompare(b));
  const activeNonDeletedNames = allKnownNames.filter((name) => !langDocsByName.get(name)?.deleted);
  const activeNameSet = new Set(activeNonDeletedNames);

  const pairedOrigByFile = new Map<string, string | null>();
  const pairedTrByFile = new Map<string, string | null>();

  for (const fileName of allKnownNames) {
    if (isTranslationCopyFileName(fileName)) {
      const candidate = originalFileNameForTranslation(fileName);
      pairedOrigByFile.set(
        fileName,
        candidate && activeNameSet.has(candidate) && candidate !== fileName ? candidate : null
      );
      pairedTrByFile.set(fileName, null);
    } else {
      pairedOrigByFile.set(fileName, null);
      const candidate = translationCopyFileNameFor(fileName);
      pairedTrByFile.set(
        fileName,
        activeNameSet.has(candidate) && candidate !== fileName ? candidate : null
      );
    }
  }

  const globalRefFile = referenceFileName ? ghFilesMap.get(referenceFileName) ?? null : null;
  const baseEntriesByFile = new Map<string, BaseEntryTemplate[]>();

  for (const fileName of activeNonDeletedNames) {
    const parsedFile = ghFilesMap.get(fileName);
    if (!parsedFile) continue;

    const pairedOrigName = pairedOrigByFile.get(fileName) ?? null;
    const pairedOrig = pairedOrigName ? ghFilesMap.get(pairedOrigName) ?? null : null;
    const refFile =
      pairedOrig ?? (globalRefFile && globalRefFile.fileName !== fileName ? globalRefFile : null);

    const keysToDisplay: string[] = [];
    if (pairedOrig && pairedOrig.entries.size > 0) {
      const mergedKeys = new Set<string>([...pairedOrig.entries.keys(), ...parsedFile.entries.keys()]);
      keysToDisplay.push(...mergedKeys);
    } else {
      keysToDisplay.push(...parsedFile.entries.keys());
    }

    const autoPrefixes = computeAutoClusterPrefixes(keysToDisplay, rules);
    const list: BaseEntryTemplate[] = new Array(keysToDisplay.length);

    for (let idx = 0; idx < keysToDisplay.length; idx++) {
      const key = keysToDisplay[idx];
      const gitVal = parsedFile.entries.get(key) ?? '';
      const pairedOrigVal = pairedOrig?.entries.get(key);
      const colOrigVal = parsedFile.originalColumnMap.get(key);
      const refVal = refFile?.entries.get(key);
      const originalText =
        (pairedOrigVal && pairedOrigVal.trim() ? pairedOrigVal : null) ??
        (colOrigVal && colOrigVal.trim() ? colOrigVal : null) ??
        (refVal && refVal.trim() ? refVal : null) ??
        gitVal;

      const extractedTags = extractTags(originalText);
      const originalTagRanges = findAllTagRanges(originalText);
      const { id: categoryId, label: categoryLabel } = resolveCategoryForKey(
        key,
        rules,
        autoPrefixes
      );

      list[idx] = {
        compositeId: `${fileName}::${key}`,
        fileName,
        key,
        lineNumber: idx + 1,
        gitCommittedValue: gitVal,
        originalText,
        extractedTags,
        originalTagRanges,
        categoryId,
        categoryLabel,
        baseSearchPrefix: `${key.toLowerCase()}\n${originalText.toLowerCase()}`,
        gitValLower: gitVal.toLowerCase(),
      };
    }

    baseEntriesByFile.set(fileName, list);
  }

  return {
    rules,
    allKnownNames,
    activeNonDeletedNames,
    activeNameSet,
    pairedOrigByFile,
    pairedTrByFile,
    baseEntriesByFile,
  };
}

function buildMergedEntry(
  base: BaseEntryTemplate,
  pending: StringEditDoc | undefined,
  latest: StringEditDoc | undefined,
  meta: StringMetadataDoc | undefined
): MergedLocalizationEntry {
  const currentTranslation = pending ? pending.translatedValue : base.gitCommittedValue;
  const isTechnical = meta?.technical === true;
  const trimmedTranslation = currentTranslation.trim();
  const missingTags =
    !trimmedTranslation || isTechnical || base.extractedTags.length === 0
      ? []
      : base.extractedTags.filter((tag) => !currentTranslation.includes(tag));

  const contextNote = meta?.contextNote ?? '';
  const needsEditComment = meta?.needsEditComment ?? '';
  const approved = meta?.approved === true;
  const needsEdit = meta?.needsEdit === true;
  const editedAfterNeedsEdit = meta?.editedAfterNeedsEdit === true;

  let status: EntryStatus = 'TRANSLATED';
  if (needsEdit) status = 'NEEDS_EDIT';
  else if (isTechnical) status = 'TECHNICAL';
  else if (approved) status = 'APPROVED';
  else if (!trimmedTranslation) status = 'UNTRANSLATED';
  else if (missingTags.length > 0) status = 'TAG_ERROR';
  else if (pending) status = 'PENDING_DRAFT';

  const isDone = isTechnical || (trimmedTranslation.length > 0 && missingTags.length === 0);

  const transLower = pending ? currentTranslation.toLowerCase() : base.gitValLower;
  const searchBlob = contextNote
    ? `${base.baseSearchPrefix}\n${transLower}\n${contextNote.toLowerCase()}`
    : `${base.baseSearchPrefix}\n${transLower}`;

  return {
    compositeId: base.compositeId,
    fileName: base.fileName,
    key: base.key,
    categoryId: base.categoryId,
    categoryLabel: base.categoryLabel,
    originalText: base.originalText,
    gitCommittedValue: base.gitCommittedValue,
    currentTranslation,
    missingTags,
    extractedTags: base.extractedTags,
    originalTagRanges: base.originalTagRanges,
    searchBlob,
    isPendingDraft: Boolean(pending),
    lastEditorUserId: pending?.editorUserId || latest?.editorUserId || '',
    lastEditorNickname: pending?.editorNickname || latest?.editorNickname || '',
    lastEditorColorHex: pending?.editorColorHex || latest?.editorColorHex || '#38BDF8',
    lastEditedAtMillis:
      getTimestampMillis(pending?.updatedAt) ||
      getTimestampMillis(latest?.updatedAt) ||
      getTimestampMillis(meta?.updatedAt) ||
      0,
    lineNumber: base.lineNumber,
    approved,
    technical: isTechnical,
    needsEdit,
    needsEditComment,
    contextNote,
    editedAfterNeedsEdit,
    status,
    isDone,
  };
}

export function computeWorkspaceStage1(params: {
  repo: RepositoryDoc | null;
  langDocs: LangFileDoc[];
  edits: StringEditDoc[];
  metadataDocs: StringMetadataDoc[];
  virtualFolders: VirtualFolderDoc[];
  tasks: TaskDoc[];
  commitLogs: CommitLogDoc[];
  members?: UserProfile[];
  ghFilesMap: Map<string, ParsedLocalizationFile>;
  ghCommits: GitCommitTimelineItem[];
  selectedFileName: string;
  staticBase?: StaticBaseWorkspace;
  entryCache?: WorkspaceEntryCache;
}): Stage1ComputedData {
  const {
    repo,
    langDocs,
    edits,
    metadataDocs,
    virtualFolders,
    tasks,
    commitLogs,
    members = [],
    ghFilesMap,
    ghCommits,
    selectedFileName,
    entryCache,
  } = params;

  const rules = params.staticBase?.rules ?? getEffectiveCategoryRules(repo);
  const explicitRefName = repo?.referenceFileName ?? '';
  const staticBase =
    params.staticBase ??
    computeStaticBaseWorkspace({
      ghFilesMap,
      langDocs,
      referenceFileName: explicitRefName,
      rules,
    });

  const fileTitles = repo?.fileTitles ?? {};
  const approvedFolderIds = new Set(repo?.approvedFolderIds ?? []);
  const langDocsByName = new Map(langDocs.map((d) => [d.fileName, d]));

  // Single-pass O(N) extraction of pending edits and latest edit per composite key (no full array sort)
  const pendingEdits: StringEditDoc[] = [];
  const pendingByFile = new Map<string, Map<string, StringEditDoc>>();
  const latestEditByComposite = new Map<string, StringEditDoc>();
  const latestTsByComposite = new Map<string, number>();

  for (let i = 0; i < edits.length; i++) {
    const e = edits[i];
    const ts = getTimestampMillis(e.updatedAt);
    const cid = `${e.fileName}::${e.entryKey}`;

    if (e.status === 'pending') {
      pendingEdits.push(e);
      let fileMap = pendingByFile.get(e.fileName);
      if (!fileMap) {
        fileMap = new Map<string, StringEditDoc>();
        pendingByFile.set(e.fileName, fileMap);
      }
      const prevPending = fileMap.get(e.entryKey);
      if (!prevPending || ts >= getTimestampMillis(prevPending.updatedAt)) {
        fileMap.set(e.entryKey, e);
      }
    }

    const prevTs = latestTsByComposite.get(cid);
    if (prevTs === undefined || ts >= prevTs) {
      latestTsByComposite.set(cid, ts);
      latestEditByComposite.set(cid, e);
    }
  }

  pendingEdits.sort((a, b) => getTimestampMillis(b.updatedAt) - getTimestampMillis(a.updatedAt));

  const metadataByComposite = new Map<string, StringMetadataDoc>();
  for (let i = 0; i < metadataDocs.length; i++) {
    const m = metadataDocs[i];
    metadataByComposite.set(`${m.fileName}::${m.entryKey}`, m);
  }

  const { allKnownNames, activeNonDeletedNames, activeNameSet, pairedOrigByFile, pairedTrByFile } =
    staticBase;

  let effectiveActiveFile = '';
  if (selectedFileName && activeNameSet.has(selectedFileName)) {
    effectiveActiveFile = selectedFileName;
  } else {
    effectiveActiveFile =
      activeNonDeletedNames.find((n) => (pairedOrigByFile.get(n) ?? null) !== null) ??
      activeNonDeletedNames.find((n) => isTranslationCopyFileName(n)) ??
      activeNonDeletedNames[0] ??
      '';
  }

  const autoOrigForActive = pairedOrigByFile.get(effectiveActiveFile) ?? null;
  const effectiveRefName = autoOrigForActive ?? explicitRefName;

  const entriesByFile = new Map<string, MergedLocalizationEntry[]>();
  const entriesByCompositeId = new Map<string, MergedLocalizationEntry>();
  const fileStatsByFile = new Map<string, { translatedKeys: number; needsEditLines: number }>();

  for (const fileName of activeNonDeletedNames) {
    const baseList = staticBase.baseEntriesByFile.get(fileName);
    if (!baseList) continue;

    const filePendingByKey = pendingByFile.get(fileName);
    const cachedFile = entryCache?.files.get(fileName);
    const canReuseFileArray = Boolean(cachedFile && cachedFile.baseList === baseList);

    let fileChanged = !canReuseFileArray;
    const list: MergedLocalizationEntry[] = new Array(baseList.length);
    let translatedKeys = 0;
    let needsEditLines = 0;

    for (let idx = 0; idx < baseList.length; idx++) {
      const base = baseList[idx];
      const pending = filePendingByKey?.get(base.key);
      const latest = latestEditByComposite.get(base.compositeId);
      const meta = metadataByComposite.get(base.compositeId);

      const cached = entryCache?.entries.get(base.compositeId);
      let entry: MergedLocalizationEntry;

      if (
        cached &&
        cached.base === base &&
        cached.pending === pending &&
        cached.latest === latest &&
        cached.meta === meta
      ) {
        entry = cached.entry;
      } else {
        entry = buildMergedEntry(base, pending, latest, meta);
        fileChanged = true;
        entryCache?.entries.set(base.compositeId, {
          base,
          pending,
          latest,
          meta,
          entry,
        });
      }

      list[idx] = entry;
      entriesByCompositeId.set(base.compositeId, entry);
      if (entry.isDone) translatedKeys++;
      if (entry.needsEdit) needsEditLines++;
    }

    if (!fileChanged && cachedFile) {
      entriesByFile.set(fileName, cachedFile.entries);
      fileStatsByFile.set(fileName, {
        translatedKeys: cachedFile.translatedKeys,
        needsEditLines: cachedFile.needsEditLines,
      });
    } else {
      entriesByFile.set(fileName, list);
      fileStatsByFile.set(fileName, { translatedKeys, needsEditLines });
      entryCache?.files.set(fileName, {
        baseList,
        entries: list,
        translatedKeys,
        needsEditLines,
      });
    }
  }

  // File summaries (APPROVED sorted to bottom, needsEdit surfaced to top)
  const fileSummaries: FileSummaryUi[] = allKnownNames
    .map((name) => {
      const parsed = ghFilesMap.get(name);
      const doc = langDocsByName.get(name);
      const fileEntries = entriesByFile.get(name) ?? [];
      const stats = fileStatsByFile.get(name);
      const pendingCount = pendingByFile.get(name)?.size ?? 0;
      const totalKeys = fileEntries.length > 0 ? fileEntries.length : Number(doc?.totalKeys ?? 0);
      const translatedKeys =
        fileEntries.length > 0 && stats ? stats.translatedKeys : Number(doc?.translatedKeys ?? 0);
      const needsEditLines = stats?.needsEditLines ?? 0;
      const pairedOrigName = pairedOrigByFile.get(name) ?? null;
      const pairedTrName = pairedTrByFile.get(name) ?? null;
      const pairedFile = pairedOrigName ?? pairedTrName ?? '';
      const displayTitle = fileTitles[name] ?? '';

      return {
        fileName: name,
        displayTitle,
        effectiveTitle: displayTitle || name,
        format: parsed?.format ?? doc?.format ?? 'lang',
        encoding: parsed?.encoding ?? doc?.encoding ?? 'UTF-8',
        gitSha: parsed?.gitSha ?? doc?.gitSha ?? '',
        totalKeys,
        translatedKeys,
        pendingCount,
        isDeletedQueued: doc?.deleted === true,
        deletedByName: doc?.deletedByName ?? '',
        isTranslationCopy: pairedOrigName !== null || isTranslationCopyFileName(name),
        isOriginalSource: pairedTrName !== null,
        pairedFileName: pairedFile,
        pairedDisplayTitle: fileTitles[pairedFile] ?? '',
        approved: doc?.approved === true,
        needsEdit: doc?.needsEdit === true,
        needsEditComment: doc?.needsEditComment ?? '',
        needsEditLinesCount: needsEditLines,
        progressPercent:
          totalKeys === 0 ? 0 : Math.min(100, Math.floor((translatedKeys * 100) / totalKeys)),
      };
    })
    .sort((a, b) => {
      if (a.isDeletedQueued !== b.isDeletedQueued) return a.isDeletedQueued ? 1 : -1;
      if (a.approved !== b.approved) return a.approved ? 1 : -1;
      if (a.needsEdit !== b.needsEdit) return a.needsEdit ? -1 : 1;
      return a.effectiveTitle.toLowerCase().localeCompare(b.effectiveTitle.toLowerCase());
    });

  const allEntriesForActiveFile = entriesByFile.get(effectiveActiveFile) ?? [];

  // Category + v1 Auto-Clustered Folders
  const groupedByCat = new Map<string, MergedLocalizationEntry[]>();
  for (let i = 0; i < allEntriesForActiveFile.length; i++) {
    const e = allEntriesForActiveFile[i];
    let arr = groupedByCat.get(e.categoryId);
    if (!arr) {
      arr = [];
      groupedByCat.set(e.categoryId, arr);
    }
    arr.push(e);
  }

  const categoryFolders: FolderCluster[] = [];
  const ruleIds = new Set<string>();

  const buildCluster = (
    id: string,
    label: string,
    iconKey: string,
    prefixHint: string,
    catEntries: MergedLocalizationEntry[],
    isVirtual = false,
    virtualFolderId = '',
    virtualColorHex = '#A78BFA',
    explicitApproved = false
  ): FolderCluster => {
    const totalCount = catEntries.length;
    let translatedCount = 0;
    let untranslatedCount = 0;
    let errorCount = 0;
    let pendingCount = 0;
    let needsEditCount = 0;
    let approvedCount = 0;

    for (let i = 0; i < catEntries.length; i++) {
      const e = catEntries[i];
      if (e.isDone) translatedCount++;
      else if (e.missingTags.length === 0) untranslatedCount++;
      if (e.missingTags.length > 0) errorCount++;
      if (e.isPendingDraft) pendingCount++;
      if (e.needsEdit) needsEditCount++;
      if (e.approved) approvedCount++;
    }

    const folderKey = folderApprovalKey(effectiveActiveFile, id);
    const approved = isVirtual
      ? explicitApproved || (totalCount > 0 && approvedCount === totalCount)
      : approvedFolderIds.has(folderKey) ||
        approvedFolderIds.has(id) ||
        (totalCount > 0 && approvedCount === totalCount);

    return {
      id,
      label,
      iconKey,
      prefixHint,
      totalCount,
      translatedCount,
      untranslatedCount,
      errorCount,
      pendingCount,
      needsEditCount,
      approvedCount,
      isVirtual,
      virtualFolderId,
      virtualColorHex,
      approved,
      progressPercent:
        totalCount === 0 ? 0 : Math.min(100, Math.floor((translatedCount * 100) / totalCount)),
    };
  };

  for (const rule of rules) {
    ruleIds.add(rule.id);
    const catEntries = groupedByCat.get(rule.id) ?? [];
    if (catEntries.length > 0) {
      categoryFolders.push(buildCluster(rule.id, rule.label, rule.iconKey, rule.prefix, catEntries));
    }
  }

  const autoEntries = Array.from(groupedByCat.entries())
    .filter(([catId, list]) => catId !== 'other' && !ruleIds.has(catId) && list.length > 0)
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));

  for (const [catId, catEntries] of autoEntries) {
    const rawPrefix = catId.replace(/^auto_/, '');
    const fallbackLabel = rawPrefix.charAt(0).toUpperCase() + rawPrefix.slice(1);
    const label = catEntries[0]?.categoryLabel || fallbackLabel;
    categoryFolders.push(buildCluster(catId, label, 'auto', `${rawPrefix}.* (автопапка)`, catEntries));
  }

  const otherEntries = groupedByCat.get('other') ?? [];
  if (otherEntries.length > 0) {
    categoryFolders.push(
      buildCluster('other', 'Прочее', 'folder', 'Без совпадения по префиксу', otherEntries)
    );
  }

  const virtualFoldersUi: FolderCluster[] = virtualFolders.map((vf) => {
    const resolved = vf.entries
      .map((ref) => entriesByCompositeId.get(`${ref.fileName}::${ref.entryKey}`))
      .filter((e): e is MergedLocalizationEntry => Boolean(e));
    return buildCluster(
      `vf::${vf.id}`,
      vf.name,
      'virtual',
      vf.description || `Виртуальная подборка (@${vf.createdByNickname})`,
      resolved,
      true,
      vf.id,
      vf.colorHex || '#A78BFA',
      vf.approved
    );
  });

  const ruleOrder = new Map(rules.map((r, idx) => [r.id, idx]));
  const allFolders = [...virtualFoldersUi, ...categoryFolders].sort((a, b) => {
    if (a.approved !== b.approved) return a.approved ? 1 : -1;
    const rank = (f: FolderCluster) => {
      if (f.isVirtual) return 0;
      if (ruleOrder.has(f.id)) return 1;
      if (f.id.startsWith('auto_')) return 2;
      return 3;
    };
    const rDiff = rank(a) - rank(b);
    if (rDiff !== 0) return rDiff;
    const oA = ruleOrder.get(a.id) ?? Number.MAX_SAFE_INTEGER;
    const oB = ruleOrder.get(b.id) ?? Number.MAX_SAFE_INTEGER;
    if (oA !== oB) return oA - oB;
    return a.label.toLowerCase().localeCompare(b.label.toLowerCase());
  });

  // Real-time Task Progress
  const vfById = new Map(virtualFolders.map((vf) => [vf.id, vf]));
  const taskProgressList: TaskProgressUi[] = tasks.map((task) => {
    let targetEntries: MergedLocalizationEntry[] = [];
    if (task.targetType === 'FILE') {
      targetEntries = entriesByFile.get(task.targetId) ?? [];
    } else if (task.targetType === 'VIRTUAL_FOLDER') {
      const vf = vfById.get(task.targetId);
      targetEntries = (vf?.entries ?? [])
        .map((ref) => entriesByCompositeId.get(`${ref.fileName}::${ref.entryKey}`))
        .filter((e): e is MergedLocalizationEntry => Boolean(e));
    } else {
      const scopedFile = task.targetFileName || effectiveActiveFile;
      targetEntries = (entriesByFile.get(scopedFile) ?? []).filter(
        (e) => e.categoryId === task.targetId
      );
    }

    if (task.lineStart > 0 || task.lineEnd > 0) {
      targetEntries = sliceEntriesByLineRange(targetEntries, task.lineStart, task.lineEnd);
    }

    const total = targetEntries.length > 0 ? targetEntries.length : Number(task.totalLines || 0);
    let completed = Number(task.completedLines || 0);
    if (targetEntries.length > 0) {
      if (task.taskType === 'TRANSLATE') {
        completed = targetEntries.filter((e) => e.isDone).length;
      } else if (task.taskType === 'REVIEW') {
        completed = targetEntries.filter((e) => e.approved).length;
      } else {
        completed = targetEntries.filter((e) => !e.needsEdit && e.isDone).length;
      }
    }
    const clampedCompleted = Math.max(0, Math.min(total, completed));
    const isCompleted = total > 0 && clampedCompleted >= total;

    return {
      task,
      totalLines: total,
      completedLines: clampedCompleted,
      isCompleted,
      progressPercent: total <= 0 ? 0 : Math.min(100, Math.floor((clampedCompleted * 100) / total)),
    };
  });

  const queuedDeletedFiles = langDocs.filter((d) => d.deleted);
  const commitTimeline = mergeCommitTimeline(commitLogs, ghCommits);
  const memberStatsByUserId = computeAccurateProjectStats({
    members,
    entriesByFile,
    latestEditByComposite,
    commitLogs,
  });

  return {
    effectiveActiveFile,
    referenceFileName: effectiveRefName,
    fileTitles,
    categoryRules: rules,
    fileSummaries,
    activeFileCount: fileSummaries.filter((f) => !f.isDeletedQueued).length,
    entriesByFile,
    entriesByCompositeId,
    allEntriesForActiveFile,
    categoryFolders,
    virtualFoldersUi,
    allFolders,
    pendingEdits,
    queuedDeletedFiles,
    taskProgressList,
    commitTimeline,
    memberStatsByUserId,
  };
}

export function computeAccurateProjectStats(params: {
  members: UserProfile[];
  entriesByFile: Map<string, MergedLocalizationEntry[]>;
  latestEditByComposite: Map<string, StringEditDoc>;
  commitLogs: CommitLogDoc[];
}): Map<string, MemberProjectStats> {
  const { members, entriesByFile, latestEditByComposite, commitLogs } = params;
  const memberIds = new Set<string>();
  const memberIdByNickLower = new Map<string, string>();
  const acc = new Map<string, { translated: number; edited: number; commits: number }>();

  for (const m of members) {
    if (!m.id) continue;
    memberIds.add(m.id);
    const nickLower = m.nickname.trim().toLowerCase();
    if (nickLower) memberIdByNickLower.set(nickLower, m.id);
    acc.set(m.id, { translated: 0, edited: 0, commits: 0 });
  }

  const resolveUserId = (rawId: string, rawNickname: string): string | null => {
    const cleanId = rawId.trim();
    if (cleanId && memberIds.has(cleanId)) return cleanId;
    const cleanNick = rawNickname.trim().toLowerCase();
    if (cleanNick) {
      const mapped = memberIdByNickLower.get(cleanNick);
      if (mapped) return mapped;
    }
    if (cleanId) return cleanId;
    return null;
  };

  const bump = (uid: string, field: 'translated' | 'edited' | 'commits') => {
    let bucket = acc.get(uid);
    if (!bucket) {
      bucket = { translated: 0, edited: 0, commits: 0 };
      acc.set(uid, bucket);
    }
    bucket[field] += 1;
  };

  // Deduplicated count across all active non-deleted files:
  // each unique non-technical translated (fileName, entryKey) is counted at most once.
  for (const fileEntries of entriesByFile.values()) {
    for (let i = 0; i < fileEntries.length; i++) {
      const entry = fileEntries[i];
      if (entry.technical) continue;
      if (!entry.currentTranslation.trim()) continue;

      const edit = latestEditByComposite.get(entry.compositeId);
      if (!edit) continue;

      const firstId = edit.firstTranslatorUserId.trim();
      const firstNick = edit.firstTranslatorNickname.trim();
      const translatorId = resolveUserId(
        firstId || edit.editorUserId,
        firstNick || edit.editorNickname
      );
      if (translatorId) {
        bump(translatorId, 'translated');
      }

      const editorId = resolveUserId(edit.editorUserId, edit.editorNickname);
      if (editorId) {
        const isDistinctFollowupEdit = firstId
          ? editorId !== translatorId
          : edit.previousValue.trim().length > 0 &&
            edit.translatedValue.trim().length > 0 &&
            edit.translatedValue !== edit.previousValue;
        if (isDistinctFollowupEdit) {
          bump(editorId, 'edited');
        }
      }
    }
  }

  for (const log of commitLogs) {
    const committerId = resolveUserId(log.createdById, log.authorNicknames[0] || '');
    if (committerId) {
      bump(committerId, 'commits');
    }
  }

  const result = new Map<string, MemberProjectStats>();
  for (const [uid, counts] of acc.entries()) {
    result.set(uid, {
      translatedCount: counts.translated,
      editedCount: counts.edited,
      commitsCount: counts.commits,
    });
  }
  return result;
}

export function sliceEntriesByLineRange(
  entries: MergedLocalizationEntry[],
  startLine: number,
  endLine: number
): MergedLocalizationEntry[] {
  if (entries.length === 0) return entries;
  if (startLine <= 0 && endLine <= 0) return entries;
  const fromIdx = startLine > 0 ? Math.max(0, startLine - 1) : 0;
  const toIdxExclusive = endLine > 0 ? Math.min(entries.length, endLine) : entries.length;
  if (fromIdx >= toIdxExclusive || fromIdx >= entries.length) return [];
  return entries.slice(fromIdx, toIdxExclusive);
}

export function indexAndSliceByLineRange(
  entries: MergedLocalizationEntry[],
  startLine: number,
  endLine: number
): MergedLocalizationEntry[] {
  let needsReindex = false;
  for (let i = 0; i < entries.length; i++) {
    if (entries[i].lineNumber !== i + 1) {
      needsReindex = true;
      break;
    }
  }
  const numbered = needsReindex
    ? entries.map((e, idx) => (e.lineNumber === idx + 1 ? e : { ...e, lineNumber: idx + 1 }))
    : entries;
  return sliceEntriesByLineRange(numbered, startLine, endLine);
}

function matchesSingleFilterTag(
  entry: MergedLocalizationEntry,
  tag: Exclude<StringFilterTag, 'MY_DRAFTS'>
): boolean {
  switch (tag) {
    case 'UNTRANSLATED':
      return !entry.technical && entry.currentTranslation.trim().length === 0;
    case 'NEEDS_EDIT':
      return entry.needsEdit;
    case 'TAG_ERRORS':
      return !entry.technical && entry.missingTags.length > 0;
    case 'TECHNICAL':
      return entry.technical;
    case 'APPROVED':
      return entry.approved;
  }
}

export function filterEntriesByTags(
  baseEntries: MergedLocalizationEntry[],
  activeTags: Set<StringFilterTag>,
  matchMode: MultiFilterMatchMode,
  myPendingCompositeSet: Set<string>,
  sortByPriority: boolean
): MergedLocalizationEntry[] {
  let filtered: MergedLocalizationEntry[];
  if (activeTags.size === 0) {
    filtered = sortByPriority ? [...baseEntries] : baseEntries;
  } else {
    const requireMyDrafts = activeTags.has('MY_DRAFTS');
    const statusTags: Array<Exclude<StringFilterTag, 'MY_DRAFTS'>> = [];
    for (const t of activeTags) {
      if (t !== 'MY_DRAFTS') statusTags.push(t);
    }

    filtered = baseEntries.filter((entry) => {
      if (requireMyDrafts && !myPendingCompositeSet.has(entry.compositeId)) {
        return false;
      }
      if (statusTags.length === 0) return true;
      if (matchMode === 'AND') {
        return statusTags.every((t) => matchesSingleFilterTag(entry, t));
      }
      return statusTags.some((t) => matchesSingleFilterTag(entry, t));
    });
  }

  if (!sortByPriority) return filtered;

  return filtered.sort((a, b) => {
    if (a.approved !== b.approved) return a.approved ? 1 : -1;
    if (a.needsEdit !== b.needsEdit) return a.needsEdit ? -1 : 1;
    return a.lineNumber - b.lineNumber;
  });
}

export function filterAndSortEntries(
  baseEntries: MergedLocalizationEntry[],
  filterMode: StringFilterMode,
  queryLower: string
): MergedLocalizationEntry[] {
  const filtered = baseEntries.filter((entry) => {
    let matchesFilter = true;
    switch (filterMode) {
      case 'ALL':
        matchesFilter = true;
        break;
      case 'UNTRANSLATED':
        matchesFilter = !entry.technical && entry.currentTranslation.trim().length === 0;
        break;
      case 'NEEDS_EDIT':
        matchesFilter = entry.needsEdit;
        break;
      case 'TAG_ERRORS':
        matchesFilter = !entry.technical && entry.missingTags.length > 0;
        break;
      case 'TECHNICAL':
        matchesFilter = entry.technical;
        break;
      case 'APPROVED':
        matchesFilter = entry.approved;
        break;
      case 'DONE':
        matchesFilter = entry.isDone;
        break;
    }
    if (!matchesFilter) return false;
    if (!queryLower) return true;
    return entry.searchBlob.includes(queryLower);
  });

  return filtered.sort((a, b) => {
    if (a.approved !== b.approved) return a.approved ? 1 : -1;
    if (a.needsEdit !== b.needsEdit) return a.needsEdit ? -1 : 1;
    return 0;
  });
}

function mergeCommitTimeline(
  firestoreLogs: CommitLogDoc[],
  githubCommits: GitCommitTimelineItem[]
): GitCommitTimelineItem[] {
  const bySha = new Map<string, GitCommitTimelineItem>();
  for (const log of firestoreLogs) {
    bySha.set(log.commitSha, {
      sha: log.commitSha,
      shortSha: log.shortSha || log.commitSha.slice(0, 7),
      title: log.title,
      authorNicknames: log.authorNicknames ?? [],
      authorColors: log.authorColors ?? [],
      timestampMillis: getTimestampMillis(log.createdAt),
      actionType: log.actionType || 'commit',
      changesCount: Number(log.changesCount || 0),
      changes: log.changeSummaries ?? [],
      fromGitHubOnly: false,
    });
  }
  for (const gh of githubCommits) {
    if (!bySha.has(gh.sha)) bySha.set(gh.sha, gh);
  }
  return Array.from(bySha.values()).sort((a, b) => b.timestampMillis - a.timestampMillis);
}

export function buildRollbackRequests(params: {
  commit: GitCommitTimelineItem;
  selectedChanges: ChangeSummaryItem[] | null;
  allCommittedEdits: StringEditDoc[];
  entriesByCompositeId: Map<string, MergedLocalizationEntry>;
  rules: CategoryRule[];
}): RollbackLineRequest[] {
  const { commit, selectedChanges, allCommittedEdits, entriesByCompositeId, rules } = params;
  const editsForSha = new Map<string, StringEditDoc>();
  for (const edit of allCommittedEdits) {
    if (edit.commitSha === commit.sha && edit.fileName && edit.entryKey) {
      editsForSha.set(`${edit.fileName}::${edit.entryKey}`, edit);
    }
  }

  const byComposite = new Map<string, RollbackLineRequest>();
  const source = selectedChanges ?? commit.changes;

  for (const ch of source) {
    if (ch.action !== 'edit' || !ch.fileName || !ch.entryKey || ch.entryKey === '*') continue;
    const cid = `${ch.fileName}::${ch.entryKey}`;
    const matchedEdit = editsForSha.get(cid);
    const liveEntry = entriesByCompositeId.get(cid);
    byComposite.set(cid, {
      fileName: ch.fileName,
      entryKey: ch.entryKey,
      categoryId:
        liveEntry?.categoryId ||
        matchedEdit?.categoryId ||
        matchCategoryRule(ch.entryKey, rules)?.id ||
        'other',
      originalValue: liveEntry?.originalText || matchedEdit?.originalValue || '',
      currentValue: liveEntry?.currentTranslation || ch.newValue || '',
      restoreValue: matchedEdit ? matchedEdit.previousValue : ch.oldValue,
    });
  }

  if (selectedChanges === null) {
    for (const [cid, edit] of editsForSha.entries()) {
      if (byComposite.has(cid)) continue;
      const liveEntry = entriesByCompositeId.get(cid);
      byComposite.set(cid, {
        fileName: edit.fileName,
        entryKey: edit.entryKey,
        categoryId: liveEntry?.categoryId || edit.categoryId || 'other',
        originalValue: liveEntry?.originalText || edit.originalValue,
        currentValue: liveEntry?.currentTranslation || edit.translatedValue,
        restoreValue: edit.previousValue,
      });
    }
  }

  return Array.from(byComposite.values());
}
