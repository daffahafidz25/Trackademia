# Generate voice over (Piper neural, offline) per baris → vo/*.wav + vo/vo.json (durasi).
#   .venv-tts\Scripts\python.exe vo.py
import json
import wave
from pathlib import Path

from piper import PiperVoice, SynthesisConfig

ROOT = Path(__file__).parent
OUT = ROOT / "vo"
OUT.mkdir(exist_ok=True)

# id, teks (bahasa Inggris), length_scale (>1 = lebih lambat)
LINES = [
    ("v01", "Every semester, it starts the same way.", 1.05),
    ("v02", "Deadlines, buried in your notes app.", 1.0),
    ("v03", "Reminders on sticky notes, that somehow disappear.", 1.0),
    ("v04", "Instructions in one place. Files in another. And the real deadline? Somewhere in the group chat.", 0.95),
    ("v05", "Powerful tools exist, but building your own system takes hours of setup.", 0.97),
    ("v06", "And your class schedule never quite makes it into your calendar.", 0.97),
    ("v07", "Staying organized, shouldn't be this complicated.", 1.08),
    ("v08", "So, what if everything could work together?", 1.08),
    ("v09", "Introducing, Trackademia.", 1.1),
    ("v10", "Your academic life, organized in one place.", 1.02),
    ("v11", "Every task, subtask, and deadline lives in one clear list, so you always know where to start.", 0.96),
    ("v12", "The dashboard shows what's due and what's late, and reminders arrive before deadlines slip by.", 0.96),
    ("v13", "Upload once, tag it by course, and your files stay organized, even in your Google Drive.", 0.96),
    ("v14", "Your weekly schedule spots clashes for you, and syncs straight to Google Calendar.", 0.97),
    ("v15", "Just sign in with S S O U I, and you're ready. No templates. No setup. Plus a focus timer, and your own Semester Wrapped.", 0.95),
    ("v16", "From scattered notes, to one clear system.", 1.03),
    ("v17", "Less chaos. More control.", 1.1),
    ("v18", "Trackademia.", 1.1),
]

voice = PiperVoice.load(str(ROOT / "tts-voices" / "en_US-ryan-high.onnx"))
meta = {}
for vid, text, ls in LINES:
    path = OUT / f"{vid}.wav"
    cfg = SynthesisConfig(length_scale=ls, noise_scale=0.6, noise_w_scale=0.75)
    with wave.open(str(path), "wb") as wf:
        voice.synthesize_wav(text, wf, syn_config=cfg)
    with wave.open(str(path), "rb") as wf:
        dur = wf.getnframes() / wf.getframerate()
        sr = wf.getframerate()
    meta[vid] = {"text": text, "dur": round(dur, 3), "sr": sr}
    print(f"{vid} {dur:5.2f}s  {text}")
(OUT / "vo.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
print("total", round(sum(m["dur"] for m in meta.values()), 1))
