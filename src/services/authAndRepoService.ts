import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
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
import {
  DEFAULT_BRANCH,
  DEFAULT_UNIVERSAL_CATEGORY_RULES,
  type RepositoryDoc,
  type TranslatorGuideline,
  type UserProfile,
  type UserRole,
  type UserStats,
  getUserRoleForRepo,
  normalizeLangFolder,
  normalizeRole,
  parseGitHubUrl,
} from '../types/models';
import { buildRepoDocId, sha256Hex } from '../utils/crypto';

const SESSION_USER_ID_KEY = 'mobiletranslit_session_user_id';
const LAST_FILE_BY_REPO_KEY = 'mt_last_file_by_repo';

export function getSavedSessionUserId(): string {
  try {
    return localStorage.getItem(SESSION_USER_ID_KEY) || '';
  } catch {
    return '';
  }
}

export function saveSessionUserId(userId: string): void {
  try {
    if (userId) localStorage.setItem(SESSION_USER_ID_KEY, userId);
    else localStorage.removeItem(SESSION_USER_ID_KEY);
  } catch {
    // Ignore storage errors in private mode
  }
}

export function getLastFileForRepo(repoId: string): string {
  if (!repoId) return '';
  try {
    const raw = localStorage.getItem(LAST_FILE_BY_REPO_KEY);
    if (!raw) return '';
    const map = JSON.parse(raw) as Record<string, unknown>;
    return typeof map[repoId] === 'string' ? map[repoId] : '';
  } catch {
    return '';
  }
}

export function saveLastFileForRepo(repoId: string, fileName: string): void {
  if (!repoId || !fileName.trim()) return;
  try {
    const raw = localStorage.getItem(LAST_FILE_BY_REPO_KEY);
    const map: Record<string, string> = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[repoId] = fileName.trim();
    localStorage.setItem(LAST_FILE_BY_REPO_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors in private mode
  }
}

function sanitizeHexColor(hex: string): string {
  const t = hex.trim();
  return t.startsWith('#') && t.length >= 7 && t.length <= 9 ? t : '#38BDF8';
}

function mapUserDoc(docId: string, data: Record<string, unknown>): UserProfile {
  const rawStats = (data.stats as Record<string, unknown> | undefined) ?? {};
  const rawRoles = (data.repoRoles as Record<string, string> | undefined) ?? {};
  const normalizedRoles: Record<string, UserRole> = {};
  for (const [k, v] of Object.entries(rawRoles)) {
    normalizedRoles[k] = normalizeRole(v);
  }
  return {
    docId,
    id: String(data.id || docId),
    nickname: String(data.nickname || ''),
    nicknameLower: String(data.nicknameLower || ''),
    passwordHash: String(data.passwordHash || ''),
    activeRepoId: String(data.activeRepoId || ''),
    repoIds: Array.isArray(data.repoIds) ? data.repoIds.map(String) : [],
    repoRoles: normalizedRoles,
    role: normalizeRole(String(data.role || 'TRANSLATOR')),
    avatarColor: String(data.avatarColor || '#38BDF8'),
    avatarEmoji: String(data.avatarEmoji || '🦊'),
    statusText: String(data.statusText || ''),
    stats: {
      translatedCount: Number(rawStats.translatedCount || 0),
      editedCount: Number(rawStats.editedCount || 0),
      commitsCount: Number(rawStats.commitsCount || 0),
    },
    createdAt: (data.createdAt as UserProfile['createdAt']) ?? null,
    updatedAt: (data.updatedAt as UserProfile['updatedAt']) ?? null,
  };
}

function mapRepoDoc(docId: string, data: Record<string, unknown>): RepositoryDoc {
  const rawRules = Array.isArray(data.categoryRules) ? data.categoryRules : [];
  const parsedRules = rawRules
    .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
    .map((r) => ({
      id: String(r.id || ''),
      prefix: String(r.prefix || ''),
      label: String(r.label || ''),
      iconKey: String(r.iconKey || 'folder'),
    }));

  const rawTitles = (data.fileTitles as Record<string, unknown> | undefined) ?? {};
  const fileTitles: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawTitles)) {
    if (k && typeof v === 'string' && v.trim()) fileTitles[k] = v;
  }

  const rawGuidelines = Array.isArray(data.translatorGuidelines) ? data.translatorGuidelines : [];
  const translatorGuidelines: TranslatorGuideline[] = rawGuidelines
    .filter((g): g is Record<string, unknown> => Boolean(g && typeof g === 'object'))
    .map((g) => ({
      id: String(g.id || '').trim(),
      title: String(g.title || '').trim(),
      category: String(g.category || 'Общее').trim() || 'Общее',
      body: String(g.body || '').trim(),
      doExample: String(g.doExample || '').trim(),
      dontExample: String(g.dontExample || '').trim(),
      updatedByNickname: String(g.updatedByNickname || '').trim(),
      updatedAtMillis: Number(g.updatedAtMillis || 0),
    }))
    .filter((g) => g.id.length > 0 && g.title.length > 0);

  return {
    id: docId,
    name: String(data.name || ''),
    githubRepoUrl: String(data.githubRepoUrl || ''),
    normalizedUrl: String(data.normalizedUrl || ''),
    owner: String(data.owner || ''),
    repo: String(data.repo || ''),
    branch: String(data.branch || DEFAULT_BRANCH),
    langFolder: String(data.langFolder || 'lang'),
    githubToken: String(data.githubToken || ''),
    adminUserId: String(data.adminUserId || ''),
    referenceFileName: String(data.referenceFileName || ''),
    categoryRules: parsedRules,
    fileTitles,
    approvedFolderIds: Array.isArray(data.approvedFolderIds)
      ? data.approvedFolderIds.map(String)
      : [],
    translatorGuidelines,
    createdAt: (data.createdAt as RepositoryDoc['createdAt']) ?? null,
    updatedAt: (data.updatedAt as RepositoryDoc['updatedAt']) ?? null,
  };
}

