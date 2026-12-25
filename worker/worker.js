// A small server that keeps your API key secret. Your add-on asks this, this asks the API with the key.
// How to put it online: README.md, "An API that needs a secret key".

// 1. The API it passes questions on to.
const API = 'https://api.example.com';
// 2. The only paths it answers. Keep this short: anyone who finds the address can use it.
const PATHS = [/^\/search$/, /^\/items\/[A-Za-z0-9-]+$/];
// 3. How the API wants its key. Many want a header like this one; for a key in the address use
//    `url.searchParams.set('api_key', key)` and return {}.
const withKey = (url, key) => ({ Authorization: `Bearer ${key}` });
// 4. How long an answer is kept, in seconds. A question asked again in that time costs the API nothing.
const KEEP = 3600;

// The add-on runs in a closed-off frame without an address of its own, so every address has to be allowed.
const CORS = { 'Access-Control-Allow-Origin': '*' };
const say = (status, error) => Response.json({ error }, { status, headers: CORS });

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (request.method !== 'GET') return say(405, 'Only GET works here.');
    const { pathname, search } = new URL(request.url);
    if (!PATHS.some(p => p.test(pathname))) return say(404, 'This address is not in PATHS.');
    if (search.length > 300) return say(414, 'That question is too long.');
    if (!env.API_KEY) return say(500, 'The secret API_KEY is missing.');

    const kept = await caches.default.match(request.url);
    if (kept) return kept;

    const url = new URL(API + pathname + search);
    const headers = { Accept: 'application/json', ...withKey(url, env.API_KEY) };
    const answer = await fetch(url, { headers }).catch(() => null);
    // only the number: an API's own error can have the key in it
    if (!answer?.ok) return say(answer?.status === 404 || answer?.status === 429 ? answer.status : 502, `The API answered ${answer?.status ?? 'nothing'}.`);

    const reply = new Response(answer.body, { headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${KEEP}` } });
    ctx.waitUntil(caches.default.put(request.url, reply.clone()));
    return reply;
  }
};
