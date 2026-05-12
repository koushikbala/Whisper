import numpy as np
from faster_whisper import WhisperModel

# Load once at startup — this is expensive, don't load per-request
# Use "base" for POC (fast), swap to "small" or "medium" for better accuracy
# device="cpu" works fine for POC, set to "cuda" if you have a GPU
_model = None


def get_model() -> WhisperModel:
    global _model
    if _model is None:
        _model = WhisperModel("base", device="cpu", compute_type="int8")
    return _model


def pcm_bytes_to_float32(pcm_bytes: bytes) -> np.ndarray:
    """
    Convert raw s16le PCM bytes (from ffmpeg) to float32 numpy array.
    faster-whisper expects float32 in range [-1.0, 1.0].
    """
    audio = np.frombuffer(pcm_bytes, dtype=np.int16)
    return audio.astype(np.float32) / 32768.0


def transcribe_chunk(pcm_bytes: bytes) -> str:
    """
    Transcribe a single PCM chunk.
    Returns transcribed text, or empty string if nothing detected.
    """
    if len(pcm_bytes) == 0:
        return ""

    audio = pcm_bytes_to_float32(pcm_bytes)

    # Skip near-silent chunks — avoids feeding noise to whisper
    if np.abs(audio).mean() < 0.001:
        return ""

    model = get_model()
    segments, _ = model.transcribe(
        audio,
        language="en",  # force English input, saves autodetect overhead
        beam_size=3,  # lower = faster, higher = more accurate
        vad_filter=True,  # built-in VAD, skips silence automatically
    )

    return " ".join(seg.text.strip() for seg in segments)
