import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDb } from '../firebaseConfig';
import type { BulkReplaceItem } from '../engines/bulkReplaceEngine';
import {
  type CategoryRule,
  type ChangeSummaryItem,
  type CommitLogDoc,
  type GlossaryTermDoc,
  type LangFileDoc,
  type RollbackLineRequest,
  type StringEditDoc,
  type StringMetadataDoc,
  type TaskDoc,
  type TaskStatus,
  type TaskTargetType,
  type TaskType,
  type TranslatorGuideline,
  type UserProfile,
  type VirtualFolderDoc,
  type VirtualFolderEntryRef,
  getTimestampMillis,
} from '../types/models';
import { entryDocId, fileDocId, glossaryDocId, safeDocId } from '../utils/crypto';

// --- REALTIME OBSERVERS ---

export function observeLangFiles(
  repoId: string,
  onData: (items: LangFileDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!repoId) {
    onData([]);
    return () => {};
  }
  const q = query(collection(getDb(), 'langFiles'), where('repoId', '==', repoId));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            repoId: String(data.repoId || ''),
            fileName: String(data.fileName || ''),
            format: String(data.format || 'lang'),
            encoding: String(data.encoding || 'UTF-8'),
            gitSha: String(data.gitSha || ''),
            deleted: Boolean(data.deleted),
            deletedById: String(data.deletedById || ''),
            deletedByName: String(data.deletedByName || ''),
            backupContent: String(data.backupContent || ''),
            totalKeys: Number(data.totalKeys || 0),
            translatedKeys: Number(data.translatedKeys || 0),
            approved: Boolean(data.approved),
            needsEdit: Boolean(data.needsEdit),
            needsEditComment: String(data.needsEditComment || ''),
            createdById: String(data.createdById || ''),
            createdByName: String(data.createdByName || ''),
            createdAt: data.createdAt ?? null,
            updatedAt: data.updatedAt ?? null,
          };
        })
      );
    },
    (err) => onError?.(err)
  );
}

export function observeStringEdits(
  repoId: string,
  onData: (items: StringEditDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!repoId) {
    onData([]);
    return () => {};
  }
  const q = query(collection(getDb(), 'stringEdits'), where('repoId', '==', repoId));
  const byId = new Map<string, StringEditDoc>();

  return onSnapshot(
    q,
    (snap) => {
      let changed = false;
      for (const change of snap.docChanges()) {
        const d = change.doc;
        if (change.type === 'removed') {
          if (byId.delete(d.id)) changed = true;
          continue;
        }
        const data = d.data();
        const nextDoc: StringEditDoc = {
          id: d.id,
          repoId: String(data.repoId || ''),
          fileName: String(data.fileName || ''),
          entryKey: String(data.entryKey || ''),
          categoryId: String(data.categoryId || 'other'),
          originalValue: String(data.originalValue || ''),
          previousValue: String(data.previousValue || ''),
          translatedValue: String(data.translatedValue || ''),
          editorUserId: String(data.editorUserId || ''),
          editorNickname: String(data.editorNickname || ''),
          editorColorHex: String(data.editorColorHex || '#38BDF8'),
          firstTranslatorUserId: String(data.firstTranslatorUserId || ''),
          firstTranslatorNickname: String(data.firstTranslatorNickname || ''),
          status: data.status === 'committed' ? 'committed' : 'pending',
          commitSha: String(data.commitSha || ''),
          createdAt: data.createdAt ?? null,
          updatedAt: data.updatedAt ?? null,
        };
        const prev = byId.get(d.id);
        if (
          prev &&
          prev.translatedValue === nextDoc.translatedValue &&
          prev.status === nextDoc.status &&
          prev.commitSha === nextDoc.commitSha &&
          prev.editorUserId === nextDoc.editorUserId &&
          prev.editorNickname === nextDoc.editorNickname &&
          prev.editorColorHex === nextDoc.editorColorHex &&
          prev.firstTranslatorUserId === nextDoc.firstTranslatorUserId &&
          prev.firstTranslatorNickname === nextDoc.firstTranslatorNickname &&
          prev.previousValue === nextDoc.previousValue &&
          getTimestampMillis(prev.updatedAt) === getTimestampMillis(nextDoc.updatedAt)
        ) {
          continue;
        }
        byId.set(d.id, nextDoc);
        changed = true;
      }
      if (changed || snap.empty) {
        onData(Array.from(byId.values()));
      }
    },
    (err) => onError?.(err)
  );
}

