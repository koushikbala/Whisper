# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
uv sync                          # install dependencies
uv run fastapi dev main.py       # run dev server with auto-reload
uv run uvicorn main:app          # run production server
```

External system dependencies: `ffmpeg` and `yt-dlp` must be installed and on `PATH`.

## Architecture

**sushi** is a FastAPI WebSocket server that transcribes English audio in real time and streams translated text back to the client.

### Pipeline

```
Client → WebSocket /ws → stream_audio() → [has_speech()] → transcribe_chunk() → translate() → JSON to client
```

1. **`audio.py`** — async generator that shells out to `ffmpeg` to produce raw 16 kHz mono s16le PCM chunks. Five source types: local file, YouTube URL (via yt-dlp), HLS/DASH (`.m3u8`/`.mpd`), PipeWire loopback (`pipewire` or `pipewire://DEVICE`), microphone (`mic` or `mic://DEVICE`).
2. **`vad.py`** — Silero-VAD pre-filter used for mic input. `has_speech()` runs before Whisper to skip non-speech chunks. PipeWire loopback skips this (Whisper's built-in VAD handles it).
3. **`transcriber.py`** — wraps `faster-whisper` (`base` model, CPU, int8). Converts PCM bytes → float32 numpy, skips near-silent chunks, runs Whisper with VAD filter.
4. **`translator.py`** — wraps Facebook `nllb-200-distilled-600M` via HuggingFace Transformers. Translates English to Bengali (`bn`) or Hindi (`hi`). Extend `LANG_CODES` to add languages.
5. **`main.py`** — FastAPI app with a `lifespan` handler that pre-loads all three ML models at startup. The `/ws` WebSocket endpoint orchestrates the pipeline, running CPU-bound work in a thread executor to avoid blocking the event loop.

### Model loading

Both `_model` in `transcriber.py` and `_tokenizer`/`_model` in `translator.py` are module-level singletons initialized lazily via `get_model()` / `get_translator()`. They are pre-warmed during `lifespan` startup so the first WebSocket connection isn't slow.

### WebSocket protocol

Client sends one JSON message to start:
```json
{ "source": "/path/to/file.mp4", "target_lang": "bn" }
```

Server streams back:
```json
{ "original": "Hello world", "translated": "হ্যালো বিশ্ব" }
```

Errors are sent as `{ "error": "..." }`.

## Key configuration knobs

- **Whisper model size**: `transcriber.py:13` — `"base"` (fast) vs `"small"`/`"medium"` (more accurate)
- **Device**: `transcriber.py:13` — `device="cpu"` vs `"cuda"`
- **Chunk size**: `audio.py:59` — `chunk_seconds=3` controls latency vs context tradeoff
- **Beam size**: `transcriber.py:45` — `beam_size=3` trades speed for accuracy
