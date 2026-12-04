import {
  DEFAULT_BRANCH,
  type GitCommitTimelineItem,
  type ParsedLocalizationFile,
  type RepositoryDoc,
  SUPPORTED_EXTENSIONS,
  normalizeLangFolder,
  parseGitHubUrl,
} from '../types/models';
import {
  decodeWithAutoCharset,
  encodeWithCharset,
  formatFromFileName,
  parseBytes,
} from '../engines/localizationParser';

export interface GitHubTarget {
  owner: string;
  repo: string;
  branch: string;
  langFolder: string;
  token: string;
}

export interface GitHubFileMutation {
  fileName: string;
  content: string | null; // null deletes file in Git tree
  encoding: string;
}

export interface AtomicCommitResult {
  commitSha: string;
  shortSha: string;
  updatedFileShas: Record<string, string>;
}

export interface GitHubFetchResult {
  files: ParsedLocalizationFile[];
  warning: string | null;
}

interface GitHubContentItem {
  name: string;
  path: string;
  sha: string;
  size: number;
  type: 'file' | 'dir' | string;
  content?: string;
  encoding?: string;
  download_url?: string | null;
}

interface FetchSessionState {
  usedAnonymousFallback: boolean;
}

const REQUEST_TIMEOUT_MS = 25_000;
const FILE_DOWNLOAD_CONCURRENCY = 4;

export function hasUsableToken(token: string): boolean {
  const clean = token.trim();
  return Boolean(clean && clean !== 'YOUR_GITHUB_TOKEN_HERE');
}

export function targetFromRepo(repo: RepositoryDoc | null): GitHubTarget | null {
  if (!repo) return null;
  const parsed = parseGitHubUrl(repo.githubRepoUrl);
  const owner = (repo.owner || parsed?.owner || '').trim();
  const repoName = (repo.repo || parsed?.repo || '').trim();
  if (!owner || !repoName) return null;
  return {
    owner,
    repo: repoName,
    branch: (repo.branch || DEFAULT_BRANCH).trim() || DEFAULT_BRANCH,
    langFolder: normalizeLangFolder(repo.langFolder),
    token: (repo.githubToken || '').trim(),
  };
}

function isRootFolder(folder: string): boolean {
  const trimmed = folder.trim().replace(/^\/+|\/+$/g, '');
  return !trimmed || trimmed === '.';
}

function joinRepoPath(langFolder: string, fileName: string): string {
  const cleanFile = fileName.replace(/^\/+/, '');
  if (isRootFolder(langFolder)) return cleanFile;
  return `${langFolder.replace(/^\/+|\/+$/g, '')}/${cleanFile}`;
}

function buildHeaders(token: string, jsonBody = false): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (hasUsableToken(token)) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }
  if (jsonBody) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

function encodePathSegments(path: string): string {
  return path
    .split('/')
    .filter((seg) => seg.length > 0)
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

function buildContentsUrl(target: GitHubTarget, repoPath: string): string {
  const base = `https://api.github.com/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}/contents`;
  const encodedPath = isRootFolder(repoPath) ? '' : `/${encodePathSegments(repoPath)}`;
  return `${base}${encodedPath}?ref=${encodeURIComponent(target.branch)}`;
}

function buildRawGitHubUrl(target: GitHubTarget, repoPath: string): string {
  return `https://raw.githubusercontent.com/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}/${encodePathSegments(target.branch)}/${encodePathSegments(repoPath)}`;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      cache: 'no-store',
      ...init,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        'Превышено время ожидания ответа от GitHub (25 сек). Проверьте подключение к сети и повторите.'
      );
    }
    const detail = err instanceof Error ? err.message : 'Сетевая ошибка';
    throw new Error(`Не удалось подключиться к GitHub (${detail}). Проверьте интернет или VPN.`);
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchGitHubApiGet(
  url: string,
  target: GitHubTarget,
  state?: FetchSessionState
): Promise<Response> {
  const tokenToUse = state?.usedAnonymousFallback ? '' : target.token;
  const resp = await fetchWithTimeout(url, {
    method: 'GET',
    headers: buildHeaders(tokenToUse, false),
  });

  // If saved token expired/invalid (401) on a public repo, retry anonymously so reading still works
  if (resp.status === 401 && hasUsableToken(tokenToUse)) {
    const anonResp = await fetchWithTimeout(url, {
      method: 'GET',
      headers: buildHeaders('', false),
    });
    if (anonResp.ok) {
      if (state) state.usedAnonymousFallback = true;
      return anonResp;
    }
  }
  return resp;
}

