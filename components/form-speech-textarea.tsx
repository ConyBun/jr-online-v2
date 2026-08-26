"use client";

import { useState, type TextareaHTMLAttributes } from "react";
import SpeechSearchButton from "@/components/speech-search-button";

type FormSpeechTextareaProps = Omit<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  "defaultValue" | "onChange" | "value"
> & {
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  speechTitle?: string;
};

export default function FormSpeechTextarea({
  defaultValue = "",
  value,
  onValueChange,
  speechTitle = "พูดเพื่อกรอกเหตุผล",
  maxLength,
  className = "",
  ...textareaProps
}: FormSpeechTextareaProps) {
  const [internalValue, setInternalValue] = useState(defaultValue);
  const currentValue = value ?? internalValue;

  function updateValue(nextValue: string) {
    const boundedValue = maxLength ? nextValue.slice(0, maxLength) : nextValue;

    if (value === undefined) setInternalValue(boundedValue);
    onValueChange?.(boundedValue);
  }

  return (
    <div className="mt-2">
      <textarea
        {...textareaProps}
        value={currentValue}
        maxLength={maxLength}
        onChange={(event) => updateValue(event.target.value)}
        className={className}
      />
      <div className="mt-2 flex justify-end">
        <SpeechSearchButton
          onText={updateValue}
          title={speechTitle}
          label="พูด"
          className="h-9 rounded-md"
        />
      </div>
    </div>
  );
}
