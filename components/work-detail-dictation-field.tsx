"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";
import { normalizeSpeechText } from "@/lib/speech-text-normalize";

type WorkDetailDictationFieldProps = {
  name: string;
  defaultValue?: string;
  placeholder?: string;
  required?: boolean;
};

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

type SpeechSupport = {
  Recognition: SpeechRecognitionConstructor | null;
  message: string;
};

type DictationRange = {
  start: number;
  end: number;
};

export default function WorkDetailDictationField({
  name,
  defaultValue = "",
  placeholder = "",
  required = false,
}: WorkDetailDictationFieldProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const dictationRangeRef = useRef<DictationRange | null>(null);
  const [value, setValue] = useState(defaultValue);
  const [isListening, setIsListening] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const replaceDictationText = (text: string) => {
    const cleanedText = text.trim();
    if (!cleanedText) return;

    setValue((current) => {
      const textarea = textareaRef.current;
      const insertText = normalizeInsertText(cleanedText);

      if (!textarea) {
        const nextValue = current ? `${current}\n${insertText}` : insertText;
        dictationRangeRef.current = {
          start: nextValue.length - insertText.length,
          end: nextValue.length,
        };
        return nextValue;
      }

      const existingRange = dictationRangeRef.current;
      const start = existingRange?.start ?? textarea.selectionStart ?? current.length;
      const end = existingRange?.end ?? textarea.selectionEnd ?? current.length;
      const prefix = current.slice(0, start);
      const suffix = current.slice(end);
      const spacer = prefix && !prefix.endsWith("\n") && !prefix.endsWith(" ") ? " " : "";
      const nextValue = `${prefix}${spacer}${insertText}${suffix}`;
      const nextCursor = (prefix + spacer + insertText).length;

      dictationRangeRef.current = {
        start: start + spacer.length,
        end: nextCursor,
      };

      requestAnimationFrame(() => {
        textarea.focus();
        textarea.setSelectionRange(nextCursor, nextCursor);
      });

      return nextValue;
    });
  };

  const stopListening = () => {
    recognitionRef.current?.stop();
    setIsListening(false);
    dictationRangeRef.current = null;
  };

  const startListening = () => {
    const support = getSpeechSupport();

    if (!support.Recognition) {
      setMessage(support.message);
      return;
    }

    recognitionRef.current?.stop();
    dictationRangeRef.current = null;

    const recognition = new support.Recognition();
    recognition.lang = "th-TH";
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      let dictatedText = "";

      for (let index = 0; index < event.results.length; index += 1) {
        dictatedText += event.results[index]?.[0]?.transcript ?? "";
      }

      replaceDictationText(dictatedText);
    };

    recognition.onerror = (event) => {
      setMessage(getSpeechErrorMessage(event.error));
      setIsListening(false);
      dictationRangeRef.current = null;
    };

    recognition.onend = () => {
      setIsListening(false);
      dictationRangeRef.current = null;
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
      setMessage("");
      setIsListening(true);
    } catch {
      setMessage("เริ่มฟังเสียงไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
      setIsListening(false);
      dictationRangeRef.current = null;
    }
  };

  const toggleListening = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  return (
    <div className="mt-1">
      <div className="overflow-hidden rounded-sm border border-slate-300 bg-white focus-within:border-[#7f1d1d]">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-3 py-2">
          <div className="text-[12px] font-semibold text-slate-500">
            พิมพ์เอง หรือใช้ไมค์ช่วยพิมพ์ภาษาไทย
          </div>
          <button
            type="button"
            onClick={toggleListening}
            className={[
              "flex h-8 items-center gap-2 rounded-md px-3 text-xs font-bold transition",
              isListening
                ? "bg-red-100 text-red-700 hover:bg-red-200"
                : "bg-[#7f1d1d] text-white hover:bg-[#991b1b]",
            ].join(" ")}
            aria-pressed={isListening}
            title={isListening ? "หยุดพิมพ์ด้วยเสียง" : "พูดเพื่อพิมพ์รายละเอียดงาน"}
          >
            {isListening ? <MicOff size={14} /> : <Mic size={14} />}
            {isListening ? "หยุดฟัง" : "พูดเพื่อพิมพ์"}
          </button>
        </div>
        <textarea
          ref={textareaRef}
          name={name}
          required={required}
          value={value}
          onChange={(event) => {
            dictationRangeRef.current = null;
            setValue(event.target.value);
          }}
          placeholder={placeholder}
          className="h-[150px] w-full resize-y whitespace-pre-wrap border-0 bg-white p-3 text-slate-700 outline-none"
        />
      </div>
      {message ? (
        <div
          className={[
            "mt-2 text-[12px] font-semibold",
            isListening ? "text-[#7f1d1d]" : "text-slate-600",
          ].join(" ")}
        >
          {message}
        </div>
      ) : null}
    </div>
  );
}

function getSpeechSupport(): SpeechSupport {
  const isLocalhost = ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname);

  if (!window.isSecureContext && !isLocalhost) {
    return {
      Recognition: null,
      message:
        "การพิมพ์ด้วยเสียงต้องเปิดผ่าน HTTPS หรือ localhost หากเปิดผ่าน IP แบบ http browser จะไม่อนุญาตให้ใช้ไมค์",
    };
  }

  const speechWindow = window as SpeechWindow;
  const Recognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition || null;

  if (!Recognition) {
    return {
      Recognition: null,
      message: "อุปกรณ์หรือ browser นี้ไม่รองรับการพิมพ์ด้วยเสียง กรุณาเปิดด้วย Chrome หรือ Microsoft Edge",
    };
  }

  return {
    Recognition,
    message: "",
  };
}

function normalizeInsertText(text: string) {
  return normalizeSpeechText(text);
}

function getSpeechErrorMessage(error: string) {
  switch (error) {
    case "not-allowed":
    case "service-not-allowed":
      return "ไม่สามารถใช้ไมค์ได้ กรุณาอนุญาตการใช้งานไมค์ใน browser";
    case "no-speech":
      return "ยังไม่ได้ยินเสียงพูด กรุณาลองใหม่อีกครั้ง";
    case "audio-capture":
      return "ไม่พบไมค์หรือไมค์ใช้งานไม่ได้";
    case "network":
      return "ระบบรู้จำเสียงต้องใช้เครือข่าย กรุณาตรวจสอบการเชื่อมต่อ";
    default:
      return "ระบบพิมพ์ด้วยเสียงหยุดทำงาน กรุณาลองใหม่";
  }
}
