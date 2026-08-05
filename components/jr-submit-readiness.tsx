"use client";

import { Check, ChevronRight, CircleAlert, LoaderCircle, Paperclip } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getMissingJrFields,
  JR_FORM_VALIDATION_EVENT,
  type JrRequiredField,
} from "@/lib/jr-form-validation";

type FormSection = {
  id: string;
  label: string;
  fields: readonly string[];
  optional?: boolean;
};

const sections: readonly FormSection[] = [
  {
    id: "jr-section-requester",
    label: "ผู้แจ้งและเครื่องจักร",
    fields: ["requesterId", "requesterName", "requesterDepartment"],
  },
  {
    id: "jr-section-work-type",
    label: "ประเภทงาน",
    fields: ["workType", "ranking", "approvers"],
  },
  {
    id: "jr-section-details",
    label: "รายละเอียดและงบประมาณ",
    fields: [
      "requesterCostCenter",
      "requestDate",
      "accountingCostType",
      "workDetail",
      "operationStatus",
    ],
  },
  {
    id: "jr-section-attachments",
    label: "ไฟล์แนบ",
    fields: ["attachmentCount"],
  },
];

export default function JrSubmitReadiness() {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const showErrorsRef = useRef(false);
  const [missingFields, setMissingFields] = useState<JrRequiredField[] | null>(null);
  const isChecking = missingFields === null;
  const currentMissingFields = missingFields ?? [];

  const statusText = useMemo(() => {
    if (missingFields === null) {
      return "กำลังตรวจสอบความพร้อมของเอกสาร...";
    }

    if (missingFields.length === 0) {
      return "ข้อมูลครบแล้ว พร้อม Submit ส่งให้ผู้อนุมัติ";
    }

    return `ยังขาด ${missingFields.length} รายการก่อน Submit`;
  }, [missingFields]);

  const updateInvalidAnchors = useCallback((form: HTMLFormElement, missing: JrRequiredField[]) => {
    const missingNames = new Set(missing.map((field) => field.name));

    form.querySelectorAll<HTMLElement>("[data-jr-field]").forEach((anchor) => {
      const fieldNames = (anchor.dataset.jrField ?? "").split(/\s+/).filter(Boolean);
      const isInvalid = showErrorsRef.current && fieldNames.some((name) => missingNames.has(name));

      if (isInvalid) {
        anchor.dataset.jrInvalid = "true";
      } else {
        delete anchor.dataset.jrInvalid;
      }
    });
  }, []);

  useEffect(() => {
    const form = wrapperRef.current?.closest("form");
    if (!form) return;

    let frameId = 0;

    const update = () => {
      window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(() => {
        const nextMissing = getMissingJrFields(new FormData(form));

        setMissingFields(nextMissing);
        updateInvalidAnchors(form, nextMissing);
      });
    };

    const scheduleUpdate = () => {
      window.setTimeout(update, 0);
    };

    const showValidation = () => {
      showErrorsRef.current = true;
      scheduleUpdate();
    };

    update();
    form.addEventListener("input", scheduleUpdate);
    form.addEventListener("change", scheduleUpdate);
    form.addEventListener("invalid", scheduleUpdate, true);
    window.addEventListener("jr-work-type-changed", scheduleUpdate);
    window.addEventListener("jr-requester-selected", scheduleUpdate);
    window.addEventListener(JR_FORM_VALIDATION_EVENT, showValidation);

    return () => {
      window.cancelAnimationFrame(frameId);
      form.removeEventListener("input", scheduleUpdate);
      form.removeEventListener("change", scheduleUpdate);
      form.removeEventListener("invalid", scheduleUpdate, true);
      window.removeEventListener("jr-work-type-changed", scheduleUpdate);
      window.removeEventListener("jr-requester-selected", scheduleUpdate);
      window.removeEventListener(JR_FORM_VALIDATION_EVENT, showValidation);
    };
  }, [updateInvalidAnchors]);

  const isReady = missingFields !== null && missingFields.length === 0;

  const handleSectionClick = (section: FormSection) => {
    const form = wrapperRef.current?.closest("form");
    const sectionMissingFields = currentMissingFields.filter((field) =>
      section.fields.includes(field.name),
    );

    if (form && sectionMissingFields.length > 0) {
      showErrorsRef.current = true;
      updateInvalidAnchors(form, currentMissingFields);
      window.dispatchEvent(new CustomEvent(JR_FORM_VALIDATION_EVENT));
      scrollToFirstMissingField(form, sectionMissingFields[0]?.name, section.id);
      return;
    }

    scrollToSection(section.id);
  };

  return (
    <section
      ref={wrapperRef}
      className="app-mobile-sticky sticky top-3 z-30 rounded-xl bg-[#181b22] p-2.5 text-white shadow-xl"
      aria-live="polite"
    >
      <div className="flex flex-col gap-2 xl:flex-row xl:items-center">
        <div className="flex min-w-52 items-center gap-2 px-2">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${
              isReady
                ? "bg-green-600 text-white"
                : isChecking
                  ? "bg-slate-700 text-slate-200"
                  : "bg-amber-400 text-slate-950"
            }`}
          >
            {isReady ? (
              <Check size={17} />
            ) : isChecking ? (
              <LoaderCircle size={17} className="animate-spin motion-reduce:animate-none" />
            ) : (
              <CircleAlert size={17} />
            )}
          </div>
          <div>
            <div className="text-xs font-bold">{statusText}</div>
            <div className="text-[11px] text-slate-300">เลือกหัวข้อเพื่อเลื่อนไปยังส่วนที่ต้องการ</div>
          </div>
        </div>

        <div className="jr-readiness-sections flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-1 sm:grid sm:grid-cols-4 sm:overflow-visible sm:pb-0">
          {sections.map((section) => {
            const count = currentMissingFields.filter((field) => section.fields.includes(field.name)).length;
            const complete = !isChecking && !section.optional && count === 0;

            return (
              <button
                key={section.id}
                type="button"
                onClick={() => handleSectionClick(section)}
                className="flex min-h-11 min-w-40 items-center gap-2 rounded-md bg-white/[0.07] px-2.5 text-left transition-colors hover:bg-white/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300 motion-reduce:transition-none sm:min-w-0"
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${
                    isChecking
                      ? "bg-slate-700 text-slate-300"
                      : complete
                      ? "bg-green-600 text-white"
                      : section.optional
                        ? "bg-slate-700 text-slate-200"
                        : "bg-amber-400 text-slate-950"
                  }`}
                >
                  {isChecking ? (
                    <span className="text-[11px] font-black">…</span>
                  ) : section.optional ? (
                    <Paperclip size={13} />
                  ) : complete ? (
                    <Check size={13} />
                  ) : (
                    <span className="text-[11px] font-black">{count}</span>
                  )}
                </span>
                <span className="min-w-0 flex-1 truncate text-[11px] font-semibold">
                  {section.label}
                </span>
                <ChevronRight size={13} className="shrink-0 text-slate-400" />
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function scrollToSection(id: string) {
  const section = document.getElementById(id);
  section?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function scrollToFirstMissingField(
  form: HTMLFormElement,
  fieldName: string | undefined,
  fallbackSectionId: string,
) {
  if (!fieldName) {
    scrollToSection(fallbackSectionId);
    return;
  }

  const anchors = Array.from(form.querySelectorAll<HTMLElement>("[data-jr-field]"));
  const anchor = anchors.find((item) =>
    (item.dataset.jrField ?? "").split(/\s+/).includes(fieldName),
  );
  const namedField = form.elements.namedItem(fieldName);
  const focusTarget =
    namedField instanceof HTMLElement && namedField.getAttribute("type") !== "hidden"
      ? namedField
      : anchor?.querySelector<HTMLElement>("input:not([type='hidden']), select, textarea, button");

  (anchor ?? document.getElementById(fallbackSectionId))?.scrollIntoView({
    behavior: "smooth",
    block: "center",
  });
  focusTarget?.focus({ preventScroll: true });
}
