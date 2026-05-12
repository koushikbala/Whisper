import asyncio
import json
import sys

import websockets


async def main(source: str, target_lang: str = "hi"):
    uri = "ws://localhost:8000/ws"
    print(f"Connecting to {uri} ...")

    async with websockets.connect(uri) as ws:
        await ws.send(json.dumps({"source": source, "target_lang": target_lang}))
        print(f"Sent: source={source!r}, target_lang={target_lang!r}\n")

        async for raw in ws:
            msg = json.loads(raw)

            if "error" in msg:
                print(f"ERROR: {msg['error']}")
                break
            elif "status" in msg:
                print(f"[status] {msg['status']}")
            else:
                print(f"[{target_lang}] {msg['original']}")
                print(f"      → {msg['translated']}\n")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: uv run python test_ws.py <source> [target_lang]")
        print("  source     : local file path or YouTube URL")
        print("  target_lang: bn (Bengali) or hi (Hindi), default: hi")
        sys.exit(1)

    source = sys.argv[1]
    target_lang = sys.argv[2] if len(sys.argv) > 2 else "hi"
    asyncio.run(main(source, target_lang))
