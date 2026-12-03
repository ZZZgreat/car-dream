import { mkdirSync, writeFileSync } from 'node:fs';

const PORT = 9222;
const URL = process.argv[2] || 'http://127.0.0.1:8766/tools/export/export-scenes.html';
const OUT_DIR = process.argv[3] || 'D:/gametree/01-合成/code/assets/scenes';
const THEMES = ['grass', 'city', 'lake', 'mountain', 'snow', 'desert'];

const target = await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(URL)}`, {
  method: 'PUT'
}).then((response) => response.json());

const ws = new WebSocket(target.webSocketDebuggerUrl);
const pending = new Map();
let seq = 0;

ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(JSON.stringify(message.error)));
    else resolve(message.result);
  }
  if (message.method === 'Runtime.exceptionThrown') {
    const details = message.params.exceptionDetails;
    console.error('[page-error]', details.text, details.exception?.description || '');
  }
  if (message.method === 'Runtime.consoleAPICalled') {
    const text = message.params.args.map((arg) => arg.value ?? arg.description).join(' ');
    console.log('[page]', text);
  }
});

await new Promise((resolve) => ws.addEventListener('open', resolve, { once: true }));

function send(method, params = {}) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const result = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true
  });
  if (result.exceptionDetails) {
    throw new Error(JSON.stringify(result.exceptionDetails));
  }
  return result.result?.value;
}

await send('Page.enable');
await send('Runtime.enable');
await send('Page.navigate', { url: URL });

const deadline = Date.now() + 180000;
let status = null;
while (Date.now() < deadline) {
  await new Promise((resolve) => setTimeout(resolve, 1000));
  status = await evaluate(
    `JSON.stringify({ done: !!window.__EXPORT_DONE__, error: window.__EXPORT_ERROR__ || null, keys: Object.keys(window.__GLB_EXPORTS__ || {}) })`
  );
  const parsed = status ? JSON.parse(status) : null;
  if (parsed?.error) throw new Error(parsed.error);
  if (parsed?.done) break;
}

if (!status || !JSON.parse(status).done) {
  throw new Error('scene export timed out');
}

mkdirSync(OUT_DIR, { recursive: true });
for (const theme of THEMES) {
  const base64 = await evaluate(`window.__GLB_EXPORTS__[${JSON.stringify(theme)}] || ''`);
  if (!base64) throw new Error(`missing export for ${theme}`);
  const path = `${OUT_DIR}/scene_${theme}.glb`;
  writeFileSync(path, Buffer.from(base64, 'base64'));
  console.log('saved', path, Buffer.from(base64, 'base64').length);
}

ws.close();