export function observeStringMetadata(
  repoId: string,
  onData: (items: StringMetadataDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!repoId) {
    onData([]);
    return () => {};
  }
  const q = query(collection(getDb(), 'stringMetadata'), where('repoId', '==', repoId));
  const byId = new Map<string, StringMetadataDoc>();

  return onSnapshot(
    q,
    (snap) => {
      let changed = false;
      for (const change of snap.docChanges()) {
        const d = change.doc;
        if (change.type === 'removed') {
          if (byId.delete(d.id)) changed = true;
          continue;
        }
        const data = d.data();
        const nextDoc: StringMetadataDoc = {
          id: d.id,
          repoId: String(data.repoId || ''),
          fileName: String(data.fileName || ''),
          entryKey: String(data.entryKey || ''),
          approved: Boolean(data.approved),
          technical: Boolean(data.technical),
          needsEdit: Boolean(data.needsEdit),
          needsEditComment: String(data.needsEditComment || ''),
          contextNote: String(data.contextNote || ''),
          editedAfterNeedsEdit: Boolean(data.editedAfterNeedsEdit),
          updatedById: String(data.updatedById || ''),
          updatedByNickname: String(data.updatedByNickname || ''),
          updatedAt: data.updatedAt ?? null,
        };
        const prev = byId.get(d.id);
        if (
          prev &&
          prev.approved === nextDoc.approved &&
          prev.technical === nextDoc.technical &&
          prev.needsEdit === nextDoc.needsEdit &&
          prev.needsEditComment === nextDoc.needsEditComment &&
          prev.contextNote === nextDoc.contextNote &&
          prev.editedAfterNeedsEdit === nextDoc.editedAfterNeedsEdit &&
          prev.updatedById === nextDoc.updatedById &&
          getTimestampMillis(prev.updatedAt) === getTimestampMillis(nextDoc.updatedAt)
        ) {
          continue;
        }
        byId.set(d.id, nextDoc);
        changed = true;
      }
      if (changed || snap.empty) {
        onData(Array.from(byId.values()));
      }
    },
    (err) => onError?.(err)
  );
}

export function observeVirtualFolders(
  repoId: string,
  onData: (items: VirtualFolderDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!repoId) {
    onData([]);
    return () => {};
  }
  const q = query(collection(getDb(), 'virtualFolders'), where('repoId', '==', repoId));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          const rawEntries = Array.isArray(data.entries) ? data.entries : [];
          const entries: VirtualFolderEntryRef[] = rawEntries
            .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
            .map((e) => ({
              fileName: String(e.fileName || ''),
              entryKey: String(e.entryKey || ''),
            }))
            .filter((e) => e.fileName && e.entryKey);
          return {
            id: d.id,
            repoId: String(data.repoId || ''),
            name: String(data.name || ''),
            description: String(data.description || ''),
            colorHex: String(data.colorHex || '#A78BFA'),
            entries,
            approved: Boolean(data.approved),
            createdById: String(data.createdById || ''),
            createdByNickname: String(data.createdByNickname || ''),
            createdAt: data.createdAt ?? null,
            updatedAt: data.updatedAt ?? null,
          };
        })
        .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function observeTasks(
  repoId: string,
  onData: (items: TaskDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!repoId) {
    onData([]);
    return () => {};
  }
  const q = query(collection(getDb(), 'tasks'), where('repoId', '==', repoId));
  return onSnapshot(
    q,
    (snap) => {
      const list: TaskDoc[] = snap.docs
        .map((d) => {
          const data = d.data();
          const tt = String(data.targetType || 'FOLDER').toUpperCase();
          const targetType: TaskTargetType =
            tt === 'FILE' || tt === 'VIRTUAL_FOLDER' ? tt : 'FOLDER';
          const tk = String(data.taskType || 'TRANSLATE').toUpperCase();
          const taskType: TaskType = tk === 'REVIEW' || tk === 'EDIT' ? tk : 'TRANSLATE';
          const status: TaskStatus =
            String(data.status || 'ACTIVE').toUpperCase() === 'COMPLETED' ? 'COMPLETED' : 'ACTIVE';
          return {
            id: d.id,
            repoId: String(data.repoId || ''),
            assigneeId: String(data.assigneeId || ''),
            assigneeNickname: String(data.assigneeNickname || ''),
            assignedById: String(data.assignedById || ''),
            assignedByNickname: String(data.assignedByNickname || ''),
            targetType,
            targetId: String(data.targetId || ''),
            targetFileName: String(data.targetFileName || ''),
            targetLabel: String(data.targetLabel || ''),
            taskType,
            comment: String(data.comment || ''),
            totalLines: Number(data.totalLines || 0),
            completedLines: Number(data.completedLines || 0),
            lineStart: Number(data.lineStart || 0),
            lineEnd: Number(data.lineEnd || 0),
            status,
            createdAt: data.createdAt ?? null,
            updatedAt: data.updatedAt ?? null,
          };
        })
        .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function observeGlossary(
  repoId: string,
  onData: (items: GlossaryTermDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!repoId) {
    onData([]);
    return () => {};
  }
  const q = query(collection(getDb(), 'glossary'), where('repoId', '==', repoId));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            repoId: String(data.repoId || ''),
            term: String(data.term || ''),
            termLower: String(data.termLower || String(data.term || '').toLowerCase()),
            translation: String(data.translation || ''),
            description: String(data.description || ''),
            updatedById: String(data.updatedById || ''),
            updatedByNickname: String(data.updatedByNickname || ''),
            createdAt: data.createdAt ?? null,
            updatedAt: data.updatedAt ?? null,
          };
        })
        .sort((a, b) => a.termLower.localeCompare(b.termLower));
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function observeCommitLogs(
  repoId: string,
  onData: (items: CommitLogDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!repoId) {
    onData([]);
    return () => {};
  }
  const q = query(collection(getDb(), 'commitLogs'), where('repoId', '==', repoId));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          const rawSummaries = Array.isArray(data.changeSummaries) ? data.changeSummaries : [];
          const changeSummaries: ChangeSummaryItem[] = rawSummaries
            .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
            .map((s) => ({
              fileName: String(s.fileName || ''),
              entryKey: String(s.entryKey || ''),
              author: String(s.author || ''),
              oldValue: String(s.oldValue || ''),
              newValue: String(s.newValue || ''),
              action: String(s.action || 'edit'),
            }));
          return {
            id: d.id,
            repoId: String(data.repoId || ''),
            commitSha: String(data.commitSha || ''),
            shortSha: String(data.shortSha || ''),
            title: String(data.title || ''),
            actionType: String(data.actionType || 'commit'),
            authorNicknames: Array.isArray(data.authorNicknames) ? data.authorNicknames.map(String) : [],
            authorColors: Array.isArray(data.authorColors) ? data.authorColors.map(String) : [],
            changesCount: Number(data.changesCount || 1),
            changeSummaries,
            createdById: String(data.createdById || ''),
            createdAt: data.createdAt ?? null,
          };
        })
        .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
      onData(list);
    },
    (err) => onError?.(err)
  );
}

