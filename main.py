import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect

from audio import SourceType, detect_source, stream_audio
from transcriber import get_model, transcribe_chunk
from translator import get_translator, translate
from vad import get_vad_model, has_speech


@asynccontextmanager
async def lifespan(app: FastAPI):
    print("Loading Whisper model...")
    get_model()
    print("Loading NLLB translation model...")
    get_translator()
    print("Loading Silero VAD model...")
    get_vad_model()
    print("All models loaded. Ready.")
    yield


app = FastAPI(lifespan=lifespan)


@app.websocket("/ws")
async def translate_stream(websocket: WebSocket):
    """
    WebSocket endpoint.

    Client sends one JSON message to start:
        { "source": "/path/to/file.mp4", "target_lang": "bn" }
        { "source": "https://youtube.com/...", "target_lang": "hi" }

    Server streams back JSON messages:
        { "original": "Hello world", "translated": "হ্যালো বিশ্ব" }
    """
    await websocket.accept()

    try:
        # Wait for initial config from client
        config = await websocket.receive_json()
        source = config.get("source")
        target_lang = config.get("target_lang", "bn")

        if not source:
            await websocket.send_json({"error": "source is required"})
            await websocket.close()
            return

        source_type = detect_source(source)
        await websocket.send_json({"status": f"Starting pipeline for: {source}"})

        async for pcm_chunk in stream_audio(source):
            if source_type == SourceType.MIC:
                speech = await asyncio.get_running_loop().run_in_executor(
                    None, has_speech, pcm_chunk
                )
                if not speech:
                    continue

            original = await asyncio.get_running_loop().run_in_executor(
                None, transcribe_chunk, pcm_chunk
            )

            if not original:
                continue

            # Translate
            translated = await asyncio.get_running_loop().run_in_executor(
                None, translate, original, target_lang
            )

            await websocket.send_json(
                {
                    "original": original,
                    "translated": translated,
                }
            )

        await websocket.close()

    except WebSocketDisconnect:
        print("Client disconnected")
    except Exception as e:
        await websocket.send_json({"error": repr(e)})
        await websocket.close()
