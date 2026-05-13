import * as React from "react"
import { Mic, Film, FileVideo, Wifi, WifiOff, Square, Play, List, Video } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { VideoPlayer } from "@/components/VideoPlayer"
import { WebcamPlayer } from "@/components/WebcamPlayer"
import { cn } from "@/lib/utils"

type SourceType = "mic" | "webcam" | "youtube" | "file"
type Status = "idle" | "connecting" | "streaming" | "error"

interface TranscriptLine {
  id: number
  original: string
  translated: string
}

const SOURCE_OPTIONS: { value: SourceType; label: string; icon: React.ReactNode; placeholder?: string }[] = [
  { value: "mic", label: "Microphone", icon: <Mic className="size-4" /> },
  { value: "webcam", label: "Webcam", icon: <Video className="size-4" /> },
  { value: "youtube", label: "YouTube", icon: <Film className="size-4" />, placeholder: "https://youtube.com/watch?v=..." },
  { value: "file", label: "Local File", icon: <FileVideo className="size-4" />, placeholder: "/path/to/file.mp4" },
]

const LANG_OPTIONS = [
  { value: "hi", label: "Hindi" },
  { value: "bn", label: "Bengali" },
  { value: "ar", label: "Arabic" },
]

function buildSource(type: SourceType, input: string): string {
  if (type === "mic" || type === "webcam") return "mic"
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
  const [showTranscript, setShowTranscript] = React.useState(false)
  const wsRef = React.useRef<WebSocket | null>(null)
  const bottomRef = React.useRef<HTMLDivElement>(null)
  const counterRef = React.useRef(0)

  // Check if source supports video playback
  const supportsVideo = sourceType === "youtube" || sourceType === "file" || sourceType === "webcam"

  // Build video URL - for YouTube we need to extract embed URL
  const getVideoUrl = React.useCallback(() => {
    if (sourceType === "file") {
      return sourceInput.trim()
    }
    if (sourceType === "youtube") {
      // Convert YouTube URL to embed URL
      const url = sourceInput.trim()
      const videoIdMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/)
      if (videoIdMatch) {
        return `https://www.youtube.com/embed/${videoIdMatch[1]}`
      }
    }
    return ""
  }, [sourceType, sourceInput])

  const currentSource = SOURCE_OPTIONS.find((s) => s.value === sourceType)!
  const needsInput = sourceType !== "mic" && sourceType !== "webcam"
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

        {/* View toggle for video sources */}
        {supportsVideo && isRunning && (
          <div className="flex items-center gap-2">
            <Button
              variant={showTranscript ? "outline" : "default"}
              size="sm"
              onClick={() => setShowTranscript(false)}
              className="gap-1.5"
            >
              <Film className="size-3.5" />
              Video
            </Button>
            <Button
              variant={showTranscript ? "default" : "outline"}
              size="sm"
              onClick={() => setShowTranscript(true)}
              className="gap-1.5"
            >
              <List className="size-3.5" />
              Transcript
            </Button>
          </div>
        )}
      </div>

      {/* Main content area */}
      {sourceType === "webcam" && isRunning && !showTranscript ? (
        /* Webcam player with captions */
        <div className="flex-1 flex flex-col p-4">
          <WebcamPlayer
            captions={lines.map((l) => ({ original: l.original, translated: l.translated }))}
            captionLang={targetLang}
            onCaptionLangChange={setTargetLang}
            isStreaming={status === "streaming"}
            className="flex-1 min-h-0"
          />
        </div>
      ) : supportsVideo && isRunning && !showTranscript && sourceType !== "webcam" ? (
        /* Video player with captions */
        <div className="flex-1 flex flex-col p-4">
          <VideoPlayer
            src={getVideoUrl()}
            captions={lines.map((l) => ({ original: l.original, translated: l.translated }))}
            captionLang={targetLang}
            onCaptionLangChange={setTargetLang}
            sourceType={sourceType as "youtube" | "file"}
            className="flex-1 min-h-0"
          />
        </div>
      ) : (
        /* Transcript feed */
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
      )}
    </div>
  )
}
