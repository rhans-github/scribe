import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { formatReference, type Reference } from "@scribe/shared";
import {
  classifyActiveUtterance,
  findWakeWord,
  parseSpokenReference,
  speechRecognitionSupported,
} from "@/voice/speechParser";

const ACTIVE_SILENCE_MS = 15_000;

export type VoiceMode = "off" | "standby" | "active";

type Handlers = {
  onJump: (reference: Reference) => void | Promise<void>;
  onDictate: (spoken: string) => void;
  onSave: () => boolean | Promise<boolean>;
};

export function useVoiceControl(handlers: Handlers) {
  const supported = speechRecognitionSupported();
  const [mode, setMode] = useState<VoiceMode>("off");
  const modeRef = useRef<VoiceMode>("off");
  const handlersRef = useRef(handlers);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const silenceRef = useRef<number | null>(null);
  const restartRef = useRef<number | null>(null);

  handlersRef.current = handlers;
  modeRef.current = mode;

  function clearSilence() {
    if (silenceRef.current !== null) {
      window.clearTimeout(silenceRef.current);
      silenceRef.current = null;
    }
  }

  function armSilence() {
    clearSilence();
    silenceRef.current = window.setTimeout(() => {
      if (modeRef.current !== "active") return;
      modeRef.current = "standby";
      setMode("standby");
    }, ACTIVE_SILENCE_MS);
  }

  function enterStandby() {
    clearSilence();
    modeRef.current = "standby";
    setMode("standby");
  }

  function enterActive() {
    modeRef.current = "active";
    setMode("active");
    armSilence();
  }

  async function handleActive(utterance: string) {
    const command = classifyActiveUtterance(utterance);
    if (command.kind === "empty") return;
    if (command.kind === "cancel") {
      enterStandby();
      return;
    }
    if (command.kind === "save") {
      const saved = await handlersRef.current.onSave();
      if (saved) {
        toast.success("Saved");
        enterStandby();
      }
      return;
    }
    if (command.kind === "invalid-jump") {
      toast.error("Could not open that verse");
      armSilence();
      return;
    }
    if (command.kind === "jump") {
      await handlersRef.current.onJump(command.reference);
      armSilence();
      return;
    }
    handlersRef.current.onDictate(command.text);
    armSilence();
  }

  function handleFinal(transcript: string) {
    const current = modeRef.current;
    if (current === "off") return;
    if (current === "standby") {
      const wake = findWakeWord(transcript);
      if (!wake.heard) return;
      enterActive();
      if (wake.rest) void handleActive(wake.rest);
      return;
    }
    void handleActive(transcript);
  }

  function stopRecognition() {
    clearSilence();
    if (restartRef.current !== null) {
      window.clearTimeout(restartRef.current);
      restartRef.current = null;
    }
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (!recognition) return;
    recognition.onresult = null;
    recognition.onend = null;
    recognition.onerror = null;
    try {
      recognition.stop();
    } catch {
      // Already stopped.
    }
  }

  function startRecognition() {
    if (!supported || recognitionRef.current) return;
    const Ctor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!Ctor) return;
    const recognition = new Ctor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";
    recognition.onresult = (event) => {
      if (modeRef.current === "off") return;
      if (modeRef.current === "active") armSilence();
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (!result?.isFinal) continue;
        const transcript = result[0]?.transcript ?? "";
        if (transcript.trim()) {
          const parsed = parseSpokenReference(transcript);
          const label = parsed.status === "jump" ? formatReference(parsed.reference) : parsed.status;
          console.debug("[Voice] raw:", transcript, "-> parsed:", label);
          handleFinal(transcript);
        }
      }
    };
    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        toast.error("Microphone permission is needed for voice control");
        modeRef.current = "off";
        setMode("off");
        stopRecognition();
      }
    };
    recognition.onend = () => {
      if (modeRef.current === "off" || recognitionRef.current !== recognition) return;
      restartRef.current = window.setTimeout(() => {
        restartRef.current = null;
        if (modeRef.current === "off" || recognitionRef.current !== recognition) return;
        try {
          recognition.start();
        } catch {
          // Chrome throws if start() is called while already running.
        }
      }, 250);
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      toast.error("Could not start voice listening");
      modeRef.current = "off";
      setMode("off");
      stopRecognition();
    }
  }

  function toggle() {
    if (!supported) return;
    if (modeRef.current === "off") {
      enterStandby();
      startRecognition();
      return;
    }
    modeRef.current = "off";
    setMode("off");
    stopRecognition();
  }

  useEffect(() => {
    return () => {
      modeRef.current = "off";
      stopRecognition();
    };
  }, []);

  return {
    supported,
    mode,
    armed: mode !== "off",
    listening: mode === "active",
    toggle,
  };
}
