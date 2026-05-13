import * as React from "react"
import { Captions, CaptionsOff, Maximize, Minimize, VideoOff } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"

interface Caption {
  original: string
  translated: string
}

interface WebcamPlayerProps {
  captions: Caption[]
  captionLang: string
  onCaptionLangChange: (lang: string) => void
  isStreaming: boolean
  className?: string
}

const CAPTION_LANGS = [
  { value: "hi", label: "Hindi" },
  { value: "bn", label: "Bengali" },
  { value: "ar", label: "Arabic" },
]

export function WebcamPlayer({
  captions,
  captionLang,
  onCaptionLangChange,
  isStreaming,
  className,
}: WebcamPlayerProps) {
  const videoRef = React.useRef<HTMLVideoElement>(null)
  const containerRef = React.useRef<HTMLDivElement>(null)
  const streamRef = React.useRef<MediaStream | null>(null)

  const [isFullscreen, setIsFullscreen] = React.useState(false)
  const [showCaptions, setShowCaptions] = React.useState(true)
  const [showControls, setShowControls] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [frozenCaption, setFrozenCaption] = React.useState<Caption | null>(null)

  const hideControlsTimeout = React.useRef<number | null>(null)

  // Get the latest caption
  const latestCaption = captions.length > 0 ? captions[captions.length - 1] : null

  // Freeze caption when not streaming
  React.useEffect(() => {
    if (!isStreaming && latestCaption) {
      setFrozenCaption(latestCaption)
    } else if (isStreaming) {
      setFrozenCaption(null)
    }
  }, [isStreaming, latestCaption])

  const displayCaption = frozenCaption ?? latestCaption

  // Start webcam when streaming starts
  React.useEffect(() => {
    if (!isStreaming) {
      // Stop webcam when not streaming
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
        streamRef.current = null
      }
      return
    }

    async function startWebcam() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false, // Audio is handled by the backend via mic
        })

        streamRef.current = stream

        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play()
        }

        setError(null)
      } catch (err) {
        console.error("Failed to access webcam:", err)
        setError("Failed to access webcam. Please ensure camera permissions are granted.")
      }
    }

    startWebcam()

    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
        streamRef.current = null
      }
    }
  }, [isStreaming])

  // Handle fullscreen changes
  React.useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement)
    }

    document.addEventListener("fullscreenchange", handleFullscreenChange)
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange)
  }, [])

  // Auto-hide controls
  const resetControlsTimeout = React.useCallback(() => {
    setShowControls(true)
    if (hideControlsTimeout.current) {
      window.clearTimeout(hideControlsTimeout.current)
    }
    hideControlsTimeout.current = window.setTimeout(() => {
      setShowControls(false)
    }, 3000)
  }, [])

  const toggleFullscreen = async () => {
    const container = containerRef.current
    if (!container) return

    if (isFullscreen) {
      await document.exitFullscreen()
    } else {
      await container.requestFullscreen()
    }
  }

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative bg-black rounded-lg overflow-hidden group",
        isFullscreen && "rounded-none",
        className
      )}
      onMouseMove={resetControlsTimeout}
      onMouseLeave={() => setShowControls(false)}
    >
      {/* Webcam video */}
      <video
        ref={videoRef}
        className="w-full h-full object-cover mirror"
        style={{ transform: "scaleX(-1)" }}
        muted
        playsInline
        autoPlay
      />

      {/* Error message */}
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 text-white">
          <VideoOff className="size-12 mb-4 opacity-50" />
          <p className="text-sm text-center px-4">{error}</p>
        </div>
      )}

      {/* Captions overlay */}
      {showCaptions && displayCaption && (
        <div className="absolute bottom-20 left-0 right-0 flex flex-col items-center px-4 pointer-events-none">
          <div className="bg-black/80 px-4 py-2 rounded-lg max-w-[90%] text-center">
            <p className="text-white text-sm mb-1 opacity-70">{displayCaption.original}</p>
            <p className="text-white text-base font-medium">{displayCaption.translated}</p>
          </div>
        </div>
      )}

      {/* Controls overlay */}
      <div
        className={cn(
          "absolute bottom-0 left-0 right-0 bg-linear-to-t from-black/90 to-transparent p-4 transition-opacity duration-300",
          showControls ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
      >
        {/* Control buttons */}
        <div className="flex items-center gap-2">
          <div className="flex-1" />

          {/* Caption language selector */}
          <Select value={captionLang} onValueChange={onCaptionLangChange}>
            <SelectTrigger className="w-24 h-8 bg-transparent border-white/30 text-white text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CAPTION_LANGS.map((lang) => (
                <SelectItem key={lang.value} value={lang.value}>
                  {lang.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Toggle captions */}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setShowCaptions(!showCaptions)}
            className={cn(
              "text-white hover:bg-white/20 hover:text-white",
              showCaptions && "bg-white/20"
            )}
          >
            {showCaptions ? <Captions className="size-5" /> : <CaptionsOff className="size-5" />}
          </Button>

          {/* Fullscreen */}
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleFullscreen}
            className="text-white hover:bg-white/20 hover:text-white"
          >
            {isFullscreen ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
          </Button>
        </div>
      </div>

      {/* Live indicator */}
      {isStreaming && (
        <div className="absolute top-4 left-4 flex items-center gap-2 bg-black/60 px-3 py-1.5 rounded-full">
          <div className="size-2 rounded-full bg-red-500 animate-pulse" />
          <span className="text-white text-xs font-medium">LIVE</span>
        </div>
      )}
    </div>
  )
}
