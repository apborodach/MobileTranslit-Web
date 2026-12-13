import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { isFirebaseConfigured } from '../firebaseConfig';
import {
  type ActiveLineRangeFilter,
  type CategoryRule,
  type ChangeSummaryItem,
  type CommitLogDoc,
  type FileUpdatePreview,
  type GitCommitTimelineItem,
  type GlossaryTermDoc,
  type LangFileDoc,
  type MergedLocalizationEntry,
  type ParsedLocalizationFile,
  type RepositoryDoc,
  type StringEditDoc,
  type StringMetadataDoc,
  TASK_TYPE_NOTIFICATION_ACTION,
  type TaskDoc,
  type TaskTargetType,
  type TaskType,
  type TranslatorGuideline,
  type UserProfile,
  type UserRole,
  type VirtualFolderDoc,
  type VirtualFolderEntryRef,
  formatTaskLineRange,
  getEffectiveCategoryRules,
  getUserRoleForRepo,
  hasTaskLineRange,
} from '../types/models';
import * as authRepo from '../services/authAndRepoService';
import * as teamRepo from '../services/firestoreTeamService';
import * as ghService from '../services/githubService';
import {
  type Stage1ComputedData,
  type WorkspaceEntryCache,
  buildRollbackRequests,
  computeStaticBaseWorkspace,
  computeWorkspaceStage1,
  createWorkspaceEntryCache,
} from '../engines/workspaceComputation';
import type { BulkReplaceItem } from '../engines/bulkReplaceEngine';
import {
  createEmptyTranslationFile,
  parseBytes,
  serializeLocalizationFile,
  translationCopyFileNameFor,
} from '../engines/localizationParser';
import { useToast } from './ToastContext';

