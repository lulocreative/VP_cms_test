import { groups as landingGroups, landingImageKeys } from './reference/render.js';
import { dateLabel, esc, fonts, published, renderSite, seed, slugify } from './site.js';
import { download, exportSite, fileSize, openWorkspace, optimizeImage, parseBackup, readWorkspace, saveWorkspace, siteFiles } from './storage.js';
import { loadPublishSettings, publishSite, savePublishSettings } from './publish.js';

const icons = {
  pages:'<path d="M7 3h8l4 4v14H7z M15 3v5h4 M10 12h6 M10 16h6"/>',
  media:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9" r="1.5"/><path d="m5 18 5-5 3 3 3-4 3 4"/>',
  blog:'<path d="M4 5h7a3 3 0 0 1 3 3v12a3 3 0 0 0-3-3H4z M20 5h-3a3 3 0 0 0-3 3 M14 20a3 3 0 0 1 3-3h3V5"/>',
  styles:'<path d="M4 7h16 M4 17h16"/><circle cx="8" cy="7" r="2" fill="white"/><circle cx="16" cy="17" r="2" fill="white"/>',
  backup:'<path d="M4 7h16v13H4z M3 4h18v3H3z M9 11h6"/>',
  export:'<path d="M12 3v12m-4-4 4 4 4-4 M5 15v5h14v-5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  upload:'<path d="M12 16V4m-4 4 4-4 4 4 M5 15v5h14v-5"/>',
  desktop:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>',
  mobile:'<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
  expand:'<path d="M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5"/>',
  collapse:'<path d="M9 4v5H4 M15 4v5h5 M9 20v-5H4 M15 20v-5h5"/>',
  undo:'<path d="M9 14 4 9l5-5 M4 9h10a6 6 0 0 1 0 12h-3"/>',
  redo:'<path d="m15 14 5-5-5-5 M20 9H10a6 6 0 0 0 0 12h3"/>',
  publish:'<path d="M12 19V7m-5 5 5-5 5 5 M5 4h14"/>',
};
const icon = name => '<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' + icons[name] + '</svg>';
const $ = selector => document.querySelector(selector);
const main = $('#main');
const dialog = $('#dialog');
const navigation = $('#navigation');
const status = $('#save-status');
const sections = { pages:'Pages', media:'Media', blog:'Blog', styles:'Styles' };
const formatList = (items, value) => items.map(([key,label]) => '<option value="' + esc(key) + '"' + (key === value ? ' selected' : '') + '>' + esc(label) + '</option>').join('');
const pageOptions = () => state.pages.map(page => [page.id,page.name]);
const page = () => state.pages.find(item => item.id === pageId) ?? state.pages[0];
const post = () => state.posts.find(item => item.id === postId);
const today = () => new Date().toLocaleDateString('sv-SE');

let state;
let database;
let revision = 0;
let saveQueue = Promise.resolve();
let section = 'pages';
let pageId = 'home';
let postId = '';
let mobile = false;
let fullscreen = false;
let contentGroup = 'hero';
let previewObserver;
let toastTimer;
let previewTimer;
let pending = 0;
let saveError = '';
let uploadBusy = false;
let postDirty = false;

function notify(message) {
  $('#toast').textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('#toast').textContent = ''; }, 6500);
}

function updateStatus() {
  status.textContent = saveError ? 'Save failed' : pending ? 'Saving…' : postDirty ? 'Unsaved post' : 'Saved on this device';
  status.title = saveError;
}

// Undo history: each entry is the workspace as it was before a change.
// Quick edits to the same field are grouped into one step.
const undoStack = [];
const redoStack = [];
const HISTORY_LIMIT = 60;
let lastSaved = null;
let editKey = '';
let lastEditKey = '';
let lastEditTime = 0;

function updateHistoryButtons() {
  const undoButton = $('#undo');
  const redoButton = $('#redo');
  if (undoButton) undoButton.disabled = !undoStack.length;
  if (redoButton) redoButton.disabled = !redoStack.length;
}

function restore(from, to, label) {
  if (!from.length || dialog.open || publishBusy || uploadBusy || !guardPost()) return;
  to.push(lastSaved);
  state = from.pop();
  lastSaved = structuredClone(state);
  postDirty = false;
  if (!state.posts.some(item => item.id === postId)) postId = state.posts[0]?.id ?? '';
  if (!state.pages.some(item => item.id === pageId)) pageId = 'home';
  lastEditKey = '';
  persist(false);
  render();
  notify(label);
}

const undo = () => restore(undoStack, redoStack, 'Change undone.');
const redo = () => restore(redoStack, undoStack, 'Change redone.');

function persist(record = true) {
  const snapshot = structuredClone(state);
  if (record && lastSaved) {
    const now = Date.now();
    const grouped = editKey && editKey === lastEditKey && now - lastEditTime < 1200;
    if (!grouped) {
      undoStack.push(lastSaved);
      if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
    }
    redoStack.length = 0;
    lastEditKey = editKey;
    lastEditTime = now;
  }
  editKey = '';
  lastSaved = snapshot;
  updateHistoryButtons();
  pending++;
  updateStatus();
  saveQueue = saveQueue.then(async () => {
    try {
      revision = await saveWorkspace(database, revision, snapshot);
      saveError = '';
    } catch (error) {
      if (saveError !== error.message) notify(error.message);
      saveError = error.message;
    } finally {
      pending--;
      updateStatus();
    }
  });
}

