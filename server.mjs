import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), 'public');
const port = process.env.PORT || 3000;
const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png', '.mp4':'video/mp4' };

createServer(async (req, res) => {
  try {
    if (req.url === '/api/config') {
      // Solo expone si hay Firebase configurado y el tope de gasto. Nunca claves de RunPod.
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({
        firebaseConfigured: Boolean(process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_API_KEY),
        runpodConfigured: Boolean(process.env.RUNPOD_API_KEY),
        maxCostPerReelUsd: Number(process.env.MAX_COST_PER_REEL_USD || 1.5),
        firebase: process.env.FIREBASE_PROJECT_ID ? {
          apiKey: process.env.FIREBASE_API_KEY,
          authDomain: process.env.FIREBASE_AUTH_DOMAIN,
          projectId: process.env.FIREBASE_PROJECT_ID,
          storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
          messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID,
          appId: process.env.FIREBASE_APP_ID
        } : null
      }));
    }
    const path = normalize(decodeURIComponent(req.url.split('?')[0]));
    const file = join(root, path === '/' ? 'index.html' : path);
    if (!file.startsWith(root)) throw new Error('bad path');
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('No encontrado');
  }
}).listen(port, () => console.log(`ReelsFactory MX en http://localhost:${port}`));
