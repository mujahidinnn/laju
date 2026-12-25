// After `ng build`: writes one static index.html per language and per indexable page (real <title>, description,
// canonical, hreflang, Open Graph) plus sitemap.xml, so crawlers and link previews do not depend on JavaScript.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const SITE = 'https://laju.mujahidin.my.id';
const LANGS = ['id', 'en'];
const LOCALE = { id: 'id_ID', en: 'en_US' };
const dir = 'dist/laju/browser';
const pages = JSON.parse(readFileSync('src/seo-pages.json', 'utf8'));
const template = readFileSync(`${dir}/index.html`, 'utf8');

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const url = (lang, path) => `${SITE}/${lang}${path === '/' ? '/' : path}`;
const swap = (html, re, value) => {
  if (!re.test(html)) throw new Error(`postbuild: pattern not found ${re}`);
  return html.replace(re, value);
};

for (const [path, meta] of Object.entries(pages)) {
  for (const lang of LANGS) {
    const title = `${meta.title[lang]} | Laju`;
    const desc = meta.description[lang];
    const canonical = url(lang, path);
    const image = `${SITE}/og-image-${lang}.png`;
    const alternates = [...LANGS, 'x-default'].map((l) => `  <link rel="alternate" hreflang="${l}" href="${url(l === 'x-default' ? 'id' : l, path)}">\n`).join('');
    let html = template;
    html = swap(html, /<html lang="id"/, `<html lang="${lang}"`);
    html = swap(html, /<title>.*?<\/title>/, `<title>${esc(title)}</title>`);
    html = swap(html, /(<meta name="description" content=")[^"]*(")/, `$1${esc(desc)}$2`);
    html = swap(html, /(<link rel="canonical" href=")[^"]*(")/, `$1${canonical}$2`);
    for (const k of ['og:title', 'twitter:title']) html = swap(html, new RegExp(`(<meta (?:property|name)="${k}" content=")[^"]*(")`), `$1${esc(title)}$2`);
    for (const k of ['og:description', 'twitter:description']) html = swap(html, new RegExp(`(<meta (?:property|name)="${k}" content=")[^"]*(")`), `$1${esc(desc)}$2`);
    html = swap(html, /(<meta property="og:url" content=")[^"]*(")/, `$1${canonical}$2`);
    for (const k of ['og:image', 'twitter:image']) html = swap(html, new RegExp(`(<meta (?:property|name)="${k}" content=")[^"]*(")`), `$1${image}$2`);
    html = swap(html, /(<meta property="og:locale" content=")[^"]*(")/, `$1${LOCALE[lang]}$2`);
    html = swap(html, /(<meta property="og:locale:alternate" content=")[^"]*(")/, `$1${LOCALE[lang === 'id' ? 'en' : 'id']}$2`);
    html = html.replace('</head>', `${alternates}</head>`);
    const out = path === '/' ? `${dir}/${lang}` : `${dir}/${lang}${path}`;
    mkdirSync(out, { recursive: true });
    writeFileSync(`${out}/index.html`, html);
  }
}
console.log(`static pages: ${Object.keys(pages).length * LANGS.length}`);

const lastmod = new Date().toISOString().slice(0, 10);
const entries = Object.keys(pages).flatMap((path) =>
  LANGS.map(
    (lang) =>
      `  <url><loc>${url(lang, path)}</loc><lastmod>${lastmod}</lastmod>\n` +
      [...LANGS, 'x-default'].map((a) => `    <xhtml:link rel="alternate" hreflang="${a}" href="${url(a === 'x-default' ? 'id' : a, path)}"/>\n`).join('') +
      '  </url>',
  ),
);
writeFileSync(`${dir}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join('\n')}\n</urlset>\n`);
console.log(`sitemap: ${entries.length} url`);