function press(title, action, kind = 'secondary', glyph = '') {
  return '<button type="button" class="' + kind + '" data-action="' + action + '">' + (glyph ? icon(glyph) : '') + esc(title) + '</button>';
}

function heading(title, description, action = '') {
  return '<div class="section-head"><div><h1>' + esc(title) + '</h1><p>' + esc(description) + '</p></div>' + action + '</div>';
}

function field(label, name, value, options = {}) {
  const {type = 'text', rows, choices, hint, max = 180, required = false, min, limit} = options;
  const attributes = (required ? ' required' : '') + (hint ? ' aria-describedby="hint-' + name + '"' : '');
  const control = choices
    ? '<select name="' + name + '"' + attributes + '>' + formatList(choices,value) + '</select>'
    : rows
      ? '<textarea name="' + name + '" rows="' + rows + '" maxlength="' + max + '"' + attributes + '>' + esc(value) + '</textarea>'
      : '<input name="' + name + '" type="' + type + '" value="' + esc(value) + '"' + (type === 'text' ? ' maxlength="' + max + '"' : '') + (min === undefined ? '' : ' min="' + min + '" max="' + limit + '"') + attributes + '>';
  return '<label class="field"><span>' + esc(label) + '</span>' + control + (hint ? '<small id="hint-' + name + '">' + esc(hint) + '</small>' : '') + '</label>';
}

function imageRow(asset, fallback = 'No image selected') {
  if (!asset) return '<p class="note image-row">' + esc(fallback) + '</p>';
  const dimensions = asset.width ? asset.width + ' × ' + asset.height + ' · ' : '';
  const change = asset.originalSize && asset.originalSize !== asset.size ? ' · from ' + fileSize(asset.originalSize) : '';
  return '<div class="image-row"><img src="' + esc(asset.src) + '" alt=""><div><strong>' + esc(asset.name) + '</strong><small>' + dimensions + fileSize(asset.size) + ' WebP' + change + '</small></div></div>';
}

function previewPanel() {
  return '<section class="panel preview-panel' + (fullscreen ? ' fullscreen' : '') + '" aria-labelledby="preview-title"><div class="panel-head"><h2 id="preview-title">Live preview</h2><div class="preview-actions"><div class="segmented" aria-label="Preview width"><button type="button" data-action="desktop" aria-label="Desktop preview" aria-pressed="' + !mobile + '">' + icon('desktop') + '</button><button type="button" data-action="mobile" aria-label="Mobile preview" aria-pressed="' + mobile + '">' + icon('mobile') + '</button></div>' + fullscreenButton() + '</div></div><div class="frame-wrap' + (mobile ? ' mobile' : '') + '"><iframe id="preview" title="Website preview" sandbox="allow-scripts allow-same-origin"></iframe></div></section>';
}

function fullscreenButton() {
  return '<button type="button" class="icon-button" data-action="fullscreen" aria-pressed="' + fullscreen + '" aria-label="' + (fullscreen ? 'Exit full screen' : 'Full screen preview') + '" title="' + (fullscreen ? 'Exit full screen (Esc)' : 'Full screen preview') + '">' + icon(fullscreen ? 'collapse' : 'expand') + '</button>';
}

function toggleFullscreen(value = !fullscreen) {
  fullscreen = value;
  const panel = $('.preview-panel');
  panel?.classList.toggle('fullscreen', fullscreen);
  panel?.querySelector('[data-action=fullscreen]')?.replaceWith(Object.assign(document.createElement('template'), { innerHTML: fullscreenButton() }).content);
  document.body.classList.toggle('preview-open', fullscreen);
  setupPreviewSize();
  panel?.querySelector('[data-action=fullscreen]')?.focus();
}

function refreshPreview(debounce = false) {
  clearTimeout(previewTimer);
  const update = () => {
    const frame = $('#preview');
    if (frame) frame.srcdoc = renderSite(state, 'page', page(), { preview:true, section:section === 'pages' && page().id === 'home' ? contentGroup : '' });
  };
  if (debounce) previewTimer = setTimeout(update, 165);
  else update();
}

function renderLandingEditor() {
  const current = page();
  const selected = landingGroups.find(group => group.id === contentGroup);
  const selector = '<select id="page-picker" aria-label="Page to edit">' + formatList(pageOptions(), current.id) + '</select>';
  const fields = selected.fields.map(({key,label,kind}) => {
    const value = state.landing[key];
    if (kind === 'image') {
      const asset = state.media.find(item => item.id === value);
      return '<div class="landing-image"><div id="asset-' + key + '">' + imageRow(asset) + '</div>' +
        field(label,key,value,{choices:[['','No image'],...state.media.map(item => [item.id,item.name])]}) +
        '<button type="button" class="secondary" data-action="replace-image" data-field="' + key + '">' + icon('upload') + 'Upload & replace</button></div>';
    }
    if (kind === 'paragraph' || kind === 'guide') return field(label,key,value,{rows:3,max:6000,hint:kind === 'guide' ? 'Put the link text in square brackets.' : undefined});
    if (kind === 'headline') return field(label,key,value,{max:250,hint:'Text after | appears in the accent color.'});
    if (kind === 'price') return field(label,key,value,{type:'number',min:0,limit:9999999});
    return field(label,key,value,{max:key.endsWith('Alt') ? 300 : 180});
  }).join('');
  return heading('Pages','Edit your website content and see changes as you work.',press('New page','new-page','secondary','plus')) +
    '<div class="editor-grid"><section class="panel"><div class="panel-head"><h2>Page content</h2>' + selector + '</div><form id="landing-editor" class="panel-body">' +
    field('Website section','contentGroup',contentGroup,{choices:landingGroups.map(group => [group.id,group.label])}) +
    '<fieldset><h3>' + esc(selected.label) + '</h3>' + fields + '</fieldset><div class="form-footer"><div class="note">Homepage</div>' + press('Page settings','page-settings') + '</div></form></section>' +
    previewPanel() + '</div>';
}

