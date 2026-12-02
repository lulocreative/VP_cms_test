import { landingDefaults, landingMedia } from './reference/content.js';
import { renderLanding } from './reference/render.js';

export const fonts = {
  Original: 'system-ui, sans-serif',
  Georgia: 'Georgia, serif',
  Palatino: '"Palatino Linotype", Palatino, serif',
  System: 'system-ui, sans-serif',
  Arial: 'Arial, sans-serif',
  Verdana: 'Verdana, sans-serif',
  Monospace: '"Courier New", monospace',
};

export const seed = {
  landing: landingDefaults,
  pages: [
    { id: 'home', name: 'Home', slug: '', eyebrow: '', headline: '', paragraph: '', button: '', buttonLink: 'blog', image: '', alt: '', sectionTitle: '', sectionBody: '' },
  ],
  posts: [
    { id: 'weekend', title: 'A slow weekend by the lake', slug: 'slow-weekend-by-the-lake', date: '2026-11-18', excerpt: 'An early start, a lakeside walk, and an afternoon with nowhere else to be.', body: 'There was a thin line of mist across the water when we arrived. We followed the shore until the path narrowed and had coffee on a rock in the sun.\n\n## Before you go\nTake a layer for the morning, pack out what you bring in, and leave enough time to walk back before dark.', image: 'landscape', alt: 'Mountains reflected in a still lake', status: 'published', live: null },
    { id: 'morning', title: 'Before the rest of the world wakes', slug: 'before-the-world-wakes', date: '2026-11-26', excerpt: 'A short field note on going outside before breakfast.', body: 'The field was still quiet when we set off. By the time we got home, the whole valley was in the sun.', image: 'morning', alt: 'A cup of coffee on a breakfast table', status: 'draft', live: null },
  ],
  media: [
    ...landingMedia,
  ],
  theme: { siteName: 'VitaePro', headingFont: 'Original', bodyFont: 'Original', background: '#fffaf4', text: '#202020', brand: '#145667', accent: '#dffb0a', buttonText: '#095c62', radius: 80, bodySize: 16, buttonStyle: 'solid' },
};
const sampleArticle = {...seed.posts[0]};
delete sampleArticle.status;
delete sampleArticle.live;
seed.posts[0].live = sampleArticle;

const safe = {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'};
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, character => safe[character]);
export const slugify = (value) => value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 76).replace(/-$/, '');
export const pagePath = (page) => page.id === 'home' ? 'index.html' : page.slug + '.html';
export const postPath = (post) => 'blog/' + post.slug + '.html';
export const published = (state) => state.posts.filter(post => post.status === 'published' && post.live).map(post => post.live).sort((a,b) => b.date.localeCompare(a.date));
const color = (value, fallback) => /^#[a-f0-9]{6}$/i.test(value) ? value : fallback;
const clamp = (value, min, max, fallback) => Number.isFinite(Number(value)) ? Math.max(min, Math.min(max, Number(value))) : fallback;

export function css(theme) {
  return `:root{--bg:${color(theme.background,seed.theme.background)};--ink:${color(theme.text,seed.theme.text)};--accent:${color(theme.accent,seed.theme.accent)};--button-text:${color(theme.buttonText,seed.theme.buttonText)};--radius:${clamp(theme.radius,0,80,80)}px;--body-size:${clamp(theme.bodySize,14,24,17)}px;--heading:${theme.headingFont === 'Original' ? fonts.Georgia : fonts[theme.headingFont] ?? fonts.Georgia};--body:${fonts[theme.bodyFont] ?? fonts.System}}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:var(--body-size)/1.6 var(--body)}a{color:inherit}a:focus-visible{outline:2px solid currentColor;outline-offset:4px}img{display:block;width:100%;object-fit:cover}h1,h2,p{margin:0}h1,h2,.logo{font-family:var(--heading);font-weight:500}.wrap{width:min(100% - 3rem,1120px);margin-inline:auto}.site-header{border-bottom:1px solid color-mix(in srgb,var(--ink),transparent 86%)}.site-header .wrap,.site-footer .wrap{display:flex;justify-content:space-between;gap:14px;align-items:center;min-height:67px}.logo{font-size:24px;text-decoration:none;line-height:1.1;overflow-wrap:anywhere}.site-header nav{display:flex;gap:16px;flex-wrap:wrap;justify-content:flex-end;font-size:13px}.site-header nav a{text-decoration:none}.site-header nav a:hover,.site-header nav a[aria-current=page]{text-decoration:underline;text-underline-offset:4px}.hero{padding:clamp(33px,8vw,102px) 0 clamp(22px,4vw,52px)}.hero h1,.post h1,.journal h1{font-size:clamp(43px,8.4vw,105px);letter-spacing:-.058em;line-height:.98;max-width:14ch;overflow-wrap:anywhere}.hero p:not(.eyebrow),.post .excerpt,.journal>p{max-width:47ch;margin-top:16px}.eyebrow{font-size:.69rem;font-weight:720;letter-spacing:.13em;text-transform:uppercase;margin-bottom:12px;color:var(--ink)}.site-button{display:inline-block;margin-top:19px;padding:9px 16px;border-radius:var(--radius);border:1px solid var(--accent);background:${theme.buttonStyle === 'outline' ? 'transparent' : 'var(--accent)'};color:${theme.buttonStyle === 'outline' ? 'var(--ink)' : 'var(--button-text)'};font-size:.82em;font-weight:650;text-decoration:none}.site-button:hover{filter:brightness(.9);text-decoration:underline}.hero-image{aspect-ratio:2.3;min-height:170px;max-height:575px;border-radius:4px}.section{padding:clamp(26px,6vw,72px) 0;max-width:66ch}.section h2,.post h2,.article-card h2{font-size:clamp(24px,4vw,42px);line-height:1.12;letter-spacing:-.032em}.section p,.post-body p,.post-body ul{margin-top:13px}.site-footer{margin-top:20px;border-top:1px solid color-mix(in srgb,var(--ink),transparent 86%);font-size:13px}.journal,.post{padding-block:clamp(32px,7vw,85px)}.post .hero-image{margin-block:22px}.post-body{max-width:64ch;margin-top:25px;overflow-wrap:anywhere}.post-body h2{margin-top:28px}.articles{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,215px),1fr));gap:22px;margin-top:27px}.article-card img{aspect-ratio:1.62;border-radius:4px;margin-bottom:12px}.article-card time,.post time{font-size:.78em}.article-card a{text-decoration-thickness:1px;text-underline-offset:4px}.article-card p{margin-top:8px}@media(max-width:420px){.wrap{width:calc(100% - 2rem)}.site-header nav{gap:9px}.hero h1{font-size:clamp(39px,10vw,55px)}}`;
}