async function generateUniqueSixDigitUserId(): Promise<string> {
  const db = getDb();
  for (let i = 0; i < 15; i++) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    const candidate = String(100000 + (arr[0] % 900000));
    const snap = await getDoc(doc(db, 'users', candidate));
    if (!snap.exists()) return candidate;
  }
  return String(100000 + (Date.now() % 900000));
}

export async function loginWithCredentials(nickname: string, password: string): Promise<UserProfile> {
  const cleanNick = nickname.trim().replace(/^@/, '');
  if (cleanNick.length < 2) throw new Error('Введите корректный никнейм');
  if (password.length < 4) throw new Error('Введите пароль');

  const db = getDb();
  const q = query(
    collection(db, 'users'),
    where('nicknameLower', '==', cleanNick.toLowerCase()),
    limit(1)
  );
  const snap = await getDocs(q);
  const first = snap.docs[0];
  if (!first) throw new Error(`Аккаунт «${cleanNick}» не найден`);

  const profile = mapUserDoc(first.id, first.data());
  const expectedHash = await sha256Hex(password);
  if (profile.passwordHash !== expectedHash) {
    throw new Error('Неверный пароль');
  }
  saveSessionUserId(profile.id);
  return profile;
}

export async function registerAdminWithRepository(params: {
  nickname: string;
  password: string;
  projectName: string;
  githubRepoUrl: string;
  branch: string;
  langFolder: string;
  githubToken: string;
  avatarColor: string;
  avatarEmoji: string;
}): Promise<{ profile: UserProfile; repo: RepositoryDoc }> {
  const cleanNick = params.nickname.trim().replace(/^@/, '').slice(0, 32);
  if (cleanNick.length < 2) throw new Error('Никнейм должен содержать минимум 2 символа');
  if (params.password.length < 6) throw new Error('Пароль должен содержать минимум 6 символов');

  const parsedRepo = parseGitHubUrl(params.githubRepoUrl);
  if (!parsedRepo) {
    throw new Error(
      'Укажите корректную ссылку на GitHub-репозиторий (например, https://github.com/owner/repo)'
    );
  }

  const db = getDb();
  const nickConflict = await getDocs(
    query(collection(db, 'users'), where('nicknameLower', '==', cleanNick.toLowerCase()), limit(1))
  );
  if (!nickConflict.empty) throw new Error(`Никнейм «${cleanNick}» уже занят`);

  const repoConflict = await getDocs(
    query(
      collection(db, 'repositories'),
      where('normalizedUrl', '==', parsedRepo.normalizedUrl),
      limit(1)
    )
  );
  if (!repoConflict.empty) {
    throw new Error(
      'Этот репозиторий уже подключён в базе. Используйте сценарий присоединения участника или войдите в существующий аккаунт.'
    );
  }

  const userId = await generateUniqueSixDigitUserId();
  const repoId = await buildRepoDocId(parsedRepo.owner, parsedRepo.repo);
  const passwordHash = await sha256Hex(params.password);
  const cleanBranch = (params.branch.trim() || DEFAULT_BRANCH).slice(0, 64);
  const cleanFolder = normalizeLangFolder(params.langFolder).slice(0, 64);
  const cleanProjectName = (params.projectName.trim() || `${parsedRepo.owner}/${parsedRepo.repo}`).slice(0, 64);
  const cleanToken = params.githubToken.trim().slice(0, 256);
  const safeColor = sanitizeHexColor(params.avatarColor);
  const safeEmoji = (params.avatarEmoji || '🦊').slice(0, 8);

  const repoPayload = {
    name: cleanProjectName,
    githubRepoUrl: parsedRepo.canonicalUrl,
    normalizedUrl: parsedRepo.normalizedUrl,
    owner: parsedRepo.owner,
    repo: parsedRepo.repo,
    branch: cleanBranch,
    langFolder: cleanFolder,
    githubToken: cleanToken,
    adminUserId: userId,
    referenceFileName: '',
    categoryRules: DEFAULT_UNIVERSAL_CATEGORY_RULES,
    fileTitles: {},
    approvedFolderIds: [],
    translatorGuidelines: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const userPayload = {
    id: userId,
    nickname: cleanNick,
    nicknameLower: cleanNick.toLowerCase(),
    passwordHash,
    activeRepoId: repoId,
    repoIds: [repoId],
    repoRoles: { [repoId]: 'ADMIN' },
    role: 'ADMIN',
    avatarColor: safeColor,
    avatarEmoji: safeEmoji,
    statusText: 'Владелец проекта',
    stats: { translatedCount: 0, editedCount: 0, commitsCount: 0 },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'repositories', repoId), repoPayload);
  batch.set(doc(db, 'users', userId), userPayload);
  await batch.commit();

  saveSessionUserId(userId);

  return {
    profile: mapUserDoc(userId, userPayload),
    repo: mapRepoDoc(repoId, repoPayload),
  };
}