// --- MUTATIONS ---

export async function updateReferenceFileName(repoId: string, fileName: string): Promise<void> {
  await updateDoc(doc(getDb(), 'repositories', repoId), {
    referenceFileName: fileName.slice(0, 128),
    updatedAt: serverTimestamp(),
  });
}

export async function updateCategoryRules(repoId: string, rules: CategoryRule[]): Promise<void> {
  await updateDoc(doc(getDb(), 'repositories', repoId), {
    categoryRules: rules.slice(0, 30),
    updatedAt: serverTimestamp(),
  });
}

export async function updateTranslatorGuidelines(
  repoId: string,
  guidelines: TranslatorGuideline[]
): Promise<void> {
  const sanitized = guidelines
    .filter((g) => g.id.trim().length > 0 && g.title.trim().length > 0)
    .slice(0, 80)
    .map((g) => ({
      id: g.id.trim().slice(0, 64),
      title: g.title.trim().slice(0, 120),
      category: (g.category.trim() || 'Общее').slice(0, 40),
      body: g.body.trim().slice(0, 2000),
      doExample: g.doExample.trim().slice(0, 500),
      dontExample: g.dontExample.trim().slice(0, 500),
      updatedByNickname: g.updatedByNickname.trim().slice(0, 64),
      updatedAtMillis: Number(g.updatedAtMillis || Date.now()),
    }));

  await updateDoc(doc(getDb(), 'repositories', repoId), {
    translatorGuidelines: sanitized,
    updatedAt: serverTimestamp(),
  });
}

export async function updateFileTitles(repoId: string, updates: Record<string, string>): Promise<void> {
  const docRef = doc(getDb(), 'repositories', repoId);
  const snap = await getDoc(docRef);
  const existingRaw = (snap.data()?.fileTitles as Record<string, string> | undefined) ?? {};
  const merged: Record<string, string> = { ...existingRaw };
  for (const [fileName, rawTitle] of Object.entries(updates)) {
    const cleanKey = fileName.trim().slice(0, 128);
    const cleanTitle = rawTitle.trim().slice(0, 80);
    if (!cleanKey) continue;
    if (!cleanTitle) delete merged[cleanKey];
    else merged[cleanKey] = cleanTitle;
  }
  await updateDoc(docRef, {
    fileTitles: merged,
    updatedAt: serverTimestamp(),
  });
}

