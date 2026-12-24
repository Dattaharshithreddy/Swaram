"""Transcribes a reel's narration line by line and prints text only. render/asr.json: {"path": "<reel>/<ver>", "v": n}"""
import json, os, io, urllib.request, soundfile as sf, soxr
from faster_whisper import WhisperModel
c = json.load(open('render/asr.json')); base = 'https://huggingface.co/buckets/HarshithReddy05/tirumala-reel/resolve/' + c['path'] + '/'
def get(n):
    return urllib.request.urlopen(urllib.request.Request(base + n, headers={'Authorization': 'Bearer ' + os.environ['HF_TOKEN']})).read()
m = None
if c.get('lines'):
    m = WhisperModel('large-v3', device='cpu', compute_type='int8', cpu_threads=4)
    for i in c['lines']:
        y, r = sf.read(io.BytesIO(get(f's{i:02d}.wav')), dtype='float32'); y = soxr.resample(y, r, 16000); y = y / abs(y).max() * .8
        g, _ = m.transcribe(y, language='te', beam_size=4, condition_on_previous_text=False); print('ASR', i, ' '.join(x.text.strip() for x in g), flush=True)
    raise SystemExit
S = json.loads(get('sent.json')); first = {}; W = {}
for s in S: first.setdefault(s['para'], s['start'])
for k in first: W[k], sr = sf.read(io.BytesIO(get(f'l{k+1:02d}.wav')), dtype='float32')
m = WhisperModel('large-v3', device='cpu', compute_type='int8', cpu_threads=4)
for s in S:
    if c.get('only') and s['i'] not in c['only']: continue
    o = first[s['para']]; a = soxr.resample(W[s['para']][int((s['start']-o)*sr):int((s['end']-o)*sr)], sr, 16000); a = a / abs(a).max() * .8
    g, _ = m.transcribe(a, language='te', beam_size=4, condition_on_previous_text=False)
    print('ASR', s['i'], ' '.join(x.text.strip() for x in g), flush=True)
