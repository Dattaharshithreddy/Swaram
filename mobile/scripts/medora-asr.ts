/** Word timings + a transcript check for the Medora narration: Whisper on Kaggle over the sentence files of swaram-medora-cb. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { pushNotebook, runOutputs, runStatus } from '../src/edge/kaggle.ts';
const auth = { username: process.env.KAGGLE_USERNAME ?? '', token: process.env.KAGGLE_API_TOKEN ?? '' };
const code = `
import subprocess, sys, glob, json, os, zipfile
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'openai-whisper'], check=True)
import whisper
z = glob.glob('/kaggle/input/**/medora-cb.zip', recursive=True); print(z)
os.makedirs('/kaggle/working/w', exist_ok=True); zipfile.ZipFile(z[0]).extractall('/kaggle/working/w')
m = whisper.load_model('medium.en', device='cuda')
out = {}
for f in sorted(glob.glob('/kaggle/working/w/s*.wav')):
    r = m.transcribe(f, word_timestamps=True, language='en', condition_on_previous_text=False)
    out[os.path.basename(f)] = {'text': r['text'].strip(), 'words': [{'w': w['word'].strip(), 's': round(w['start'], 3), 'e': round(w['end'], 3)} for s in r['segments'] for w in s['words']]}
    print(os.path.basename(f), r['text'].strip(), flush=True)
json.dump(out, open('/kaggle/working/asr.json', 'w'))
import shutil; shutil.rmtree('/kaggle/working/w')
`;
const nb = { cells: [{ cell_type: 'code', source: code, metadata: {}, outputs: [], execution_count: null }], metadata: { kernelspec: { name: 'python3', display_name: 'Python 3', language: 'python' }, language_info: { name: 'python' } }, nbformat: 4, nbformat_minor: 5 };
const slug = 'swaram-medora-asr';
for (let w = 0; ; w++) {
  try { await pushNotebook(auth, slug, nb as never, { gpu: true, internet: true, timeoutSeconds: 3600, kernelSources: [process.env.ASR_SRC ?? 'swaram-medora-cb'] }); break; }
  catch (e) { if (!String(e).includes('GPU session count') || w > 48) throw e; await new Promise((r) => setTimeout(r, 300000)); }
}
let state = '';
for (let i = 0; i < 180; i++) {
  await new Promise((r) => setTimeout(r, 20000));
  const s = await runStatus(auth, slug); state = s.state;
  if (['complete', 'error', 'cancelled'].includes(s.state)) break;
  if (s.state === 'unknown' && i % 6 === 5) { const o = await runOutputs(auth, slug).catch(() => ({ files: [] as { fileName: string }[] })); if (o.files.some((f) => f.fileName.endsWith('asr.json'))) break; }
}
const out = await runOutputs(auth, slug);
const f = out.files.find((x) => x.fileName.endsWith('asr.json'));
if (!f) { console.log((out.log ?? '').slice(-4000)); throw new Error('ended as ' + state); }
mkdirSync('render-out', { recursive: true });
writeFileSync('render-out/asr.json', new Uint8Array(await (await fetch(f.url)).arrayBuffer()));
console.log('asr done');
