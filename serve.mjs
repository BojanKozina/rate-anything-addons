// node serve.mjs [port]: lets the app load add-ons from this folder while you work on them.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const port = Number(process.argv[2] ?? 4173);
const TYPES = { '.json': 'application/json', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };

createServer(async (req, res) => {
  const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Private-Network': 'true', 'Cache-Control': 'no-store' };
  if (req.method === 'OPTIONS') return res.writeHead(204, headers).end();
  const file = normalize(join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  const type = TYPES[file.slice(file.lastIndexOf('.'))];
  try {
    if (!type || !file.startsWith(root) || file.includes(`${sep}.`)) throw new Error('not served');
    const body = await readFile(file);
    res.writeHead(200, { ...headers, 'Content-Type': type.startsWith('image/') ? type : `${type}; charset=utf-8` }).end(body);
  } catch {
    res.writeHead(404, headers).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`Add-ons at http://localhost:${port}, for example http://localhost:${port}/starter`));
