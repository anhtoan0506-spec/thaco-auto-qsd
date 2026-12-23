// Node.js production server for Vibe Hosting (Nhân Hòa) & self-hosted deployments
// Serves static frontend assets (with Gzip + in-memory cache) and mounts Web-standard /api/* handlers.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const gzipAsync = promisify(zlib.gzip);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const MAX_BODY_BYTES = 32 * 1024 * 1024; // 32 MB

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.gs': 'text/plain; charset=utf-8'
};

const COMPRESSIBLE_EXTS = new Set(['.html', '.css', '.js', '.json', '.svg', '.gs']);
const staticCache = new Map();

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=()',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self' https://script.google.com https://script.googleusercontent.com; frame-ancestors 'self'; base-uri 'self'; form-action 'self'"
};

const ALLOWED_VALUATION_ORIGINS = new Set([
  'https://dinh-gia-nhanh-usedcar-thacoauto.netlify.app',
  'http://127.0.0.1:8765',
  'http://localhost:8765'
]);

const API_ROUTES = {
  '/api/auth': () => import('./api/auth.js'),
  '/api/db-sync': () => import('./api/db-sync.js'),
  '/api/sheets-proxy': () => import('./api/sheets-proxy.js'),
  '/api/gsheet-import': () => import('./api/gsheet-import.js'),
  '/api/gsheet-plan': () => import('./api/gsheet-plan.js'),
  '/api/valuation': () => import('./api/valuation.js')
};

function acceptsGzip(req) {
  return /\bgzip\b/i.test(String(req.headers['accept-encoding'] || ''));
}

function readBodyBuffer(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function isAllowedStaticPath(relPath) {
  return (
    relPath === 'index.html' ||
    relPath === 'styles.css' ||
    relPath === 'favicon.ico' ||
    relPath.startsWith('js/') ||
    relPath.startsWith('assets/') ||
    relPath.startsWith('valuation/') ||
    relPath.startsWith('google-apps-script/')
  );
}

async function getCachedStatic(normalized, filePath) {
  const hit = staticCache.get(normalized);
  if (hit) return hit;

  const raw = await fs.readFile(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const cacheCtrl = ext === '.html' ? 'no-cache' : 'public, max-age=86400';
  const etag = `"${crypto.createHash('sha1').update(raw).digest('hex').slice(0, 16)}"`;
  const gzipped = (COMPRESSIBLE_EXTS.has(ext) && raw.length >= 1024) ? await gzipAsync(raw) : null;

  const entry = { raw, gzipped, mime, cacheCtrl, etag };
  staticCache.set(normalized, entry);
  return entry;
}

const server = http.createServer(async (req, res) => {
  try {
    const proto = (req.headers['x-forwarded-proto'] || 'http').toString().split(',')[0].trim();
    const host = (req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`).toString().split(',')[0].trim();
    const reqUrl = new URL(req.url || '/', `${proto}://${host}`);
    const pathname = reqUrl.pathname;

    if (pathname === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end('{"ok":true}');
      return;
    }

    // API routes (never cached; Gzip-compressed for large JSON/SQL payloads)
    if (API_ROUTES[pathname]) {
      const origin = String(req.headers.origin || '').trim();
      const allowCors = pathname === '/api/valuation' && ALLOWED_VALUATION_ORIGINS.has(origin);
      const method = (req.method || 'GET').toUpperCase();

      if (allowCors && method === 'OPTIONS') {
        res.writeHead(204, {
          ...SECURITY_HEADERS,
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Access-Control-Allow-Headers': 'X-Valuation-Key, Content-Type',
          'Access-Control-Max-Age': '86400',
          Vary: 'Origin',
          'Cache-Control': 'no-store'
        });
        res.end();
        return;
      }

      const mod = await API_ROUTES[pathname]();
      const handler = mod[method];
      if (typeof handler !== 'function') {
        res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: false, error: 'Method Not Allowed' }));
        return;
      }

      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (Array.isArray(v)) v.forEach((item) => headers.append(k, item));
        else if (v !== undefined) headers.set(k, v);
      }

      let body = undefined;
      if (method !== 'GET' && method !== 'HEAD') {
        body = await readBodyBuffer(req);
      }

      const webReq = new Request(reqUrl.toString(), { method, headers, body });
      const webRes = await handler(webReq);

      const outHeaders = { ...SECURITY_HEADERS, 'Cache-Control': 'no-store' };
      if (allowCors) {
        outHeaders['Access-Control-Allow-Origin'] = origin;
        outHeaders['Vary'] = 'Origin';
      }
      const setCookies = typeof webRes.headers.getSetCookie === 'function' ? webRes.headers.getSetCookie() : [];
      webRes.headers.forEach((val, key) => {
        if (key.toLowerCase() !== 'set-cookie' && key.toLowerCase() !== 'content-length') outHeaders[key] = val;
      });
      if (setCookies.length) outHeaders['Set-Cookie'] = setCookies;

      let buf = Buffer.from(await webRes.arrayBuffer());
      const cType = String(outHeaders['Content-Type'] || outHeaders['content-type'] || '');
      if (acceptsGzip(req) && buf.length >= 1024 && /json|text|sql|javascript/i.test(cType)) {
        buf = await gzipAsync(buf);
        outHeaders['Content-Encoding'] = 'gzip';
        outHeaders['Vary'] = outHeaders['Vary'] ? `${outHeaders['Vary']}, Accept-Encoding` : 'Accept-Encoding';
      }
      res.writeHead(webRes.status, outHeaders);
      res.end(buf);
      return;
    }

    if (pathname.startsWith('/api/')) {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: false, error: 'API route not found' }));
      return;
    }

    // Static files (Gzip + in-memory cache + ETag)
    let decodedPath;
    try {
      decodedPath = decodeURIComponent(pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, ''));
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad Request');
      return;
    }
    if (decodedPath === 'valuation' || decodedPath === 'valuation/') decodedPath = 'valuation/index.html';
    const normalized = path.posix.normalize(decodedPath).replace(/^(\.\.[/\\])+/, '');
    if (normalized.includes('..') || !isAllowedStaticPath(normalized)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    const filePath = path.resolve(__dirname, normalized);
    if (!filePath.startsWith(__dirname)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    const entry = await getCachedStatic(normalized, filePath);
    if (req.headers['if-none-match'] === entry.etag) {
      res.writeHead(304, { ...SECURITY_HEADERS, ETag: entry.etag, 'Cache-Control': entry.cacheCtrl });
      res.end();
      return;
    }

    const headers = {
      ...SECURITY_HEADERS,
      'Content-Type': entry.mime,
      'Cache-Control': entry.cacheCtrl,
      ETag: entry.etag
    };
    if (entry.gzipped && acceptsGzip(req)) {
      headers['Content-Encoding'] = 'gzip';
      headers['Vary'] = 'Accept-Encoding';
      res.writeHead(200, headers);
      res.end(entry.gzipped);
    } else {
      res.writeHead(200, headers);
      res.end(entry.raw);
    }
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    console.error('Server error:', err);
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ ok: false, error: 'Internal Server Error' }));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`THACO AUTO QSD server listening on http://${HOST}:${PORT}`);
});
