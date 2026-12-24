"""Joins the narration sentences into one file per reel line (audio/l01.wav .. l13.wav) and uploads them, with the
sentence wavs, to the private HF bucket the render reads from. The voice never goes into this public repo."""
import glob, json, os, re, sys
import numpy as np, soundfile as sf
from huggingface_hub import HfApi
parts = json.load(open(f"scripts/{os.environ.get('REEL', 'tirumala')}_parts.json", encoding='utf-8'))
wav = {int(re.findall(r'\d+', os.path.basename(f))[-1]): f for f in glob.glob('render-out/narr/**/*.wav', recursive=True)}
missing = [p['i'] for p in parts if p['i'] not in wav]
if missing and not os.environ.get('ONLY'): sys.exit(f'missing sentences {missing}')
have_para = {q['para'] for q in parts if all(r['i'] in wav for r in parts if r['para'] == q['para'])}
os.makedirs('render-out/lines', exist_ok=True)
SR = 24000; gap = np.zeros(int(float(os.environ.get('GAP', 0.30)) * SR), np.float32); tail = np.zeros(int(float(os.environ.get('TAIL', 0.35)) * SR), np.float32)
MAXP = float(os.environ.get('MAX_PAUSE', 0))   # >0: any pause inside a sentence longer than this is shortened to it
def squeeze(a, MAXP=MAXP):   # a line can set its own max_pause
    if MAXP <= 0: return a
    w = int(0.02 * SR); n = len(a) // w; e = np.array([np.sqrt(np.mean(a[i * w:(i + 1) * w] ** 2)) for i in range(n)])
    quiet = e < max(1e-4, 10 ** (-30 / 20) * e.max()); out, i, f = [], 0, int(0.012 * SR); ramp = np.linspace(1, 0, f, dtype=np.float32)
    lead = next((k for k in range(n) if not quiet[k]), 0); trail = next((k for k in range(n - 1, -1, -1) if not quiet[k]), n - 1)
    k = lead; seg_start = lead * w
    while k <= trail:
        if quiet[k]:
            j = k
            while j <= trail and quiet[j]: j += 1
            if (j - k) * w > MAXP * SR:
                keep = int(MAXP * SR) // 2; a1 = a[seg_start:k * w + keep].copy(); a1[-f:] *= ramp; out.append(a1)
                seg_start = j * w - keep; nxt = a[seg_start:]; nxt[:f] *= ramp[::-1]
            k = j
        else: k += 1
    out.append(a[seg_start:(trail + 1) * w]); return np.concatenate(out)
if os.environ.get('PARTIAL'):   # single-sentence fixes: one file per requested sentence, to a scratch folder
    have_para = set(); [sf.write(f'render-out/lines/s{p["i"]:02d}.wav', np.concatenate([squeeze(sf.read(wav[p['i']], dtype='float32')[0], p.get('max_pause', MAXP)), tail]), SR, subtype='PCM_16') for p in parts if p['i'] in wav]   # tail = digital silence, so the preview splits per sentence
SENT = []; T0 = 0.0   # exact sentence times inside the joined narration (paragraph files in order)
for para in sorted(have_para):
    chunks = []; t = 0.0
    for p in [p for p in parts if p['para'] == para]:
        a, sr = sf.read(wav[p['i']], dtype='float32'); assert sr == SR, sr
        if a.ndim > 1: a = a.mean(1)
        a = squeeze(a, p.get('max_pause', MAXP)); g = np.zeros(int(p['gap_after'] * SR), np.float32) if p.get('gap_after') else gap
        SENT.append({'i': p['i'], 'para': para, 'start': round(T0 + t, 4), 'end': round(T0 + t + len(a) / SR, 4)}); t += (len(a) + len(g)) / SR
        chunks += [a, g]
    out = np.concatenate(chunks[:-1] + [tail]); T0 += len(out) / SR
    sf.write(f'render-out/lines/l{para + 1:02d}.wav', out, SR, subtype='PCM_16')
    print(f'l{para + 1:02d}', round(len(out) / SR, 2), 's')
import json as _j; _j.dump(SENT, open('render-out/lines/sent.json', 'w'))
api = HfApi(token=os.environ['HF_TOKEN'])
api.sync_bucket('render-out/lines', os.environ.get('AUDIO_DEST', 'hf://buckets/HarshithReddy05/tirumala-reel/audio'), quiet=True)
print('uploaded', len(os.listdir('render-out/lines')), 'line files')
