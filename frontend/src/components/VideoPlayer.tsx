import * as React from "react"
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Captions,
  CaptionsOff,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Slider } from "@/components/ui/slider"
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

interface VideoPlayerProps {
  src: string
  captions: Caption[]
  captionLang: string
  onCaptionLangChange: (lang: string) => void
  sourceType: "youtube" | "file"
  className?: string
}

const CAPTION_LANGS = [
  { value: "hi", label: "Hindi" },
  { value: "bn", label: "Bengali" },
  { value: "ar", label: "Arabic" },
]

function formatTime(seconds: number): string {
  if (!isFinite(seconds) || isNaN(seconds)) return "0:00"
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${secs.toString().padStart(2, "0")}`
}

export function VideoPlayer({
  src,
  captions,
  captionLang,
  onCaptionLangChange,
  sourceType,
  className,
}: VideoPlayerProps) {
  const videoRef = React.useRef<HTMLVideoElement>(null)
  const containerRef = React.useRef<HTMLDivElement>(null)

  const [isPlaying, setIsPlaying] = React.useState(false)
  const [currentTime, setCurrentTime] = React.useState(0)
  const [duration, setDuration] = React.useState(0)
  const [volume, setVolume] = React.useState(1)
  const [isMuted, setIsMuted] = React.useState(false)
  const [isFullscreen, setIsFullscreen] = React.useState(false)
  const [showCaptions, setShowCaptions] = React.useState(true)
  const [showControls, setShowControls] = React.useState(true)
  const [isLoading, setIsLoading] = React.useState(true)
  const [frozenCaption, setFrozenCaption] = React.useState<Caption | null>(null)

  const hideControlsTimeout = React.useRef<number | null>(null)

  const isYouTube = sourceType === "youtube"

  // Get the latest caption - freeze when paused
  const latestCaption = captions.length > 0 ? captions[captions.length - 1] : null

  // Freeze/unfreeze caption based on play state
  React.useEffect(() => {
    if (!isPlaying && latestCaption) {
      // Video paused - freeze current caption
      setFrozenCaption(latestCaption)
    } else if (isPlaying) {
      // Video playing - unfreeze
      setFrozenCaption(null)
    }
  }, [isPlaying, latestCaption])

  // Display either frozen caption or latest caption
  const displayCaption = frozenCaption ?? latestCaption

  // Handle video events
  React.useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const handlePlay = () => setIsPlaying(true)
    const handlePause = () => setIsPlaying(false)
    const handleTimeUpdate = () => setCurrentTime(video.currentTime)
    const handleDurationChange = () => setDuration(video.duration)
    const handleLoadedData = () => setIsLoading(false)
    const handleWaiting = () => setIsLoading(true)
    const handleCanPlay = () => setIsLoading(false)

    video.addEventListener("play", handlePlay)
    video.addEventListener("pause", handlePause)
    video.addEventListener("timeupdate", handleTimeUpdate)
    video.addEventListener("durationchange", handleDurationChange)
    video.addEventListener("loadeddata", handleLoadedData)
    video.addEventListener("waiting", handleWaiting)
    video.addEventListener("canplay", handleCanPlay)

    return () => {
      video.removeEventListener("play", handlePlay)
      video.removeEventListener("pause", handlePause)
      video.removeEventListener("timeupdate", handleTimeUpdate)
      video.removeEventListener("durationchange", handleDurationChange)
      video.removeEventListener("loadeddata", handleLoadedData)
      video.removeEventListener("waiting", handleWaiting)
      video.removeEventListener("canplay", handleCanPlay)
    }
  }, [])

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
    if (isPlaying) {
      hideControlsTimeout.current = window.setTimeout(() => {
        setShowControls(false)
      }, 3000)
    }
  }, [isPlaying])

  React.useEffect(() => {
    resetControlsTimeout()
  }, [isPlaying, resetControlsTimeout])

  const togglePlay = () => {
    const video = videoRef.current
    if (!video) return

    if (isPlaying) {
      video.pause()
    } else {
      video.play()
    }
  }

  const handleSeek = (value: number[]) => {
    const video = videoRef.current
    if (!video) return

    video.currentTime = value[0]
    setCurrentTime(value[0])
  }

  const handleVolumeChange = (value: number[]) => {
    const video = videoRef.current
    if (!video) return

    const newVolume = value[0]
    video.volume = newVolume
    setVolume(newVolume)
    setIsMuted(newVolume === 0)
  }

  const toggleMute = () => {
    const video = videoRef.current
    if (!video) return

    if (isMuted) {
      video.muted = false
      video.volume = volume || 1
      setIsMuted(false)
    } else {
      video.muted = true
      setIsMuted(true)
    }
  }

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
      onMouseLeave={() => isPlaying && setShowControls(false)}
    >
      {/* Video element or YouTube iframe */}
      {isYouTube ? (
        <iframe
          src={`${src}?autoplay=1&enablejsapi=1`}
          className="w-full h-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      ) : (
        <video
          ref={videoRef}
          src={src}
          className="w-full h-full object-contain"
          onClick={togglePlay}
          playsInline
        />
      )}

      {/* Loading spinner */}
      {isLoading && !isYouTube && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/50">
          <div className="size-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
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
        {/* Progress bar - only for non-YouTube */}
        {!isYouTube && (
          <div className="mb-3">
            <Slider
              value={[currentTime]}
              min={0}
              max={duration || 100}
              step={0.1}
              onValueChange={handleSeek}
              className="cursor-pointer"
            />
            <div className="flex justify-between mt-1 text-xs text-white/70 font-mono">
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>
        )}

        {/* Control buttons */}
        <div className="flex items-center gap-2">
          {/* Play/Pause - only for non-YouTube */}
          {!isYouTube && (
            <Button
              variant="ghost"
              size="icon"
              onClick={togglePlay}
              className="text-white hover:bg-white/20 hover:text-white"
            >
              {isPlaying ? <Pause className="size-5" /> : <Play className="size-5" />}
            </Button>
          )}

          {/* Volume - only for non-YouTube */}
          {!isYouTube && (
            <div className="flex items-center gap-1 group/volume">
              <Button
                variant="ghost"
                size="icon"
                onClick={toggleMute}
                className="text-white hover:bg-white/20 hover:text-white"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="size-5" />
                ) : (
                  <Volume2 className="size-5" />
                )}
              </Button>
              <div className="w-0 overflow-hidden group-hover/volume:w-20 transition-all duration-200">
                <Slider
                  value={[isMuted ? 0 : volume]}
                  min={0}
                  max={1}
                  step={0.01}
                  onValueChange={handleVolumeChange}
                  className="cursor-pointer"
                />
              </div>
            </div>
          )}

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

      {/* Big play button in center when paused - only for non-YouTube */}
      {!isYouTube && !isPlaying && !isLoading && (
        <button
          onClick={togglePlay}
          className="absolute inset-0 flex items-center justify-center bg-black/30 transition-opacity hover:bg-black/40"
        >
          <div className="size-16 rounded-full bg-white/90 flex items-center justify-center">
            <Play className="size-8 text-black ml-1" />
          </div>
        </button>
      )}
    </div>
  )
}