function renderPages() {
  if (page().id === 'home' && state.landing) return renderLandingEditor();
  const current = page();
  const asset = state.media.find(item => item.id === current.image);
  const picker = '<select id="page-picker" aria-label="Page to edit">' + formatList(pageOptions(), current.id) + '</select>';
  const pageSettings = press('Page settings','page-settings','secondary');
  return heading('Pages','Edit your website content and see changes as you work.',press('New page','new-page','secondary','plus')) +
    '<div class="editor-grid"><section class="panel"><div class="panel-head"><h2>Page content</h2>' + picker + '</div><form id="page-editor" class="panel-body">' +
    '<fieldset><h3>Hero</h3>' +
    field('Eyebrow','eyebrow',current.eyebrow,{max:100}) +
    field('Headline','headline',current.headline) +
    field('Paragraph','paragraph',current.paragraph,{rows:3,max:2500}) +
    '<div class="two">' + field('Button label','button',current.button,{max:60}) +
    field('Button destination','buttonLink',current.buttonLink,{choices:[['blog','Journal'],...pageOptions()]}) + '</div></fieldset>' +
    '<fieldset><h3>Hero image</h3><div id="page-image-row">' + imageRow(asset) + '</div>' +
    field('Media library image','image',current.image,{choices:[['','No image'],...state.media.map(item => [item.id,item.name])]}) +
    field('Alternative text','alt',current.alt,{max:300}) +
    press('Upload & replace','replace-image','secondary','upload') + '</fieldset>' +
    '<fieldset><h3>Content section</h3>' + field('Section headline','sectionTitle',current.sectionTitle) +
    field('Section paragraph','sectionBody',current.sectionBody,{rows:3,max:10000}) + '</fieldset>' +
    '<div class="form-footer"><div class="note">' + (current.id === 'home' ? 'Homepage' : '/' + esc(current.slug) + '.html') + '</div>' + pageSettings + '</div></form></section>' +
    previewPanel() + '</div>';
}

function renderMedia() {
  const cards = state.media.map(asset => '<article class="panel media-item"><img src="' + esc(asset.src) + '" alt="" loading="lazy"><div class="panel-body"><div class="image-row"><div><strong>' + esc(asset.name) + '</strong><small>' + (asset.width ? asset.width + ' × ' + asset.height + ' · ' : '') + fileSize(asset.size) + ' WebP' + (asset.originalSize && asset.originalSize !== asset.size ? ' · from ' + fileSize(asset.originalSize) : '') + '</small></div><div class="row-actions"><button class="text-button" aria-label="Remove ' + esc(asset.name) + '" data-action="remove-media" data-id="' + esc(asset.id) + '">Remove</button></div></div></div></article>').join('');
  return heading('Media','Uploads are resized to 1,920 px on the longest edge and saved as WebP.',press('Upload images','upload','primary','upload')) +
    (cards ? '<div class="media-grid">' + cards + '</div>' : '<div class="panel empty">Upload an image to start your library.</div>');
}

function renderBlog() {
  const current = post();
  const rows = state.posts.map(item => '<div class="list-row" aria-current="' + (item.id === postId) + '"><div><strong>' + esc(item.title) + '</strong><small>' + esc(dateLabel(item.date)) + '</small></div><div class="row-actions"><span class="badge ' + item.status + '">' + (item.status === 'published' ? 'Published' : 'Draft') + '</span><button class="secondary" data-action="open-post" data-id="' + esc(item.id) + '">Edit</button></div></div>').join('');
  const editor = current ? '<div class="panel-head"><h2>Post editor</h2><span class="badge ' + current.status + '">' + (current.status === 'published' ? 'Published' : 'Draft') + '</span></div><form id="post-editor" class="panel-body">' +
    field('Title','title',current.title,{required:true}) +
    '<div class="two">' + field('URL slug','slug',current.slug,{max:76,required:true}) + field('Date','date',current.date,{type:'date',required:true}) + '</div>' +
    field('Excerpt','excerpt',current.excerpt,{rows:2,max:500}) +
    field('Post body','body',current.body,{rows:9,max:60000,hint:'Separate paragraphs with blank lines. Start a heading with ## or a list item with -.'}) +
    field('Cover image','image',current.image,{choices:[['','No image'],...state.media.map(item => [item.id,item.name])]}) +
    field('Alternative text','alt',current.alt,{max:300}) +
    '<div class="form-footer"><div class="row-actions">' + press('Delete','delete-post','text-button') + (current.status === 'published' ? press('Unpublish','unpublish-post','text-button') : '') + '</div><div class="row-actions"><button type="submit" name="intent" value="save" class="secondary">' + (current.status === 'published' ? 'Save edits' : 'Save draft') + '</button><button type="submit" name="intent" value="publish" class="primary">' + (current.status === 'published' ? 'Publish updates' : 'Publish') + '</button></div></div></form>'
    : '<div class="empty">Select a post to edit, or create a new one.</div>';
  return heading('Blog','Write drafts and choose which posts appear in your downloaded site.',press('New post','new-post','primary','plus')) +
    '<div class="blog-grid"><section class="panel"><div class="panel-head"><h2>All posts</h2><span class="note">' + state.posts.length + '</span></div>' + (rows || '<div class="empty">No posts yet.</div>') + '</section><section class="panel">' + editor + '</section></div>';
}