export async function registerTranslatorByRepoUrl(params: {
  nickname: string;
  password: string;
  githubRepoUrl: string;
  avatarColor: string;
  avatarEmoji: string;
}): Promise<{ profile: UserProfile; repo: RepositoryDoc }> {
  const cleanNick = params.nickname.trim().replace(/^@/, '').slice(0, 32);
  if (cleanNick.length < 2) throw new Error('Никнейм должен содержать минимум 2 символа');
  if (params.password.length < 6) throw new Error('Пароль должен содержать минимум 6 символов');

  const parsedRepo = parseGitHubUrl(params.githubRepoUrl);
  if (!parsedRepo) {
    throw new Error(
      'Введите точную ссылку на GitHub-репозиторий (например, https://github.com/owner/repo)'
    );
  }

  const db = getDb();
  const repoSnap = await getDocs(
    query(
      collection(db, 'repositories'),
      where('normalizedUrl', '==', parsedRepo.normalizedUrl),
      limit(1)
    )
  );
  const repoDocSnap = repoSnap.docs[0];
  if (!repoDocSnap) {
    throw new Error(
      `Владелец проекта ещё не подключил репозиторий ${parsedRepo.owner}/${parsedRepo.repo}. Попросите администратора сначала настроить проект.`
    );
  }
  const repoDoc = mapRepoDoc(repoDocSnap.id, repoDocSnap.data());

  const nickConflict = await getDocs(
    query(collection(db, 'users'), where('nicknameLower', '==', cleanNick.toLowerCase()), limit(1))
  );
  if (!nickConflict.empty) throw new Error(`Никнейм «${cleanNick}» уже занят`);

  const userId = await generateUniqueSixDigitUserId();
  const passwordHash = await sha256Hex(params.password);
  const safeColor = sanitizeHexColor(params.avatarColor);
  const safeEmoji = (params.avatarEmoji || '🦊').slice(0, 8);

  const userPayload = {
    id: userId,
    nickname: cleanNick,
    nicknameLower: cleanNick.toLowerCase(),
    passwordHash,
    activeRepoId: repoDoc.id,
    repoIds: [repoDoc.id],
    repoRoles: { [repoDoc.id]: 'TRANSLATOR' },
    role: 'TRANSLATOR',
    avatarColor: safeColor,
    avatarEmoji: safeEmoji,
    statusText: '',
    stats: { translatedCount: 0, editedCount: 0, commitsCount: 0 },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await setDoc(doc(db, 'users', userId), userPayload);
  saveSessionUserId(userId);

  return {
    profile: mapUserDoc(userId, userPayload),
    repo: repoDoc,
  };
}

export async function joinExistingRepoByUrl(userId: string, githubRepoUrl: string): Promise<RepositoryDoc> {
  const parsedRepo = parseGitHubUrl(githubRepoUrl);
  if (!parsedRepo) throw new Error('Введите точную ссылку на GitHub-репозиторий');

  const db = getDb();
  const repoSnap = await getDocs(
    query(
      collection(db, 'repositories'),
      where('normalizedUrl', '==', parsedRepo.normalizedUrl),
      limit(1)
    )
  );
  const repoDocSnap = repoSnap.docs[0];
  if (!repoDocSnap) {
    throw new Error(`Владелец проекта ещё не настроил репозиторий ${parsedRepo.owner}/${parsedRepo.repo}.`);
  }
  const repoDoc = mapRepoDoc(repoDocSnap.id, repoDocSnap.data());

  const userRef = doc(db, 'users', userId);
  const userSnap = await getDoc(userRef);
  if (!userSnap.exists()) throw new Error('Профиль пользователя не найден');
  const profile = mapUserDoc(userSnap.id, userSnap.data());

  const updatedRepoIds = Array.from(new Set([...profile.repoIds, repoDoc.id]));
  const existingRole = profile.repoRoles[repoDoc.id];
  const effectiveRole: UserRole =
    existingRole || (repoDoc.adminUserId === userId ? 'ADMIN' : 'TRANSLATOR');

  await updateDoc(userRef, {
    activeRepoId: repoDoc.id,
    repoIds: updatedRepoIds,
    repoRoles: { ...profile.repoRoles, [repoDoc.id]: effectiveRole },
    role: effectiveRole,
    updatedAt: serverTimestamp(),
  });

  return repoDoc;
}

export async function connectNewRepoForUser(params: {
  userId: string;
  projectName: string;
  githubRepoUrl: string;
  branch: string;
  langFolder: string;
  githubToken: string;
}): Promise<RepositoryDoc> {
  const parsedRepo = parseGitHubUrl(params.githubRepoUrl);
  if (!parsedRepo) throw new Error('Укажите корректную ссылку на GitHub-репозиторий');

  const db = getDb();
  const existing = await getDocs(
    query(
      collection(db, 'repositories'),
      where('normalizedUrl', '==', parsedRepo.normalizedUrl),
      limit(1)
    )
  );
  if (!existing.empty) throw new Error('Этот репозиторий уже зарегистрирован в системе');

  const userRef = doc(db, 'users', params.userId);
  const userSnap = await getDoc(userRef);
  if (!userSnap.exists()) throw new Error('Профиль пользователя не найден');
  const profile = mapUserDoc(userSnap.id, userSnap.data());

  const repoId = await buildRepoDocId(parsedRepo.owner, parsedRepo.repo);
  const cleanBranch = (params.branch.trim() || DEFAULT_BRANCH).slice(0, 64);
  const cleanFolder = normalizeLangFolder(params.langFolder).slice(0, 64);
  const cleanProjectName = (params.projectName.trim() || `${parsedRepo.owner}/${parsedRepo.repo}`).slice(0, 64);
  const cleanToken = params.githubToken.trim().slice(0, 256);

  const repoPayload = {
    name: cleanProjectName,
    githubRepoUrl: parsedRepo.canonicalUrl,
    normalizedUrl: parsedRepo.normalizedUrl,
    owner: parsedRepo.owner,
    repo: parsedRepo.repo,
    branch: cleanBranch,
    langFolder: cleanFolder,
    githubToken: cleanToken,
    adminUserId: params.userId,
    referenceFileName: '',
    categoryRules: DEFAULT_UNIVERSAL_CATEGORY_RULES,
    fileTitles: {},
    approvedFolderIds: [],
    translatorGuidelines: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'repositories', repoId), repoPayload);
  batch.update(userRef, {
    activeRepoId: repoId,
    repoIds: Array.from(new Set([...profile.repoIds, repoId])),
    repoRoles: { ...profile.repoRoles, [repoId]: 'ADMIN' },
    role: 'ADMIN',
    updatedAt: serverTimestamp(),
  });
  await batch.commit();

  return mapRepoDoc(repoId, repoPayload);
}

