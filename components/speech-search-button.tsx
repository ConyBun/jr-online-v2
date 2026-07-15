"use client";

import { useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";
import { normalizeSpeechText } from "@/lib/speech-text-normalize";

type SpeechRecognitionAlternative = {
  transcript: string;
};

type SpeechRecognitionResult = {
  readonly isFinal: boolean;
  readonly length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
};

type SpeechRecognitionResultList = {
  readonly length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
};

type SpeechRecognitionEvent = Event & {
  resultIndex: number;
  results: SpeechRecognitionResultList;
};

type SpeechRecognitionErrorEvent = Event & {
  error: string;
};

type SpeechRecognition = EventTarget & {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionConstructor = new () => SpeechRecognition;

type SpeechWindow = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
};

type SpeechSearchButtonProps = {
  onText: (text: string) => void;
  title?: string;
  label?: string;
  className?: string;
};

export default function SpeechSearchButton({
  onText,
  title = "พูดเพื่อค้นหา",
  label = "พูดค้นหา",
  className = "",
}: SpeechSearchButtonProps) {
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const [isListening, setIsListening] = useState(false);

  const stopListening = () => {
    recognitionRef.current?.stop();
    setIsListening(false);
  };

  const startListening = () => {
    const Recognition = getRecognition();

    if (!Recognition) {
      window.alert("Browser นี้ยังไม่รองรับการค้นหาด้วยเสียง หรือยังไม่ได้เปิดผ่าน HTTPS");
      return;
    }

    recognitionRef.current?.stop();

    const recognition = new Recognition();
    recognition.lang = "th-TH";
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      let dictatedText = "";

      for (let index = 0; index < event.results.length; index += 1) {
        dictatedText += event.results[index]?.[0]?.transcript ?? "";
      }

      const cleanedText = normalizeSpeechText(dictatedText);
      if (cleanedText) {
        onText(cleanedText);
      }
    };

    recognition.onerror = () => {
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
    }
  };

  return (
    <button
      type="button"
      onClick={isListening ? stopListening : startListening}
      aria-pressed={isListening}
      title={isListening ? "หยุดฟังเสียง" : title}
      className={[
        "flex w-24 items-center justify-center gap-2 border text-xs font-semibold text-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d] focus-visible:ring-offset-2",
        isListening
          ? "border-[#991b1b] bg-[#991b1b] hover:bg-[#7f1d1d]"
          : "border-[#7f1d1d] bg-[#7f1d1d] hover:bg-[#991b1b]",
        className,
      ].join(" ")}
    >
      {isListening ? <MicOff size={15} /> : <Mic size={15} />}
      <span>{isListening ? "กำลังฟัง" : label}</span>
    </button>
  );
}

function getRecognition() {
  if (typeof window === "undefined") return null;

  const isLocalhost = ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname);

  if (!window.isSecureContext && !isLocalhost) {
    return null;
  }

  const speechWindow = window as SpeechWindow;

  return speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition || null;
}