function articleBody(value) {
  return value.trim().split(/\n\s*\n/).filter(Boolean).map(block => {
    if (block.startsWith('## ') && !block.includes('\n')) return '<h2>' + esc(block.slice(3)) + '</h2>';
    const lines = block.split('\n');
    if (lines.every(line => line.startsWith('- '))) return '<ul>' + lines.map(line => '<li>' + esc(line.slice(2)) + '</li>').join('') + '</ul>';
    return '<p>' + lines.map(esc).join('<br>') + '</p>';
  }).join('');
}

export function renderSite(state, type, item, options = {}) {
  const preview = options.preview ?? false;
  if (type === 'page' && item.id === 'home' && state.landing) return renderLanding(state, preview, options.section);
  const prefix = type === 'post' ? '../' : '';
  const home = state.pages.find(page => page.id === 'home');
  const theme = state.theme;
  const href = (path) => preview ? '#' : esc(prefix + path);
  const image = (id, alt, className = '') => {
    const asset = state.media.find(media => media.id === id);
    if (!asset) return '';
    const source = preview ? asset.src : prefix + 'media/' + asset.id + '.webp';
    return '<img class="' + className + '" src="' + esc(source) + '" alt="' + esc(alt) + '">';
  };
  const links = state.pages.map(page => '<a href="' + href(pagePath(page)) + '"' + (type === 'page' && item.id === page.id ? ' aria-current="page"' : '') + '>' + esc(page.name) + '</a>').join('');
  const journalLink = '<a href="' + href('blog.html') + '"' + (type !== 'page' ? ' aria-current="page"' : '') + '>Blog</a>';
  let title = 'Blog';
  let description = '';
  let content;
  if (type === 'page') {
    title = item.headline || item.name;
    description = item.paragraph;
    const destination = item.buttonLink === 'blog' ? 'blog.html' : pagePath(state.pages.find(page => page.id === item.buttonLink) ?? home);
    content = `<main class="wrap"><section class="hero">${item.eyebrow ? '<p class="eyebrow">' + esc(item.eyebrow) + '</p>' : ''}<h1>${esc(title)}</h1>${item.paragraph ? '<p>' + esc(item.paragraph) + '</p>' : ''}${item.button ? '<a class="site-button" href="' + href(destination) + '">' + esc(item.button) + '</a>' : ''}</section>${image(item.image,item.alt,'hero-image')}${item.sectionTitle || item.sectionBody ? '<section class="section">' + (item.sectionTitle ? '<h2>' + esc(item.sectionTitle) + '</h2>' : '') + (item.sectionBody ? '<p>' + esc(item.sectionBody).replaceAll('\n','<br>') + '</p>' : '') + '</section>' : ''}</main>`;
  } else if (type === 'post') {
    title = item.title;
    description = item.excerpt;
    content = `<main class="wrap"><article class="post"><p class="eyebrow"><a href="${href('blog.html')}">Blog</a></p><h1>${esc(title)}</h1>${item.excerpt ? '<p class="excerpt">' + esc(item.excerpt) + '</p>' : ''}<time datetime="${esc(item.date)}">${dateLabel(item.date)}</time>${image(item.image,item.alt,'hero-image')}<div class="post-body">${articleBody(item.body)}</div></article></main>`;
  } else {
    const cards = published(state).map(post => `<article class="article-card">${image(post.image,post.alt)}<time datetime="${esc(post.date)}">${dateLabel(post.date)}</time><h2><a href="${href(postPath(post))}">${esc(post.title)}</a></h2>${post.excerpt ? '<p>' + esc(post.excerpt) + '</p>' : ''}</article>`).join('');
    content = `<main class="wrap journal"><h1>Blog</h1>${cards ? '<div class="articles">' + cards + '</div>' : '<p>No posts yet.</p>'}</main>`;
  }
  const stylesheet = preview ? '<style>' + css(theme) + '</style>' : '<link rel="stylesheet" href="' + prefix + 'styles.css">';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="${esc(description)}"><title>${esc(title)} · ${esc(theme.siteName)}</title>${stylesheet}</head><body><header class="site-header"><div class="wrap"><a class="logo" href="${href('index.html')}">${esc(theme.siteName)}</a><nav aria-label="Main navigation">${links}${journalLink}</nav></div></header>${content}<footer class="site-footer"><div class="wrap"><span>${esc(theme.siteName)}</span><a href="${href('blog.html')}">Blog</a></div></footer></body></html>`;
}

export function dateLabel(value) {
  const date = new Date(value + 'T00:00:00Z');
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('en', {dateStyle:'medium',timeZone:'UTC'}).format(date);
}