// The VitaePro brand palette. Each color setting offers only the brand
// colors that work in that role, so the site always stays on brand.
const brandColors = {
  '#007d8f':'Primary teal', '#a8dadb':'Light teal', '#006878':'Deep teal',
  '#d2f1c4':'Soft green', '#f7ead6':'Cream', '#4d9c5d':'Green', '#4e220f':'Brown',
  '#d2ee00':'Lime (CTA)', '#00ffb7':'Mint (CTA)',
  '#ddf4d2':'Pale green', '#f4fbf0':'Mist green', '#fffaf4':'Warm white',
  '#333333':'Soft black', '#1d1d1d':'Saturated black', '#0c212a':'Cold black',
  '#ffffff':'Bright white', '#fbfbfb':'Off white', '#f2f2f2':'Light gray',
};
const colorRoles = {
  background: ['#fffaf4','#ffffff','#fbfbfb','#f2f2f2','#f4fbf0','#ddf4d2','#d2f1c4','#f7ead6','#a8dadb'],
  text: ['#1d1d1d','#333333','#0c212a','#006878','#4e220f'],
  brand: ['#006878','#007d8f','#0c212a','#4d9c5d','#4e220f','#333333'],
  accent: ['#d2ee00','#00ffb7','#007d8f','#006878','#4d9c5d','#a8dadb','#ffffff'],
  buttonText: ['#006878','#0c212a','#1d1d1d','#007d8f','#4e220f','#ffffff'],
};
const colorLabel = value => brandColors[value.toLowerCase()] ? brandColors[value.toLowerCase()] + ' · ' + value.toUpperCase() : 'Not a brand color · ' + value.toUpperCase() + '. Pick one above';

function colorField(label,name,value) {
  const current = value.toLowerCase();
  const swatches = colorRoles[name].map(color => '<label class="swatch" title="' + esc(brandColors[color] + ' ' + color.toUpperCase()) + '"><input type="radio" name="' + name + '" value="' + color + '"' + (color === current ? ' checked' : '') + ' aria-label="' + esc(brandColors[color]) + '"><span style="background:' + color + '"></span></label>').join('');
  return '<fieldset class="field swatch-field"><legend>' + label + '</legend><div class="swatches">' + swatches + '</div><output class="swatch-name' + (brandColors[current] ? '' : ' off-brand') + '">' + esc(colorLabel(value)) + '</output></fieldset>';
}

function renderStyles() {
  const theme = state.theme;
  const fontOptions = Object.keys(fonts).map(font => [font,font === 'Original' ? 'Original site font' : font]);
  return heading('Styles','Set the typography, colors, and button styles across your site.',press('Reset styles','reset-styles','secondary')) +
    '<div class="editor-grid"><section class="panel"><div class="panel-head"><h2>Theme settings</h2></div><form id="theme-editor" class="panel-body"><fieldset><h3>Site identity</h3>' +
    field('Website name','siteName',theme.siteName,{max:100}) +
    '</fieldset><fieldset><h3>Typography</h3>' + field('Heading font','headingFont',theme.headingFont,{choices:fontOptions}) + field('Body font','bodyFont',theme.bodyFont,{choices:fontOptions}) +
    field('Body text size (px)','bodySize',theme.bodySize,{type:'number',min:14,limit:24}) +
    '</fieldset><fieldset><h3>Colors</h3><p class="note" style="margin-bottom:12px">Only VitaePro brand colors are available.</p>' + colorField('Background','background',theme.background) + colorField('Text','text',theme.text) + colorField('Brand color','brand',theme.brand) + '</fieldset>' +
    '<fieldset><h3>Buttons</h3>' + colorField('Button color','accent',theme.accent) + colorField('Button text','buttonText',theme.buttonText) +
    field('Button treatment','buttonStyle',theme.buttonStyle,{choices:[['solid','Solid'],['outline','Outline']]}) + field('Corner radius (px)','radius',theme.radius,{type:'number',min:0,limit:80}) +
    '</fieldset></form></section>' + previewPanel() + '</div>';
}

const renderers = {pages:renderPages,media:renderMedia,blog:renderBlog,styles:renderStyles};

function updateSiteLabel() {
  $('#site-label').textContent = state.theme.siteName || 'Untitled site';
}

function render() {
  navigation.innerHTML = Object.entries(sections).map(([key,label]) => '<button class="nav-button" data-section="' + key + '"' + (key === section ? ' aria-current="page"' : '') + '>' + icon(key) + '<span>' + label + '</span></button>').join('');
  $('#breadcrumb').textContent = sections[section];
  updateSiteLabel();
  main.innerHTML = renderers[section]();
  if (!$('.preview-panel')) fullscreen = false;
  document.body.classList.toggle('preview-open', fullscreen);
  setupPreviewSize();
  refreshPreview();
  updateStatus();
  updateHistoryButtons();
}