export async function switchActiveRepo(userId: string, targetRepoId: string, role: UserRole): Promise<void> {
  const db = getDb();
  await updateDoc(doc(db, 'users', userId), {
    activeRepoId: targetRepoId,
    role,
    updatedAt: serverTimestamp(),
  });
}

export async function updateRepositorySettings(params: {
  repoId: string;
  projectName: string;
  githubRepoUrl: string;
  branch: string;
  langFolder: string;
  githubToken: string;
}): Promise<void> {
  const parsedRepo = parseGitHubUrl(params.githubRepoUrl);
  if (!parsedRepo) throw new Error('Укажите корректную ссылку на GitHub-репозиторий');

  const db = getDb();
  const updates: Record<string, unknown> = {
    name: (params.projectName.trim() || `${parsedRepo.owner}/${parsedRepo.repo}`).slice(0, 64),
    githubRepoUrl: parsedRepo.canonicalUrl,
    normalizedUrl: parsedRepo.normalizedUrl,
    owner: parsedRepo.owner,
    repo: parsedRepo.repo,
    branch: (params.branch.trim() || DEFAULT_BRANCH).slice(0, 64),
    langFolder: normalizeLangFolder(params.langFolder).slice(0, 64),
    updatedAt: serverTimestamp(),
  };
  if (params.githubToken.trim()) {
    updates.githubToken = params.githubToken.trim().slice(0, 256);
  }
  await updateDoc(doc(db, 'repositories', params.repoId), updates);
}

