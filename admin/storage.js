import { landingFiles, landingImageKeys, normalizeLanding } from './reference/render.js';
import { css, fonts, pagePath, postPath, published, renderSite, seed, slugify } from './site.js';

export function openWorkspace() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('folio-static-cms:' + new URL('.', document.baseURI).pathname, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('workspace');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

export function readWorkspace(database) {
  return new Promise((resolve, reject) => {
    const request = database.transaction('workspace').objectStore('workspace').get('site');
    request.onsuccess = () => resolve(request.result ?? { revision: 0, state: structuredClone(seed) });
    request.onerror = () => reject(request.error);
  });
}

export function saveWorkspace(database, revision, state) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('workspace', 'readwrite');
    const store = transaction.objectStore('workspace');
    const previous = store.get('site');
    let failure;
    previous.onsuccess = () => {
      if ((previous.result?.revision ?? 0) !== revision) {
        failure = new Error('Another tab saved this workspace. Export a backup before reloading if you need to keep your changes.');
        transaction.abort();
      } else {
        store.put({ revision: revision + 1, state }, 'site');
      }
    };
    transaction.oncomplete = () => resolve(revision + 1);
    transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('The browser could not save the workspace.'));
  });
}

export const MAX_UPLOAD = 24 * 1024 * 1024;
export async function optimizeImage(file) {
  if (!['image/jpeg','image/png','image/webp','image/avif'].includes(file.type)) throw new Error('Choose a JPEG, PNG, WebP, or AVIF image.');
  if (file.size > MAX_UPLOAD) throw new Error('Choose an image under 24 MB.');
  let bitmap;
  try { bitmap = await createImageBitmap(file); }
  catch { throw new Error('The browser could not read this image.'); }
  const canvas = document.createElement('canvas');
  const originalWidth = bitmap.width;
  const originalHeight = bitmap.height;
  try {
    const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  } finally { bitmap.close(); }
  const converted = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', .82));
  if (converted?.type !== 'image/webp') throw new Error('This browser could not create an optimized WebP image.');
  const optimized = file.type === 'image/webp' && canvas.width === originalWidth && canvas.height === originalHeight && file.size < converted.size ? file : converted;
  const src = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(optimized);
  });
  return { id: crypto.randomUUID(), name: file.name.slice(0,140), src, size: optimized.size, originalSize: file.size, width: canvas.width, height: canvas.height };
}

export function fileSize(bytes) {
  return bytes < 1_000_000 ? Math.max(1, Math.round(bytes / 1000)) + ' KB' : (bytes / 1_000_000).toFixed(1) + ' MB';
}

export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function exportSite(state) {
  return zip(await siteFiles(state));
}

export async function siteFiles(state) {
  const files = new Map();
  for (const page of state.pages) files.set(pagePath(page), renderSite(state, 'page', page));
  files.set('blog.html', renderSite(state, 'blog'));
  files.set('styles.css', css(state.theme));
  const posts = published(state);
  for (const post of posts) files.set(postPath(post), renderSite(state, 'post', post));
  const referenced = new Set([...state.pages, ...posts].map(item => item.image).filter(Boolean));
  if (state.landing) for (const key of landingImageKeys) if (state.landing[key]) referenced.add(state.landing[key]);
  await Promise.all([...landingFiles.map(async path => {
    const response = await fetch(path);
    if (!response.ok) throw new Error('Could not include ' + path + ' in the export.');
    files.set(path, new Uint8Array(await response.arrayBuffer()));
  }), ...state.media.filter(asset => referenced.has(asset.id)).map(async asset => {
    const response = await fetch(asset.src);
    if (!response.ok) throw new Error('Could not include ' + asset.name + ' in the export.');
    files.set('media/' + asset.id + '.webp', new Uint8Array(await response.arrayBuffer()));
  })]);
  return files;
}

const crcTable = Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  return value;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff];
  return (crc ^ 0xffffffff) >>> 0;
}

function header(length, signature) {
  const view = new DataView(new ArrayBuffer(length));
  view.setUint32(0, signature, true);
  return view;
}

