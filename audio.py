import asyncio
import subprocess
from enum import Enum


class SourceType(Enum):
    LOCAL_FILE = "local_file"
    YOUTUBE = "youtube"
    HLS = "hls"
    PIPEWIRE = "pipewire"
    MIC = "mic"


def detect_source(source: str) -> SourceType:
    if source == "mic" or source.startswith("mic://"):
        return SourceType.MIC
    if source == "pipewire" or source.startswith("pipewire://"):
        return SourceType.PIPEWIRE
    if source.startswith("http") or source.startswith("https"):
        if "youtube.com" in source or "youtu.be" in source:
            return SourceType.YOUTUBE
        elif source.endswith(".m3u8") or source.endswith(".mpd"):
            return SourceType.HLS
    return SourceType.LOCAL_FILE


def build_ffmpeg_cmd(
    source: str, source_type: SourceType, chunk_seconds: int = 3
) -> list[str]:
    if source_type == SourceType.PIPEWIRE:
        device = source.split("://", 1)[1] if "://" in source else "@DEFAULT_MONITOR@"
        input_args = ["-f", "pulse", "-i", device]
    elif source_type == SourceType.MIC:
        device = source.split("://", 1)[1] if "://" in source else "default"
        input_args = ["-f", "pulse", "-i", device]
    else:
        ffmpeg_input = "pipe:0" if source_type == SourceType.YOUTUBE else source
        input_args = ["-i", ffmpeg_input]

    return [
        "ffmpeg",
        "-loglevel",
        "quiet",
        *input_args,
        "-f",
        "s16le",
        "-ar",
        "16000",
        "-ac",
        "1",
        "pipe:1",
    ]


def build_ytdlp_cmd(url: str) -> list[str]:
    return [
        "yt-dlp",
        "-f",
        "bestaudio",
        "-o",
        "-",  # output to stdout
        "--quiet",
        url,
    ]


async def stream_audio(source: str, chunk_seconds: int = 3):
    """
    Async generator that yields raw PCM audio chunks.
    Each chunk is chunk_seconds * 16000 samples * 2 bytes = 96000 bytes by default.

    Usage:
        async for chunk in stream_audio("path/to/file.mp4"):
            # chunk is raw PCM bytes, feed directly to faster-whisper
    """
    source_type = detect_source(source)
    chunk_size = chunk_seconds * 16000 * 2  # seconds * sample_rate * bytes_per_sample

    ffmpeg_cmd = build_ffmpeg_cmd(source, source_type, chunk_seconds)

    if source_type == SourceType.YOUTUBE:
        ytdlp_proc = await asyncio.create_subprocess_exec(
            *build_ytdlp_cmd(source),
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
        )
        ffmpeg_proc = await asyncio.create_subprocess_exec(
            *ffmpeg_cmd,
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
        )

        async def _pipe():
            try:
                while True:
                    data = await ytdlp_proc.stdout.read(65536)
                    if not data:
                        break
                    ffmpeg_proc.stdin.write(data)
                    await ffmpeg_proc.stdin.drain()
            finally:
                ffmpeg_proc.stdin.close()

        asyncio.create_task(_pipe())
    else:
        # local file or HLS — ffmpeg reads directly
        ytdlp_proc = None
        ffmpeg_proc = await asyncio.create_subprocess_exec(
            *ffmpeg_cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
        )

    try:
        while True:
            try:
                chunk = await ffmpeg_proc.stdout.readexactly(chunk_size)
            except asyncio.IncompleteReadError as e:
                if e.partial:
                    yield e.partial
                break
            yield chunk
    finally:
        if ffmpeg_proc.returncode is None:
            ffmpeg_proc.kill()
        if ytdlp_proc and ytdlp_proc.returncode is None:
            ytdlp_proc.kill()
