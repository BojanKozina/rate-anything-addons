const ask = params => getJson('https://en.wikipedia.org/w/api.php?' + new URLSearchParams({
  action: 'query', format: 'json', formatversion: '2', origin: '*', ...params
})).then(r => {
  // Wikipedia says "too busy" in an answer that otherwise looks fine
  if (r.error) throw new Error(r.error.info ?? r.error.code);
  return r;
});
const bare = address => address.split('?')[0];

async function search(text) {
  const words = text.replace(/["|:\\]/g, ' ').trim();
  if (!words) return [];
  const { query } = await ask({
    // only pages with a car's table on them, so a search for "golf" finds no sport
    generator: 'search', gsrsearch: `${words} hastemplate:"Infobox automobile"`, gsrlimit: '24',
    prop: 'pageimages|description', piprop: 'thumbnail', pithumbsize: '500', pilimit: '24'
  });
  return (query?.pages ?? []).sort((a, b) => a.index - b.index).map(p => ({
    id: String(p.pageid), title: p.title, subtitle: p.description, picture: p.thumbnail && bare(p.thumbnail.source)
  }));
}

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—' };
/** Words out of a piece of Wikipedia's page; list items and line breaks become commas. */
const words = html => html
  .replace(/<(style|script|sup)\b[\s\S]*?<\/\1>/g, '')
  .replace(/<(br|\/li|\/p|\/div)\b[^>]*>/g, ', ')
  .replace(/<[^>]*>/g, '')
  .replace(/&#(x?)([0-9a-f]+);/gi, (_, hex, n) => String.fromCodePoint(parseInt(n, hex ? 16 : 10)))
  .replace(/&([a-z]+);/g, (all, name) => NAMED[name] ?? all)
  .replace(/\s+/g, ' ')
  // but the ones inside 1,674,943 stay as they are
  .replace(/(\s*,)+\s*/g, (m, _, at, all) => (m === ',' && /\d/.test(all[at - 1]) && /^\d{3}/.test(all.slice(at + 1)) ? ',' : ', '))
  .replace(/^[,\s]+|[,\s]+$/g, '');

const WANTED = ['Manufacturer', 'Also called', 'Production', 'Model years', 'Assembly', 'Designer', 'Class', 'Body style', 'Layout', 'Engine', 'Electric motor',
  'Power output', 'Transmission', 'Battery', 'Electric range', 'Wheelbase', 'Length', 'Width', 'Height', 'Curb weight', 'Kerb weight', 'Predecessor', 'Successor'];
/** The rows of the first table that are worth showing; what a page doesn't have is left out. */
function table(html) {
  const facts = new Map();
  for (const [, label, value] of html.matchAll(/<th[^>]*class="infobox-label"[^>]*>([\s\S]*?)<\/th>\s*<td[^>]*class="infobox-data[^"]*"[^>]*>([\s\S]*?)<\/td>/g)) {
    const name = words(label);
    if (WANTED.includes(name) && !facts.has(name) && words(value)) facts.set(name, words(value));
  }
  return [...facts].map(([label, value]) => ({ label, value: value.length > 260 ? `${value.slice(0, value.lastIndexOf(',', 260)) || value.slice(0, 260)}…` : value }));
}

const LOGO = /logo|icon|flag|symbol|badge|emblem|map|\.svg$/i;
const maker = i => [words(i.extmetadata?.Artist?.value ?? ''), i.extmetadata?.LicenseShortName?.value].filter(Boolean).join(', ').slice(0, 150);

/** Wikipedia's own markup down to plain words: no notes, no templates, only the text of a link. */
const plain = wiki => words(wiki.replace(/\{\{[^{}]*\}\}/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/'{2,}/g, ''));
const clean = wiki => wiki.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref\b[^>]*\/>/g, '').replace(/<ref\b[\s\S]*?<\/ref>/g, '');
const param = (wiki, name) => wiki.match(new RegExp(`\\|\\s*${name}\\s*=[ \\t]*([^\\n]*)`))?.[1] ?? '';
const upper = name => name.charAt(0).toUpperCase() + name.slice(1);
/** The photos a piece of markup shows, in its order. */
const files = wiki => [...new Set([...wiki.matchAll(/[^|[\]{}\n=:]+\.jpe?g/gi)].map(m => upper(m[0].replace(/_/g, ' ').trim())))].filter(n => !LOGO.test(n));

/** "1996–2010" out of "1996–2010 (Czechia), 2001–2011 (Ukraine)": from the first year to the last. */
function years(text) {
  const all = (text.match(/\b(18|19|20)\d\d\b/g) ?? []).map(Number);
  if (!all.length) return '';
  const [from, to] = [Math.min(...all), Math.max(...all)];
  return /present/i.test(text) ? `${from}–present` : from === to ? `${from}` : `${from}–${to}`;
}

/**
 * The generations a page tells about. Each is a section with a car's table of its own, or
 * one that sends the reader on to an article of its own.
 */
function generations(wiki, title) {
  const found = [], rest = [];
  let inside = 0;
  wiki.split(/\n(?===)/).forEach((text, index) => {
    const [, marks, raw] = text.match(/^(={2,6})\s*(.*?)\s*\1\s*(?:\n|$)/) ?? [];
    const level = marks?.length ?? 0;
    if (inside && level > inside) { found.at(-1).wiki += `\n${text}`; return; }
    inside = 0;
    const heading = raw ? plain(raw) : '';
    const main = text.match(/\{\{\s*main(?: article)?\s*\|\s*([^|}#]+?)\s*[|}]/i)?.[1];
    const table = /\{\{\s*infobox automobile/i.test(text);
    const own = main && (/generation/i.test(heading) || years(heading) || main.startsWith(`${title} (`));
    if (level < 2 || level > 3 || !(table || own)) { rest.push(text); return; }
    inside = level;
    const [, name, more = ''] = heading.match(/^(.*?)\s*(?:[(:]\s*(.*?)\)?)?$/);
    found.push({
      name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60), wiki: text, index, main: table ? null : main,
      years: (table && years(plain(param(text, 'production')))) || years(heading).replace(/^\d{4}$/, 'From $&'),
      code: more.split(';').map(c => c.trim()).filter(c => c && !years(c)).join(', ')
    });
  });
  const list = found.filter((g, i) => g.slug && found.findIndex(o => o.slug === g.slug) === i);
  return list.length > 1 ? { list, rest: rest.join('\n') } : { list: [], rest: wiki };
}

/** Photos by name, in the order asked for. */
async function photosOf(names) {
  if (!names.length) return [];
  const { query } = await ask({ titles: names.slice(0, 40).map(n => `File:${n}`).join('|'), prop: 'imageinfo', iiprop: 'url|mime|extmetadata', iiurlwidth: '960', iiextmetadatafilter: 'Artist|LicenseShortName' });
  const known = new Map((query?.pages ?? []).filter(p => p.imageinfo?.[0]?.mime === 'image/jpeg').map(p => [p.title.replace(/^File:/, ''), p.imageinfo[0]]));
  return names.filter(n => known.has(n)).map(name => ({ name, ...known.get(name), picture: bare(known.get(name).thumburl ?? known.get(name).url) }));
}
const small = p => p?.picture.replace(/\/960px-/, '/500px-');
const gallery = photos => photos.slice(0, 15).map(p => ({ picture: p.picture, caption: `${p.name.replace(/\.\w+$/, '')}. Photo: ${maker(p)}` }));
const credit = main => `Text from Wikipedia, CC BY-SA 4.0.${main ? ` Photo: ${maker(main)}, through Wikimedia Commons.` : ''}`;
const lead = g => files(param(g.wiki, 'image'))[0] ?? files(g.wiki)[0];

/** Generations as tiles; those with an article of their own open that one. */
async function tiles(list, id) {
  const articles = list.filter(g => g.main).map(g => g.main);
  const [photos, own] = await Promise.all([
    photosOf(list.map(lead).filter(Boolean)),
    articles.length ? ask({ titles: articles.join('|'), redirects: '1', prop: 'pageimages', piprop: 'thumbnail', pithumbsize: '500', pilimit: '50' }) : null
  ]);
  // Wikipedia tells which names it tidied up or sent on to another article
  const moved = new Map([...(own?.query.normalized ?? []), ...(own?.query.redirects ?? [])].map(m => [m.from, m.to]));
  const article = name => { for (let i = 0; i < 3 && moved.has(name); i++) name = moved.get(name); return own?.query.pages.find(p => p.title === name && !p.missing); };
  return list.flatMap(g => {
    const page = g.main && article(g.main);
    if (g.main && (!page || String(page.pageid) === id)) return [];
    return { id: page ? String(page.pageid) : `${id}~${g.slug}`, title: upper(g.name), meta: g.years, text: g.code, picture: page?.thumbnail ? bare(page.thumbnail.source) : small(photos.find(p => p.name === lead(g))) };
  });
}

/** What a section says, under its own smaller headings. */
function telling(html) {
  return html.split(/(?=<h[2-6]\b)/).map((part, i) => ({
    title: i && words(part.match(/<h[2-6]\b[^>]*>([\s\S]*?)<\/h[2-6]>/)?.[1] ?? '') || 'About',
    text: [...part.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map(m => words(m[1])).filter(Boolean).join('\n\n')
  })).filter(s => s.text && !/^(references|notes)$/i.test(s.title))
    // the first heading is the generation's own, which is the title already
    .map((s, i) => (i ? s : { ...s, title: 'About' }));
}

async function open(id) {
  const [pageid, slug] = id.split('~');
  const [about, source] = await Promise.all([
    ask({ pageids: pageid, prop: 'extracts|pageimages|description|info', exintro: '1', explaintext: '1', piprop: 'thumbnail|name', pithumbsize: '960', inprop: 'url' }),
    ask({ action: 'parse', pageid, prop: 'wikitext' })
  ]);
  const page = about.query.pages[0];
  if (page.missing) throw Object.assign(new Error('answered 404'), { status: 404 });
  const wiki = clean(source.parse.wikitext);
  const { list, rest } = generations(wiki, page.title);
  if (slug) return generation(page, wiki, list, slug);

  const main = page.pageimage?.replace(/_/g, ' ');
  const [first, photos, rows] = await Promise.all([
    ask({ action: 'parse', pageid, prop: 'text', section: '0', disablelimitreport: '1' }),
    // where the generations have pages of their own, their photos are there
    photosOf([...new Set([main, ...files(rest)].filter(Boolean))]).catch(() => []),
    tiles(list, pageid)
  ]);
  const facts = table(first.parse.text);
  const made = facts.find(f => f.label === 'Production')?.value.match(/\b(18|19|20)\d\d\b/)?.[0];
  return {
    title: page.title,
    subtitle: page.description,
    picture: page.thumbnail && bare(page.thumbnail.source),
    url: page.fullurl,
    tags: made ? [`From ${made}`] : [],
    sections: [{ title: 'About', text: page.extract.replace(/ ?\(\s*[;,]*\s*\)/g, '') }],
    facts,
    lists: rows.length > 1 ? [{ title: 'Generations', rows }] : [],
    gallery: gallery(photos.filter(p => p.name !== main)),
    credit: credit(photos.find(p => p.name === main))
  };
}

/** The page of one generation that has no article of its own. */
async function generation(page, wiki, list, slug) {
  const g = list.find(o => o.slug === slug);
  if (!g) throw Object.assign(new Error('answered 404'), { status: 404 });
  const [{ parse }, photos, rows] = await Promise.all([
    ask({ action: 'parse', pageid: page.pageid, prop: 'text', section: String(g.index), disablelimitreport: '1' }),
    photosOf([...new Set([lead(g), ...files(g.wiki)].filter(Boolean))]).catch(() => []),
    tiles(list.filter(o => o !== g), String(page.pageid))
  ]);
  const facts = table(parse.text);
  const maker = plain(param(wiki, 'manufacturer'));
  // a list of makers runs over more lines than the one read here
  if (maker && !/[{}]/.test(maker) && !facts.some(f => f.label === 'Manufacturer')) facts.unshift({ label: 'Manufacturer', value: maker });
  const main = photos.find(p => p.name === lead(g));
  const named = plain(param(g.wiki, 'name')).replace(/"/g, '');
  return {
    title: named !== page.title && named.startsWith(page.title) ? named : /generation/i.test(g.name) ? `${page.title}, ${g.name.toLowerCase()}` : `${page.title} ${g.name}`,
    subtitle: [upper(g.name), g.code].filter(Boolean).join(', '),
    picture: main?.picture,
    url: page.fullurl,
    tags: g.years ? [g.years] : [],
    sections: telling(parse.text),
    facts,
    lists: rows.length ? [{ title: 'Other generations', rows }] : [],
    gallery: gallery(photos.filter(p => p !== main)),
    credit: credit(main)
  };
}

rateAnything({ search, open });
