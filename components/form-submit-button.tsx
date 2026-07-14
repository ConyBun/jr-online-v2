"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

type FormSubmitButtonProps = {
  children: React.ReactNode;
  className: string;
  submittingLabel?: string;
};

export default function FormSubmitButton({
  children,
  className,
  submittingLabel = "กำลังดำเนินการ...",
}: FormSubmitButtonProps) {
  const { pending } = useFormStatus();
  const [clicked, setClicked] = useState(false);
  const isSubmitting = pending || clicked;

  return (
    <button
      type="submit"
      disabled={isSubmitting}
      onClick={(event) => {
        const form = event.currentTarget.form;
        if (form && !form.checkValidity()) {
          return;
        }

        window.setTimeout(() => setClicked(true), 0);
      }}
      className={`${className} disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:brightness-100`}
      aria-busy={isSubmitting}
    >
      {isSubmitting ? (
        <span className="inline-flex items-center gap-2">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
          {submittingLabel}
        </span>
      ) : (
        children
      )}
    </button>
  );
}
