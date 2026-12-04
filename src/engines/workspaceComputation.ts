import {
  type CategoryRule,
  type ChangeSummaryItem,
  type CommitLogDoc,
  type EntryStatus,
  type FileSummaryUi,
  type FolderCluster,
  type GitCommitTimelineItem,
  type LangFileDoc,
  type MergedLocalizationEntry,
  type ParsedLocalizationFile,
  type RepositoryDoc,
  type RollbackLineRequest,
  type StringEditDoc,
  type StringFilterMode,
  type StringMetadataDoc,
  type TaskDoc,
  type TaskProgressUi,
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

export function computeWorkspaceStage1(params: {
  repo: RepositoryDoc | null;
  langDocs: LangFileDoc[];
  edits: StringEditDoc[];
  metadataDocs: StringMetadataDoc[];
  virtualFolders: VirtualFolderDoc[];
  tasks: TaskDoc[];
  commitLogs: CommitLogDoc[];
  ghFilesMap: Map<string, ParsedLocalizationFile>;
  ghCommits: GitCommitTimelineItem[];
  selectedFileName: string;
}): Stage1ComputedData {
  const {
    repo,
    langDocs,
    edits,
    metadataDocs,
    virtualFolders,
    tasks,
    commitLogs,
    ghFilesMap,
    ghCommits,
    selectedFileName,
  } = params;

  const rules = getEffectiveCategoryRules(repo);
  const fileTitles = repo?.fileTitles ?? {};
  const approvedFolderIds = new Set(repo?.approvedFolderIds ?? []);
  const langDocsByName = new Map(langDocs.map((d) => [d.fileName, d]));

  const pendingEdits = edits
    .filter((e) => e.status === 'pending')
    .sort((a, b) => getTimestampMillis(b.updatedAt) - getTimestampMillis(a.updatedAt));

  const pendingByFile = new Map<string, StringEditDoc[]>();
  for (const p of pendingEdits) {
    const arr = pendingByFile.get(p.fileName) ?? [];
    arr.push(p);
    pendingByFile.set(p.fileName, arr);
  }

  const latestEditByComposite = new Map<string, StringEditDoc>();
  const sortedEdits = [...edits].sort(
    (a, b) => getTimestampMillis(b.updatedAt) - getTimestampMillis(a.updatedAt)
  );
  for (const e of sortedEdits) {
    const cid = `${e.fileName}::${e.entryKey}`;
    if (!latestEditByComposite.has(cid)) latestEditByComposite.set(cid, e);
  }

  const metadataByComposite = new Map<string, StringMetadataDoc>();
  for (const m of metadataDocs) {
    metadataByComposite.set(`${m.fileName}::${m.entryKey}`, m);
  }

  const allKnownSet = new Set<string>([...ghFilesMap.keys(), ...langDocsByName.keys()]);
  const allKnownNames = Array.from(allKnownSet).sort((a, b) => a.localeCompare(b));
  const activeNonDeletedNames = allKnownNames.filter((name) => !langDocsByName.get(name)?.deleted);
  const activeNameSet = new Set(activeNonDeletedNames);

  const resolveAutoPairedOriginal = (fileName: string): string | null => {
    if (!isTranslationCopyFileName(fileName)) return null;
    const candidate = originalFileNameForTranslation(fileName);
    return candidate && activeNameSet.has(candidate) && candidate !== fileName ? candidate : null;
  };

  const resolveAutoPairedTranslationCopy = (fileName: string): string | null => {
    if (isTranslationCopyFileName(fileName)) return null;
    const candidate = translationCopyFileNameFor(fileName);
    return activeNameSet.has(candidate) && candidate !== fileName ? candidate : null;
  };

  let effectiveActiveFile = '';
  if (selectedFileName && activeNameSet.has(selectedFileName)) {
    effectiveActiveFile = selectedFileName;
  } else {
    effectiveActiveFile =
      activeNonDeletedNames.find((n) => resolveAutoPairedOriginal(n) !== null) ??
      activeNonDeletedNames.find((n) => isTranslationCopyFileName(n)) ??
      activeNonDeletedNames[0] ??
      '';
  }

  const explicitRefName = repo?.referenceFileName ?? '';
  const autoOrigForActive = resolveAutoPairedOriginal(effectiveActiveFile);
  const effectiveRefName = autoOrigForActive ?? explicitRefName;
  const globalRefFile = explicitRefName ? ghFilesMap.get(explicitRefName) ?? null : null;

  const entriesByFile = new Map<string, MergedLocalizationEntry[]>();
  const entriesByCompositeId = new Map<string, MergedLocalizationEntry>();

  for (const fileName of activeNonDeletedNames) {
    const parsedFile = ghFilesMap.get(fileName);
    if (!parsedFile) continue;
    const pairedOrigName = resolveAutoPairedOriginal(fileName);
    const pairedOrig = pairedOrigName ? ghFilesMap.get(pairedOrigName) ?? null : null;
    const refFile = pairedOrig ?? (globalRefFile && globalRefFile.fileName !== fileName ? globalRefFile : null);

    const filePendingByKey = new Map(
      (pendingByFile.get(fileName) ?? []).map((p) => [p.entryKey, p])
    );

    const keysToDisplay: string[] = [];
    if (pairedOrig && pairedOrig.entries.size > 0) {
      const mergedKeys = new Set<string>([...pairedOrig.entries.keys(), ...parsedFile.entries.keys()]);
      keysToDisplay.push(...mergedKeys);
    } else {
      keysToDisplay.push(...parsedFile.entries.keys());
    }

    const autoPrefixes = computeAutoClusterPrefixes(keysToDisplay, rules);
    const list: MergedLocalizationEntry[] = [];

    for (let idx = 0; idx < keysToDisplay.length; idx++) {
      const key = keysToDisplay[idx];
      const gitVal = parsedFile.entries.get(key) ?? '';
      const compositeId = `${fileName}::${key}`;
      const pending = filePendingByKey.get(key);
      const latest = latestEditByComposite.get(compositeId);
      const meta = metadataByComposite.get(compositeId);

      const currentTranslation = pending ? pending.translatedValue : gitVal;
      const pairedOrigVal = pairedOrig?.entries.get(key);
      const colOrigVal = parsedFile.originalColumnMap.get(key);
      const refVal = refFile?.entries.get(key);
      const originalText =
        (pairedOrigVal && pairedOrigVal.trim() ? pairedOrigVal : null) ??
        (colOrigVal && colOrigVal.trim() ? colOrigVal : null) ??
        (refVal && refVal.trim() ? refVal : null) ??
        gitVal;

      const extractedTags = extractTags(originalText);
      const tagRanges = findAllTagRanges(originalText);
      const isTechnical = meta?.technical === true;
      const missingTags =
        !currentTranslation.trim() || isTechnical || extractedTags.length === 0
          ? []
          : extractedTags.filter((tag) => !currentTranslation.includes(tag));

      const { id: resolvedCatId, label: resolvedCatLabel } = resolveCategoryForKey(
        key,
        rules,
        autoPrefixes
      );
      const contextNote = meta?.contextNote ?? '';
      const needsEditComment = meta?.needsEditComment ?? '';
      const approved = meta?.approved === true;
      const needsEdit = meta?.needsEdit === true;
      const editedAfterNeedsEdit = meta?.editedAfterNeedsEdit === true;

      let status: EntryStatus = 'TRANSLATED';
      if (needsEdit) status = 'NEEDS_EDIT';
      else if (isTechnical) status = 'TECHNICAL';
      else if (approved) status = 'APPROVED';
      else if (!currentTranslation.trim()) status = 'UNTRANSLATED';
      else if (missingTags.length > 0) status = 'TAG_ERROR';
      else if (pending) status = 'PENDING_DRAFT';

      const isDone = isTechnical || (currentTranslation.trim().length > 0 && missingTags.length === 0);

      const searchBlob = `${key.toLowerCase()}\n${originalText.toLowerCase()}\n${currentTranslation.toLowerCase()}${contextNote ? `\n${contextNote.toLowerCase()}` : ''}`;

      const entry: MergedLocalizationEntry = {
        compositeId,
        fileName,
        key,
        categoryId: resolvedCatId,
        categoryLabel: resolvedCatLabel,
        originalText,
        gitCommittedValue: gitVal,
        currentTranslation,
        missingTags,
        extractedTags,
        originalTagRanges: tagRanges,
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
        lineNumber: idx + 1,
        approved,
        technical: isTechnical,
        needsEdit,
        needsEditComment,
        contextNote,
        editedAfterNeedsEdit,
        status,
        isDone,
      };
      list.push(entry);
      entriesByCompositeId.set(compositeId, entry);
    }

    entriesByFile.set(fileName, list);
  }

  // File summaries (APPROVED sorted to bottom, needsEdit surfaced to top)
  const fileSummaries: FileSummaryUi[] = allKnownNames
    .map((name) => {
      const parsed = ghFilesMap.get(name);
      const doc = langDocsByName.get(name);
      const fileEntries = entriesByFile.get(name) ?? [];
      const pendingForFile = pendingByFile.get(name) ?? [];
      const totalKeys = fileEntries.length > 0 ? fileEntries.length : Number(doc?.totalKeys ?? 0);
      const translatedKeys =
        fileEntries.length > 0
          ? fileEntries.filter((e) => e.isDone).length
          : Number(doc?.translatedKeys ?? 0);
      const needsEditLines = fileEntries.filter((e) => e.needsEdit).length;
      const pairedOrigName = resolveAutoPairedOriginal(name);
      const pairedTrName = resolveAutoPairedTranslationCopy(name);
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
        pendingCount: pendingForFile.length,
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
        progressPercent: totalKeys === 0 ? 0 : Math.min(100, Math.floor((translatedKeys * 100) / totalKeys)),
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
  for (const e of allEntriesForActiveFile) {
    const arr = groupedByCat.get(e.categoryId) ?? [];
    arr.push(e);
    groupedByCat.set(e.categoryId, arr);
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
    const translatedCount = catEntries.filter((e) => e.isDone).length;
    const untranslatedCount = catEntries.filter((e) => !e.isDone && e.missingTags.length === 0).length;
    const errorCount = catEntries.filter((e) => e.missingTags.length > 0).length;
    const pendingCount = catEntries.filter((e) => e.isPendingDraft).length;
    const needsEditCount = catEntries.filter((e) => e.needsEdit).length;
    const approvedCount = catEntries.filter((e) => e.approved).length;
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
      progressPercent: totalCount === 0 ? 0 : Math.min(100, Math.floor((translatedCount * 100) / totalCount)),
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
  };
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
  const numbered = entries.map((e, idx) =>
    e.lineNumber === idx + 1 ? e : { ...e, lineNumber: idx + 1 }
  );
  return sliceEntriesByLineRange(numbered, startLine, endLine);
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
        matchesFilter = !entry.isDone && !entry.needsEdit;
        break;
      case 'NEEDS_EDIT':
        matchesFilter = entry.needsEdit;
        break;
      case 'TAG_ERRORS':
        matchesFilter = entry.missingTags.length > 0;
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
