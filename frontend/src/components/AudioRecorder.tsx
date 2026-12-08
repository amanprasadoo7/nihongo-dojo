"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";

interface AudioRecorderProps {
  disabled?: boolean;
  onAudioReady: (audioBuffer: ArrayBuffer) => void;
}

export function AudioRecorder({ disabled, onAudioReady }: AudioRecorderProps) {
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  const stopRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setRecording(false);
  }, []);

  const startRecording = useCallback(async () => {
    if (disabled || recording) return;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    streamRef.current = stream;

    const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : "audio/webm";

    const recorder = new MediaRecorder(stream, { mimeType });
    chunksRef.current = [];

    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunksRef.current.push(ev.data);
    };

    recorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunksRef.current, { type: mimeType });
      if (blob.size > 800) {
        onAudioReady(await blob.arrayBuffer());
      }
    };

    recorderRef.current = recorder;
    recorder.start();
    setRecording(true);
  }, [disabled, recording, onAudioReady]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      e.preventDefault();
      if (recording) stopRecording();
      else startRecording();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [recording, startRecording, stopRecording]);

  useEffect(() => {
    return () => streamRef.current?.getTracks().forEach((t) => t.stop());
  }, []);

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={recording ? stopRecording : startRecording}
      className={[
        "flex items-center gap-2 rounded-full px-6 py-3 font-medium transition-all shadow-lg",
        recording
          ? "bg-rose-600 hover:bg-rose-500 text-white animate-pulse"
          : "bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-40",
      ].join(" ")}
    >
      {recording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
      {recording ? "Stop & Send (Space)" : "Speak Japanese (Space)"}
    </button>
  );
}
