import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_ROOT = path.resolve(__dirname);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

const SERVABLE_FILES = new Set([
  'index.html',
  'styles.css',
  'data.js',
  'app.js',
]);

export function parsePort(argv = process.argv.slice(2), env = process.env) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--port' && argv[i + 1]) {
      const parsed = Number.parseInt(argv[i + 1], 10);
      if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) return parsed;
    } else if (arg.startsWith('--port=')) {
      const parsed = Number.parseInt(arg.slice('--port='.length), 10);
      if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) return parsed;
    }
  }
  if (env.PORT) {
    const parsed = Number.parseInt(env.PORT, 10);
    if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) return parsed;
  }
  return 4173;
}

export function resolveSafeFile(requestPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(requestPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;

  const trimmed = decoded.split('?')[0].split('#')[0];
  if (trimmed === '/' || trimmed === '') {
    return path.join(PUBLIC_ROOT, 'index.html');
  }

  // Strip leading slashes and resolve strictly within PUBLIC_ROOT
  const rel = trimmed.replace(/^\/+/, '');
  if (!rel || rel.includes('..') || rel.includes('\\')) {
    return null;
  }

  // For clean route fallback (paths without a file extension), serve index.html
  if (!path.extname(rel)) {
    return path.join(PUBLIC_ROOT, 'index.html');
  }

  if (!SERVABLE_FILES.has(rel)) {
    return null;
  }

  const resolved = path.resolve(PUBLIC_ROOT, rel);
  if (!resolved.startsWith(PUBLIC_ROOT + path.sep)) {
    return null;
  }
  return resolved;
}

export function createAppServer() {
  return http.createServer(async (req, res) => {
    if (!req.url || (req.method !== 'GET' && req.method !== 'HEAD')) {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
      return;
    }

    const rawPath = req.url.split('?')[0];
    if (rawPath === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }

    const filePath = resolveSafeFile(req.url);
    if (!filePath) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    try {
      const content = await fs.readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      const mimeType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': mimeType,
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      });
      if (req.method === 'HEAD') {
        res.end();
      } else {
        res.end(content);
      }
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
    }
  });
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectExecution) {
  const port = parsePort();
  const server = createAppServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`Hanbit (한빛) running at http://127.0.0.1:${port}`);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