function zip(files) {
  const encoder = new TextEncoder();
  const local = [];
  const directory = [];
  let offset = 0;
  let directorySize = 0;
  for (const [path, value] of files) {
    const name = encoder.encode(path);
    const data = typeof value === 'string' ? encoder.encode(value) : value;
    const checksum = crc32(data);
    const entry = header(30, 0x04034b50);
    entry.setUint16(4, 20, true);
    entry.setUint16(12, 33, true);
    entry.setUint32(14, checksum, true);
    entry.setUint32(18, data.length, true);
    entry.setUint32(22, data.length, true);
    entry.setUint16(26, name.length, true);
    local.push(entry.buffer, name, data);
    const record = header(46, 0x02014b50);
    record.setUint16(4, 20, true);
    record.setUint16(6, 20, true);
    record.setUint16(14, 33, true);
    record.setUint32(16, checksum, true);
    record.setUint32(20, data.length, true);
    record.setUint32(24, data.length, true);
    record.setUint16(28, name.length, true);
    record.setUint32(42, offset, true);
    directory.push(record.buffer, name);
    offset += 30 + name.length + data.length;
    directorySize += 46 + name.length;
  }
  const end = header(22, 0x06054b50);
  end.setUint16(8, files.size, true);
  end.setUint16(10, files.size, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return new Blob([...local, ...directory, end.buffer], { type: 'application/zip' });
}

const pageFields = ['id','name','slug','eyebrow','headline','paragraph','button','buttonLink','image','alt','sectionTitle','sectionBody'];
const postFields = ['id','title','slug','date','excerpt','body','image','alt'];
const idPattern = /^[a-z0-9-]{1,80}$/;
const copyFields = (item, fields) => Object.fromEntries(fields.map(field => [field, item[field]]));

export function parseBackup(text) {
  const backup = JSON.parse(text);
  const state = backup?.state;
  const invalid = () => { throw new Error('Choose a valid VP CMS workspace backup.'); };
  const validText = (item, fields) => item && fields.every(field => typeof item[field] === 'string' && item[field].length <= 60000) && idPattern.test(item.id);
  const unique = (items, field) => new Set(items.map(item => item[field])).size === items.length;
  const validSlug = (slug) => Boolean(slug && slugify(slug) === slug);
  if (backup?.version !== 1 || !Array.isArray(state?.pages) || !Array.isArray(state?.posts) || !Array.isArray(state?.media)) invalid();
  if (state.pages.length > 200 || state.posts.length > 2000 || state.media.length > 1000) invalid();
  if (!state.pages.every(page => validText(page,pageFields) && (page.id === 'home' ? page.slug === '' : validSlug(page.slug) && !['index','blog'].includes(page.slug))) || !state.pages.some(page => page.id === 'home') || !unique(state.pages,'id') || !unique(state.pages,'slug')) invalid();
  const validPost = post => validText(post,postFields) && validSlug(post.slug) && /^\d{4}-\d{2}-\d{2}$/.test(post.date);
  if (!state.posts.every(post => validPost(post) && (post.status === 'draft' && post.live === null || post.status === 'published' && validPost(post.live) && post.live.id === post.id)) || !unique(state.posts,'id') || !unique(state.posts,'slug') || !unique(published(state),'slug')) invalid();
  if (!state.media.every(asset => validText(asset,['id','name']) && typeof asset.src === 'string' && Number.isSafeInteger(asset.size) && asset.size > 0 && (seed.media.some(sample => asset.id === sample.id && asset.src === sample.src) || /^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(asset.src))) || !unique(state.media,'id')) invalid();
  const assets = new Set(state.media.map(asset => asset.id));
  if ([...state.pages,...state.posts,...published(state)].some(item => item.image && !assets.has(item.image))) invalid();
  const theme = state.theme;
  if (!(theme && typeof theme.siteName === 'string' && theme.siteName.length <= 100 && Object.hasOwn(fonts,theme.headingFont) && Object.hasOwn(fonts,theme.bodyFont) && ['solid','outline'].includes(theme.buttonStyle) && ['background','text','brand','accent','buttonText'].every(key => typeof theme[key] === 'string' && /^#[a-f0-9]{6}$/i.test(theme[key])) && ['radius','bodySize'].every(key => Number.isInteger(theme[key])))) invalid();
  return {
    landing: normalizeLanding(state.landing, assets),
    pages: state.pages.map(page => copyFields(page,pageFields)),
    posts: state.posts.map(post => ({...copyFields(post,postFields), status:post.status, live:post.live && copyFields(post.live,postFields)})),
    media: state.media.map(asset => ({...copyFields(asset,['id','name','src','size']), ...Object.fromEntries(['originalSize','width','height'].filter(key => Number.isSafeInteger(asset[key]) && asset[key] > 0).map(key => [key,asset[key]]))})),
    theme: copyFields(theme,Object.keys(seed.theme)),
  };
}
