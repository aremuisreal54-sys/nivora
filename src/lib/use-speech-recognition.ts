"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface SpeechRecognitionOptions {
  lang?: string;
  /** Called with the accumulated final transcript whenever a phrase is finalised. */
  onFinal?: (transcript: string) => void;
  onError?: (message: string) => void;
}

interface SpeechRecognitionState {
  supported: boolean;
  listening: boolean;
  interim: string;
  error: string | null;
  start: () => void;
  stop: () => void;
  reset: () => void;
}

function resolveConstructor(): SpeechRecognitionConstructor | undefined {
  if (typeof window === "undefined") return undefined;
  return window.SpeechRecognition ?? window.webkitSpeechRecognition;
}

export function friendlyError(code: string): string {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone permission denied. Enable it in your browser settings.";
    case "audio-capture":
      return "No microphone was found on this device.";
    case "network":
      return "Speech recognition needs a network connection.";
    case "no-speech":
      return "No speech detected. Try again.";
    case "aborted":
      return "";
    default:
      return "Voice input stopped unexpectedly. Please try again.";
  }
}

export function useSpeechRecognition({
  lang = "en-US",
  onFinal,
  onError,
}: SpeechRecognitionOptions = {}): SpeechRecognitionState {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const finalRef = useRef("");
  const onFinalRef = useRef(onFinal);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onFinalRef.current = onFinal;
  }, [onFinal]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    setSupported(Boolean(resolveConstructor()));
    return () => {
      recognitionRef.current?.abort();
      recognitionRef.current = null;
    };
  }, []);

  const stop = useCallback(() => {
    recognitionRef.current?.stop();
    setListening(false);
    setInterim("");
  }, []);

  const reset = useCallback(() => {
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    finalRef.current = "";
    setListening(false);
    setInterim("");
    setError(null);
  }, []);

  const start = useCallback(() => {
    const Constructor = resolveConstructor();
    if (!Constructor) {
      const message = "Voice input isn't supported in this browser. Try Chrome or Edge.";
      setError(message);
      onErrorRef.current?.(message);
      return;
    }

    if (listening) {
      recognitionRef.current?.stop();
      return;
    }

    recognitionRef.current?.abort();

    const recognition = new Constructor();
    recognition.lang = lang;
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    finalRef.current = "";
    setError(null);
    setInterim("");

    recognition.onresult = (event) => {
      let interimText = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const text = result[0]?.transcript?.trim() ?? "";
        if (!text) continue;
        if (result.isFinal) {
          finalRef.current = finalRef.current
            ? `${finalRef.current} ${text}`
            : text;
        } else {
          interimText = interimText ? `${interimText} ${text}` : text;
        }
      }
      setInterim(interimText);
      if (finalRef.current) onFinalRef.current?.(finalRef.current);
    };

    recognition.onerror = (event) => {
      const message = friendlyError(event.error);
      setListening(false);
      setInterim("");
      if (message) {
        setError(message);
        onErrorRef.current?.(message);
      }
    };

    recognition.onend = () => {
      setListening(false);
      setInterim("");
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      const message = "Could not start microphone capture. Please try again.";
      setError(message);
      onErrorRef.current?.(message);
      setListening(false);
    }
  }, [lang, listening]);

  return { supported, listening, interim, error, start, stop, reset };
}