export async function setFolderApproved(params: {
  repoId: string;
  folderId: string;
  approved: boolean;
  isVirtual: boolean;
  virtualFolderId?: string;
}): Promise<void> {
  if (params.isVirtual && params.virtualFolderId) {
    await updateDoc(doc(getDb(), 'virtualFolders', params.virtualFolderId), {
      approved: params.approved,
      updatedAt: serverTimestamp(),
    });
  } else {
    await updateDoc(doc(getDb(), 'repositories', params.repoId), {
      approvedFolderIds: params.approved ? arrayUnion(params.folderId) : arrayRemove(params.folderId),
      updatedAt: serverTimestamp(),
    });
  }
}

export async function upsertLangFileMetadata(params: {
  repoId: string;
  fileName: string;
  format: string;
  encoding: string;
  gitSha: string;
  totalKeys: number;
  translatedKeys: number;
  createdById: string;
  createdByName: string;
}): Promise<void> {
  const docId = await fileDocId(params.repoId, params.fileName);
  const docRef = doc(getDb(), 'langFiles', docId);
  const existing = await getDoc(docRef);
  if (!existing.exists()) {
    await setDoc(docRef, {
      repoId: params.repoId,
      fileName: params.fileName.slice(0, 128),
      format: params.format.toLowerCase().slice(0, 16),
      encoding: params.encoding.slice(0, 32),
      gitSha: params.gitSha.slice(0, 64),
      deleted: false,
      deletedById: '',
      deletedByName: '',
      backupContent: '',
      totalKeys: Math.max(0, Math.min(100000, params.totalKeys)),
      translatedKeys: Math.max(0, Math.min(100000, params.translatedKeys)),
      approved: false,
      needsEdit: false,
      needsEditComment: '',
      createdById: params.createdById,
      createdByName: (params.createdByName || 'translator').slice(0, 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    await updateDoc(docRef, {
      gitSha: params.gitSha.slice(0, 64),
      totalKeys: Math.max(0, Math.min(100000, params.totalKeys)),
      translatedKeys: Math.max(0, Math.min(100000, params.translatedKeys)),
      updatedAt: serverTimestamp(),
    });
  }
}

export async function setFileApproved(
  repoId: string,
  fileName: string,
  approved: boolean,
  actor: UserProfile
): Promise<void> {
  const docId = await fileDocId(repoId, fileName);
  const docRef = doc(getDb(), 'langFiles', docId);
  const exists = (await getDoc(docRef)).exists();
  const payload: Record<string, unknown> = {
    repoId,
    fileName: fileName.slice(0, 128),
    approved,
    updatedAt: serverTimestamp(),
  };
  if (approved) {
    payload.needsEdit = false;
    payload.needsEditComment = '';
  }
  if (!exists) {
    payload.format = 'lang';
    payload.encoding = 'UTF-8';
    payload.deleted = false;
    payload.createdById = actor.id;
    payload.createdByName = actor.nickname;
    payload.createdAt = serverTimestamp();
  }
  await setDoc(docRef, payload, { merge: true });
}

export async function setFileNeedsEdit(
  repoId: string,
  fileName: string,
  needsEdit: boolean,
  comment: string,
  actor: UserProfile
): Promise<void> {
  const docId = await fileDocId(repoId, fileName);
  const docRef = doc(getDb(), 'langFiles', docId);
  const exists = (await getDoc(docRef)).exists();
  const payload: Record<string, unknown> = {
    repoId,
    fileName: fileName.slice(0, 128),
    needsEdit,
    needsEditComment: needsEdit ? comment.trim().slice(0, 240) : '',
    updatedAt: serverTimestamp(),
  };
  if (needsEdit) payload.approved = false;
  if (!exists) {
    payload.format = 'lang';
    payload.encoding = 'UTF-8';
    payload.deleted = false;
    payload.createdById = actor.id;
    payload.createdByName = actor.nickname;
    payload.createdAt = serverTimestamp();
  }
  await setDoc(docRef, payload, { merge: true });
}

export async function queueFileDeletion(params: {
  repoId: string;
  fileName: string;
  format: string;
  encoding: string;
  gitSha: string;
  totalKeys: number;
  translatedKeys: number;
  backupContent: string;
  admin: UserProfile;
}): Promise<void> {
  const docId = await fileDocId(params.repoId, params.fileName);
  const docRef = doc(getDb(), 'langFiles', docId);
  const existing = await getDoc(docRef);
  const safeBackup = params.backupContent.slice(0, 490000);
  if (!existing.exists()) {
    await setDoc(docRef, {
      repoId: params.repoId,
      fileName: params.fileName.slice(0, 128),
      format: params.format.toLowerCase().slice(0, 16),
      encoding: params.encoding.slice(0, 32),
      gitSha: params.gitSha.slice(0, 64),
      deleted: true,
      deletedById: params.admin.id,
      deletedByName: (params.admin.nickname || 'admin').slice(0, 64),
      backupContent: safeBackup,
      totalKeys: Math.max(0, Math.min(100000, params.totalKeys)),
      translatedKeys: Math.max(0, Math.min(100000, params.translatedKeys)),
      approved: false,
      needsEdit: false,
      needsEditComment: '',
      createdById: params.admin.id,
      createdByName: (params.admin.nickname || 'admin').slice(0, 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    await updateDoc(docRef, {
      deleted: true,
      deletedById: params.admin.id,
      deletedByName: (params.admin.nickname || 'admin').slice(0, 64),
      backupContent: safeBackup,
      updatedAt: serverTimestamp(),
    });
  }
}

export async function restoreDeletedFile(repoId: string, fileName: string): Promise<void> {
  const docId = await fileDocId(repoId, fileName);
  await updateDoc(doc(getDb(), 'langFiles', docId), {
    deleted: false,
    deletedById: '',
    deletedByName: '',
    updatedAt: serverTimestamp(),
  });
}

export async function finalizeDeletedFileAfterCommit(repoId: string, fileName: string): Promise<void> {
  const docId = await fileDocId(repoId, fileName);
  await deleteDoc(doc(getDb(), 'langFiles', docId));
}

export async function saveStringEdit(params: {
  repoId: string;
  fileName: string;
  entryKey: string;
  categoryId: string;
  originalValue: string;
  previousValue: string;
  translatedValue: string;
  profile: UserProfile;
  setFirstTranslator?: boolean;
}): Promise<void> {
  const docId = await entryDocId(params.repoId, params.fileName, params.entryKey);
  const docRef = doc(getDb(), 'stringEdits', docId);
  const safeNick = (params.profile.nickname || 'translator').slice(0, 64);
  const payload: Record<string, unknown> = {
    repoId: params.repoId,
    fileName: params.fileName.slice(0, 128),
    entryKey: params.entryKey.slice(0, 256),
    categoryId: (params.categoryId || 'other').slice(0, 64),
    originalValue: params.originalValue.slice(0, 8000),
    previousValue: params.previousValue.slice(0, 8000),
    translatedValue: params.translatedValue.slice(0, 8000),
    editorUserId: params.profile.id,
    editorNickname: safeNick,
    editorColorHex: (params.profile.avatarColor || '#38BDF8').slice(0, 9),
    status: 'pending',
    commitSha: '',
    updatedAt: serverTimestamp(),
  };
  if (params.setFirstTranslator) {
    payload.firstTranslatorUserId = params.profile.id;
    payload.firstTranslatorNickname = safeNick;
  }
  await setDoc(docRef, payload, { merge: true });
}

export async function saveBatchStringEdits(
  repoId: string,
  items: BulkReplaceItem[],
  profile: UserProfile
): Promise<void> {
  if (items.length === 0) return;
  const db = getDb();
  const safeNick = (profile.nickname || 'translator').slice(0, 64);
  const safeColor = (profile.avatarColor || '#38BDF8').slice(0, 9);

  for (let i = 0; i < items.length; i += 200) {
    const chunk = items.slice(i, i + 200);
    const batch = writeBatch(db);
    for (const item of chunk) {
      const entry = item.entry;
      const docId = await entryDocId(repoId, entry.fileName, entry.key);
      batch.set(
        doc(db, 'stringEdits', docId),
        {
          repoId,
          fileName: entry.fileName.slice(0, 128),
          entryKey: entry.key.slice(0, 256),
          categoryId: (entry.categoryId || 'other').slice(0, 64),
          originalValue: entry.originalText.slice(0, 8000),
          previousValue: entry.gitCommittedValue.slice(0, 8000),
          translatedValue: item.newTranslation.slice(0, 8000),
          editorUserId: profile.id,
          editorNickname: safeNick,
          editorColorHex: safeColor,
          status: 'pending',
          commitSha: '',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      // Do NOT auto-clear needsEdit on bulk edits — flags are only removed manually or on approval.
    }
    await batch.commit();
  }
}

export async function saveBatchRollbackEdits(
  repoId: string,
  items: RollbackLineRequest[],
  profile: UserProfile
): Promise<void> {
  if (items.length === 0) return;
  const db = getDb();
  const safeNick = (profile.nickname || 'translator').slice(0, 64);
  const safeColor = (profile.avatarColor || '#38BDF8').slice(0, 9);

  for (let i = 0; i < items.length; i += 350) {
    const chunk = items.slice(i, i + 350);
    const batch = writeBatch(db);
    for (const req of chunk) {
      const docId = await entryDocId(repoId, req.fileName, req.entryKey);
      batch.set(
        doc(db, 'stringEdits', docId),
        {
          repoId,
          fileName: req.fileName.slice(0, 128),
          entryKey: req.entryKey.slice(0, 256),
          categoryId: (req.categoryId || 'other').slice(0, 64),
          originalValue: req.originalValue.slice(0, 8000),
          previousValue: req.currentValue.slice(0, 8000),
          translatedValue: req.restoreValue.slice(0, 8000),
          editorUserId: profile.id,
          editorNickname: safeNick,
          editorColorHex: safeColor,
          status: 'pending',
          commitSha: '',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
    await batch.commit();
  }
}

export async function revertPendingEdit(editId: string): Promise<void> {
  await deleteDoc(doc(getDb(), 'stringEdits', editId));
}

export async function markEditsCommitted(editIds: string[], commitSha: string): Promise<void> {
  const db = getDb();
  const safeSha = commitSha.slice(0, 64).padEnd(7, '0');
  for (let i = 0; i < editIds.length; i += 400) {
    const chunk = editIds.slice(i, i + 400);
    const batch = writeBatch(db);
    for (const id of chunk) {
      batch.update(doc(db, 'stringEdits', id), {
        status: 'committed',
        commitSha: safeSha,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  }
}

export async function updateStringMetadata(params: {
  repoId: string;
  fileName: string;
  entryKey: string;
  actor: UserProfile;
  approved?: boolean;
  technical?: boolean;
  needsEdit?: boolean;
  needsEditComment?: string;
  contextNote?: string;
  editedAfterNeedsEdit?: boolean;
}): Promise<void> {
  const docId = await entryDocId(params.repoId, params.fileName, params.entryKey);
  const payload: Record<string, unknown> = {
    repoId: params.repoId,
    fileName: params.fileName.slice(0, 128),
    entryKey: params.entryKey.slice(0, 256),
    updatedById: params.actor.id,
    updatedByNickname: params.actor.nickname.slice(0, 64),
    updatedAt: serverTimestamp(),
  };
  if (params.approved !== undefined) payload.approved = params.approved;
  if (params.technical !== undefined) payload.technical = params.technical;
  if (params.needsEdit !== undefined) payload.needsEdit = params.needsEdit;
  if (params.needsEditComment !== undefined) {
    payload.needsEditComment = params.needsEditComment.trim().slice(0, 240);
  }
  if (params.contextNote !== undefined) {
    payload.contextNote = params.contextNote.trim().slice(0, 120);
  }
  if (params.editedAfterNeedsEdit !== undefined) {
    payload.editedAfterNeedsEdit = params.editedAfterNeedsEdit;
  }
  await setDoc(doc(getDb(), 'stringMetadata', docId), payload, { merge: true });
}

export async function setBatchContextNote(
  repoId: string,
  entries: VirtualFolderEntryRef[],
  contextNote: string,
  actor: UserProfile
): Promise<void> {
  const db = getDb();
  const cleanNote = contextNote.trim().slice(0, 120);
  for (let i = 0; i < entries.length; i += 350) {
    const chunk = entries.slice(i, i + 350);
    const batch = writeBatch(db);
    for (const ref of chunk) {
      const docId = await entryDocId(repoId, ref.fileName, ref.entryKey);
      batch.set(
        doc(db, 'stringMetadata', docId),
        {
          repoId,
          fileName: ref.fileName.slice(0, 128),
          entryKey: ref.entryKey.slice(0, 256),
          contextNote: cleanNote,
          updatedById: actor.id,
          updatedByNickname: actor.nickname.slice(0, 64),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
    await batch.commit();
  }
}

export async function setBatchStringsApproved(
  repoId: string,
  entries: VirtualFolderEntryRef[],
  approved: boolean,
  actor: UserProfile
): Promise<void> {
  const db = getDb();
  for (let i = 0; i < entries.length; i += 350) {
    const chunk = entries.slice(i, i + 350);
    const batch = writeBatch(db);
    for (const ref of chunk) {
      const docId = await entryDocId(repoId, ref.fileName, ref.entryKey);
      const payload: Record<string, unknown> = {
        repoId,
        fileName: ref.fileName.slice(0, 128),
        entryKey: ref.entryKey.slice(0, 256),
        approved,
        updatedById: actor.id,
        updatedByNickname: actor.nickname.slice(0, 64),
        updatedAt: serverTimestamp(),
      };
      // Intentionally never clear needsEdit / needsEditComment during batch approval
      batch.set(doc(db, 'stringMetadata', docId), payload, { merge: true });
    }
    await batch.commit();
  }
}

export async function setBatchStringsTechnical(
  repoId: string,
  entries: VirtualFolderEntryRef[],
  technical: boolean,
  actor: UserProfile
): Promise<void> {
  const db = getDb();
  for (let i = 0; i < entries.length; i += 350) {
    const chunk = entries.slice(i, i + 350);
    const batch = writeBatch(db);
    for (const ref of chunk) {
      const docId = await entryDocId(repoId, ref.fileName, ref.entryKey);
      const payload: Record<string, unknown> = {
        repoId,
        fileName: ref.fileName.slice(0, 128),
        entryKey: ref.entryKey.slice(0, 256),
        technical,
        updatedById: actor.id,
        updatedByNickname: actor.nickname.slice(0, 64),
        updatedAt: serverTimestamp(),
      };
      if (technical) {
        payload.needsEdit = false;
        payload.needsEditComment = '';
      }
      batch.set(doc(db, 'stringMetadata', docId), payload, { merge: true });
    }
    await batch.commit();
  }
}

export async function setBatchStringsNeedsEdit(
  repoId: string,
  entries: VirtualFolderEntryRef[],
  needsEdit: boolean,
  comment: string,
  actor: UserProfile
): Promise<void> {
  const db = getDb();
  const cleanComment = needsEdit ? comment.trim().slice(0, 240) : '';
  for (let i = 0; i < entries.length; i += 350) {
    const chunk = entries.slice(i, i + 350);
    const batch = writeBatch(db);
    for (const ref of chunk) {
      const docId = await entryDocId(repoId, ref.fileName, ref.entryKey);
      const payload: Record<string, unknown> = {
        repoId,
        fileName: ref.fileName.slice(0, 128),
        entryKey: ref.entryKey.slice(0, 256),
        needsEdit,
        needsEditComment: cleanComment,
        updatedById: actor.id,
        updatedByNickname: actor.nickname.slice(0, 64),
        updatedAt: serverTimestamp(),
      };
      if (needsEdit) {
        payload.approved = false;
      }
      batch.set(doc(db, 'stringMetadata', docId), payload, { merge: true });
    }
    await batch.commit();
  }
}

export async function createVirtualFolder(params: {
  repoId: string;
  name: string;
  description: string;
  colorHex: string;
  entries: VirtualFolderEntryRef[];
  actor: UserProfile;
}): Promise<string> {
  const cleanName = params.name.trim().slice(0, 64);
  if (!cleanName) throw new Error('Введите название подборки');

  const seen = new Set<string>();
  const distinct = params.entries
    .filter((e) => {
      const k = `${e.fileName}::${e.entryKey}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, 500);

  const docRef = doc(collection(getDb(), 'virtualFolders'));
  await setDoc(docRef, {
    repoId: params.repoId,
    name: cleanName,
    description: params.description.trim().slice(0, 200),
    colorHex: (params.colorHex || '#A78BFA').slice(0, 9),
    entries: distinct,
    approved: false,
    createdById: params.actor.id,
    createdByNickname: params.actor.nickname.slice(0, 64),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return docRef.id;
}

export async function addEntriesToVirtualFolder(
  folderId: string,
  newEntries: VirtualFolderEntryRef[]
): Promise<void> {
  const docRef = doc(getDb(), 'virtualFolders', folderId);
  const snap = await getDoc(docRef);
  if (!snap.exists()) throw new Error('Виртуальная папка не найдена');
  const existing = (snap.data().entries as VirtualFolderEntryRef[] | undefined) ?? [];
  const seen = new Set<string>();
  const merged = [...existing, ...newEntries]
    .filter((e) => {
      const k = `${e.fileName}::${e.entryKey}`;
      if (!e.fileName || !e.entryKey || seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, 500);

  await updateDoc(docRef, {
    entries: merged,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteVirtualFolder(folderId: string): Promise<void> {
  await deleteDoc(doc(getDb(), 'virtualFolders', folderId));
}

export async function createTask(params: {
  repoId: string;
  assignee: UserProfile;
  assignedBy: UserProfile;
  targetType: TaskTargetType;
  targetId: string;
  targetFileName: string;
  targetLabel: string;
  taskType: TaskType;
  comment: string;
  totalLines: number;
  completedLines: number;
  lineStart?: number;
  lineEnd?: number;
}): Promise<string> {
  const docRef = doc(collection(getDb(), 'tasks'));
  const safeTotal = Math.max(0, params.totalLines);
  const safeCompleted = Math.max(0, Math.min(safeTotal, params.completedLines));
  const safeLineStart = Math.max(0, Math.floor(params.lineStart || 0));
  const safeLineEnd = Math.max(0, Math.floor(params.lineEnd || 0));
  const initialStatus = safeTotal > 0 && safeCompleted >= safeTotal ? 'COMPLETED' : 'ACTIVE';

  await setDoc(docRef, {
    repoId: params.repoId,
    assigneeId: params.assignee.id,
    assigneeNickname: params.assignee.nickname.slice(0, 64),
    assignedById: params.assignedBy.id,
    assignedByNickname: params.assignedBy.nickname.slice(0, 64),
    targetType: params.targetType,
    targetId: params.targetId.slice(0, 128),
    targetFileName: params.targetFileName.slice(0, 128),
    targetLabel: params.targetLabel.slice(0, 128),
    taskType: params.taskType,
    comment: params.comment.trim().slice(0, 300),
    totalLines: safeTotal,
    completedLines: safeCompleted,
    lineStart: safeLineStart,
    lineEnd: safeLineEnd,
    status: initialStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return docRef.id;
}

export async function syncTaskProgress(
  taskId: string,
  completedLines: number,
  totalLines: number,
  isCompleted: boolean
): Promise<void> {
  await updateDoc(doc(getDb(), 'tasks', taskId), {
    completedLines: Math.max(0, completedLines),
    totalLines: Math.max(0, totalLines),
    status: isCompleted ? 'COMPLETED' : 'ACTIVE',
    updatedAt: serverTimestamp(),
  });
}

export async function deleteTask(taskId: string): Promise<void> {
  await deleteDoc(doc(getDb(), 'tasks', taskId));
}

export async function upsertGlossaryTerm(params: {
  repoId: string;
  existingId?: string;
  term: string;
  translation: string;
  description: string;
  actor: UserProfile;
}): Promise<void> {
  const cleanTerm = params.term.trim().slice(0, 120);
  const cleanTranslation = params.translation.trim().slice(0, 200);
  if (!cleanTerm || !cleanTranslation) {
    throw new Error('Укажите термин и утверждённый перевод');
  }
  const docId = params.existingId || (await glossaryDocId(params.repoId, cleanTerm));
  const docRef = doc(getDb(), 'glossary', docId);
  const exists = (await getDoc(docRef)).exists();
  const payload: Record<string, unknown> = {
    repoId: params.repoId,
    term: cleanTerm,
    termLower: cleanTerm.toLowerCase(),
    translation: cleanTranslation,
    description: params.description.trim().slice(0, 400),
    updatedById: params.actor.id,
    updatedByNickname: params.actor.nickname.slice(0, 64),
    updatedAt: serverTimestamp(),
  };
  if (!exists) payload.createdAt = serverTimestamp();
  await setDoc(docRef, payload, { merge: true });
}

export async function deleteGlossaryTerm(termId: string): Promise<void> {
  await deleteDoc(doc(getDb(), 'glossary', termId));
}

export async function recordCommitLog(params: {
  repoId: string;
  commitSha: string;
  title: string;
  actionType: string;
  authors: Array<{ nickname: string; color: string }>;
  changesCount: number;
  summaries: ChangeSummaryItem[];
  createdById: string;
}): Promise<void> {
  const safeSha = params.commitSha.slice(0, 64).padEnd(7, '0');
  const docId = safeDocId(
    `commit_${params.repoId.slice(0, 16)}_${safeSha.slice(0, 10)}_${Date.now() % 100000}`
  );
  const seenAuthors = new Set<string>();
  const distinctAuthors = params.authors.filter((a) => {
    if (!a.nickname || seenAuthors.has(a.nickname)) return false;
    seenAuthors.add(a.nickname);
    return true;
  });
  if (distinctAuthors.length === 0) {
    distinctAuthors.push({ nickname: 'translator', color: '#38BDF8' });
  }

  await setDoc(doc(getDb(), 'commitLogs', docId), {
    repoId: params.repoId,
    commitSha: safeSha,
    shortSha: safeSha.slice(0, 7),
    title: (params.title.trim() || 'Обновление локализации').slice(0, 200),
    actionType: params.actionType,
    authorNicknames: distinctAuthors.slice(0, 30).map((a) => a.nickname.slice(0, 64)),
    authorColors: distinctAuthors.slice(0, 30).map((a) => (a.color || '#38BDF8').slice(0, 9)),
    changesCount: Math.max(1, Math.min(100000, params.changesCount)),
    changeSummaries: params.summaries.slice(0, 200).map((s) => ({
      fileName: s.fileName,
      entryKey: s.entryKey,
      author: s.author,
      oldValue: s.oldValue.slice(0, 2000),
      newValue: s.newValue.slice(0, 2000),
      action: s.action || 'edit',
    })),
    createdById: params.createdById,
    createdAt: serverTimestamp(),
  });
}
