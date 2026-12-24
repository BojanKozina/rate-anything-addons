// node test.mjs: asks the real websites, so it needs the internet.
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
const here = name => new URL(name, import.meta.url);
const CASES = { bestiary: ['dragon', 'zzqx'], yugioh: ['dark magician', 'zzqx'], cars: ['golf', 'zzqx'] };
let bad = 0;
const check = (ok, what) => { if (!ok) { bad++; console.log('  FAILED:', what); } };

for (const { id, path } of JSON.parse(await readFile(here('registry.json'))).addons) {
  const addon = JSON.parse(await readFile(here(`${path}/addon.json`)));
  check(addon.id === id, 'the id differs from the list');
  if (!addon.hosts?.length) { console.log(id, 'has no script'); continue; }
  let own;
  const listed = u => addon.hosts.includes(new URL(u).hostname);
  const getJson = async u => {
    check(listed(u), `calls ${u}, which is not in hosts`);
    const r = await fetch(u, { headers: { 'User-Agent': 'rateanything-addons-test' } });
    if (!r.ok) throw Object.assign(new Error(`answered ${r.status}`), { status: r.status });
    return r.json();
  };
  vm.runInNewContext(await readFile(here(`${path}/addon.js`), 'utf8'), { rateAnything: f => { own = f; }, getJson, URLSearchParams, Map, Promise });
  const [hits, none] = [await own.search(CASES[id][0]), await own.search(CASES[id][1])];
  check(hits.length > 3 && hits.every(h => h.id && h.title), 'search found too little');
  check(none.length === 0, 'found something for nonsense');
  const page = await own.open(hits[0].id);
  check(page.title && page.facts.filter(f => f.value).length > 3, 'the page is too empty');
  check([page.picture, ...hits.map(h => h.picture)].filter(Boolean).every(listed), 'a picture is not from hosts');
  console.log(id, '-', hits.length, 'found, first:', page.title);
  if (process.argv.includes('-v')) console.log(JSON.stringify(page, null, 1).slice(0, 3500));
}
process.exit(bad ? 1 : 0);