function showDialog(title, content) {
  dialog.innerHTML = '<div class="panel-head"><h2 id="dialog-title">' + esc(title) + '</h2></div><div class="panel-body">' + content + '</div>';
  dialog.setAttribute('aria-labelledby','dialog-title');
  if (!dialog.open) dialog.showModal();
}

const cancel = () => press('Cancel','close-dialog','text-button');

function confirmAction(title, message, label, callback, destructive = true) {
  showDialog(title,'<p>' + esc(message) + '</p><div class="row-actions">' + cancel() + '<button id="confirm-action" class="' + (destructive ? 'danger' : 'primary') + '">' + esc(label) + '</button></div>');
  $('#confirm-action').onclick = () => {
    dialog.close();
    callback();
  };
}

function setPageSettings(create) {
  const current = create ? {name:'',slug:''} : page();
  showDialog(create ? 'New page' : 'Page settings','<form id="page-settings-form">' + field('Page name','name',current.name,{required:true,max:60}) +
    (current.id === 'home' ? '' : field('URL slug','slug',current.slug,{max:76,hint:'Leave blank to use the page name.'})) +
    '<div class="row-actions">' + (!create && current.id !== 'home' ? press('Delete page','delete-page','text-button') : '') + cancel() + '<button class="primary" type="submit">' + (create ? 'Create page' : 'Save settings') + '</button></div></form>');
  $('#page-settings-form').onsubmit = event => {
    event.preventDefault();
    const form = event.currentTarget;
    const name = form.elements.name.value.trim();
    if (!name) { notify('Enter a page name.'); return; }
    const slug = current.id === 'home' ? '' : slugify(form.elements.slug.value || name);
    if (current.id !== 'home' && (!slug || ['index','blog'].includes(slug) || state.pages.some(item => item.id !== current.id && item.slug === slug))) {
      notify('Use a unique URL slug. The slugs index and blog are reserved.'); return;
    }
    if (create) {
      const item = {id:crypto.randomUUID(),name,slug,eyebrow:'',headline:name,paragraph:'',button:'',buttonLink:'blog',image:'',alt:'',sectionTitle:'',sectionBody:''};
      state.pages.push(item);
      pageId = item.id;
    } else Object.assign(current,{name,slug});
    dialog.close();
    persist();
    render();
    $('[name=headline]')?.focus();
  };
}

function removePage() {
  const current = page();
  if (current.id === 'home') return;
  confirmAction('Delete page?', '“' + current.name + '” will be removed from your workspace and your next site download.', 'Delete page', () => {
    state.pages = state.pages.filter(item => item.id !== current.id);
    for (const item of state.pages) if (item.buttonLink === current.id) item.buttonLink = 'home';
    pageId = 'home';
    persist();
    render();
    notify('Page deleted.');
  });
}

function openUpload(replace, landingField) {
  const current = replace ? page() : null;
  showDialog(replace ? 'Upload a replacement image' : 'Upload images',
    '<form id="upload-form"><label class="field"><span>' + (replace ? 'Choose an image' : 'Choose images') + '</span><input required type="file" name="images" accept="image/jpeg,image/png,image/webp,image/avif"' + (replace ? '' : ' multiple') + '><small>JPEG, PNG, WebP, or AVIF. Up to 24 MB per image.</small></label>' +
    (replace ? field('Alternative text','alt','',{max:300,hint:'Describe the new image, or leave blank if it is decorative.'}) : '') +
    '<p id="upload-status" role="status" class="note"></p><div class="row-actions">' + cancel() + '<button type="submit" class="primary">Optimize & upload</button></div></form>');
  $('#upload-form').onsubmit = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const files = Array.from(form.elements.images.files);
    if (!files.length || uploadBusy) return;
    const replacementAlt = form.elements.alt?.value ?? '';
    uploadBusy = true;
    form.querySelectorAll('button,input').forEach(control => { control.disabled = true; });
    const feedback = $('#upload-status');
    const optimized = [];
    const failures = [];
    for (const [index,file] of files.entries()) {
      feedback.textContent = 'Optimizing ' + (index + 1) + ' of ' + files.length + '…';
      try { optimized.push(await optimizeImage(file)); }
      catch (error) { failures.push(file.name + ' — ' + error.message); }
    }
    uploadBusy = false;
    if (!optimized.length) {
      feedback.textContent = failures.join(' ');
      form.querySelectorAll('button,input').forEach(control => { control.disabled = false; });
      return;
    }
    state.media.push(...optimized);
    if (landingField) Object.assign(state.landing,{[landingField]:optimized[0].id,[landingField+'Alt']:replacementAlt});
    else if (current) Object.assign(current,{image:optimized[0].id,alt:replacementAlt});
    dialog.close();
    persist();
    render();
    notify((current ? 'Image replaced.' : optimized.length + (optimized.length === 1 ? ' image uploaded.' : ' images uploaded.')) + (failures.length ? ' ' + failures.join(' ') : ''));
  };
}