function formatHttpError(prefix: string, status: number, target: GitHubTarget): string {
  if (status === 401) {
    return `${prefix} (401): Неверный или истекший GitHub-токен. Проверьте Профиль → Настройки репозитория.`;
  }
  if (status === 403) {
    return hasUsableToken(target.token)
      ? `${prefix} (403): Недостаточно прав GitHub-токена или превышен лимит GitHub API.`
      : `${prefix} (403): Превышен лимит GitHub API без токена (60 запросов/час). Укажите GitHub-токен в Профиле.`;
  }
  if (status === 404) {
    const folderDisplay = isRootFolder(target.langFolder) ? 'корень репозитория' : `${target.langFolder}/`;
    const privHint = hasUsableToken(target.token)
      ? ''
      : ' Если репозиторий приватный — укажите GitHub-токен в Профиле.';
    return `${prefix} (404): Репозиторий ${target.owner}/${target.repo}, ветка ${target.branch} или путь ${folderDisplay} не найдены.${privHint}`;
  }
  if (status === 409 || status === 422) {
    return `${prefix} (${status}): Ветка обновилась на GitHub — синхронизируйте файлы и повторите.`;
  }
  return `${prefix} (HTTP ${status})`;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[\r\n\s]/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function isSupportedFile(name: string): boolean {
  const dot = name.lastIndexOf('.');
  if (dot < 0) return false;
  return SUPPORTED_EXTENSIONS.has(name.slice(dot + 1).toLowerCase());
}

async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx]);
    }
  });
  await Promise.all(runners);
  return results;
}

class GitHubHttpError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function collectDirectoryFiles(
  target: GitHubTarget,
  repoPath: string,
  depth: number,
  out: GitHubContentItem[],
  state: FetchSessionState
): Promise<void> {
  if (depth > 3) return;
  const url = buildContentsUrl(target, repoPath);
  const resp = await fetchGitHubApiGet(url, target, state);
  if (resp.status === 404) {
    if (depth === 0) {
      throw new GitHubHttpError(
        formatHttpError(`Не удалось открыть папку ${repoPath || '/'}`, 404, target),
        404
      );
    }
    return;
  }
  if (!resp.ok) {
    throw new GitHubHttpError(
      formatHttpError(`Не удалось загрузить папку ${repoPath || '/'}`, resp.status, target),
      resp.status
    );
  }
  const items = (await resp.json()) as GitHubContentItem | GitHubContentItem[];
  if (!Array.isArray(items)) {
    if (items && items.type === 'file' && isSupportedFile(items.name)) {
      out.push(items);
    }
    return;
  }

  for (const item of items) {
    if (item.type === 'file' && isSupportedFile(item.name)) {
      out.push(item);
    } else if (item.type === 'dir') {
      await collectDirectoryFiles(target, item.path, depth + 1, out, state);
    }
  }
}

async function fetchBlobBytes(
  target: GitHubTarget,
  sha: string,
  name: string,
  state: FetchSessionState
): Promise<Uint8Array> {
  const url = `https://api.github.com/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}/git/blobs/${encodeURIComponent(sha)}`;
  const resp = await fetchGitHubApiGet(url, target, state);
  if (!resp.ok) {
    throw new GitHubHttpError(formatHttpError(`Ошибка чтения blob ${name}`, resp.status, target), resp.status);
  }
  const blob = (await resp.json()) as { content?: string; encoding?: string };
  if (!blob.content) return new Uint8Array(0);
  if (!blob.encoding || blob.encoding.toLowerCase() === 'base64') {
    return base64ToBytes(blob.content);
  }
  return new TextEncoder().encode(blob.content);
}

