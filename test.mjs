// node test.mjs, or node test.mjs cars for one of them: asks the real websites, so it needs the internet.
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
const here = name => new URL(name, import.meta.url);
const CASES = { bestiary: ['dragon', 'zzqx'], yugioh: ['dark magician', 'zzqx'], cars: ['golf', 'zzqx'], 'tv-shows': ['star', 'zzqxzz'] };
let bad = 0;
const check = (ok, what) => { if (!ok) { bad++; console.log('  FAILED:', what); } };

for (const { id, path } of [...JSON.parse(await readFile(here('registry.json'))).addons, { id: 'tv-shows', path: 'starter' }]) {
  if (process.argv[2] && !process.argv[2].startsWith('-') && process.argv[2] !== id) continue;
  const addon = JSON.parse(await readFile(here(`${path}/addon.json`)));
  check(addon.id === id, 'the id differs from the list');
  if (!addon.hosts?.length) { console.log(id, 'has no script'); continue; }
  let own;
  const listed = u => addon.hosts.includes(new URL(u).hostname);
  const getJson = async (u, again = 0) => {
    check(listed(u), `calls ${u}, which is not in hosts`);
    const r = await patient(u);
    if (!r.ok) throw Object.assign(new Error(`answered ${r.status}`), { status: r.status });
    const body = await r.json();
    if (!/ratelimited|too-busy/.test(body.error?.code) || again === 3) return body;
    await new Promise(ok => setTimeout(ok, 15000)); // Wikipedia's way of saying 429
    return getJson(u, again + 1);
  };
  vm.runInNewContext(await readFile(here(`${path}/addon.js`), 'utf8'), { rateAnything: f => { own = f; }, getJson, URLSearchParams, Map, Promise });
  const [hits, none] = [await own.search(CASES[id][0]), await own.search(CASES[id][1])];
  check(hits.length > 3 && hits.every(h => h.id && h.title), 'search found too little');
  check(none.length === 0, 'found something for nonsense');
  const page = await own.open(hits[0].id);
  check(page.title && page.facts.filter(f => f.value).length > 3, 'the page is too empty');
  check([page.picture, ...hits.map(h => h.picture)].filter(Boolean).every(listed), 'a picture is not from hosts');
  console.log(id, '-', hits.length, 'found, first:', page.title);
  const doors = addon.groups ?? [];
  check(doors.every(d => !d.picture || listed(d.picture)), 'a group has a picture that is not from hosts');
  for (const d of doors) {
    check((await own.search(d.find ?? d.name)).length > 2, `${d.name} finds too little`);
    if (d.picture) await exists(d.picture);
    if (id === 'cars') await new Promise(ok => setTimeout(ok, 2500));
  }
  if (id === 'yugioh') check((await own.open('38033121')).gallery.length > 1, 'a card opened by its number lost its other artworks');
  if (id === 'yugioh') check((await own.search(page.lists[0].rows[0].find)).length > 3, 'a pack is empty');
  if (id === 'cars') {
    // one whose generations are parts of its own page, and one where each has an article
    const octavia = await own.open('2149354'), second = await own.open('2149354~second-generation');
    check(octavia.lists[0]?.rows.length >= 4 && octavia.lists[0].rows.every(r => r.id && r.meta && r.picture && listed(r.picture)), 'the Octavia lost its generations');
    check(second.facts.length > 5 && second.gallery.length > 2 && second.sections[0].text.length > 200, 'a generation is too empty');
    check((await own.open('182188')).lists[0]?.rows.filter(r => /^\d+$/.test(r.id) && r.picture).length >= 8, 'the Golf lost its generations');
  }
  if (id === 'bestiary') await drawings(own, getJson, doors);
  if (process.argv.includes('-v')) console.log(JSON.stringify(page, null, 1).slice(0, 3500));
}
process.exit(bad ? 1 : 0);

/** Every drawing in the bestiary belongs to a real monster and still exists. */
async function drawings(own, getJson, doors) {
  const code = await readFile(here('addons/bestiary/addon.js'), 'utf8');
  const named = [...code.matchAll(/^    "([a-z -]+)": "/gm)].flatMap(m => m[1].split(' '));
  const real = (await getJson('https://www.dnd5eapi.co/api/2014/monsters')).results.map(m => m.index);
  for (const n of named) check(real.includes(n) || real.includes(`adult-${n}`), `there is no monster ${n}`);
  check(new Set(named).size === named.length, 'a monster has two drawings');
  const grouped = [];
  for (const d of doors) grouped.push(...(await own.search(d.name)).map(h => h.id));
  check(grouped.length === real.length && real.every(m => grouped.includes(m)), 'a monster is in no group, or in two');
  // every monster's name has one of these letters
  const hits = new Map();
  for (const l of 'aeiouy') for (const h of await own.search(l)) hits.set(h.id, h.picture);
  const urls = [...new Set([...hits.values()].filter(Boolean))];
  for (const u of urls) await exists(u);
  console.log('  drawings:', [...hits.values()].filter(Boolean).length, 'of', real.length, 'monsters,', urls.length, 'files');
}

/** Wikimedia turns away whoever asks for much at once. */
async function patient(u, method = 'GET') {
  for (let i = 0; ; i++) {
    const r = await fetch(u, { method, headers: { 'User-Agent': 'rateanything-addons-test' } });
    if (r.status !== 429 || i === 3) return r;
    await new Promise(ok => setTimeout(ok, 1000 * Math.min(Number(r.headers.get('retry-after')) || 10, 60)));
  }
}

async function exists(u) {
  const r = await patient(u, 'HEAD');
  check(r.ok && r.headers.get('content-type')?.startsWith('image/'), `no picture at ${u} (${r.status})`);
  await new Promise(ok => setTimeout(ok, 150));
}
