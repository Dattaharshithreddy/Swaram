/**
 * Medora English narration in the owner's own voice: Chatterbox TTS cloned from his Swaram recordings, on a Kaggle T4.
 * One wav per sentence (best of up to 4 seeds by expected length). Output: render-out/medora-cb.zip
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pushNotebook, runOutputs, runStatus } from '../src/edge/kaggle.ts';
const auth = { username: process.env.KAGGLE_USERNAME ?? '', token: process.env.KAGGLE_API_TOKEN ?? '' };
const DS = process.env.DATASET ?? 'swaram-pro-mvo2m5ibur5';
const ONLY = (process.env.ONLY ?? '').split(',').filter(Boolean).map(Number);
const L = (JSON.parse(readFileSync('scripts/medora_bp_lines.json', 'utf-8')).lines as { i: number; tts: string }[]).filter((l) => !ONLY.length || ONLY.includes(l.i));
const SEEDS = process.env.SEEDS ?? '11, 23, 37, 51';
const inner = `
import glob, os, json, random, zipfile, torch, numpy as np, soundfile as sf, librosa as lr
import perth
if getattr(perth, 'PerthImplicitWatermarker', None) is None: perth.PerthImplicitWatermarker = perth.DummyWatermarker
from chatterbox.tts import ChatterboxTTS
LINES = ${JSON.stringify(L)}
m = glob.glob('/kaggle/input/**/metadata.csv', recursive=True); assert m, glob.glob('/kaggle/input/**', recursive=True)[:40]
rows = [l.split('|', 1) for l in open(m[0], encoding='utf-8').read().splitlines() if '|' in l]
c = []
for n, t in rows:
    f = glob.glob(os.path.dirname(m[0]) + '/**/' + n, recursive=True)
    if not f: continue
    d = lr.get_duration(path=f[0])
    if 3.0 <= d <= 12: c.append((d, f[0]))
c.sort(key=lambda x: -x[0]); pick, tot = [], 0.0
for x in c:
    if tot + x[0] > 12: continue
    pick.append(x); tot += x[0]
    if tot >= 9: break
ws = []
for x in pick:
    w, _ = lr.load(x[1], sr=24000, mono=True); w, _ = lr.effects.trim(w, top_db=35); ws += [w, np.zeros(7200, np.float32)]
sf.write('/kaggle/working/ref.wav', np.concatenate(ws[:-1]), 24000); print('reference', len(pick), 'clips', round(tot, 1), 's', flush=True)
model = ChatterboxTTS.from_pretrained(device='cuda')
os.makedirs('/kaggle/working/out', exist_ok=True)
rep = []
for L in LINES:
    t = L['tts']; exp = len(t.split()) * 0.36 + 0.5; best = None
    for s in [${SEEDS}]:
        torch.manual_seed(s); random.seed(s); np.random.seed(s)
        w = model.generate(t, audio_prompt_path='/kaggle/working/ref.wav', exaggeration=0.5, cfg_weight=0.45, temperature=0.7)
        d = w.shape[-1] / model.sr; err = abs(d - exp) / exp
        if best is None or err < best[0]: best = (err, w, d, s)
        if err < 0.15: break
    sf.write(f"/kaggle/working/out/s{L['i']:02d}.wav", best[1].squeeze().cpu().numpy(), model.sr)
    rep.append({'i': L['i'], 'dur': round(best[2], 2), 'exp': round(exp, 2), 'seed': best[3]}); print(rep[-1], flush=True)
json.dump(rep, open('/kaggle/working/out/report.json', 'w'))
with zipfile.ZipFile('/kaggle/working/medora-cb.zip', 'w') as z:
    for f in sorted(os.listdir('/kaggle/working/out')): z.write('/kaggle/working/out/' + f, f)
print('ALL DONE')
`;
const code = `
import subprocess, sys
open('/kaggle/working/gen.py', 'w').write(${JSON.stringify(inner)})
r = subprocess.run('pip install -q uv && uv venv -p 3.11 /kaggle/working/cb && uv pip install --python /kaggle/working/cb/bin/python torch==2.6.0 torchaudio==2.6.0 "numpy<1.26" setuptools wheel cython 2>&1 | tail -3 && uv pip install --python /kaggle/working/cb/bin/python --no-build-isolation chatterbox-tts librosa soundfile 2>&1 | tail -15 && /kaggle/working/cb/bin/python -c "import torch, chatterbox; print(torch.__version__, torch.cuda.is_available())"', shell=True)
print('install', r.returncode, flush=True)
r = subprocess.run(['/kaggle/working/cb/bin/python', '/kaggle/working/gen.py'])
print('gen', r.returncode)
import shutil; shutil.rmtree('/kaggle/working/cb', ignore_errors=True)
`;
const nb = { cells: [{ cell_type: 'code', source: code, metadata: {}, outputs: [], execution_count: null }], metadata: { kernelspec: { name: 'python3', display_name: 'Python 3', language: 'python' }, language_info: { name: 'python' } }, nbformat: 4, nbformat_minor: 5 };
const slug = process.env.SLUG ?? 'swaram-medora-cb';
const t0 = Date.now();
for (let w = 0; ; w++) {
  try { await pushNotebook(auth, slug, nb as never, { gpu: true, internet: true, timeoutSeconds: 5400, datasetSources: [DS] }); break; }
  catch (e) { if (!String(e).includes('GPU session count') || w > 48) throw e; console.log('GPU slots busy, waiting 5 min'); await new Promise((r) => setTimeout(r, 300000)); }
}
console.log('pushed', L.length, 'lines');
let state = '';
for (let i = 0; i < 270; i++) {
  await new Promise((r) => setTimeout(r, 20000));
  const s = await runStatus(auth, slug); state = s.state;
  if (i % 3 === 0) console.log(`${Math.round((Date.now() - t0) / 60000)} min`, s.state, s.raw ?? '');
  if (['complete', 'error', 'cancelled'].includes(s.state)) break;
  if (s.state === 'unknown' && i % 6 === 5) { const o = await runOutputs(auth, slug).catch(() => ({ files: [] as { fileName: string }[] })); if (o.files.some((f) => f.fileName.endsWith('medora-cb.zip'))) { state = 'complete'; break; } }
}
const out = await runOutputs(auth, slug);
const zip = out.files.find((f) => f.fileName.endsWith('medora-cb.zip'));
if (!zip) { console.log((out.log ?? '').slice(-5000)); throw new Error('ended as ' + state); }
mkdirSync('render-out', { recursive: true });
writeFileSync('render-out/medora-cb.zip', new Uint8Array(await (await fetch(zip.url)).arrayBuffer()));
console.log(`done in ${Math.round((Date.now() - t0) / 60000)} min`);
