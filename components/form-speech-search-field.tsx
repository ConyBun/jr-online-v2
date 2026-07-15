"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import SpeechSearchButton from "@/components/speech-search-button";

type FormSpeechSearchFieldProps = {
  name: string;
  defaultValue?: string;
  placeholder?: string;
  inputClassName?: string;
  submitLabel?: string;
};

export default function FormSpeechSearchField({
  name,
  defaultValue = "",
  placeholder = "",
  inputClassName = "",
  submitLabel = "ค้นหา",
}: FormSpeechSearchFieldProps) {
  const [value, setValue] = useState(defaultValue);

  return (
    <div className="flex h-10">
      <input
        name={name}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={placeholder}
        className={[
          "min-w-0 flex-1 rounded-l-md border border-r-0 border-slate-300 bg-white px-3 text-sm font-semibold text-[#111827] outline-none focus:border-[#7f1d1d]",
          inputClassName,
        ].join(" ")}
      />
      <SpeechSearchButton
        onText={setValue}
        title="พูดเพื่อค้นหาเอกสาร"
        label="พูด"
        className="h-10 rounded-none border-r-0"
      />
      <button
        type="submit"
        className="flex w-12 items-center justify-center rounded-r-md bg-[#7f1d1d] text-white hover:bg-[#991b1b]"
        aria-label={submitLabel}
      >
        <Search size={18} />
      </button>
    </div>
  );
}