export async function updateProfileCustomization(params: {
  userId: string;
  newNickname: string;
  avatarColor: string;
  avatarEmoji: string;
  statusText: string;
}): Promise<void> {
  const cleanNick = params.newNickname.trim().replace(/^@/, '').slice(0, 32);
  if (cleanNick.length < 2) throw new Error('Никнейм должен содержать минимум 2 символа');

  const db = getDb();
  const conflict = await getDocs(
    query(collection(db, 'users'), where('nicknameLower', '==', cleanNick.toLowerCase()), limit(2))
  );
  if (conflict.docs.some((d) => d.id !== params.userId)) {
    throw new Error(`Никнейм «${cleanNick}» уже занят другим участником`);
  }

  await updateDoc(doc(db, 'users', params.userId), {
    nickname: cleanNick,
    nicknameLower: cleanNick.toLowerCase(),
    avatarColor: sanitizeHexColor(params.avatarColor),
    avatarEmoji: (params.avatarEmoji || '🦊').slice(0, 8),
    statusText: params.statusText.trim().slice(0, 80),
    updatedAt: serverTimestamp(),
  });
}

export async function updateMemberRole(
  targetUserId: string,
  repoId: string,
  newRole: UserRole
): Promise<void> {
  const db = getDb();
  const userRef = doc(db, 'users', targetUserId);
  const snap = await getDoc(userRef);
  if (!snap.exists()) throw new Error('Участник не найден');
  const profile = mapUserDoc(snap.id, snap.data());

  const updates: Record<string, unknown> = {
    repoRoles: { ...profile.repoRoles, [repoId]: newRole },
    updatedAt: serverTimestamp(),
  };
  if (profile.activeRepoId === repoId) {
    updates.role = newRole;
  }
  await updateDoc(userRef, updates);
}