function removeMedia(id) {
  const asset = state.media.find(item => item.id === id);
  if (!asset) return;
  if (landingImageKeys.some(key => state.landing[key] === id) || [...state.pages,...state.posts,...published(state)].some(item => item.image === id)) {
    notify('This image is in use. Choose a different image on the page or post before removing it.');
    return;
  }
  confirmAction('Remove image?', '“' + asset.name + '” will be removed from the media library.', 'Remove image', () => {
    state.media = state.media.filter(item => item.id !== id);
    persist();
    render();
    notify('Image removed.');
  });
}

function guardPost() {
  return !postDirty || window.confirm('Discard the unsaved changes to this post?');
}

function newPost() {
  if (!guardPost()) return;
  showDialog('New post','<form id="new-post-form">' + field('Post title','title','',{required:true}) + '<div class="row-actions">' + cancel() + '<button class="primary" type="submit">Create draft</button></div></form>');
  $('#new-post-form').onsubmit = event => {
    event.preventDefault();
    const title = event.currentTarget.elements.title.value.trim();
    if (!title) { notify('Enter a post title.'); return; }
    const id = crypto.randomUUID();
    const base = slugify(title).slice(0,66).replace(/-$/,'') || 'post';
    const taken = slug => [...state.posts,...published(state)].some(item => item.slug === slug);
    let slug = base;
    let suffix = 2;
    while (taken(slug)) slug = base + '-' + suffix++;
    state.posts.unshift({id,title,slug,date:today(),excerpt:'',body:'',image:'',alt:'',status:'draft',live:null});
    postId = id;
    postDirty = false;
    dialog.close();
    persist();
    render();
    $('#post-editor textarea[name=body]').focus();
  };
}

function savePost(event) {
  event.preventDefault();
  const current = post();
  const values = Object.fromEntries(new FormData(event.target));
  values.title = values.title.trim();
  values.slug = slugify(values.slug);
  if (!values.title || !values.slug) { notify('Enter a title and a URL slug.'); return; }
  if ([...state.posts,...published(state)].some(item => item.id !== current.id && item.slug === values.slug)) {
    notify('A post already uses this URL slug.'); return;
  }
  const publish = event.submitter?.value === 'publish';
  Object.assign(current,values);
  if (publish) {
    current.status = 'published';
    const { live, status, ...publishedFields } = current;
    current.live = structuredClone(publishedFields);
  }
  postDirty = false;
  persist();
  render();
  notify(publish ? 'Post will appear in your next site download.' : 'Post edits saved.');
}

function changePublication(remove) {
  const current = post();
  if (!current) return;
  const label = remove ? 'Delete post' : 'Unpublish post';
  confirmAction(label + '?', (remove ? 'The post will be deleted from your workspace and removed from your next site download.' : 'Your next site download will leave this post out. Its saved content will become a draft.') + (postDirty ? ' Unsaved edits will be discarded.' : ''), label, () => {
    if (remove) {
      state.posts = state.posts.filter(item => item.id !== current.id);
      postId = state.posts[0]?.id ?? '';
    } else Object.assign(current,{status:'draft',live:null});
    postDirty = false;
    persist();
    render();
    notify(remove ? 'Post deleted.' : 'Post moved to drafts.');
  });
}

function openBackup() {
  showDialog('Workspace backup','<p>Download a copy of your editable pages, posts, styles, and uploaded images. Restore a backup to move this workspace to another browser.</p><div class="row-actions">' +
    cancel() + press('Restore backup','restore-backup') + press('Download backup','download-backup','primary') + '</div>');
}

function restoreBackup() {
  showDialog('Restore workspace','<form id="restore-form"><p>Restoring replaces this browser’s current workspace, including unsaved post edits.</p><label class="field" style="margin-top:13px"><span>VP CMS backup file</span><input required type="file" name="backup" accept=".json,application/json"></label><div class="row-actions">' + cancel() + '<button class="danger" type="submit">Replace workspace</button></div></form>');
  $('#restore-form').onsubmit = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const controls = [...form.querySelectorAll('button,input')];
    controls.forEach(control => { control.disabled = true; });
    try {
      const file = form.elements.backup.files[0];
      if (file.size > 120 * 1024 * 1024) throw new Error('Choose a backup smaller than 120 MB.');
      state = parseBackup(await file.text());
      pageId = 'home';
      postId = state.posts[0]?.id ?? '';
      postDirty = false;
      dialog.close();
      persist();
      render();
      notify('Workspace restored.');
    } catch (error) {
      notify(error instanceof SyntaxError ? 'Choose a valid VP CMS workspace backup.' : error.message);
      controls.forEach(control => { control.disabled = false; });
    }
  };
}

function setupPreviewSize() {
  previewObserver?.disconnect();
  const wrap = $('.frame-wrap');
  const frame = $('#preview');
  if (!wrap) return;
  const resize = () => {
    if (mobile || fullscreen) {
      frame.style.cssText = '';
      return;
    }
    const width = wrap.clientWidth - 24;
    const scale = Math.min(1, width / 1024);
    if (scale <= 0) return;
    frame.style.cssText = 'width:1024px;height:' + (570 / scale) + 'px;transform:scale(' + scale + ');transform-origin:top left;margin-bottom:' + (570 - 570 / scale) + 'px';
  };
  previewObserver = new ResizeObserver(resize);
  previewObserver.observe(wrap);
  resize();
}

