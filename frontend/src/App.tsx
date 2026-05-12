import * as React from "react"
import { Mic, Radio, Film, FileVideo, Wifi, WifiOff, Square, Play } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"

type SourceType = "mic" | "pipewire" | "youtube" | "file" | "hls"
type Status = "idle" | "connecting" | "streaming" | "error"

interface TranscriptLine {
  id: number
  original: string
  translated: string
}

const SOURCE_OPTIONS: { value: SourceType; label: string; icon: React.ReactNode; placeholder?: string }[] = [
  { value: "mic", label: "Microphone", icon: <Mic className="size-4" /> },
  { value: "pipewire", label: "System Audio", icon: <Radio className="size-4" /> },
  { value: "youtube", label: "YouTube", icon: <Film className="size-4" />, placeholder: "https://youtube.com/watch?v=..." },
  { value: "file", label: "Local File", icon: <FileVideo className="size-4" />, placeholder: "/path/to/file.mp4" },
  { value: "hls", label: "HLS / DASH", icon: <Radio className="size-4" />, placeholder: "https://example.com/stream.m3u8" },
]

const LANG_OPTIONS = [
  { value: "hi", label: "Hindi" },
  { value: "bn", label: "Bengali" },
  { value: "ar", label: "Arabic" },
]

function buildSource(type: SourceType, input: string): string {
  if (type === "mic") return "mic"
  if (type === "pipewire") return input.trim() ? `pipewire://${input.trim()}` : "pipewire"
  return input.trim()
}

const STATUS_CONFIG: Record<Status, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  idle: { label: "Idle", variant: "secondary" },
  connecting: { label: "Connecting…", variant: "outline" },
  streaming: { label: "Live", variant: "default" },
  error: { label: "Error", variant: "destructive" },
}

export default function App() {
  const [sourceType, setSourceType] = React.useState<SourceType>("mic")
  const [sourceInput, setSourceInput] = React.useState("")
  const [targetLang, setTargetLang] = React.useState("hi")
  const [status, setStatus] = React.useState<Status>("idle")
  const [statusMsg, setStatusMsg] = React.useState("")
  const [lines, setLines] = React.useState<TranscriptLine[]>([])
  const wsRef = React.useRef<WebSocket | null>(null)
  const bottomRef = React.useRef<HTMLDivElement>(null)
  const counterRef = React.useRef(0)

  const currentSource = SOURCE_OPTIONS.find((s) => s.value === sourceType)!
  const needsInput = sourceType !== "mic" && sourceType !== "pipewire"
  const isRunning = status === "connecting" || status === "streaming"

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [lines])

  function connect() {
    const source = buildSource(sourceType, sourceInput)
    if (!source) return

    setLines([])
    setStatus("connecting")
    setStatusMsg("")

    const ws = new WebSocket("ws://localhost:8000/ws")
    wsRef.current = ws

    ws.onopen = () => {
      ws.send(JSON.stringify({ source, target_lang: targetLang }))
    }

    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data as string)
      if (msg.error) {
        setStatus("error")
        setStatusMsg(msg.error)
      } else if (msg.status) {
        setStatus("streaming")
        setStatusMsg(msg.status)
      } else if (msg.original) {
        setLines((prev) => [
          ...prev,
          { id: ++counterRef.current, original: msg.original, translated: msg.translated },
        ])
      }
    }

    ws.onclose = () => {
      setStatus((s) => (s === "streaming" || s === "connecting" ? "idle" : s))
      wsRef.current = null
    }

    ws.onerror = () => {
      setStatus("error")
      setStatusMsg("WebSocket connection failed")
    }
  }

  function disconnect() {
    wsRef.current?.close()
    wsRef.current = null
    setStatus("idle")
  }

  return (
    <div className="flex h-svh flex-col bg-background text-foreground">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-border px-6 py-3">
        <div className="flex items-center gap-3">
          <span className="font-mono text-lg font-semibold tracking-tight">sushi</span>
          <Separator orientation="vertical" className="h-4" />
          <span className="text-xs text-muted-foreground">live transcription + translation</span>
        </div>
        <div className="flex items-center gap-2">
          {status === "streaming" ? (
            <Wifi className="size-3.5 text-primary animate-pulse" />
          ) : (
            <WifiOff className="size-3.5 text-muted-foreground" />
          )}
          <Badge variant={STATUS_CONFIG[status].variant} className="font-mono text-xs">
            {STATUS_CONFIG[status].label}
          </Badge>
        </div>
      </header>

      {/* Controls */}
      <div className="flex flex-col gap-3 border-b border-border px-6 py-4">
        <div className="flex flex-wrap items-center gap-2">
          {/* Source type */}
          <Select value={sourceType} onValueChange={(v) => { setSourceType(v as SourceType); setSourceInput("") }}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SOURCE_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  <span className="flex items-center gap-2">
                    {opt.icon}
                    {opt.label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Source input */}
          {needsInput && (
            <Input
              className="min-w-64 flex-1 font-mono text-sm"
              placeholder={currentSource.placeholder}
              value={sourceInput}
              onChange={(e) => setSourceInput(e.target.value)}
              disabled={isRunning}
              onKeyDown={(e) => e.key === "Enter" && !isRunning && connect()}
            />
          )}

          {/* PipeWire device (optional) */}
          {sourceType === "pipewire" && (
            <Input
              className="min-w-48 flex-1 font-mono text-sm"
              placeholder="Device (leave blank for default monitor)"
              value={sourceInput}
              onChange={(e) => setSourceInput(e.target.value)}
              disabled={isRunning}
            />
          )}

          {/* Language */}
          <Select value={targetLang} onValueChange={setTargetLang} disabled={isRunning}>
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LANG_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Start / Stop */}
          {isRunning ? (
            <Button variant="destructive" onClick={disconnect} className="gap-1.5">
              <Square className="size-3.5" />
              Stop
            </Button>
          ) : (
            <Button onClick={connect} disabled={needsInput && !sourceInput.trim()} className="gap-1.5">
              <Play className="size-3.5" />
              Start
            </Button>
          )}
        </div>

        {/* Status message */}
        {statusMsg && (
          <p className={cn("font-mono text-xs", status === "error" ? "text-destructive" : "text-muted-foreground")}>
            {statusMsg}
          </p>
        )}
      </div>

      {/* Transcript feed */}
      <ScrollArea className="flex-1">
        <div className="divide-y divide-border">
          {lines.length === 0 ? (
            <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
              {isRunning ? "Waiting for speech…" : "Press Start to begin"}
            </div>
          ) : (
            lines.map((line) => (
              <div key={line.id} className="grid grid-cols-2 gap-4 px-6 py-4 transition-colors hover:bg-muted/30">
                <div>
                  <p className="mb-1 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">en</p>
                  <p className="text-sm leading-relaxed">{line.original}</p>
                </div>
                <div>
                  <p className="mb-1 font-mono text-[10px] uppercase tracking-widest text-primary/70">
                    {targetLang}
                  </p>
                  <p className="text-sm leading-relaxed">{line.translated}</p>
                </div>
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>
      </ScrollArea>
    </div>
  )
}
