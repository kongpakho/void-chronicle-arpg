"""Build the v10.1 SFX bank from the two original Sound renders (Python 3, FFmpeg)."""
from array import array
from pathlib import Path
import subprocess
import sys
import wave

ROOT = Path(__file__).resolve().parents[1]
ORIGINALS = ROOT / "art_raw/v10.1/audio"
RATE = 48000


def pcm(duration):
    for file in ORIGINALS.glob("*.wav"):
        with wave.open(str(file), "rb") as src:
            if src.getnframes() != round(duration * RATE):
                continue
            if (src.getnchannels(), src.getsampwidth(), src.getframerate()) != (2, 2, RATE):
                raise ValueError("Expected 48 kHz stereo PCM16")
            data = array("h", src.readframes(src.getnframes()))
            if sys.byteorder != "little":
                data.byteswap()
            return data
    raise FileNotFoundError(f"Missing {duration}s original in {ORIGINALS}")


def main():
    steel = pcm(14)
    magic = pcm(2.4)
    # Index by absolute start in the output bank. Leave quiet gaps for MP3 padding.
    clips = [
        (0.00, steel, .312, .556),    # swing
        (0.35, steel, 1.985, 2.60),   # shield
        (1.05, steel, 5.985, 6.56),   # armored hit
        (1.75, steel, 9.977, 10.443), # paired blades
        (2.32, steel, 10.456, 11.88), # explosive hammer
        (3.85, magic, .202, 2.28),    # temporal ripple
    ]
    bank = array("h", [0]) * (RATE * 6 * 2)
    for at, source, start, end in clips:
        region = source[round(start * RATE) * 2:round(end * RATE) * 2]
        peak = max(map(abs, region))
        gain = 26500 / peak
        offset = round(at * RATE) * 2
        for i, sample in enumerate(region):
            fade = min(1.0, (i // 2) / 96, ((len(region) - i - 1) // 2) / 960)
            bank[offset + i] = round(gain * sample * fade)
    if sys.byteorder != "little":
        bank.byteswap()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(RATE),
                    "-ac", "2", "-i", "pipe:0", "-c:a", "libmp3lame", "-q:a", "2",
                    str(ROOT / "public/echo/arsenal.mp3")], input=bank.tobytes(), check=True)


if __name__ == "__main__":
    main()
