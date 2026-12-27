/**
 * Serves the page on this laptop, and does the two jobs that need a secret:
 * asking Gemini, and opening WhatsApp to the hospital. The secrets are in .env.
 */

import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { askCoach } from './coach.js';

const PORT = Number(process.env.PORT ?? 3000);
const PROJECT = new URL('../', import.meta.url);
const PUBLIC_FILES = /^\/(index\.html|sw\.js|(css|js|vendor)\/.+)$/; // nothing else can be opened
const LONGEST_REQUEST = 20_000; // characters
const TYPES = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
};

const ROUTES = {
  'GET /api/status': (request, response) => {
    sendJson(response, { hospital: Boolean(process.env.HOSPITAL_NUMBER) });
  },
  'GET /api/hospital': openHospitalChat,
  'POST /api/coach': async (request, response) => {
    sendJson(response, await askCoach(await readJson(request)));
  },
};

try {
  process.loadEnvFile(new URL('.env', PROJECT));
} catch {
  console.warn('No .env file, so the page will use its saved advice instead of Gemini.');
}

createServer(async (request, response) => {
  const url = new URL(request.url, `http://localhost:${PORT}`);
  const answer = ROUTES[`${request.method} ${url.pathname}`] ?? sendFile;
  try {
    if (isFromOurPage(request)) await answer(request, response, url);
    else response.writeHead(403).end();
  } catch (error) {
    console.error(request.method, url.pathname, error.message);
    response.writeHead(500).end();
  }
}).listen(PORT, 'localhost', () => console.log(`Dhadkan is at http://localhost:${PORT}`));

/** Other websites open in the same browser may not use this server. */
function isFromOurPage({ headers }) {
  return headers.host === `localhost:${PORT}` && headers['sec-fetch-site'] !== 'cross-site';
}

/** Opens the WhatsApp app with the note written. The number never reaches the page. */
function openHospitalChat(request, response, { searchParams }) {
  const number = process.env.HOSPITAL_NUMBER.replace(/\D/g, '');
  const note = encodeURIComponent(searchParams.get('note'));
  response.writeHead(302, { location: `whatsapp://send?phone=${number}&text=${note}` }).end();
}

async function sendFile(request, response, { pathname }) {
  const path = pathname === '/' ? '/index.html' : pathname;
  const file = PUBLIC_FILES.test(path) && (await readFile(new URL(`.${path}`, PROJECT)).catch(() => null));
  if (!file) return response.writeHead(404).end();
  const type = TYPES[extname(path)] ?? 'application/octet-stream';
  response.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' }).end(file);
}

function sendJson(response, data) {
  response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(data));
}

async function readJson(request) {
  request.setEncoding('utf8');
  let text = '';
  for await (const part of request) {
    text += part;
    if (text.length > LONGEST_REQUEST) throw new Error('The request is too long.');
  }
  return JSON.parse(text);
}