interface WorkspaceContextValue {
  firebaseReady: boolean;
  authLoading: boolean;
  repoLoading: boolean;
  currentUser: UserProfile | null;
  activeRepo: RepositoryDoc | null;
  userRepos: RepositoryDoc[];
  currentRole: UserRole;
  members: UserProfile[];
  glossaryTerms: GlossaryTermDoc[];
  guidelines: TranslatorGuideline[];
  virtualFolders: VirtualFolderDoc[];
  langDocs: LangFileDoc[];
  stringEdits: StringEditDoc[];
  ghFilesMap: Map<string, ParsedLocalizationFile>;
  isSyncingGitHub: boolean;
  gitHubError: string | null;
  gitHubWarning: string | null;
  lastSyncedAt: number | null;
  stage1: Stage1ComputedData;
  myPendingEdits: StringEditDoc[];
  teamPendingEdits: StringEditDoc[];
  myQueuedDeletedFiles: LangFileDoc[];
  teamQueuedDeletedFiles: LangFileDoc[];
  selectedFileName: string;
  setSelectedFileName: (name: string) => void;
  selectedFolderId: string | null; // null = all strings of active file
  setSelectedFolderId: (id: string | null) => void;
  activeLineRange: ActiveLineRangeFilter | null;
  setActiveLineRange: (range: ActiveLineRangeFilter | null) => void;
  clearActiveLineRange: () => void;
  prefillCommitMessage: string;
  setPrefillCommitMessage: (msg: string) => void;
  // Auth & Repo
  login: (nickname: string, password: string) => Promise<void>;
  registerAdmin: (params: Parameters<typeof authRepo.registerAdminWithRepository>[0]) => Promise<void>;
  registerMember: (params: Parameters<typeof authRepo.registerTranslatorByRepoUrl>[0]) => Promise<void>;
  logout: () => void;
  switchRepo: (repoId: string) => Promise<void>;
  joinRepoByUrl: (url: string) => Promise<void>;
  connectNewRepo: (params: {
    projectName: string;
    githubRepoUrl: string;
    branch: string;
    langFolder: string;
    githubToken: string;
  }) => Promise<void>;
  saveRepoSettings: (params: {
    projectName: string;
    githubRepoUrl: string;
    branch: string;
    langFolder: string;
    githubToken: string;
  }) => Promise<void>;
  saveProfile: (params: {
    newNickname: string;
    avatarColor: string;
    avatarEmoji: string;
    statusText: string;
  }) => Promise<void>;
  changeMemberRole: (targetUserId: string, newRole: UserRole) => Promise<void>;
  // GitHub Sync
  refreshFromGitHub: () => Promise<void>;
  publishPendingToGitHub: (commitTitle: string) => Promise<void>;
  revertSinglePendingEdit: (editId: string) => Promise<void>;
  queueCommitRollback: (
    commit: GitCommitTimelineItem,
    selectedChanges: ChangeSummaryItem[] | null
  ) => Promise<number>;
  // Translations & Metadata
  saveTranslation: (entry: MergedLocalizationEntry, newTranslation: string) => Promise<void>;
  toggleTechnical: (entry: MergedLocalizationEntry) => Promise<void>;
  setEntryNeedsEdit: (
    entry: MergedLocalizationEntry,
    needsEdit: boolean,
    comment: string
  ) => Promise<void>;
  setEntryApproved: (entry: MergedLocalizationEntry, approved: boolean) => Promise<void>;
  setEntryContextNote: (entry: MergedLocalizationEntry, note: string) => Promise<void>;
  applyBatchContextNote: (entries: VirtualFolderEntryRef[], note: string) => Promise<void>;
  applyBatchApproved: (entries: VirtualFolderEntryRef[], approved: boolean) => Promise<void>;
  applyBatchTechnical: (entries: VirtualFolderEntryRef[], technical: boolean) => Promise<void>;
  applyBatchNeedsEdit: (
    entries: VirtualFolderEntryRef[],
    needsEdit: boolean,
    comment: string
  ) => Promise<void>;
  applyBulkReplace: (items: BulkReplaceItem[]) => Promise<void>;
  // Folders & Virtual Folders
  setFolderApprovedState: (
    folderId: string,
    approved: boolean,
    isVirtual: boolean,
    virtualFolderId?: string
  ) => Promise<void>;
  createNewVirtualFolder: (params: {
    name: string;
    description: string;
    colorHex: string;
    entries: VirtualFolderEntryRef[];
  }) => Promise<void>;
  addToExistingVirtualFolder: (folderId: string, entries: VirtualFolderEntryRef[]) => Promise<void>;
  removeVirtualFolder: (folderId: string) => Promise<void>;
  saveCategoryRules: (rules: CategoryRule[]) => Promise<void>;
  // Files Management
  uploadNewLangFile: (params: {
    file: File;
    displayTitle?: string;
    createTranslationCopy: boolean;
  }) => Promise<void>;
  buildFileMergePreview: (targetFileName: string, uploadedFile: File) => Promise<FileUpdatePreview>;
  applyFileKeyMerge: (
    targetFileName: string,
    uploadedFile: File,
    overwriteConflicts: boolean
  ) => Promise<void>;
  setReferenceFile: (fileName: string) => Promise<void>;
  saveFileTitle: (fileName: string, title: string) => Promise<void>;
  setFileApprovedState: (fileName: string, approved: boolean) => Promise<void>;
  setFileNeedsEditState: (fileName: string, needsEdit: boolean, comment: string) => Promise<void>;
  deleteLangFileQueued: (fileName: string) => Promise<void>;
  restoreQueuedLangFile: (fileName: string) => Promise<void>;
  // Tasks
  assignTask: (params: {
    assignee: UserProfile;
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
  }) => Promise<void>;
  removeTask: (taskId: string) => Promise<void>;
  // Glossary & Guidelines
  saveGlossaryTerm: (params: {
    existingId?: string;
    term: string;
    translation: string;
    description: string;
  }) => Promise<void>;
  removeGlossaryTerm: (termId: string) => Promise<void>;
  saveGuideline: (params: {
    existingId?: string;
    title: string;
    category: string;
    body: string;
    doExample: string;
    dontExample: string;
  }) => Promise<void>;
  removeGuideline: (guidelineId: string) => Promise<void>;
  recalculateTeamStats: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pushToast, sendBrowserNotification, incrementUnreadTaskAlerts } = useToast();
  const firebaseReady = isFirebaseConfigured();

  const [sessionUserId, setSessionUserId] = useState<string>(() =>
    firebaseReady ? authRepo.getSavedSessionUserId() : ''
  );
  const [authLoading, setAuthLoading] = useState<boolean>(() => Boolean(firebaseReady && authRepo.getSavedSessionUserId()));
  const [repoLoading, setRepoLoading] = useState<boolean>(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [activeRepo, setActiveRepo] = useState<RepositoryDoc | null>(null);
  const [userRepos, setUserRepos] = useState<RepositoryDoc[]>([]);
  const [members, setMembers] = useState<UserProfile[]>([]);

  // Firestore collections for activeRepo
  const [langDocs, setLangDocs] = useState<LangFileDoc[]>([]);
  const [stringEdits, setStringEdits] = useState<StringEditDoc[]>([]);
  const [metadataDocs, setMetadataDocs] = useState<StringMetadataDoc[]>([]);
  const [virtualFolders, setVirtualFolders] = useState<VirtualFolderDoc[]>([]);
  const [tasks, setTasks] = useState<TaskDoc[]>([]);
  const [glossaryTerms, setGlossaryTerms] = useState<GlossaryTermDoc[]>([]);
  const [commitLogs, setCommitLogs] = useState<CommitLogDoc[]>([]);

  // GitHub in-memory cache
  const [ghFilesMap, setGhFilesMap] = useState<Map<string, ParsedLocalizationFile>>(new Map());
  const [ghCommits, setGhCommits] = useState<GitCommitTimelineItem[]>([]);
  const [isSyncingGitHub, setIsSyncingGitHub] = useState(false);
  const [gitHubError, setGitHubError] = useState<string | null>(null);
  const [gitHubWarning, setGitHubWarning] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  // Editor selection state
  const [selectedFileNameState, setSelectedFileNameState] = useState('');
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [activeLineRange, setActiveLineRange] = useState<ActiveLineRangeFilter | null>(null);
  const [prefillCommitMessage, setPrefillCommitMessage] = useState('');
  const clearActiveLineRange = useCallback(() => setActiveLineRange(null), []);

  // Track seen task IDs to fire real-time notifications only for genuinely NEW tasks
  const seenTaskIdsRef = useRef<Set<string>>(new Set());
  const initialTasksLoadedRef = useRef<boolean>(false);
  const syncRequestIdRef = useRef<number>(0);
  const knownLangFileNamesRef = useRef<string[]>([]);
  const autoRetriedWithLangDocsRef = useRef<string>('');
  const stage1EntryCacheRef = useRef<WorkspaceEntryCache>(createWorkspaceEntryCache());

  // 1. Observe current user profile
  useEffect(() => {
    if (!firebaseReady || !sessionUserId) {
      setCurrentUser(null);
      setAuthLoading(false);
      return;
    }
    setAuthLoading(true);
    const unsub = authRepo.observeUserProfile(
      sessionUserId,
      (profile) => {
        setCurrentUser(profile);
        setAuthLoading(false);
        if (!profile) {
          authRepo.saveSessionUserId('');
          setSessionUserId('');
        }
      },
      (err) => {
        setAuthLoading(false);
        pushToast({ title: 'Ошибка подключения к Firestore', description: err.message, variant: 'error' });
      }
    );
    return unsub;
  }, [firebaseReady, sessionUserId, pushToast]);

  const activeRepoId = currentUser?.activeRepoId || currentUser?.repoIds?.[0] || '';

  const setSelectedFileName = useCallback(
    (name: string) => {
      setSelectedFileNameState(name);
      if (activeRepoId && name.trim()) {
        authRepo.saveLastFileForRepo(activeRepoId, name);
      }
    },
    [activeRepoId]
  );
  const selectedFileName = selectedFileNameState;

  // Keep known non-deleted file names in a ref for GitHub API rate-limit fallback
  useEffect(() => {
    knownLangFileNamesRef.current = langDocs
      .filter((d) => !d.deleted && d.fileName.trim().length > 0)
      .map((d) => d.fileName);
  }, [langDocs]);

  // 2. Fetch user's repository list when repoIds change
  const repoIdsKey = currentUser?.repoIds.join(',') || '';
  useEffect(() => {
    if (!firebaseReady || !currentUser || currentUser.repoIds.length === 0) {
      setUserRepos([]);
      return;
    }
    let cancelled = false;
    authRepo
      .fetchRepositoriesByIds(currentUser.repoIds)
      .then((list) => {
        if (!cancelled) setUserRepos(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [firebaseReady, currentUser?.id, repoIdsKey]);

  // 3. Observe active repository & all scoped collections
  useEffect(() => {
    seenTaskIdsRef.current = new Set();
    initialTasksLoadedRef.current = false;
    syncRequestIdRef.current += 1;
    autoRetriedWithLangDocsRef.current = '';
    stage1EntryCacheRef.current = createWorkspaceEntryCache();
    setGhFilesMap(new Map());
    setGhCommits([]);
    setSelectedFileNameState(activeRepoId ? authRepo.getLastFileForRepo(activeRepoId) : '');
    setSelectedFolderId(null);
    setActiveLineRange(null);
    setGitHubError(null);
    setGitHubWarning(null);
    setIsSyncingGitHub(false);

    if (!firebaseReady || !activeRepoId) {
      setRepoLoading(false);
      setActiveRepo(null);
      setMembers([]);
      setLangDocs([]);
      setStringEdits([]);
      setMetadataDocs([]);
      setVirtualFolders([]);
      setTasks([]);
      setGlossaryTerms([]);
      setCommitLogs([]);
      return;
    }

    setRepoLoading(true);
    let reportedFirestoreErr = false;
    const handleFirestoreError = (scope: string) => (err: Error) => {
      if (scope === 'repo') {
        setRepoLoading(false);
        setGitHubError(`Ошибка чтения репозитория из Firestore: ${err.message}`);
      }
      if (!reportedFirestoreErr) {
        reportedFirestoreErr = true;
        pushToast({
          title: 'Ошибка Firestore',
          description: err.message,
          variant: 'error',
        });
      }
    };

    const unsubs = [
      authRepo.observeRepository(
        activeRepoId,
        (repoDoc) => {
          setActiveRepo(repoDoc);
          setRepoLoading(false);
          if (!repoDoc) {
            setGitHubError('Проект не найден в Firestore. Выберите проект в разделе «Профиль».');
          }
        },
        handleFirestoreError('repo')
      ),
      authRepo.observeRepoMembers(activeRepoId, setMembers, handleFirestoreError('members')),
      teamRepo.observeLangFiles(activeRepoId, setLangDocs, handleFirestoreError('langFiles')),
      teamRepo.observeStringEdits(activeRepoId, setStringEdits, handleFirestoreError('stringEdits')),
      teamRepo.observeStringMetadata(
        activeRepoId,
        setMetadataDocs,
        handleFirestoreError('stringMetadata')
      ),
      teamRepo.observeVirtualFolders(
        activeRepoId,
        setVirtualFolders,
        handleFirestoreError('virtualFolders')
      ),
      teamRepo.observeTasks(activeRepoId, setTasks, handleFirestoreError('tasks')),
      teamRepo.observeGlossary(activeRepoId, setGlossaryTerms, handleFirestoreError('glossary')),
      teamRepo.observeCommitLogs(activeRepoId, setCommitLogs, handleFirestoreError('commitLogs')),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [firebaseReady, activeRepoId, pushToast]);

  // 4. Real-time browser & in-app notifications for newly assigned tasks
  useEffect(() => {
    if (!currentUser) return;
    const myActiveTasks = tasks.filter(
      (t) => t.assigneeId === currentUser.id && t.status === 'ACTIVE'
    );

    if (!initialTasksLoadedRef.current) {
      if (tasks.length > 0 || activeRepoId) {
        myActiveTasks.forEach((t) => seenTaskIdsRef.current.add(t.id));
        initialTasksLoadedRef.current = true;
      }
      return;
    }

    for (const task of myActiveTasks) {
      if (!seenTaskIdsRef.current.has(task.id)) {
        seenTaskIdsRef.current.add(task.id);
        const actionText = TASK_TYPE_NOTIFICATION_ACTION[task.taskType] || 'в работу';
        const rangeSuffix = hasTaskLineRange(task)
          ? ` (${formatTaskLineRange(task.lineStart, task.lineEnd).toLowerCase()})`
          : '';
        const title = `Новая задача ${actionText}: ${task.targetLabel}${rangeSuffix}`;
        const body = `От @${task.assignedByNickname}${task.comment ? ` — «${task.comment}»` : ''}`;
        incrementUnreadTaskAlerts();
        pushToast({
          title,
          description: body,
          variant: 'task',
          actionLabel: 'Открыть задачу',
          onAction: () => {
            window.location.hash = '#/team';
          },
        });
        sendBrowserNotification(title, body);
      }
    }
  }, [tasks, currentUser, activeRepoId, pushToast, sendBrowserNotification, incrementUnreadTaskAlerts]);

  // 5. GitHub fetch helper & auto-sync when repository settings load
  const refreshFromGitHub = useCallback(async () => {
    if (!activeRepo) return;
    const target = ghService.targetFromRepo(activeRepo);
    if (!target) {
      setGitHubError(
        'Некорректные настройки GitHub-репозитория (не указан owner/repo). Проверьте Профиль → Настройки репозитория.'
      );
      return;
    }
    const reqId = ++syncRequestIdRef.current;
    setIsSyncingGitHub(true);
    setGitHubError(null);
    setGitHubWarning(null);
    try {
      const [fetchRes, commits] = await Promise.all([
        ghService.fetchLangFilesFromGitHubWithDiagnostics(target, {
          knownFileNames: knownLangFileNamesRef.current,
        }),
        ghService.fetchRecentCommitsFromGitHub(target).catch(() => []),
      ]);
      if (reqId !== syncRequestIdRef.current) return;
      const nextMap = new Map<string, ParsedLocalizationFile>();
      for (const f of fetchRes.files) nextMap.set(f.fileName, f);
      setGhFilesMap(nextMap);
      setGhCommits(commits);
      setGitHubWarning(fetchRes.warning);
      setLastSyncedAt(Date.now());
    } catch (e) {
      if (reqId !== syncRequestIdRef.current) return;
      const msg = e instanceof Error ? e.message : 'Ошибка загрузки файлов из GitHub';
      setGitHubError(msg);
      pushToast({ title: 'Ошибка GitHub', description: msg, variant: 'error' });
    } finally {
      if (reqId === syncRequestIdRef.current) {
        setIsSyncingGitHub(false);
      }
    }
  }, [activeRepo, pushToast]);

  const resolvedTarget = useMemo(() => ghService.targetFromRepo(activeRepo), [activeRepo]);
  const repoSyncSignature = activeRepo
    ? `${activeRepo.id}|${activeRepo.githubRepoUrl}|${resolvedTarget?.owner ?? ''}/${resolvedTarget?.repo ?? ''}|${resolvedTarget?.branch ?? ''}|${resolvedTarget?.langFolder ?? ''}|${activeRepo.githubToken.trim()}`
    : '';

  useEffect(() => {
    if (!repoSyncSignature) return;
    void refreshFromGitHub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repoSyncSignature]);

  // If initial GitHub API listing failed (e.g. 403 rate limit) before Firestore langDocs arrived,
  // automatically retry once as soon as known file names become available for raw.githubusercontent.com fallback.
  useEffect(() => {
    if (
      !repoSyncSignature ||
      isSyncingGitHub ||
      ghFilesMap.size > 0 ||
      !gitHubError ||
      langDocs.length === 0
    ) {
      return;
    }
    if (autoRetriedWithLangDocsRef.current === repoSyncSignature) return;
    autoRetriedWithLangDocsRef.current = repoSyncSignature;
    void refreshFromGitHub();
  }, [repoSyncSignature, isSyncingGitHub, ghFilesMap.size, gitHubError, langDocs.length, refreshFromGitHub]);

  // 6. Compute Static Base Index (tag regexes + category clustering) ONCE per GitHub load/rule change
  const effectiveCategoryRules = useMemo(
    () => getEffectiveCategoryRules(activeRepo),
    [activeRepo?.categoryRules]
  );

  const staticBase = useMemo(
    () =>
      computeStaticBaseWorkspace({
        ghFilesMap,
        langDocs,
        referenceFileName: activeRepo?.referenceFileName ?? '',
        rules: effectiveCategoryRules,
      }),
    [ghFilesMap, langDocs, activeRepo?.referenceFileName, effectiveCategoryRules]
  );

  // 7. Compute Stage 1 Workspace incrementally (reuses unchanged entry objects & file arrays in O(1))
  const stage1 = useMemo(
    () =>
      computeWorkspaceStage1({
        repo: activeRepo,
        langDocs,
        edits: stringEdits,
        metadataDocs,
        virtualFolders,
        tasks,
        commitLogs,
        members,
        ghFilesMap,
        ghCommits,
        selectedFileName,
        staticBase,
        entryCache: stage1EntryCacheRef.current,
      }),
    [
      activeRepo,
      langDocs,
      stringEdits,
      metadataDocs,
      virtualFolders,
      tasks,
      commitLogs,
      members,
      ghFilesMap,
      ghCommits,
      selectedFileName,
      staticBase,
    ]
  );

  // Persist effective active file once project files load so reloading restores the exact same lang file
  useEffect(() => {
    if (!activeRepoId || ghFilesMap.size === 0 || !stage1.effectiveActiveFile) return;
    authRepo.saveLastFileForRepo(activeRepoId, stage1.effectiveActiveFile);
  }, [activeRepoId, ghFilesMap.size, stage1.effectiveActiveFile]);

  // Auto-reconcile current user's stored stats in Firestore with exact deduplicated per-project stats
  const lastReconciledSigRef = useRef<string>('');
  useEffect(() => {
    if (!activeRepoId || !currentUser || ghFilesMap.size === 0) return;
    const computed = stage1.memberStatsByUserId.get(currentUser.id);
    if (!computed) return;
    if (
      currentUser.stats.translatedCount === computed.translatedCount &&
      currentUser.stats.editedCount === computed.editedCount &&
      currentUser.stats.commitsCount === computed.commitsCount
    ) {
      return;
    }
    const sig = `${activeRepoId}|${currentUser.id}|${computed.translatedCount}|${computed.editedCount}|${computed.commitsCount}`;
    if (lastReconciledSigRef.current === sig) return;
    const timer = window.setTimeout(() => {
      lastReconciledSigRef.current = sig;
      void authRepo.setUserStats(currentUser.id, computed).catch(() => {});
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [activeRepoId, currentUser, ghFilesMap.size, stage1.memberStatsByUserId]);

  // Auto-sync task progress back to Firestore when live counts diverge
  useEffect(() => {
    if (!activeRepo || !currentUser || ghFilesMap.size === 0) return;
    const timer = window.setTimeout(() => {
      for (const tp of stage1.taskProgressList) {
        const expectedStatus = tp.isCompleted ? 'COMPLETED' : 'ACTIVE';
        if (
          tp.totalLines > 0 &&
          (tp.task.completedLines !== tp.completedLines ||
            tp.task.totalLines !== tp.totalLines ||
            tp.task.status !== expectedStatus)
        ) {
          void teamRepo
            .syncTaskProgress(tp.task.id, tp.completedLines, tp.totalLines, tp.isCompleted)
            .catch(() => {});
        }
      }
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [stage1.taskProgressList, activeRepo, currentUser, ghFilesMap.size]);

  const currentRole = useMemo(
    () => getUserRoleForRepo(currentUser, activeRepoId),
    [currentUser, activeRepoId]
  );

  const isOwnedByCurrentUser = useCallback(
    (ownerId: string, ownerNickname: string): boolean => {
      if (!currentUser) return false;
      const cleanId = ownerId.trim();
      if (cleanId) return cleanId === currentUser.id;
      return ownerNickname.trim().toLowerCase() === currentUser.nickname.trim().toLowerCase();
    },
    [currentUser]
  );

  const myPendingEdits = useMemo(
    () => stage1.pendingEdits.filter((e) => isOwnedByCurrentUser(e.editorUserId, e.editorNickname)),
    [stage1.pendingEdits, isOwnedByCurrentUser]
  );

  const teamPendingEdits = useMemo(
    () => stage1.pendingEdits.filter((e) => !isOwnedByCurrentUser(e.editorUserId, e.editorNickname)),
    [stage1.pendingEdits, isOwnedByCurrentUser]
  );

  const myQueuedDeletedFiles = useMemo(
    () =>
      stage1.queuedDeletedFiles.filter((f) => isOwnedByCurrentUser(f.deletedById, f.deletedByName)),
    [stage1.queuedDeletedFiles, isOwnedByCurrentUser]
  );

  const teamQueuedDeletedFiles = useMemo(
    () =>
      stage1.queuedDeletedFiles.filter(
        (f) => !isOwnedByCurrentUser(f.deletedById, f.deletedByName)
      ),
    [stage1.queuedDeletedFiles, isOwnedByCurrentUser]
  );

  // --- AUTH & REPO ACTIONS ---

  const login = useCallback(async (nickname: string, password: string) => {
    const profile = await authRepo.loginWithCredentials(nickname, password);
    setSessionUserId(profile.id);
    setCurrentUser(profile);
  }, []);

  const registerAdmin = useCallback(
    async (params: Parameters<typeof authRepo.registerAdminWithRepository>[0]) => {
      const { profile, repo } = await authRepo.registerAdminWithRepository(params);
      setSessionUserId(profile.id);
      setCurrentUser(profile);
      setActiveRepo(repo);
    },
    []
  );

  const registerMember = useCallback(
    async (params: Parameters<typeof authRepo.registerTranslatorByRepoUrl>[0]) => {
      const { profile, repo } = await authRepo.registerTranslatorByRepoUrl(params);
      setSessionUserId(profile.id);
      setCurrentUser(profile);
      setActiveRepo(repo);
    },
    []
  );

  const logout = useCallback(() => {
    authRepo.saveSessionUserId('');
    setSessionUserId('');
    setCurrentUser(null);
    setActiveRepo(null);
    setGhFilesMap(new Map());
  }, []);

  const switchRepo = useCallback(
    async (repoId: string) => {
      if (!currentUser || repoId === activeRepoId) return;
      const role = getUserRoleForRepo(currentUser, repoId);
      await authRepo.switchActiveRepo(currentUser.id, repoId, role);
      pushToast({ title: 'Репозиторий переключён', variant: 'info' });
    },
    [currentUser, activeRepoId, pushToast]
  );

  const joinRepoByUrl = useCallback(
    async (url: string) => {
      if (!currentUser) return;
      const repo = await authRepo.joinExistingRepoByUrl(currentUser.id, url);
      pushToast({ title: `Подключён проект «${repo.name}»`, variant: 'success' });
    },
    [currentUser, pushToast]
  );

  const connectNewRepo = useCallback(
    async (params: {
      projectName: string;
      githubRepoUrl: string;
      branch: string;
      langFolder: string;
      githubToken: string;
    }) => {
      if (!currentUser) return;
      const repo = await authRepo.connectNewRepoForUser({ userId: currentUser.id, ...params });
      pushToast({ title: `Проект «${repo.name}» создан`, variant: 'success' });
    },
    [currentUser, pushToast]
  );

  const saveRepoSettings = useCallback(
    async (params: {
      projectName: string;
      githubRepoUrl: string;
      branch: string;
      langFolder: string;
      githubToken: string;
    }) => {
      if (!activeRepo) return;
      await authRepo.updateRepositorySettings({ repoId: activeRepo.id, ...params });
      pushToast({ title: 'Настройки репозитория сохранены', variant: 'success' });
    },
    [activeRepo, pushToast]
  );

  const saveProfile = useCallback(
    async (params: {
      newNickname: string;
      avatarColor: string;
      avatarEmoji: string;
      statusText: string;
    }) => {
      if (!currentUser) return;
      await authRepo.updateProfileCustomization({ userId: currentUser.id, ...params });
      pushToast({ title: 'Профиль обновлён', variant: 'success' });
    },
    [currentUser, pushToast]
  );

  const changeMemberRole = useCallback(
    async (targetUserId: string, newRole: UserRole) => {
      if (!activeRepo) return;
      await authRepo.updateMemberRole(targetUserId, activeRepo.id, newRole);
      pushToast({ title: 'Роль участника обновлена', variant: 'success' });
    },
    [activeRepo, pushToast]
  );

  // --- TRANSLATION & METADATA ACTIONS ---

  const saveTranslation = useCallback(
    async (entry: MergedLocalizationEntry, newTranslation: string) => {
      if (!activeRepo || !currentUser) return;
      const trimmedNew = newTranslation;
      if (trimmedNew === entry.currentTranslation && entry.isPendingDraft) return;
      if (trimmedNew === entry.gitCommittedValue && !entry.isPendingDraft) return;

      const wasEmpty = !entry.currentTranslation.trim();
      const isNowFilled = trimmedNew.trim().length > 0;
      const existingEdit = stringEdits.find(
        (e) => e.fileName === entry.fileName && e.entryKey === entry.key
      );
      const shouldSetFirstTranslator =
        !entry.technical &&
        wasEmpty &&
        isNowFilled &&
        (!existingEdit || !existingEdit.firstTranslatorUserId.trim());

      await teamRepo.saveStringEdit({
        repoId: activeRepo.id,
        fileName: entry.fileName,
        entryKey: entry.key,
        categoryId: entry.categoryId,
        originalValue: entry.originalText,
        previousValue: entry.gitCommittedValue,
        translatedValue: trimmedNew,
        profile: currentUser,
        setFirstTranslator: shouldSetFirstTranslator,
      });

      // Do NOT auto-clear needsEdit on save — flags are removed only manually or upon approval.
      // Stats are computed accurately from deduplicated unique project strings and auto-reconciled.
    },
    [activeRepo, currentUser, stringEdits]
  );

  const toggleTechnical = useCallback(
    async (entry: MergedLocalizationEntry) => {
      if (!activeRepo || !currentUser) return;
      const next = !entry.technical;
      await teamRepo.updateStringMetadata({
        repoId: activeRepo.id,
        fileName: entry.fileName,
        entryKey: entry.key,
        actor: currentUser,
        technical: next,
        needsEdit: next ? false : undefined,
        needsEditComment: next ? '' : undefined,
      });
      pushToast({
        title: next ? 'Помечено как техническая строка' : 'Снята пометка технической строки',
        description: entry.key,
        variant: 'info',
      });
    },
    [activeRepo, currentUser, pushToast]
  );

  const setEntryNeedsEdit = useCallback(
    async (entry: MergedLocalizationEntry, needsEdit: boolean, comment: string) => {
      if (!activeRepo || !currentUser) return;
      await teamRepo.updateStringMetadata({
        repoId: activeRepo.id,
        fileName: entry.fileName,
        entryKey: entry.key,
        actor: currentUser,
        needsEdit,
        needsEditComment: needsEdit ? comment : '',
        approved: needsEdit ? false : undefined,
      });
    },
    [activeRepo, currentUser]
  );

  const setEntryApproved = useCallback(
    async (entry: MergedLocalizationEntry, approved: boolean) => {
      if (!activeRepo || !currentUser) return;
      await teamRepo.updateStringMetadata({
        repoId: activeRepo.id,
        fileName: entry.fileName,
        entryKey: entry.key,
        actor: currentUser,
        approved,
        needsEdit: approved ? false : undefined,
        needsEditComment: approved ? '' : undefined,
      });
    },
    [activeRepo, currentUser]
  );

  const setEntryContextNote = useCallback(
    async (entry: MergedLocalizationEntry, note: string) => {
      if (!activeRepo || !currentUser) return;
      await teamRepo.updateStringMetadata({
        repoId: activeRepo.id,
        fileName: entry.fileName,
        entryKey: entry.key,
        actor: currentUser,
        contextNote: note,
      });
    },
    [activeRepo, currentUser]
  );

  const applyBatchContextNote = useCallback(
    async (entries: VirtualFolderEntryRef[], note: string) => {
      if (!activeRepo || !currentUser || entries.length === 0) return;
      await teamRepo.setBatchContextNote(activeRepo.id, entries, note, currentUser);
      pushToast({
        title: `Контекст задан для ${entries.length} строк`,
        variant: 'success',
      });
    },
    [activeRepo, currentUser, pushToast]
  );

  const applyBatchApproved = useCallback(
    async (entries: VirtualFolderEntryRef[], approved: boolean) => {
      if (!activeRepo || !currentUser || entries.length === 0) return;
      let eligible = entries;
      let skippedNeedsEdit = 0;
      if (approved) {
        eligible = entries.filter((ref) => {
          const item = stage1.entriesByCompositeId.get(`${ref.fileName}::${ref.entryKey}`);
          if (item?.needsEdit) {
            skippedNeedsEdit++;
            return false;
          }
          return true;
        });
      }
      if (eligible.length > 0) {
        await teamRepo.setBatchStringsApproved(activeRepo.id, eligible, approved, currentUser);
      }
      if (approved && skippedNeedsEdit > 0) {
        pushToast({
          title:
            eligible.length > 0
              ? `Утверждено строк: ${eligible.length}`
              : 'Утверждение пропущено',
          description: `Пропущено строк с флагом «На редактуру»: ${skippedNeedsEdit} (флаги сохранены)`,
          variant: eligible.length > 0 ? 'success' : 'warning',
        });
      } else {
        pushToast({
          title: approved
            ? `Утверждено строк: ${eligible.length}`
            : `Снято утверждение: ${eligible.length}`,
          variant: 'success',
        });
      }
    },
    [activeRepo, currentUser, stage1.entriesByCompositeId, pushToast]
  );

  const applyBatchTechnical = useCallback(
    async (entries: VirtualFolderEntryRef[], technical: boolean) => {
      if (!activeRepo || !currentUser || entries.length === 0) return;
      await teamRepo.setBatchStringsTechnical(activeRepo.id, entries, technical, currentUser);
      pushToast({
        title: technical
          ? `Помечено техническими: ${entries.length}`
          : `Снята метка «Тех.»: ${entries.length}`,
        variant: 'info',
      });
    },
    [activeRepo, currentUser, pushToast]
  );

  const applyBatchNeedsEdit = useCallback(
    async (entries: VirtualFolderEntryRef[], needsEdit: boolean, comment: string) => {
      if (!activeRepo || !currentUser || entries.length === 0) return;
      await teamRepo.setBatchStringsNeedsEdit(
        activeRepo.id,
        entries,
        needsEdit,
        comment,
        currentUser
      );
      pushToast({
        title: needsEdit
          ? `Отправлено на редактуру: ${entries.length}`
          : `Снят флаг редактуры: ${entries.length}`,
        description: needsEdit && comment.trim() ? comment.trim() : undefined,
        variant: needsEdit ? 'warning' : 'success',
      });
    },
    [activeRepo, currentUser, pushToast]
  );

  const applyBulkReplace = useCallback(
    async (items: BulkReplaceItem[]) => {
      if (!activeRepo || !currentUser || items.length === 0) return;
      await teamRepo.saveBatchStringEdits(activeRepo.id, items, currentUser);
      pushToast({
        title: `Массовая замена применена (${items.length} строк)`,
        description: 'Изменения добавлены в черновики перед коммитом в GitHub.',
        variant: 'success',
      });
    },
    [activeRepo, currentUser, pushToast]
  );

  // --- GIT COMMIT & ROLLBACK ---

  const publishPendingToGitHub = useCallback(
    async (commitTitle: string) => {
      if (!activeRepo || !currentUser) return;
      const target = ghService.targetFromRepo(activeRepo);
      if (!target) throw new Error('Репозиторий GitHub не настроен');

      // Publish strictly the current user's own pending edits and queued file deletions
      const pending = myPendingEdits;
      const deletedFiles = myQueuedDeletedFiles;
      if (pending.length === 0 && deletedFiles.length === 0) {
        throw new Error('У вас нет личных черновиков для публикации');
      }

      // Fetch fresh HEAD files from GitHub first so concurrent commits from teammates are preserved
      let freshFilesMap = ghFilesMap;
      try {
        const freshList = await ghService.fetchAllLangFilesFromGitHub(target);
        if (freshList.length > 0) {
          freshFilesMap = new Map(freshList.map((f) => [f.fileName, f]));
        }
      } catch {
        // Fallback to cached ghFilesMap if HEAD refresh fails
      }

      const editsByFile = new Map<string, StringEditDoc[]>();
      for (const e of pending) {
        const arr = editsByFile.get(e.fileName) ?? [];
        arr.push(e);
        editsByFile.set(e.fileName, arr);
      }

      const mutations: ghService.GitHubFileMutation[] = [];
      const summaries: ChangeSummaryItem[] = [];
      const authors: Array<{ nickname: string; color: string }> = [
        { nickname: currentUser.nickname, color: currentUser.avatarColor },
      ];

      for (const [fileName, fileEdits] of editsByFile.entries()) {
        const baseFile = freshFilesMap.get(fileName) ?? ghFilesMap.get(fileName);
        if (!baseFile) continue;
        const updatedEntries = new Map(baseFile.entries);
        for (const edit of fileEdits) {
          const headValue = baseFile.entries.get(edit.entryKey) ?? edit.previousValue;
          updatedEntries.set(edit.entryKey, edit.translatedValue);
          summaries.push({
            fileName,
            entryKey: edit.entryKey,
            author: edit.editorNickname || currentUser.nickname,
            oldValue: headValue,
            newValue: edit.translatedValue,
            action: 'edit',
          });
        }
        const serialized = serializeLocalizationFile(baseFile, updatedEntries);
        mutations.push({ fileName, content: serialized, encoding: baseFile.encoding });
      }

      for (const del of deletedFiles) {
        mutations.push({ fileName: del.fileName, content: null, encoding: del.encoding || 'UTF-8' });
        summaries.push({
          fileName: del.fileName,
          entryKey: '*',
          author: del.deletedByName || currentUser.nickname,
          oldValue: del.fileName,
          newValue: '',
          action: 'delete_file',
        });
      }

      const title =
        commitTitle.trim() ||
        `Обновление локализации (${pending.length} строк${deletedFiles.length > 0 ? `, удалено файлов: ${deletedFiles.length}` : ''})`;

      const res = await ghService.publishAtomicCommit({
        target,
        commitTitle: title,
        contributorNicknames: [currentUser.nickname],
        mutations,
      });

      if (pending.length > 0) {
        await teamRepo.markEditsCommitted(
          pending.map((p) => p.id),
          res.commitSha
        );
      }
      for (const del of deletedFiles) {
        await teamRepo.finalizeDeletedFileAfterCommit(activeRepo.id, del.fileName);
      }

      await teamRepo.recordCommitLog({
        repoId: activeRepo.id,
        commitSha: res.commitSha,
        title,
        actionType: deletedFiles.length > 0 && pending.length === 0 ? 'delete_file' : 'commit',
        authors,
        changesCount: Math.max(1, pending.length + deletedFiles.length),
        summaries,
        createdById: currentUser.id,
      });

      await authRepo.incrementUserStat(currentUser.id, 'commitsCount', 1);
      setPrefillCommitMessage('');
      pushToast({
        title: `Коммит ${res.shortSha} опубликован в GitHub!`,
        description: title,
        variant: 'success',
      });
      await refreshFromGitHub();
    },
    [
      activeRepo,
      currentUser,
      myPendingEdits,
      myQueuedDeletedFiles,
      ghFilesMap,
      pushToast,
      refreshFromGitHub,
    ]
  );

  const revertSinglePendingEdit = useCallback(
    async (editId: string) => {
      const target = stage1.pendingEdits.find((e) => e.id === editId);
      if (target && !isOwnedByCurrentUser(target.editorUserId, target.editorNickname)) {
        pushToast({
          title: 'Нельзя отменить чужой черновик',
          description: `Эта правка принадлежит @${target.editorNickname}`,
          variant: 'warning',
        });
        return;
      }
      await teamRepo.revertPendingEdit(editId);
      pushToast({ title: 'Черновик отменён', variant: 'info' });
    },
    [stage1.pendingEdits, isOwnedByCurrentUser, pushToast]
  );

  const queueCommitRollback = useCallback(
    async (commit: GitCommitTimelineItem, selectedChanges: ChangeSummaryItem[] | null) => {
      if (!activeRepo || !currentUser) return 0;
      const requests = buildRollbackRequests({
        commit,
        selectedChanges,
        allCommittedEdits: stringEdits.filter((e) => e.status === 'committed'),
        entriesByCompositeId: stage1.entriesByCompositeId,
        rules: stage1.categoryRules,
      });
      if (requests.length === 0) {
        throw new Error('В выбранном коммите нет строк с сохранённым диффом для отката.');
      }
      await teamRepo.saveBatchRollbackEdits(activeRepo.id, requests, currentUser);
      setPrefillCommitMessage(
        selectedChanges
          ? `Откат ${requests.length} строк из коммита ${commit.shortSha}`
          : `Откат коммита ${commit.shortSha}: ${commit.title}`
      );
      pushToast({
        title: `Откат подготовлен (${requests.length} строк)`,
        description: 'Проверьте черновики и опубликуйте коммит в GitHub.',
        variant: 'success',
      });
      return requests.length;
    },
    [activeRepo, currentUser, stringEdits, stage1.entriesByCompositeId, stage1.categoryRules, pushToast]
  );

  // --- FOLDERS & VIRTUAL FOLDERS ---

  const setFolderApprovedState = useCallback(
    async (folderId: string, approved: boolean, isVirtual: boolean, virtualFolderId?: string) => {
      if (!activeRepo || !currentUser) return;
      const effectiveFolderId = isVirtual
        ? folderId
        : `${stage1.effectiveActiveFile}::${folderId}`;
      await teamRepo.setFolderApproved({
        repoId: activeRepo.id,
        folderId: effectiveFolderId,
        approved,
        isVirtual,
        virtualFolderId,
      });

      const targetEntries: MergedLocalizationEntry[] = isVirtual
        ? (virtualFolders.find((v) => v.id === virtualFolderId)?.entries ?? [])
            .map((ref) => stage1.entriesByCompositeId.get(`${ref.fileName}::${ref.entryKey}`))
            .filter((e): e is MergedLocalizationEntry => Boolean(e))
        : stage1.allEntriesForActiveFile.filter((e) => e.categoryId === folderId);

      const skippedNeedsEdit = approved ? targetEntries.filter((e) => e.needsEdit).length : 0;
      const eligibleRefs: VirtualFolderEntryRef[] = (
        approved ? targetEntries.filter((e) => !e.needsEdit) : targetEntries
      ).map((e) => ({ fileName: e.fileName, entryKey: e.key }));

      if (eligibleRefs.length > 0) {
        await teamRepo.setBatchStringsApproved(activeRepo.id, eligibleRefs, approved, currentUser);
      }

      pushToast({
        title: approved ? 'Папка утверждена' : 'Утверждение папки снято',
        description:
          approved && skippedNeedsEdit > 0
            ? `Пропущено строк «На редактуру»: ${skippedNeedsEdit} (флаги и комментарии сохранены)`
            : undefined,
        variant: 'success',
      });
    },
    [
      activeRepo,
      currentUser,
      stage1.effectiveActiveFile,
      stage1.entriesByCompositeId,
      stage1.allEntriesForActiveFile,
      virtualFolders,
      pushToast,
    ]
  );

  const createNewVirtualFolder = useCallback(
    async (params: {
      name: string;
      description: string;
      colorHex: string;
      entries: VirtualFolderEntryRef[];
    }) => {
      if (!activeRepo || !currentUser) return;
      await teamRepo.createVirtualFolder({
        repoId: activeRepo.id,
        ...params,
        actor: currentUser,
      });
      pushToast({ title: `Подборка «${params.name}» создана`, variant: 'success' });
    },
    [activeRepo, currentUser, pushToast]
  );

  const addToExistingVirtualFolder = useCallback(
    async (folderId: string, entries: VirtualFolderEntryRef[]) => {
      await teamRepo.addEntriesToVirtualFolder(folderId, entries);
      pushToast({ title: `Добавлено строк в подборку: ${entries.length}`, variant: 'success' });
    },
    [pushToast]
  );

  const removeVirtualFolder = useCallback(
    async (folderId: string) => {
      await teamRepo.deleteVirtualFolder(folderId);
      if (selectedFolderId === `vf::${folderId}`) setSelectedFolderId(null);
      pushToast({ title: 'Виртуальная папка удалена', variant: 'info' });
    },
    [selectedFolderId, pushToast]
  );

  const saveCategoryRules = useCallback(
    async (rules: CategoryRule[]) => {
      if (!activeRepo) return;
      await teamRepo.updateCategoryRules(activeRepo.id, rules);
      pushToast({ title: 'Правила папок сохранены', variant: 'success' });
    },
    [activeRepo, pushToast]
  );

  // --- FILE MANAGEMENT ---

  const uploadNewLangFile = useCallback(
    async (params: { file: File; displayTitle?: string; createTranslationCopy: boolean }) => {
      if (!activeRepo || !currentUser) return;
      const target = ghService.targetFromRepo(activeRepo);
      if (!target) throw new Error('Репозиторий GitHub не настроен');

      const buf = await params.file.arrayBuffer();
      const parsed = parseBytes(params.file.name, new Uint8Array(buf));
      if (!parsed.ok) throw new Error(parsed.message);
      const sourceFile = parsed.file;

      const mutations: ghService.GitHubFileMutation[] = [
        {
          fileName: sourceFile.fileName,
          content: sourceFile.rawContent,
          encoding: sourceFile.encoding,
        },
      ];

      let trFile: ParsedLocalizationFile | null = null;
      if (params.createTranslationCopy) {
        const trName = translationCopyFileNameFor(sourceFile.fileName);
        if (trName !== sourceFile.fileName) {
          trFile = createEmptyTranslationFile(sourceFile, trName);
          mutations.push({
            fileName: trFile.fileName,
            content: trFile.rawContent,
            encoding: trFile.encoding,
          });
        }
      }

      const title = trFile
        ? `Загрузка ${sourceFile.fileName} и шаблона ${trFile.fileName}`
        : `Загрузка файла локализации ${sourceFile.fileName}`;

      const commit = await ghService.publishAtomicCommit({
        target,
        commitTitle: title,
        contributorNicknames: [currentUser.nickname],
        mutations,
      });

      await teamRepo.upsertLangFileMetadata({
        repoId: activeRepo.id,
        fileName: sourceFile.fileName,
        format: sourceFile.format,
        encoding: sourceFile.encoding,
        gitSha: commit.updatedFileShas[sourceFile.fileName] || '',
        totalKeys: sourceFile.entries.size,
        translatedKeys: sourceFile.entries.size,
        createdById: currentUser.id,
        createdByName: currentUser.nickname,
      });

      if (trFile) {
        await teamRepo.upsertLangFileMetadata({
          repoId: activeRepo.id,
          fileName: trFile.fileName,
          format: trFile.format,
          encoding: trFile.encoding,
          gitSha: commit.updatedFileShas[trFile.fileName] || '',
          totalKeys: trFile.entries.size,
          translatedKeys: 0,
          createdById: currentUser.id,
          createdByName: currentUser.nickname,
        });
      }

      if (params.displayTitle?.trim()) {
        const titleUpdates: Record<string, string> = {
          [sourceFile.fileName]: params.displayTitle.trim(),
        };
        if (trFile) {
          titleUpdates[trFile.fileName] = `${params.displayTitle.trim()} (Перевод)`;
        }
        await teamRepo.updateFileTitles(activeRepo.id, titleUpdates);
      }

      await teamRepo.recordCommitLog({
        repoId: activeRepo.id,
        commitSha: commit.commitSha,
        title,
        actionType: 'add_file',
        authors: [{ nickname: currentUser.nickname, color: currentUser.avatarColor }],
        changesCount: mutations.length,
        summaries: mutations.map((m) => ({
          fileName: m.fileName,
          entryKey: '*',
          author: currentUser.nickname,
          oldValue: '',
          newValue: `${sourceFile.entries.size} ключей`,
          action: 'add_file',
        })),
        createdById: currentUser.id,
      });

      await authRepo.incrementUserStat(currentUser.id, 'commitsCount', 1);
      pushToast({
        title: `Файл ${sourceFile.fileName} загружен в GitHub`,
        description: trFile ? `Создана парная копия ${trFile.fileName}` : undefined,
        variant: 'success',
      });
      await refreshFromGitHub();
      setSelectedFileName(trFile ? trFile.fileName : sourceFile.fileName);
    },
    [activeRepo, currentUser, pushToast, refreshFromGitHub]
  );

  const buildFileMergePreview = useCallback(
    async (targetFileName: string, uploadedFile: File): Promise<FileUpdatePreview> => {
      const existing = ghFilesMap.get(targetFileName);
      if (!existing) throw new Error(`Файл ${targetFileName} не найден в проекте`);

      const buf = await uploadedFile.arrayBuffer();
      const parsed = parseBytes(uploadedFile.name, new Uint8Array(buf));
      if (!parsed.ok) throw new Error(parsed.message);

      const newKeys = new Map<string, string>();
      const conflictingTranslatedKeys = new Map<string, { existing: string; incoming: string }>();
      let unchangedCount = 0;

      for (const [k, incomingVal] of parsed.file.entries.entries()) {
        if (!existing.entries.has(k)) {
          newKeys.set(k, incomingVal);
        } else {
          const cur = existing.entries.get(k) ?? '';
          if (cur !== incomingVal && cur.trim().length > 0 && incomingVal.trim().length > 0) {
            conflictingTranslatedKeys.set(k, { existing: cur, incoming: incomingVal });
          } else {
            unchangedCount++;
          }
        }
      }

      return {
        sourceFileName: uploadedFile.name,
        encoding: parsed.file.encoding,
        newKeys,
        conflictingTranslatedKeys,
        unchangedCount,
      };
    },
    [ghFilesMap]
  );

  const applyFileKeyMerge = useCallback(
    async (targetFileName: string, uploadedFile: File, overwriteConflicts: boolean) => {
      if (!activeRepo || !currentUser) return;
      const target = ghService.targetFromRepo(activeRepo);
      if (!target) throw new Error('Репозиторий GitHub не настроен');

      const existing = ghFilesMap.get(targetFileName);
      if (!existing) throw new Error(`Файл ${targetFileName} не найден`);

      const preview = await buildFileMergePreview(targetFileName, uploadedFile);
      const mergedEntries = new Map(existing.entries);

      for (const [k, v] of preview.newKeys.entries()) {
        mergedEntries.set(k, v);
      }
      if (overwriteConflicts) {
        for (const [k, pair] of preview.conflictingTranslatedKeys.entries()) {
          mergedEntries.set(k, pair.incoming);
        }
      }

      const serialized = serializeLocalizationFile(existing, mergedEntries);
      const mutations: ghService.GitHubFileMutation[] = [
        { fileName: targetFileName, content: serialized, encoding: existing.encoding },
      ];

      // If this original file has a paired _tr file, also append new empty keys to the _tr copy!
      const pairedTrName = translationCopyFileNameFor(targetFileName);
      const pairedTrFile = pairedTrName !== targetFileName ? ghFilesMap.get(pairedTrName) : undefined;
      if (pairedTrFile && preview.newKeys.size > 0) {
        const mergedTr = new Map(pairedTrFile.entries);
        for (const k of preview.newKeys.keys()) {
          if (!mergedTr.has(k)) mergedTr.set(k, '');
        }
        mutations.push({
          fileName: pairedTrName,
          content: serializeLocalizationFile(pairedTrFile, mergedTr),
          encoding: pairedTrFile.encoding,
        });
      }

      const title = `Обновление ключей ${targetFileName} (+${preview.newKeys.size} новых)`;
      const commit = await ghService.publishAtomicCommit({
        target,
        commitTitle: title,
        contributorNicknames: [currentUser.nickname],
        mutations,
      });

      await teamRepo.recordCommitLog({
        repoId: activeRepo.id,
        commitSha: commit.commitSha,
        title,
        actionType: 'update_keys',
        authors: [{ nickname: currentUser.nickname, color: currentUser.avatarColor }],
        changesCount: preview.newKeys.size + (overwriteConflicts ? preview.conflictingTranslatedKeys.size : 0),
        summaries: [
          {
            fileName: targetFileName,
            entryKey: '*',
            author: currentUser.nickname,
            oldValue: `${existing.entries.size} ключей`,
            newValue: `${mergedEntries.size} ключей`,
            action: 'update_keys',
          },
        ],
        createdById: currentUser.id,
      });

      await authRepo.incrementUserStat(currentUser.id, 'commitsCount', 1);
      pushToast({
        title: `Ключи обновлены (+${preview.newKeys.size})`,
        description: pairedTrFile ? `Новые ключи также добавлены в ${pairedTrName}` : undefined,
        variant: 'success',
      });
      await refreshFromGitHub();
    },
    [activeRepo, currentUser, ghFilesMap, buildFileMergePreview, pushToast, refreshFromGitHub]
  );

  const setReferenceFile = useCallback(
    async (fileName: string) => {
      if (!activeRepo) return;
      await teamRepo.updateReferenceFileName(activeRepo.id, fileName);
      pushToast({ title: 'Эталонный файл оригинала обновлён', variant: 'info' });
    },
    [activeRepo, pushToast]
  );

  const saveFileTitle = useCallback(
    async (fileName: string, title: string) => {
      if (!activeRepo) return;
      await teamRepo.updateFileTitles(activeRepo.id, { [fileName]: title });
      pushToast({ title: 'Название файла сохранено', variant: 'success' });
    },
    [activeRepo, pushToast]
  );

  const setFileApprovedState = useCallback(
    async (fileName: string, approved: boolean) => {
      if (!activeRepo || !currentUser) return;
      await teamRepo.setFileApproved(activeRepo.id, fileName, approved, currentUser);
      const allFileEntries = stage1.entriesByFile.get(fileName) ?? [];
      const skippedNeedsEdit = approved ? allFileEntries.filter((e) => e.needsEdit).length : 0;
      const eligibleRefs: VirtualFolderEntryRef[] = (
        approved ? allFileEntries.filter((e) => !e.needsEdit) : allFileEntries
      ).map((e) => ({ fileName: e.fileName, entryKey: e.key }));
      if (eligibleRefs.length > 0) {
        await teamRepo.setBatchStringsApproved(activeRepo.id, eligibleRefs, approved, currentUser);
      }
      pushToast({
        title: approved ? 'Файл утверждён' : 'Утверждение файла снято',
        description:
          approved && skippedNeedsEdit > 0
            ? `Пропущено строк «На редактуру»: ${skippedNeedsEdit} (флаги сохранены)`
            : undefined,
        variant: 'success',
      });
    },
    [activeRepo, currentUser, stage1.entriesByFile, pushToast]
  );

  const setFileNeedsEditState = useCallback(
    async (fileName: string, needsEdit: boolean, comment: string) => {
      if (!activeRepo || !currentUser) return;
      await teamRepo.setFileNeedsEdit(activeRepo.id, fileName, needsEdit, comment, currentUser);
    },
    [activeRepo, currentUser]
  );

  const deleteLangFileQueued = useCallback(
    async (fileName: string) => {
      if (!activeRepo || !currentUser) return;
      const parsed = ghFilesMap.get(fileName);
      const summary = stage1.fileSummaries.find((f) => f.fileName === fileName);
      await teamRepo.queueFileDeletion({
        repoId: activeRepo.id,
        fileName,
        format: parsed?.format || summary?.format || 'lang',
        encoding: parsed?.encoding || summary?.encoding || 'UTF-8',
        gitSha: parsed?.gitSha || summary?.gitSha || '',
        totalKeys: summary?.totalKeys || parsed?.entries.size || 0,
        translatedKeys: summary?.translatedKeys || 0,
        backupContent: parsed?.rawContent || '',
        admin: currentUser,
      });
      pushToast({
        title: `Файл ${fileName} помечен на удаление`,
        description: 'Удаление применится в GitHub при следующем коммите.',
        variant: 'warning',
      });
    },
    [activeRepo, currentUser, ghFilesMap, stage1.fileSummaries, pushToast]
  );

  const restoreQueuedLangFile = useCallback(
    async (fileName: string) => {
      if (!activeRepo) return;
      await teamRepo.restoreDeletedFile(activeRepo.id, fileName);
      pushToast({ title: `Удаление ${fileName} отменено`, variant: 'success' });
    },
    [activeRepo, pushToast]
  );

  // --- TASKS & GLOSSARY ---

  const assignTask = useCallback(
    async (params: {
      assignee: UserProfile;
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
    }) => {
      if (!activeRepo || !currentUser) return;
      await teamRepo.createTask({
        repoId: activeRepo.id,
        assignedBy: currentUser,
        ...params,
      });
      const rangeText = formatTaskLineRange(params.lineStart || 0, params.lineEnd || 0);
      pushToast({
        title: `Задача назначена для @${params.assignee.nickname}`,
        description: rangeText ? `${params.targetLabel} • ${rangeText}` : params.targetLabel,
        variant: 'success',
      });
    },
    [activeRepo, currentUser, pushToast]
  );

  const removeTask = useCallback(
    async (taskId: string) => {
      await teamRepo.deleteTask(taskId);
      pushToast({ title: 'Задача удалена', variant: 'info' });
    },
    [pushToast]
  );

  const saveGlossaryTerm = useCallback(
    async (params: { existingId?: string; term: string; translation: string; description: string }) => {
      if (!activeRepo || !currentUser) return;
      await teamRepo.upsertGlossaryTerm({
        repoId: activeRepo.id,
        actor: currentUser,
        ...params,
      });
      pushToast({
        title: params.existingId ? 'Термин обновлён' : `Термин «${params.term}» добавлен`,
        variant: 'success',
      });
    },
    [activeRepo, currentUser, pushToast]
  );

  const removeGlossaryTerm = useCallback(
    async (termId: string) => {
      await teamRepo.deleteGlossaryTerm(termId);
      pushToast({ title: 'Термин удалён из глоссария', variant: 'info' });
    },
    [pushToast]
  );

  const guidelines = useMemo(
    () => activeRepo?.translatorGuidelines ?? [],
    [activeRepo?.translatorGuidelines]
  );

  const saveGuideline = useCallback(
    async (params: {
      existingId?: string;
      title: string;
      category: string;
      body: string;
      doExample: string;
      dontExample: string;
    }) => {
      if (!activeRepo || !currentUser) return;
      const cleanTitle = params.title.trim();
      if (!cleanTitle) throw new Error('Укажите заголовок правила');
      const now = Date.now();
      const id =
        params.existingId?.trim() ||
        `gl_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

      const nextCard: TranslatorGuideline = {
        id,
        title: cleanTitle.slice(0, 120),
        category: (params.category.trim() || 'Общее').slice(0, 40),
        body: params.body.trim().slice(0, 2000),
        doExample: params.doExample.trim().slice(0, 500),
        dontExample: params.dontExample.trim().slice(0, 500),
        updatedByNickname: currentUser.nickname,
        updatedAtMillis: now,
      };

      const existing = activeRepo.translatorGuidelines ?? [];
      const nextList = params.existingId
        ? existing.map((g) => (g.id === params.existingId ? nextCard : g))
        : [...existing, nextCard];

      await teamRepo.updateTranslatorGuidelines(activeRepo.id, nextList);
      pushToast({
        title: params.existingId ? 'Правило обновлено' : `Правило «${cleanTitle}» добавлено`,
        variant: 'success',
      });
    },
    [activeRepo, currentUser, pushToast]
  );

  const removeGuideline = useCallback(
    async (guidelineId: string) => {
      if (!activeRepo) return;
      const nextList = (activeRepo.translatorGuidelines ?? []).filter((g) => g.id !== guidelineId);
      await teamRepo.updateTranslatorGuidelines(activeRepo.id, nextList);
      pushToast({ title: 'Правило удалено из гайдлайнов', variant: 'info' });
    },
    [activeRepo, pushToast]
  );

  const recalculateTeamStats = useCallback(async () => {
    if (!activeRepo || ghFilesMap.size === 0) {
      pushToast({
        title: 'Сначала дождитесь загрузки файлов проекта',
        variant: 'warning',
      });
      return;
    }
    let updatedCount = 0;
    for (const member of members) {
      const computed = stage1.memberStatsByUserId.get(member.id) ?? {
        translatedCount: 0,
        editedCount: 0,
        commitsCount: 0,
      };
      if (
        member.stats.translatedCount !== computed.translatedCount ||
        member.stats.editedCount !== computed.editedCount ||
        member.stats.commitsCount !== computed.commitsCount
      ) {
        await authRepo.setUserStats(member.id, computed);
        updatedCount++;
      }
    }
    pushToast({
      title:
        updatedCount > 0
          ? `Статистика пересчитана (обновлено участников: ${updatedCount})`
          : 'Статистика команды уже актуальна',
      variant: 'success',
    });
  }, [activeRepo, ghFilesMap.size, members, stage1.memberStatsByUserId, pushToast]);

  const value: WorkspaceContextValue = {
    firebaseReady,
    authLoading,
    repoLoading,
    currentUser,
    activeRepo,
    userRepos,
    currentRole,
    members,
    glossaryTerms,
    guidelines,
    virtualFolders,
    langDocs,
    stringEdits,
    ghFilesMap,
    isSyncingGitHub,
    gitHubError,
    gitHubWarning,
    lastSyncedAt,
    stage1,
    myPendingEdits,
    teamPendingEdits,
    myQueuedDeletedFiles,
    teamQueuedDeletedFiles,
    selectedFileName,
    setSelectedFileName,
    selectedFolderId,
    setSelectedFolderId,
    activeLineRange,
    setActiveLineRange,
    clearActiveLineRange,
    prefillCommitMessage,
    setPrefillCommitMessage,
    login,
    registerAdmin,
    registerMember,
    logout,
    switchRepo,
    joinRepoByUrl,
    connectNewRepo,
    saveRepoSettings,
    saveProfile,
    changeMemberRole,
    refreshFromGitHub,
    publishPendingToGitHub,
    revertSinglePendingEdit,
    queueCommitRollback,
    saveTranslation,
    toggleTechnical,
    setEntryNeedsEdit,
    setEntryApproved,
    setEntryContextNote,
    applyBatchContextNote,
    applyBatchApproved,
    applyBatchTechnical,
    applyBatchNeedsEdit,
    applyBulkReplace,
    setFolderApprovedState,
    createNewVirtualFolder,
    addToExistingVirtualFolder,
    removeVirtualFolder,
    saveCategoryRules,
    uploadNewLangFile,
    buildFileMergePreview,
    applyFileKeyMerge,
    setReferenceFile,
    saveFileTitle,
    setFileApprovedState,
    setFileNeedsEditState,
    deleteLangFileQueued,
    restoreQueuedLangFile,
    assignTask,
    removeTask,
    saveGlossaryTerm,
    removeGlossaryTerm,
    saveGuideline,
    removeGuideline,
    recalculateTeamStats,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
};

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used within WorkspaceProvider');
  return ctx;
}
