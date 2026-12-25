// node worker/test.mjs: tries worker.js without Cloudflare or a real API.
import assert from 'node:assert/strict';
import worker from './worker.js';

const kept = new Map(), asked = [], later = [];
globalThis.caches = { default: { match: async u => kept.get(u)?.clone(), put: async (u, r) => { kept.set(u, r); } } };
let answers = () => Response.json({ ok: 1 });
globalThis.fetch = async (url, init) => { asked.push([String(url), init.headers]); return answers(); };
const ask = (path, init, env = { API_KEY: 'secret' }) =>
  worker.fetch(new Request(`https://me.workers.dev${path}`, init), env, { waitUntil: p => later.push(p) });

const first = await ask('/search?q=a');
assert.deepEqual(await first.json(), { ok: 1 });
assert.equal(first.headers.get('Access-Control-Allow-Origin'), '*');
assert.deepEqual([asked[0][0], asked[0][1].Authorization], ['https://api.example.com/search?q=a', 'Bearer secret']);
await Promise.all(later);
await ask('/search?q=a');
assert.equal(asked.length, 1, 'the same question reached the API twice');
for (const p of ['/admin', '/items/a/b', '/items/%2e%2e%2fadmin', '//evil.com/search']) assert.equal((await ask(p)).status, 404, p);
assert.equal((await ask('/search', { method: 'POST' })).status, 405);
assert.equal((await ask('/search?q=b', {}, {})).status, 500);
assert.equal(asked.length, 1, 'something refused still reached the API');
answers = () => new Response('your key secret is wrong', { status: 401 });
const failed = await ask('/search?q=c');
assert.equal(failed.status, 502);
assert.ok(!(await failed.text()).includes('secret'), 'the key got out');
await Promise.all(later);
assert.equal(kept.size, 1, 'a failed answer was kept');
console.log('worker.js works');