async function fetchFromRawUrl(rawUrl: string): Promise<Uint8Array | null> {
  try {
    // Plain GET with no custom headers or no-store cache mode so raw.githubusercontent.com allows simple CORS requests
    const resp = await fetchWithTimeout(rawUrl, { method: 'GET', cache: 'default' });
    if (!resp.ok) return null;
    const buf = await resp.arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

async function fetchRawFileBytes(
  target: GitHubTarget,
  item: GitHubContentItem,
  state: FetchSessionState
): Promise<Uint8Array> {
  const canUseAuthApi = hasUsableToken(target.token) && !state.usedAnonymousFallback;

  // Unauthenticated / anonymous fallback on public repo:
  // prefer download_url (raw.githubusercontent.com) first to avoid the strict 60 req/hr REST API limit.
  if (!canUseAuthApi && item.download_url) {
    const direct = await fetchFromRawUrl(item.download_url);
    if (direct !== null) return direct;
  }

  // Authenticated (5,000 req/hr) or fallback:
  // git/blobs/{sha} is exact-SHA fresh (zero CDN lag after commits) and handles >1 MB files in 1 request.
  if (item.sha) {
    try {
      return await fetchBlobBytes(target, item.sha, item.name, state);
    } catch (blobErr) {
      if (item.download_url) {
        const direct = await fetchFromRawUrl(item.download_url);
        if (direct !== null) return direct;
      }
      const rawFallback = await fetchFromRawUrl(buildRawGitHubUrl(target, item.path));
      if (rawFallback !== null) return rawFallback;
      throw blobErr;
    }
  }

  const url = buildContentsUrl(target, item.path);
  const resp = await fetchGitHubApiGet(url, target, state);
  if (!resp.ok) {
    if (item.download_url) {
      const direct = await fetchFromRawUrl(item.download_url);
      if (direct !== null) return direct;
    }
    const rawFallback = await fetchFromRawUrl(buildRawGitHubUrl(target, item.path));
    if (rawFallback !== null) return rawFallback;
    throw new GitHubHttpError(formatHttpError(`Ошибка загрузки ${item.name}`, resp.status, target), resp.status);
  }

  const body = (await resp.json()) as GitHubContentItem;
  if (body.content) {
    return base64ToBytes(body.content);
  }
  const sha = body.sha || item.sha;
  if (sha && item.size > 0) {
    return fetchBlobBytes(target, sha, item.name, state);
  }
  if (body.download_url) {
    const direct = await fetchFromRawUrl(body.download_url);
    if (direct !== null) return direct;
  }
  return new Uint8Array(0);
}

async function fetchKnownFilesViaRawFallback(
  target: GitHubTarget,
  knownFileNames: string[]
): Promise<ParsedLocalizationFile[]> {
  const uniqueNames = Array.from(
    new Set(knownFileNames.map((n) => n.trim()).filter((n) => n && isSupportedFile(n)))
  );
  if (uniqueNames.length === 0) return [];

  const fetched = await runWithConcurrency(uniqueNames, FILE_DOWNLOAD_CONCURRENCY, async (fileName) => {
    const fallbackFmt = formatFromFileName(fileName);
    if (!fallbackFmt) return null;
    const repoPath = joinRepoPath(target.langFolder, fileName);
    const bytes = await fetchFromRawUrl(buildRawGitHubUrl(target, repoPath));
    if (bytes === null) return null;
    const parsed = parseBytes(fileName, bytes, '');
    if (parsed.ok) return parsed.file;
    const decoded = decodeWithAutoCharset(bytes);
    return {
      fileName,
      format: fallbackFmt,
      encoding: decoded.charsetName,
      rawContent: decoded.text,
      entries: new Map<string, string>(),
      originalColumnMap: new Map<string, string>(),
      gitSha: '',
      dialect: 'KEY_VALUE_EQ' as const,
      csvDelimiter: ',',
      parseWarning: parsed.message,
    };
  });

  return fetched
    .filter((f): f is ParsedLocalizationFile => Boolean(f))
    .sort((a, b) => a.fileName.toLowerCase().localeCompare(b.fileName.toLowerCase()));
}

export async function fetchLangFilesFromGitHubWithDiagnostics(
  target: GitHubTarget,
  options?: { knownFileNames?: string[] }
): Promise<GitHubFetchResult> {
  const state: FetchSessionState = { usedAnonymousFallback: false };
  const collected: GitHubContentItem[] = [];

  try {
    await collectDirectoryFiles(target, target.langFolder, 0, collected, state);
  } catch (listErr) {
    // If REST API hit rate limit (403) or network/auth error on public repo and we know file names from Firestore,
    // fall back directly to raw.githubusercontent.com so translators can keep working uninterrupted.
    const known = options?.knownFileNames ?? [];
    if (known.length > 0) {
      const rawRecovered = await fetchKnownFilesViaRawFallback(target, known);
      if (rawRecovered.length > 0) {
        const reason = listErr instanceof Error ? listErr.message : 'ошибка GitHub API';
        return {
          files: rawRecovered,
          warning: `${reason} — файлы загружены напрямую через raw.githubusercontent.com.`,
        };
      }
    }
    throw listErr;
  }

  const langPrefix = isRootFolder(target.langFolder) ? '' : `${target.langFolder}/`;
  const downloadErrors: string[] = [];
  const parseWarnings: string[] = [];

  const results = await runWithConcurrency(
    collected,
    FILE_DOWNLOAD_CONCURRENCY,
    async (item): Promise<ParsedLocalizationFile | null> => {
      const relativeName =
        langPrefix && item.path.startsWith(langPrefix) ? item.path.slice(langPrefix.length) : item.name;
      const fallbackFmt = formatFromFileName(relativeName);
      if (!fallbackFmt) return null;

      try {
        const bytes = await fetchRawFileBytes(target, item, state);
        const parsed = parseBytes(relativeName, bytes, item.sha);
        if (parsed.ok) return parsed.file;
        parseWarnings.push(`${relativeName}: ${parsed.message}`);
        const decoded = decodeWithAutoCharset(bytes);
        return {
          fileName: relativeName,
          format: fallbackFmt,
          encoding: decoded.charsetName,
          rawContent: decoded.text,
          entries: new Map(),
          originalColumnMap: new Map(),
          gitSha: item.sha,
          dialect: 'KEY_VALUE_EQ',
          csvDelimiter: ',',
          parseWarning: parsed.message,
        };
      } catch (e) {
        const msg = e instanceof Error ? e.message : `Не удалось скачать ${relativeName}`;
        downloadErrors.push(msg);
        return {
          fileName: relativeName,
          format: fallbackFmt,
          encoding: 'UTF-8',
          rawContent: '',
          entries: new Map(),
          originalColumnMap: new Map(),
          gitSha: item.sha,
          dialect: 'KEY_VALUE_EQ',
          csvDelimiter: ',',
          parseWarning: msg,
        };
      }
    }
  );

  const files = results
    .filter((f): f is ParsedLocalizationFile => Boolean(f))
    .sort((a, b) => a.fileName.toLowerCase().localeCompare(b.fileName.toLowerCase()));

  // If every single file failed to download, surface the real error instead of silently showing empty files
  if (files.length > 0 && downloadErrors.length === files.length) {
    throw new Error(downloadErrors[0]);
  }

  const warnings: string[] = [];
  if (state.usedAnonymousFallback) {
    warnings.push(
      'Сохранённый GitHub-токен недействителен (401) — файлы загружены в режиме чтения. Обновите токен в Профиле для коммитов.'
    );
  }
  if (downloadErrors.length > 0) {
    warnings.push(`Не удалось скачать часть файлов (${downloadErrors.length}): ${downloadErrors[0]}`);
  } else if (parseWarnings.length > 0) {
    warnings.push(`Предупреждение разбора (${parseWarnings.length}): ${parseWarnings[0]}`);
  }

  return {
    files,
    warning: warnings.length > 0 ? warnings.join(' • ') : null,
  };
}

export async function fetchAllLangFilesFromGitHub(
  target: GitHubTarget,
  options?: { knownFileNames?: string[] }
): Promise<ParsedLocalizationFile[]> {
  const res = await fetchLangFilesFromGitHubWithDiagnostics(target, options);
  return res.files;
}

export async function createAndPushNewFile(params: {
  target: GitHubTarget;
  fileName: string;
  content: string;
  encoding: string;
  authorNickname: string;
  customCommitMessage?: string;
}): Promise<{ commitSha: string; fileSha: string }> {
  const { target } = params;
  if (!hasUsableToken(target.token)) {
    throw new Error('GitHub-токен не настроен администратором в настройках репозитория.');
  }
  const bytes = encodeWithCharset(params.content, params.encoding);
  const b64 = bytesToBase64(bytes);
  const repoPath = joinRepoPath(target.langFolder, params.fileName);
  const message =
    params.customCommitMessage?.trim() ||
    `Add ${repoPath} (Автор: @${params.authorNickname})`;

  const url = `https://api.github.com/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}/contents/${encodePathSegments(repoPath)}`;
  const resp = await fetchWithTimeout(url, {
    method: 'PUT',
    headers: buildHeaders(target.token, true),
    body: JSON.stringify({
      message,
      content: b64,
      branch: target.branch,
    }),
  });

  if (!resp.ok) {
    throw new Error(formatHttpError('Не удалось опубликовать файл в GitHub', resp.status, target));
  }
  const body = (await resp.json()) as { commit?: { sha?: string }; content?: { sha?: string } };
  return {
    commitSha: body.commit?.sha || '0000000',
    fileSha: body.content?.sha || '',
  };
}

export async function publishAtomicCommit(params: {
  target: GitHubTarget;
  commitTitle: string;
  contributorNicknames: string[];
  mutations: GitHubFileMutation[];
}): Promise<AtomicCommitResult> {
  const { target, mutations } = params;
  if (!hasUsableToken(target.token)) {
    throw new Error(
      'GitHub-токен не задан. Администратор может указать его в Профиле -> Настройки репозитория.'
    );
  }
  if (mutations.length === 0) throw new Error('Нет изменений для публикации');

  const baseApi = `https://api.github.com/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}`;

  // 1. Get branch head commit SHA
  const refResp = await fetchWithTimeout(`${baseApi}/git/ref/heads/${encodePathSegments(target.branch)}`, {
    headers: buildHeaders(target.token),
  });
  if (!refResp.ok) {
    throw new Error(formatHttpError(`Ошибка получения ветки ${target.branch}`, refResp.status, target));
  }
  const refJson = (await refResp.json()) as { object: { sha: string } };
  const headCommitSha = refJson.object.sha;

  // 2. Get base tree SHA
  const commitResp = await fetchWithTimeout(`${baseApi}/git/commits/${headCommitSha}`, {
    headers: buildHeaders(target.token),
  });
  if (!commitResp.ok) {
    throw new Error(formatHttpError('Ошибка чтения базового коммита', commitResp.status, target));
  }
  const commitJson = (await commitResp.json()) as { tree: { sha: string } };
  const baseTreeSha = commitJson.tree.sha;

  // 3. Create blobs & tree items
  const treeItems: Array<{ path: string; mode: string; type: string; sha: string | null }> = [];
  const updatedFileShas: Record<string, string> = {};

  for (const mutation of mutations) {
    const repoPath = joinRepoPath(target.langFolder, mutation.fileName);
    if (mutation.content === null) {
      treeItems.push({ path: repoPath, mode: '100644', type: 'blob', sha: null });
    } else {
      const bytes = encodeWithCharset(mutation.content, mutation.encoding);
      const b64 = bytesToBase64(bytes);
      const blobResp = await fetchWithTimeout(`${baseApi}/git/blobs`, {
        method: 'POST',
        headers: buildHeaders(target.token, true),
        body: JSON.stringify({ content: b64, encoding: 'base64' }),
      });
      if (!blobResp.ok) {
        throw new Error(formatHttpError(`Ошибка загрузки ${mutation.fileName}`, blobResp.status, target));
      }
      const blobJson = (await blobResp.json()) as { sha: string };
      updatedFileShas[mutation.fileName] = blobJson.sha;
      treeItems.push({ path: repoPath, mode: '100644', type: 'blob', sha: blobJson.sha });
    }
  }

  // 4. Create tree
  const newTreeResp = await fetchWithTimeout(`${baseApi}/git/trees`, {
    method: 'POST',
    headers: buildHeaders(target.token, true),
    body: JSON.stringify({ base_tree: baseTreeSha, tree: treeItems }),
  });
  if (!newTreeResp.ok) {
    throw new Error(formatHttpError('Ошибка сборки Git Tree', newTreeResp.status, target));
  }
  const newTreeJson = (await newTreeResp.json()) as { sha: string };

  // 5. Create commit
  const distinctNicks = Array.from(new Set(params.contributorNicknames.filter(Boolean)));
  const fullMessage =
    distinctNicks.length > 0
      ? `${params.commitTitle.trim()}\n\nУчастники перевода: ${distinctNicks.map((n) => `@${n}`).join(', ')}`
      : params.commitTitle.trim();

  const newCommitResp = await fetchWithTimeout(`${baseApi}/git/commits`, {
    method: 'POST',
    headers: buildHeaders(target.token, true),
    body: JSON.stringify({
      message: fullMessage,
      tree: newTreeJson.sha,
      parents: [headCommitSha],
    }),
  });
  if (!newCommitResp.ok) {
    throw new Error(formatHttpError('Ошибка создания коммита', newCommitResp.status, target));
  }
  const newCommitJson = (await newCommitResp.json()) as { sha: string };

  // 6. Update branch ref
  const patchResp = await fetchWithTimeout(`${baseApi}/git/refs/heads/${encodePathSegments(target.branch)}`, {
    method: 'PATCH',
    headers: buildHeaders(target.token, true),
    body: JSON.stringify({ sha: newCommitJson.sha, force: false }),
  });
  if (!patchResp.ok) {
    throw new Error(
      formatHttpError(`Конфликт обновления ветки ${target.branch}`, patchResp.status, target)
    );
  }

  return {
    commitSha: newCommitJson.sha,
    shortSha: newCommitJson.sha.slice(0, 7),
    updatedFileShas,
  };
}

export async function fetchRecentCommitsFromGitHub(
  target: GitHubTarget
): Promise<GitCommitTimelineItem[]> {
  const url = `https://api.github.com/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}/commits?sha=${encodeURIComponent(target.branch)}&per_page=25`;
  const resp = await fetchGitHubApiGet(url, target);
  if (!resp.ok) return [];
  const data = (await resp.json()) as Array<{
    sha: string;
    commit: { message: string; author?: { name?: string; date?: string } };
  }>;
  if (!Array.isArray(data)) return [];
  return data.map((item) => {
    const title = item.commit.message.split('\n')[0]?.trim() || 'Коммит';
    const millis = item.commit.author?.date ? Date.parse(item.commit.author.date) || 0 : 0;
    return {
      sha: item.sha,
      shortSha: item.sha.slice(0, 7),
      title,
      authorNicknames: [item.commit.author?.name || 'GitHub'],
      authorColors: ['#64748B'],
      timestampMillis: millis,
      actionType: 'commit',
      changesCount: 0,
      changes: [],
      fromGitHubOnly: true,
    };
  });
}
