import asyncio
import subprocess
from enum import Enum


class SourceType(Enum):
    LOCAL_FILE = "local_file"
    YOUTUBE = "youtube"
    HLS = "hls"


def detect_source(source: str) -> SourceType:
    if source.startswith("http") or source.startswith("https"):
        if "youtube.com" in source or "youtu.be" in source:
            return SourceType.YOUTUBE
        elif source.endswith(".m3u8"):
            return SourceType.HLS
    return SourceType.LOCAL_FILE


def build_ffmpeg_cmd(
    source: str, source_type: SourceType, chunk_seconds: int = 3
) -> list[str]:
    """
    Returns ffmpeg command that outputs raw 16kHz mono PCM to stdout.
    For YouTube, we pipe yt-dlp output into ffmpeg via stdin.
    For local files and HLS, ffmpeg reads directly.
    """
    ffmpeg_input = "pipe:0" if source_type == SourceType.YOUTUBE else source

    return [
        "ffmpeg",
        "-loglevel",
        "quiet",
        "-i",
        ffmpeg_input,
        "-f",
        "s16le",  # raw PCM signed 16-bit little-endian
        "-ar",
        "16000",  # 16kHz sample rate (whisper requirement)
        "-ac",
        "1",  # mono
        "pipe:1",  # output to stdout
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
            chunk = await ffmpeg_proc.stdout.read(chunk_size)
            if not chunk:
                break
            yield chunk
    finally:
        if ffmpeg_proc.returncode is None:
            ffmpeg_proc.kill()
        if ytdlp_proc and ytdlp_proc.returncode is None:
            ytdlp_proc.kill()
