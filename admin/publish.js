// Publishes the generated website straight to a GitHub repository with the
// Git Data API, so GitHub Pages serves the new version about a minute later.
const API = 'https://api.github.com';
const SETTINGS_KEY = 'vp-cms-publish';
export const publishDefaults = { repo: 'lulocreative/VP_cms_test', branch: 'main', token: '' };

export function loadPublishSettings() {
  try { return { ...publishDefaults, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }; }
  catch { return { ...publishDefaults }; }
}

export function savePublishSettings(settings) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); return true; }
  catch { return false; }
}

function problem(status, detail) {
  if (status === 401) return 'GitHub did not accept the token. Check that it is correct and has not expired.';
  if (status === 403) return 'The token is not allowed to change this repository. Give it Contents: Read and write access.';
  if (status === 404) return 'GitHub could not find the repository or branch, or the token has no access to it.';
  if (status === 409 || status === 422) return 'GitHub reported a conflict, probably another change was saved at the same time. Publish again.';
  return 'GitHub returned an error (' + status + ')' + (detail ? ': ' + detail : '.');
}

async function github(settings, method, path, body) {
  let response;
  try {
    response = await fetch(API + '/repos/' + settings.repo + path, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: 'Bearer ' + settings.token,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new Error('Could not reach GitHub. Check your connection and try again.');
  }
  if (!response.ok) {
    let detail = '';
    try { detail = (await response.json()).message ?? ''; } catch {}
    throw new Error(problem(response.status, detail));
  }
  return response.json();
}

const toBytes = value => typeof value === 'string' ? new TextEncoder().encode(value) : value;
const hex = buffer => Array.from(new Uint8Array(buffer), byte => byte.toString(16).padStart(2, '0')).join('');

async function blobSha(data) {
  const header = new TextEncoder().encode('blob ' + data.length + '\0');
  const full = new Uint8Array(header.length + data.length);
  full.set(header);
  full.set(data, header.length);
  return hex(await crypto.subtle.digest('SHA-1', full));
}

function base64(data) {
  let text = '';
  for (let index = 0; index < data.length; index += 0x8000) text += String.fromCharCode(...data.subarray(index, index + 0x8000));
  return btoa(text);
}

export async function publishSite(settings, files, progress = () => {}) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(settings.repo)) throw new Error('Enter the repository as owner/name.');
  progress('Connecting to GitHub…');
  const ref = await github(settings, 'GET', '/git/ref/heads/' + settings.branch);
  const head = ref.object.sha;
  const commit = await github(settings, 'GET', '/git/commits/' + head);
  const tree = await github(settings, 'GET', '/git/trees/' + commit.tree.sha + '?recursive=1');
  const current = new Map(tree.tree.filter(item => item.type === 'blob').map(item => [item.path, item.sha]));
  const changes = [];
  for (const [path, value] of files) {
    const data = toBytes(value);
    if (current.get(path) !== await blobSha(data)) changes.push([path, data]);
  }
  if (!changes.length) return { changed: 0 };
  const entries = [];
  for (const [index, [path, data]] of changes.entries()) {
    progress('Uploading ' + (index + 1) + ' of ' + changes.length + '…');
    const blob = await github(settings, 'POST', '/git/blobs', { content: base64(data), encoding: 'base64' });
    entries.push({ path, mode: '100644', type: 'blob', sha: blob.sha });
  }
  progress('Saving the new version…');
  const nextTree = await github(settings, 'POST', '/git/trees', { base_tree: commit.tree.sha, tree: entries });
  const next = await github(settings, 'POST', '/git/commits', { message: 'Publish website from VP CMS', tree: nextTree.sha, parents: [head] });
  await github(settings, 'PATCH', '/git/refs/heads/' + settings.branch, { sha: next.sha });
  return { changed: changes.length, commit: next.sha, paths: changes.map(([path]) => path) };
}
