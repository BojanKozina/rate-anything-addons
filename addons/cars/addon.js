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
  .replace(/(\s*,)+\s*/g, ', ')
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

async function open(id) {
  const [about, first, images] = await Promise.all([
    ask({ pageids: id, prop: 'extracts|pageimages|description|info', exintro: '1', explaintext: '1', piprop: 'thumbnail|name', pithumbsize: '960', inprop: 'url' }),
    ask({ action: 'parse', pageid: id, prop: 'text', section: '0', disablelimitreport: '1' }).catch(() => null),
    ask({ generator: 'images', pageids: id, gimlimit: '40', prop: 'imageinfo', iiprop: 'url|mime|extmetadata', iiurlwidth: '960', iiextmetadatafilter: 'Artist|LicenseShortName' }).catch(() => null)
  ]);
  const page = about.query.pages[0];
  if (page.missing) throw Object.assign(new Error('answered 404'), { status: 404 });
  const photos = (images?.query?.pages ?? [])
    .filter(p => p.imageinfo?.[0]?.mime === 'image/jpeg' && !LOGO.test(p.title))
    .map(p => ({ name: p.title.replace(/^File:/, '').replace(/ /g, '_'), ...p.imageinfo[0] }));
  const main = photos.find(p => p.name === page.pageimage);
  const facts = table(first?.parse?.text ?? '');
  const made = facts.find(f => f.label === 'Production')?.value.match(/\b(18|19|20)\d\d\b/)?.[0];
  return {
    title: page.title,
    subtitle: page.description,
    picture: page.thumbnail && bare(page.thumbnail.source),
    url: page.fullurl,
    tags: made ? [`From ${made}`] : [],
    sections: [{ title: 'About', text: page.extract.replace(/ ?\(\s*[;,]*\s*\)/g, '') }],
    facts,
    gallery: photos.filter(p => p !== main).slice(0, 15).map(p => ({
      picture: bare(p.thumburl ?? p.url), caption: `${p.name.replace(/\.\w+$/, '').replace(/_/g, ' ')}. Photo: ${maker(p)}`
    })),
    credit: `Text from Wikipedia, CC BY-SA 4.0.${main ? ` Photo: ${maker(main)}, through Wikimedia Commons.` : ''}`
  };
}

rateAnything({ search, open });