function changeDevice(mobileView) {
  mobile = mobileView;
  $('.frame-wrap')?.classList.toggle('mobile',mobile);
  setupPreviewSize();
  for (const button of main.querySelectorAll('.segmented button')) button.setAttribute('aria-pressed', String(button.dataset.action === (mobile ? 'mobile' : 'desktop')));
}

let publishBusy = false;
const liveSite = () => new URL('../', location.href).href;

function publishSettings(thenPublish) {
  const settings = loadPublishSettings();
  showDialog('GitHub publishing', '<form id="publish-settings-form"><p class="note" style="margin-bottom:13px">Paste your GitHub access token once to publish from this browser. It is saved in this browser only.</p>' +
    '<label class="field"><span>Access token</span><input name="token" type="password" autocomplete="off" placeholder="' + (settings.token ? 'Saved. Leave blank to keep it' : 'github_pat_…') + '"' + (settings.token ? '' : ' required') + ' aria-describedby="hint-token"><small id="hint-token">Create a fine-grained token on GitHub (Settings → Developer settings → Personal access tokens) with access to only this repository and Contents: Read and write.</small></label>' +
    '<div class="row-actions">' + (settings.token ? press('Forget token','forget-token','text-button') : '') + cancel() + '<button class="primary" type="submit">' + (thenPublish ? 'Save & publish' : 'Save') + '</button></div></form>');
  $('#publish-settings-form').onsubmit = event => {
    event.preventDefault();
    const form = event.currentTarget;
    const next = { repo: settings.repo, branch: settings.branch, token: form.elements.token.value.trim() || settings.token };
    if (!next.token) { notify('Paste your GitHub access token.'); return; }
    if (!savePublishSettings(next)) notify('This browser could not save the settings, so they last until you close the page.');
    sessionSettings = next;
    if (thenPublish) confirmPublish();
    else { dialog.close(); notify('GitHub settings saved.'); }
  };
}

let sessionSettings = null;
const currentSettings = () => sessionSettings ?? loadPublishSettings();

function confirmPublish() {
  const settings = currentSettings();
  if (!settings.token) { publishSettings(true); return; }
  showDialog('Publish the website?', '<p>Your pages, published blog posts, styles and images will go live at <a href="' + esc(liveSite()) + '" target="_blank" rel="noopener">' + esc(liveSite()) + '</a> in about a minute.' + (postDirty ? ' Unsaved post edits are not included.' : '') + '</p><div class="row-actions">' +
    cancel() + press('Publish','run-publish','primary','publish') + '</div>');
}

async function runPublish() {
  if (publishBusy) return;
  publishBusy = true;
  $('#publish').disabled = true;
  showDialog('Publishing…', '<p id="publish-progress" role="status">Preparing the website…</p>');
  try {
    const files = await siteFiles(structuredClone(state));
    const result = await publishSite(currentSettings(), files, message => { const line = $('#publish-progress'); if (line) line.textContent = message; });
    const link = '<a href="' + esc(liveSite()) + '" target="_blank" rel="noopener">Open the website</a>';
    showDialog(result.changed ? 'Published' : 'Already up to date', '<p>' + (result.changed
      ? result.changed + (result.changed === 1 ? ' file was' : ' files were') + ' updated. The live website will show the changes in about a minute.'
      : 'The live website already matches your workspace. There was nothing new to publish.') + '</p><div class="row-actions">' + link + press('Close','close-dialog','primary') + '</div>');
  } catch (error) {
    showDialog('Couldn’t publish', '<p>' + esc(error.message) + '</p><div class="row-actions">' + press('GitHub settings','publish-settings','text-button') + press('Close','close-dialog','primary') + '</div>');
  } finally {
    publishBusy = false;
    $('#publish').disabled = false;
  }
}

const actions = {
  'new-page': () => setPageSettings(true),
  'page-settings': () => setPageSettings(false),
  'delete-page': removePage,
  'replace-image': button => openUpload(true,button.dataset.field),
  upload: () => openUpload(false),
  'remove-media': button => removeMedia(button.dataset.id),
  'new-post': newPost,
  'open-post': button => {
    if (postId === button.dataset.id || !guardPost()) return;
    postDirty = false;
    postId = button.dataset.id;
    render();
    $('#post-editor [name=title]')?.focus();
  },
  'delete-post': () => changePublication(true),
  'unpublish-post': () => changePublication(false),
  'reset-styles': () => confirmAction('Reset styles?', 'Typography, colors, and buttons will return to the starter settings.', 'Reset styles', () => {
    state.theme = { ...seed.theme, siteName:state.theme.siteName };
    persist();
    render();
    notify('Styles reset.');
  }),
  fullscreen: () => toggleFullscreen(),
  desktop: () => changeDevice(false),
  mobile: () => changeDevice(true),
  'close-dialog': () => { if (!uploadBusy && !publishBusy) dialog.close(); },
  'publish-settings': () => publishSettings(true),
  'run-publish': runPublish,
  'forget-token': () => {
    const settings = { ...currentSettings(), token: '' };
    savePublishSettings(settings);
    sessionSettings = settings;
    dialog.close();
    notify('Token removed from this browser.');
  },
  'restore-backup': restoreBackup,
  'download-backup': () => {
    const backup = JSON.stringify({ version:1,state });
    download(new Blob([backup], {type:'application/json'}), 'vp-cms-workspace.json');
    dialog.close();
    notify('Workspace backup downloaded.');
  },
};

