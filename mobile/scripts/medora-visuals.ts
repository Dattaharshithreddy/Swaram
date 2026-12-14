/**
 * Medora Short stills: pushes a Kaggle GPU notebook that draws every shot in medora/shots.json
 * with RealVisXL (two seeds each), waits, and saves medora.zip to render-out/.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pushNotebook, runOutputs, runStatus } from '../src/edge/kaggle.ts';

const auth = { username: process.env.KAGGLE_USERNAME ?? '', token: process.env.KAGGLE_API_TOKEN ?? '' };
if (!auth.username || !auth.token) throw new Error('Kaggle secrets missing');
const shots = readFileSync('../medora/shots.json', 'utf-8');
const code = readFileSync('../medora/gen.py', 'utf-8').replace('S = MEDORA', `S = ${JSON.stringify(JSON.parse(shots))}`);
const nb = { cells: [{ cell_type: 'code', source: code, metadata: {}, outputs: [], execution_count: null }], metadata: {}, nbformat: 4, nbformat_minor: 5 };
const slug = 'medora-visuals';
const t0 = Date.now();
if (!process.env.FETCH_ONLY) {
  const pushed = await pushNotebook(auth, slug, nb as never, { gpu: true, internet: true, timeoutSeconds: 5400 });
  console.log('pushed', pushed.url ?? '');
}
let state = '';
for (let i = 0; i < (process.env.FETCH_ONLY ? 1 : 300); i++) {
  await new Promise((r) => setTimeout(r, 20000));
  const s = await runStatus(auth, slug);
  if (i % 3 === 0) console.log(`${Math.round((Date.now() - t0) / 60000)} min`, s.state, s.raw, s.message ?? '');
  state = s.state;
  if (['complete', 'error', 'cancelled'].includes(s.state)) break;
  if (s.state === 'unknown' && i > 6) { const o = await runOutputs(auth, slug).catch(() => ({ files: [] })); if (o.files.some((f) => f.fileName.endsWith('medora.zip'))) { state = 'complete'; break; } }
}
const out = await runOutputs(auth, slug);
if (state !== 'complete' && !out.files.some((f) => f.fileName.endsWith('medora.zip'))) {
  console.log((out.log ?? '').slice(-4000));
  throw new Error(`ended as ${state}`);
}
const zip = out.files.find((f) => f.fileName.endsWith('medora.zip'));
if (!zip) throw new Error('no medora.zip: ' + out.files.map((f) => f.fileName).join(', '));
mkdirSync('render-out', { recursive: true });
writeFileSync('render-out/medora.zip', new Uint8Array(await (await fetch(zip.url)).arrayBuffer()));
console.log(`done in ${Math.round((Date.now() - t0) / 60000)} min`);
