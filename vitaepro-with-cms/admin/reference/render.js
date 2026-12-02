import { groups, landingDefaults, landingFiles, template } from './content.js';
import { esc, fonts, pagePath } from '../site.js';

const color = (value, fallback) => /^#[a-f0-9]{6}$/i.test(value) ? value : fallback;
const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, Number(value)));
export const landingImageKeys = groups.flatMap(group => group.fields.filter(field => field.kind === 'image').map(field => field.key));

function themeCSS(theme) {
  const heading = theme.headingFont === 'Original' ? '"magister", Georgia, serif' : fonts[theme.headingFont];
  const body = theme.bodyFont === 'Original' ? '"stratos", "DM Sans", Arial, sans-serif' : fonts[theme.bodyFont];
  const accent = color(theme.accent,'#dffb0a');
  const buttonText = color(theme.buttonText,'#095c62');
  const outline = theme.buttonStyle === 'outline';
  return `:root{--paper:${color(theme.background,'#fffaf4')};--ink:${color(theme.text,'#202020')};--teal-deep:${color(theme.brand,'#145667')};--lime:${accent};--cta-ink:${buttonText};--display:${heading};--sans:${body}}body{font-size:${clamp(theme.bodySize,14,24)}px}.button{font-family:var(--sans);border-radius:${clamp(theme.radius,0,80)}px}${outline ? '.button.lime,.button.lime:hover{background:transparent;border-color:var(--lime);color:var(--lime)}.button.dark,.button.dark:hover{background:transparent;border-color:var(--teal-deep);color:var(--teal-deep)}.header .button.dark,.header .button.dark:hover{color:white;border-color:white}' : ''}.cms-extra-pages{display:contents}.cms-extra-pages:empty{display:none}img[hidden]{display:none}`;
}

export function renderLanding(state, preview, sectionId) {
  const content = state.landing;
  const theme = state.theme;
  const values = Object.fromEntries(Object.entries(content).map(([key,value]) => [key,esc(value)]));
  const assets = new Map(state.media.map(asset => [asset.id,asset]));
  const image = (id) => assets.has(id) ? (preview ? assets.get(id).src : 'media/' + id + '.webp') : '';
  for (const key of landingImageKeys) values[key] = esc(image(content[key]));
  for (const group of groups) {
    for (const { key, kind } of group.fields) {
      if (kind === 'headline') {
        const [lead, ...emphasis] = content[key].split('|');
        values[key] = esc(lead.trim()) + (emphasis.length ? (key === 'heroHeadline' ? '<br>' : ' ') + '<em>' + esc(emphasis.join('|').trim()) + '</em>' : '');
      }
      if (kind === 'guide') values[key] = esc(content[key]).replace(/\[([^\]\n]+)\]/, '<a href="#science">$1</a>');
      if (kind === 'paragraph') values[key] = esc(content[key]).replaceAll('\n','<br>');
    }
  }
  const topics = Object.fromEntries(['morning','movement','downtime'].map(id => [id,{
    label:content[id+'Label'],title:content[id+'Title'],text:content[id+'Body'],image:image(content[id+'Image']),alt:content[id+'ImageAlt'],
  }]));
  if (preview) topics.isPreview = true;
  if (preview) topics.previewSection = ({morning:'routine',movement:'routine',downtime:'routine',story1:'stories',story2:'stories',story3:'stories'})[sectionId] ?? sectionId;
  if (preview && ['morning','movement','downtime'].includes(sectionId)) topics.previewTab = sectionId;
  Object.assign(values,{
    pageTitle: esc(theme.siteName || 'VitaePro') + ' | ' + esc(content.heroHeadline.replace('|','').replace(/\s+/g,' ').trim()),
    metaDescription: esc(content.description),
    themeColor: color(theme.brand,'#145667'),
    themeCSS: themeCSS(theme),
    blogLink: preview ? '#stories' : 'blog.html',
    extraPages: state.pages.filter(page => page.id !== 'home').map(page => '<a href="' + (preview ? '#' : esc(pagePath(page))) + '">' + esc(page.name) + '</a>').join(''),
    scriptLink: 'reference/landing.js',
    topicData: JSON.stringify(topics).replaceAll('<','\\u003c'),
  });
  return template.replace(/\{\{(\w+)\}\}/g, (match,key) => values[key] ?? '').replace(/(<img\b[^>]*?) src=""([^>]*>)/g, '$1 hidden$2');
}

export function normalizeLanding(data, assets) {
  if (!data || typeof data !== 'object') throw new Error('This backup is missing the landing page content.');
  const fields = groups.flatMap(group => group.fields);
  if (!fields.every(({key,kind}) => typeof data[key] === 'string' && data[key].length <= 10000 &&
      (kind !== 'image' || !data[key] || assets.has(data[key])) &&
      (kind !== 'price' || /^\d{1,7}$/.test(data[key])))) throw new Error('This backup contains invalid landing page content.');
  return Object.fromEntries(Object.keys(landingDefaults).map(key => [key,data[key]]));
}

export { groups, landingDefaults, landingFiles };