document.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (button) actions[button.dataset.action]?.(button);
});
document.addEventListener('keydown', event => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z' && !event.target.matches('input:not([type=color]):not([type=range]), textarea')) {
    event.preventDefault();
    if (event.shiftKey) redo(); else undo();
    return;
  }
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'y' && !event.target.matches('input:not([type=color]), textarea')) {
    event.preventDefault();
    redo();
    return;
  }
  if (event.key === 'Escape' && fullscreen && !dialog.open) toggleFullscreen(false);
});
dialog.addEventListener('cancel', event => { if (uploadBusy || publishBusy) event.preventDefault(); });
navigation.addEventListener('click', event => {
  const next = event.target.closest('[data-section]')?.dataset.section;
  if (!next || next === section || !guardPost()) return;
  postDirty = false;
  section = next;
  render();
  const title = main.querySelector('h1');
  title.tabIndex = -1;
  title.focus({ preventScroll:true });
  window.scrollTo(0,0);
});
main.addEventListener('submit', event => {
  if (event.target.id === 'post-editor') savePost(event);
  else event.preventDefault();
});
main.addEventListener('change', event => {
  if (event.target.name === 'contentGroup') {
    contentGroup = event.target.value;
    render();
    $('select[name=contentGroup]').focus();
    return;
  }
  if (event.target.id !== 'page-picker') return;
  pageId = event.target.value;
  render();
  $('#page-picker').focus();
});
main.addEventListener('input', event => {
  const input = event.target;
  if (input.form?.id === 'post-editor') {
    postDirty = true;
    updateStatus();
    return;
  }
  if (input.form?.id === 'landing-editor' && Object.hasOwn(state.landing,input.name)) {
    if (input.type === 'number' && (!input.validity.valid || !input.value)) return;
    state.landing[input.name] = input.value;
    if (landingImageKeys.includes(input.name)) $('#asset-' + input.name).innerHTML = imageRow(state.media.find(asset => asset.id === input.value));
  } else if (input.form?.id === 'page-editor' && Object.hasOwn(page(),input.name)) {
    page()[input.name] = input.value;
    if (input.name === 'image') $('#page-image-row').innerHTML = imageRow(state.media.find(asset => asset.id === input.value));
  } else if (input.form?.id === 'theme-editor' && Object.hasOwn(state.theme,input.name)) {
    if (input.type === 'number' && (!input.validity.valid || !input.value)) return;
    state.theme[input.name] = input.type === 'number' ? input.valueAsNumber : input.value;
    if (input.type === 'radio') {
      const output = input.closest('.swatch-field').querySelector('output');
      output.value = colorLabel(input.value);
      output.classList.remove('off-brand');
    }
    updateSiteLabel();
  } else return;
  editKey = input.form.id + ':' + input.name;
  refreshPreview(true);
  persist();
});

$('#backup').innerHTML = icon('backup') + '<span>Workspace backup</span>';
$('#backup').onclick = openBackup;
$('#export').innerHTML = icon('export') + '<span>Download site</span>';
$('#publish').innerHTML = icon('publish') + '<span>Publish</span>';
$('#undo').innerHTML = icon('undo');
$('#redo').innerHTML = icon('redo');
$('#undo').onclick = undo;
$('#redo').onclick = redo;
$('#publish').onclick = confirmPublish;
$('#export').onclick = async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const snapshot = structuredClone(state);
    const archive = await exportSite(snapshot);
    download(archive, (slugify(snapshot.theme.siteName) || 'website') + '.zip');
    notify('Site downloaded.' + (postDirty ? ' Save and publish your post edits to include them.' : ' Unzip it to find your static site files.'));
  } catch (error) { notify(error.message); }
  finally { button.disabled = false; }
};

window.addEventListener('beforeunload', event => {
  if (!pending && !saveError && !postDirty && !uploadBusy) return;
  event.preventDefault();
  event.returnValue = '';
});

const GATE_HASH = 'c1d76946555f8c29f8e5bf97a432e8b63f2622090334500c1a3d24d0de9e521c';
const GATE_KEY = 'vp-cms-unlocked';

async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

function unlock() {
  const gate = $('#gate');
  const shell = $('.shell');
  try {
    if (sessionStorage.getItem(GATE_KEY) === GATE_HASH) { gate.remove(); return Promise.resolve(); }
  } catch {}
  shell.inert = true;
  $('#gate-password').focus();
  return new Promise(resolve => {
    $('#gate-form').onsubmit = async event => {
      event.preventDefault();
      const input = $('#gate-password');
      if (await sha256(input.value) !== GATE_HASH) {
        $('#gate-error').textContent = 'That password is not correct.';
        input.select();
        return;
      }
      try { sessionStorage.setItem(GATE_KEY, GATE_HASH); } catch {}
      gate.remove();
      shell.inert = false;
      resolve();
    };
  });
}

await unlock();

try {
  database = await openWorkspace();
  ({state, revision} = await readWorkspace(database));
  lastSaved = structuredClone(state);
  postId = state.posts[0]?.id ?? '';
  render();
} catch {
  status.textContent = 'Storage unavailable';
  $('#export').disabled = true;
  $('#publish').disabled = true;
  $('#backup').disabled = true;
  main.innerHTML = '<div class="panel empty">VP CMS could not open browser storage. Enable site storage and reload to edit your website.</div>';
}
