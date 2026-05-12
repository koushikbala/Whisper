import numpy as np
import torch
from silero_vad import get_speech_timestamps, load_silero_vad

_model = None


def get_vad_model():
    global _model
    if _model is None:
        _model = load_silero_vad()
    return _model


def has_speech(pcm_bytes: bytes, threshold: float = 0.3) -> bool:
    audio = np.frombuffer(pcm_bytes, dtype=np.int16).astype(np.float32) / 32768.0
    tensor = torch.from_numpy(audio)
    model = get_vad_model()
    timestamps = get_speech_timestamps(tensor, model, sampling_rate=16000, threshold=threshold)
    return len(timestamps) > 0