export async function incrementUserStat(
  userId: string,
  statField: 'translatedCount' | 'editedCount' | 'commitsCount',
  delta = 1
): Promise<void> {
  if (!userId || delta === 0) return;
  const db = getDb();
  await updateDoc(doc(db, 'users', userId), {
    [`stats.${statField}`]: increment(delta),
    updatedAt: serverTimestamp(),
  });
}

export async function setUserStats(userId: string, stats: UserStats): Promise<void> {
  if (!userId) return;
  const db = getDb();
  await updateDoc(doc(db, 'users', userId), {
    stats: {
      translatedCount: Math.max(0, Math.floor(stats.translatedCount)),
      editedCount: Math.max(0, Math.floor(stats.editedCount)),
      commitsCount: Math.max(0, Math.floor(stats.commitsCount)),
    },
    updatedAt: serverTimestamp(),
  });
}

export function observeUserProfile(
  userId: string,
  onData: (profile: UserProfile | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!userId) {
    onData(null);
    return () => {};
  }
  const db = getDb();
  return onSnapshot(
    doc(db, 'users', userId),
    (snap) => {
      onData(snap.exists() ? mapUserDoc(snap.id, snap.data()) : null);
    },
    (err) => onError?.(err)
  );
}

export function observeRepository(
  repoId: string,
  onData: (repo: RepositoryDoc | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!repoId) {
    onData(null);
    return () => {};
  }
  const db = getDb();
  return onSnapshot(
    doc(db, 'repositories', repoId),
    (snap) => {
      onData(snap.exists() ? mapRepoDoc(snap.id, snap.data()) : null);
    },
    (err) => onError?.(err)
  );
}

export async function fetchRepositoriesByIds(repoIds: string[]): Promise<RepositoryDoc[]> {
  const unique = Array.from(new Set(repoIds.filter(Boolean))).slice(0, 20);
  if (unique.length === 0) return [];
  const db = getDb();
  const docs = await Promise.all(unique.map((id) => getDoc(doc(db, 'repositories', id))));
  return docs.filter((d) => d.exists()).map((d) => mapRepoDoc(d.id, d.data()!));
}

export function observeRepoMembers(
  repoId: string,
  onData: (members: UserProfile[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!repoId) {
    onData([]);
    return () => {};
  }
  const db = getDb();
  const q = query(collection(db, 'users'), where('repoIds', 'array-contains', repoId));
  return onSnapshot(
    q,
    (snap) => {
      const roleRank = (r: UserRole) => (r === 'ADMIN' ? 0 : r === 'ASSISTANT' ? 1 : 2);
      const list = snap.docs
        .map((d) => mapUserDoc(d.id, d.data()))
        .sort((a, b) => {
          const rd = roleRank(getUserRoleForRepo(a, repoId)) - roleRank(getUserRoleForRepo(b, repoId));
          if (rd !== 0) return rd;
          return a.nicknameLower.localeCompare(b.nicknameLower);
        });
      onData(list);
    },
    (err) => onError?.(err)
  );
}
