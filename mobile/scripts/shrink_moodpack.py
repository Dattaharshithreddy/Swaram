"""Kaggle refuses notebooks over 1 MB: store the mood clips as 24 kHz mono high-quality Vorbis (soundfile reads it by content, so the .wav name stays) and drop unused moods."""
import glob, os, numpy as np, soundfile as sf
from math import gcd
from scipy.signal import resample_poly
for f in glob.glob('mobile/moodpack/*.wav'):
    if os.path.basename(f) in ('DISGUST.wav', 'CONV.wav'): os.remove(f); continue
    a, sr = sf.read(f, dtype='float32'); a = a.mean(1) if a.ndim > 1 else a
    if sr != 24000: g = gcd(sr, 24000); a = resample_poly(a, 24000 // g, sr // g)
    n0 = os.path.getsize(f); sf.write(f, np.clip(a, -1, 1), 24000, format='OGG', subtype='VORBIS', compression_level=0.1); print(os.path.basename(f), round(len(a) / 24000, 1), 's', n0 // 1024, '->', os.path.getsize(f) // 1024, 'KB')
