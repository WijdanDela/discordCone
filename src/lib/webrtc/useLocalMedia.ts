import { useEffect, useRef, useState } from "react";

export type LocalMedia = {
  stream: MediaStream | null;
  micEnabled: boolean;
  cameraEnabled: boolean;
  speaking: boolean;
  error: string | null;
  toggleMic: () => void;
  toggleCamera: () => void;
};

/**
 * Acquires the local camera + microphone and exposes mic/camera toggles and a
 * client-side speaking indicator (FR-030, FR-031). Toggling flips `track.enabled` rather
 * than adding/removing tracks, so no WebRTC renegotiation is needed.
 */
export function useLocalMedia(active: boolean): LocalMedia {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let audioCtx: AudioContext | null = null;
    let raf = 0;

    async function start() {
      let media: MediaStream;
      try {
        media = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      } catch {
        try {
          media = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch (err) {
          if (!cancelled) setError(err instanceof Error ? err.message : "No media devices");
          return;
        }
      }
      if (cancelled) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = media;
      setStream(media);

      // Speaking detection via an audio-level analyser.
      const audioTrack = media.getAudioTracks()[0];
      if (audioTrack) {
        audioCtx = new AudioContext();
        const source = audioCtx.createMediaStreamSource(media);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (const v of data) sum += v;
          const avg = sum / data.length;
          setSpeaking(avg > 15 && (streamRef.current?.getAudioTracks()[0]?.enabled ?? false));
          raf = requestAnimationFrame(tick);
        };
        tick();
      }
    }
    void start();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      void audioCtx?.close();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setStream(null);
      setSpeaking(false);
    };
  }, [active]);

  function toggleMic() {
    const track = streamRef.current?.getAudioTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      setMicEnabled(track.enabled);
    }
  }

  function toggleCamera() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      setCameraEnabled(track.enabled);
    }
  }

  return { stream, micEnabled, cameraEnabled, speaking, error, toggleMic, toggleCamera };
}
