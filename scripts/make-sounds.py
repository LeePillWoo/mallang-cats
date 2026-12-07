# Builds sounds/*.mp3 from CC0 recordings on Freesound (sources and licences: sounds/CREDITS.md).
#   py scripts/make-sounds.py          needs ffmpeg on PATH and numpy
# Each recipe: Freesound id + preview key, the stretch to keep (s), a playback-rate change (pitch and speed together, like a tape),
# extra ffmpeg filters, and how loud it should sit (RMS dBFS). Everything is low-passed so nothing is sharp, faded at both ends, mono, small.
import os, subprocess, tempfile, urllib.request, numpy as np
OUT = os.path.join(os.path.dirname(__file__), '..', 'sounds')
CACHE = os.path.join(tempfile.gettempdir(), 'mallang-freesound')
SR = 32000
R = {  # name: (id_user, start, end, rate, filters, rms_db)
 'salgu-meow':   ('646955_9875501', 1.04, 1.96, 1.05, 'lowpass=f=5500', -19),   # two quick "meh"s: chatty
 'salgu-chatter':('646955_9875501', .02, .72, 1.15, 'lowpass=f=5500', -20),   # "meh, meh!" quicker and higher: a protest
 'moka-meow':    ('110011_1537422', .15, 1.25, .84, 'lowpass=f=4200', -20),    # slowed, sleepy "myaaow"
 'moka-grumble': ('850104_18444603', .15, .80, .80, 'lowpass=f=3000', -21),    # a low "mrrr"
 'huchu-meow':   ('448084_9159316', .00, .60, 1.00, 'afftdn=nf=-35,tremolo=f=10:d=.3,lowpass=f=6000', -21),  # small and shaky
 'huchu-whine':  ('795848_17024390', .00, .72, 1.08, 'afftdn=nf=-35,tremolo=f=8:d=.4,lowpass=f=5500', -22),
 'bam-meow':     ('763906_13111422', 1.00, 1.62, .92, 'lowpass=f=4000', -21),   # low and offhand
 'bam-grumble':  ('845517_789424', 1.15, 1.90, .85, 'lowpass=f=3500', -21),    # unimpressed "mrraow"
 'tori-meow':    ('686775_2956624', .15, .75, 1.15, 'lowpass=f=6000', -20),    # bright, up and down
 'tori-trill':   ('850104_18444603', .15, .80, 1.35, 'lowpass=f=5000', -20),   # a playful "brrp!"
 'trill':        ('850104_18444603', .15, .80, 1.00, 'lowpass=f=4000', -21),   # picked up (pitched per cat in sound.js)
 'yawn':         ('412017_3652520', .25, 1.10, .66, 'lowpass=f=2600', -24),
 'purr':         ('553375_3940234', .68, 3.22, 1.00, 'highpass=f=40,lowpass=f=1400', -24),
 'land':         ('872227_19256798', .03, .40, 1.00, 'lowpass=f=3000', -20),   # soft pillow pat
 'bump':         ('743678_2617407', .12, .60, .90, 'lowpass=f=2500', -21),     # pushed off: a duller pat
}
def get(key):
    os.makedirs(CACHE, exist_ok=True); f = os.path.join(CACHE, key + '.mp3'); i = int(key.split('_')[0])
    if not os.path.exists(f):
        urllib.request.urlretrieve(f'https://cdn.freesound.org/previews/{i // 1000}/{key}-hq.mp3', f)
    return f
os.makedirs(OUT, exist_ok=True)
for name, (key, a, b, rate, filt, db) in R.items():
    chain = f'atrim={a}:{b},asetpts=N/SR/TB,aresample=44100,asetrate={44100 * rate:.0f},aresample={SR},highpass=f=90,{filt}'
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', get(key), '-ac', '1', '-af', chain, '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).copy()
    x *= 10 ** (db / 20) / (np.sqrt((x ** 2).mean()) + 1e-9)
    x *= min(1, .7 / (np.abs(x).max() + 1e-9))                       # never louder than -3 dBFS at the peak
    n = len(x); fi, fo = int(.008 * SR), min(int(.12 * SR), n // 3)
    x[:fi] *= np.linspace(0, 1, fi); x[n - fo:] *= np.linspace(1, 0, fo) ** 2
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '48k',
                    os.path.join(OUT, name + '.mp3')], input=x.tobytes(), check=True)
    print(f'{name:14s} {n / SR:.2f}s peak {20 * np.log10(np.abs(x).max()):.1f} dB')

# Room backgrounds: longer stretches that loop. The end is cross-faded into the start (2 s), so the seam cannot be heard.
LOOP = {  # name: (id_user, start, end, filters, rms_db)
 'waves':    ('352356_2309965', 1.0, 25.0, 'lowpass=f=3500', -24),     # small waves lapping on sand, close by
 'crickets': ('129678_2362707', 0.0, 15.5, 'highpass=f=1500,lowpass=f=6000', -30),  # crickets outside a summer night window
 'musicbox': ('158206_94105', 0.0, 33.8, 'afftdn=nf=-40,lowpass=f=5000', -24),  # an old music box: Brahms' Lullaby (public domain)
}
for name, (key, a, b, filt, db) in LOOP.items():
    chain = f'atrim={a}:{b},asetpts=N/SR/TB,aresample={SR},highpass=f=60,{filt}'
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', get(key), '-ac', '1', '-af', chain, '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).copy(); f = 2 * SR
    x *= 10 ** (db / 20) / (np.sqrt((x ** 2).mean()) + 1e-9); x *= min(1, .5 / (np.abs(x).max() + 1e-9))
    r = np.linspace(0, 1, f); x[:f] = x[:f] * r + x[-f:] * (1 - r); x = x[:-f]
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '40k',
                    os.path.join(OUT, name + '.mp3')], input=x.tobytes(), check=True)
    print(f'{name:14s} {len(x) / SR:.2f}s loop')
