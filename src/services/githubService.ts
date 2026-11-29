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

interface GitHubContentItem {
  name: string;
  path: string;
  sha: string;
  size: number;
  type: 'file' | 'dir' | string;
  content?: string;
  encoding?: string;
}

export function targetFromRepo(repo: RepositoryDoc | null): GitHubTarget | null {
  if (!repo) return null;
  const parsed = parseGitHubUrl(repo.githubRepoUrl);
  const owner = repo.owner || parsed?.owner || '';
  const repoName = repo.repo || parsed?.repo || '';
  if (!owner || !repoName) return null;
  return {
    owner,
    repo: repoName,
    branch: repo.branch || DEFAULT_BRANCH,
    langFolder: normalizeLangFolder(repo.langFolder),
    token: (repo.githubToken || '').trim(),
  };
}

function buildHeaders(token: string, jsonBody = false): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token && token !== 'YOUR_GITHUB_TOKEN_HERE') {
    headers.Authorization = `Bearer ${token}`;
  }
  if (jsonBody) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

function encodePathSegments(path: string): string {
  return path
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

function formatHttpError(prefix: string, status: number, target: GitHubTarget): string {
  if (status === 401) {
    return `${prefix} (401): Неверный или истекший GitHub-токен. Проверьте настройки репозитория.`;
  }
  if (status === 403) {
    return `${prefix} (403): Недостаточно прав токена или превышен лимит GitHub API.`;
  }
  if (status === 404) {
    return `${prefix} (404): Репозиторий ${target.owner}/${target.repo}, ветка ${target.branch} или путь ${target.langFolder}/ не найдены.`;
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

async function collectDirectoryFiles(
  target: GitHubTarget,
  repoPath: string,
  depth: number,
  out: GitHubContentItem[]
): Promise<void> {
  if (depth > 3) return;
  const url = `https://api.github.com/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}/contents/${encodePathSegments(repoPath)}?ref=${encodeURIComponent(target.branch)}`;
  const resp = await fetch(url, { headers: buildHeaders(target.token) });
  if (resp.status === 404) return;
  if (!resp.ok) {
    throw new Error(formatHttpError(`Не удалось загрузить папку ${repoPath}/`, resp.status, target));
  }
  const items = (await resp.json()) as GitHubContentItem[];
  if (!Array.isArray(items)) return;

  for (const item of items) {
    if (item.type === 'file' && isSupportedFile(item.name)) {
      out.push(item);
    } else if (item.type === 'dir') {
      await collectDirectoryFiles(target, item.path, depth + 1, out);
    }
  }
}

async function fetchBlobBytes(target: GitHubTarget, sha: string, name: string): Promise<Uint8Array> {
  const url = `https://api.github.com/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}/git/blobs/${encodeURIComponent(sha)}`;
  const resp = await fetch(url, { headers: buildHeaders(target.token) });
  if (!resp.ok) {
    throw new Error(formatHttpError(`Ошибка чтения blob ${name}`, resp.status, target));
  }
  const blob = (await resp.json()) as { content?: string; encoding?: string };
  if (!blob.content) return new Uint8Array(0);
  if (!blob.encoding || blob.encoding.toLowerCase() === 'base64') {
    return base64ToBytes(blob.content);
  }
  return new TextEncoder().encode(blob.content);
}

async function fetchRawFileBytes(target: GitHubTarget, item: GitHubContentItem): Promise<Uint8Array> {
  if (item.size > 900_000 && item.sha) {
    return fetchBlobBytes(target, item.sha, item.name);
  }
  const url = `https://api.github.com/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}/contents/${encodePathSegments(item.path)}?ref=${encodeURIComponent(target.branch)}`;
  const resp = await fetch(url, { headers: buildHeaders(target.token) });
  if (!resp.ok) {
    if (item.sha) return fetchBlobBytes(target, item.sha, item.name);
    throw new Error(formatHttpError(`Ошибка загрузки ${item.name}`, resp.status, target));
  }
  const body = (await resp.json()) as GitHubContentItem;
  if (body.content) {
    return base64ToBytes(body.content);
  }
  const sha = body.sha || item.sha;
  if (sha && item.size > 0) {
    return fetchBlobBytes(target, sha, item.name);
  }
  return new Uint8Array(0);
}

export async function fetchAllLangFilesFromGitHub(
  target: GitHubTarget
): Promise<ParsedLocalizationFile[]> {
  const collected: GitHubContentItem[] = [];
  await collectDirectoryFiles(target, target.langFolder, 0, collected);

  const langPrefix = `${target.langFolder}/`;
  const results = await Promise.all(
    collected.map(async (item): Promise<ParsedLocalizationFile | null> => {
      const relativeName = item.path.startsWith(langPrefix)
        ? item.path.slice(langPrefix.length)
        : item.name;
      const fallbackFmt = formatFromFileName(relativeName);
      if (!fallbackFmt) return null;

      try {
        const bytes = await fetchRawFileBytes(target, item);
        const parsed = parseBytes(relativeName, bytes, item.sha);
        if (parsed.ok) return parsed.file;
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
          parseWarning: e instanceof Error ? e.message : `Не удалось скачать ${relativeName}`,
        };
      }
    })
  );

  return results
    .filter((f): f is ParsedLocalizationFile => Boolean(f))
    .sort((a, b) => a.fileName.toLowerCase().localeCompare(b.fileName.toLowerCase()));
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
  if (!target.token) {
    throw new Error('GitHub-токен не настроен администратором в настройках репозитория.');
  }
  const bytes = encodeWithCharset(params.content, params.encoding);
  const b64 = bytesToBase64(bytes);
  const message =
    params.customCommitMessage?.trim() ||
    `Add ${target.langFolder}/${params.fileName} (Автор: @${params.authorNickname})`;

  const url = `https://api.github.com/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}/contents/${encodePathSegments(`${target.langFolder}/${params.fileName}`)}`;
  const resp = await fetch(url, {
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
  if (!target.token) {
    throw new Error(
      'GitHub-токен не задан. Администратор может указать его в Профиле -> Настройки репозитория.'
    );
  }
  if (mutations.length === 0) throw new Error('Нет изменений для публикации');

  const baseApi = `https://api.github.com/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}`;

  // 1. Get branch head commit SHA
  const refResp = await fetch(`${baseApi}/git/ref/heads/${encodePathSegments(target.branch)}`, {
    headers: buildHeaders(target.token),
  });
  if (!refResp.ok) {
    throw new Error(formatHttpError(`Ошибка получения ветки ${target.branch}`, refResp.status, target));
  }
  const refJson = (await refResp.json()) as { object: { sha: string } };
  const headCommitSha = refJson.object.sha;

  // 2. Get base tree SHA
  const commitResp = await fetch(`${baseApi}/git/commits/${headCommitSha}`, {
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
    const repoPath = `${target.langFolder}/${mutation.fileName}`;
    if (mutation.content === null) {
      treeItems.push({ path: repoPath, mode: '100644', type: 'blob', sha: null });
    } else {
      const bytes = encodeWithCharset(mutation.content, mutation.encoding);
      const b64 = bytesToBase64(bytes);
      const blobResp = await fetch(`${baseApi}/git/blobs`, {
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
  const newTreeResp = await fetch(`${baseApi}/git/trees`, {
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

  const newCommitResp = await fetch(`${baseApi}/git/commits`, {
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
  const patchResp = await fetch(`${baseApi}/git/refs/heads/${encodePathSegments(target.branch)}`, {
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
  const resp = await fetch(url, { headers: buildHeaders(target.token) });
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
