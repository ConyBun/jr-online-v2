"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Search, Send, Trash2, UploadCloud, X } from "lucide-react";
import EmployeeRequesterLookup from "@/components/employee-requester-lookup";
import LookupPagination from "@/components/lookup-pagination";
import { withAppBasePath } from "@/lib/app-paths";

type Employee = {
  readonly rowKey?: string;
  readonly id: string;
  readonly username: string | null;
  readonly name: string;
  readonly department: string | null;
  readonly costCenter: string | null;
  readonly email: string | null;
};

type ApiResponse =
  | {
      success: true;
      data: {
        status: "sent" | "skipped";
        id: string;
        reason?: string;
      };
    }
  | {
      success: false;
      error?: string;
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

type RecorderState = "idle" | "recording" | "ready";
type ParsedSpeechFields = {
  machineCode?: string;
  breakdownDate?: string;
  transcript?: string;
  note?: string;
};

type BreakdownFieldName =
  | "jrNo"
  | "requesterId"
  | "requesterName"
  | "requesterDepartment"
  | "inspectorEmail"
  | "inspectorName"
  | "machineCode"
  | "breakdownDate"
  | "operationStatus"
  | "transcript";

type BreakdownRequiredField = {
  readonly name: BreakdownFieldName;
  readonly label: string;
};

const MAX_AUDIO_SIZE = 25 * 1024 * 1024;
const MAX_MACHINE_CODE_LENGTH = 40;
const MAX_TEXT_LENGTH = 5000;
const SPEECH_CHECKLIST: readonly string[] = [
  "รหัสเครื่องจักร",
  "วันที่",
  "รายละเอียด",
  "หมายเหตุ",
];
const REQUIRED_FIELDS: readonly BreakdownRequiredField[] = [
  { name: "jrNo", label: "JR NO." },
  { name: "requesterId", label: "ผู้แจ้งงาน" },
  { name: "requesterName", label: "ชื่อผู้แจ้งงาน" },
  { name: "requesterDepartment", label: "แผนก/หน่วยงาน" },
  { name: "inspectorEmail", label: "อีเมลผู้ตรวจสอบ" },
  { name: "inspectorName", label: "ผู้ตรวจสอบ" },
  { name: "machineCode", label: "รหัสเครื่องจักร" },
  { name: "breakdownDate", label: "วันที่" },
  { name: "operationStatus", label: "Operation status" },
  { name: "transcript", label: "รายละเอียดงาน" },
];

export default function JrBreakdownForm({
  jrNo,
  initialRequester,
  initialInspector,
}: {
  jrNo: string;
  initialRequester: Employee;
  initialInspector: Employee;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const rawSpeechTextRef = useRef("");
  const [inspector, setInspector] = useState(initialInspector);
  const [isInspectorLookupOpen, setIsInspectorLookupOpen] = useState(false);
  const [inspectorQuery, setInspectorQuery] = useState("");
  const [inspectorEmployees, setInspectorEmployees] = useState<Employee[]>([]);
  const [inspectorPagination, setInspectorPagination] = useState<Pagination>({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
  });
  const [isInspectorLoading, setIsInspectorLoading] = useState(false);
  const [inspectorError, setInspectorError] = useState("");
  const inspectorSearchRequestId = useRef(0);
  const inspectorSearchAbortController = useRef<AbortController | null>(null);
  const [machineCode, setMachineCode] = useState("");
  const [breakdownDate, setBreakdownDate] = useState(getTodayDateInputValue);
  const [operationStatus, setOperationStatus] = useState("Downtime");
  const [transcript, setTranscript] = useState("");
  const [note, setNote] = useState("");
  const [rawSpeechText, setRawSpeechText] = useState("");
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [recorderState, setRecorderState] = useState<RecorderState>("idle");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [missingFields, setMissingFields] = useState<BreakdownRequiredField[]>([]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      recorderRef.current?.stop();
      streamRef.current?.getTracks().forEach((track) => track.stop());
      inspectorSearchAbortController.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!isInspectorLookupOpen) return;

    const timer = window.setTimeout(() => {
      void searchInspectorEmployees(inspectorQuery, 1);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [isInspectorLookupOpen, inspectorQuery]);

  const appendTranscript = (text: string) => {
    const cleanedText = text.trim();
    if (!cleanedText) return;

    const nextRawSpeechText = rawSpeechTextRef.current
      ? `${rawSpeechTextRef.current} ${cleanedText}`
      : cleanedText;
    const parsedFields = parseStructuredSpeech(nextRawSpeechText);

    rawSpeechTextRef.current = nextRawSpeechText;
    setRawSpeechText(nextRawSpeechText);

    if (hasParsedSpeechFields(parsedFields)) {
      applyParsedSpeechFields(parsedFields);
      return;
    }

    setTranscript((current) => limitText(current ? `${current} ${cleanedText}` : cleanedText));
  };

  const applyParsedSpeechFields = (fields: ParsedSpeechFields) => {
    if (fields.machineCode) {
      setMachineCode(limitText(fields.machineCode, MAX_MACHINE_CODE_LENGTH));
    }

    if (fields.breakdownDate) {
      setBreakdownDate(fields.breakdownDate);
    }

    if (fields.transcript) {
      setTranscript(limitText(fields.transcript));
    }

    if (fields.note) {
      setNote(limitText(fields.note));
    }
  };

  const saveRawSpeechTextToFields = () => {
    const cleanedText = rawSpeechText.trim();

    if (!cleanedText) {
      setMessage("ยังไม่มีข้อความที่พูดสำหรับบันทึกลงฟอร์ม");
      return;
    }

    const parsedFields = parseStructuredSpeech(cleanedText);

    if (hasParsedSpeechFields(parsedFields)) {
      applyParsedSpeechFields(parsedFields);
      setMessage("บันทึกข้อความที่พูดลงฟอร์มแล้ว");
      return;
    }

    setTranscript(limitText(cleanedText));
    setMessage("ไม่พบหัวข้อในข้อความ ระบบบันทึกทั้งหมดลงรายละเอียดงานแล้ว");
  };

  const startSpeechRecognition = () => {
    const speechWindow = window as SpeechWindow;
    const Recognition =
      speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;

    if (!Recognition) {
      setMessage("Browser นี้ไม่รองรับการแปลงเสียงเป็นข้อความ กรุณาอัปโหลดคลิปและพิมพ์ข้อความสรุป");
      return;
    }

    const recognition = new Recognition();
    recognition.lang = "th-TH";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      let finalText = "";

      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result?.isFinal) {
          finalText += result[0]?.transcript ?? "";
        }
      }

      appendTranscript(finalText);
    };
    recognition.onerror = (event) => {
      setMessage(getSpeechErrorMessage(event.error));
      setRecorderState("ready");
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);

      chunksRef.current = [];
      streamRef.current = stream;
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };
      recorder.onstop = () => {
        const mimeType = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const file = new File([blob], `jr-breakdown-${Date.now()}.webm`, { type: mimeType });

        setAudioFile(file);
        setRecorderState("ready");
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        recognitionRef.current?.stop();
      };

      recorder.start();
      startSpeechRecognition();
      setRecorderState("recording");
      setMessage("กำลังรับเสียงและแปลงเป็นข้อความ ตรวจข้อความก่อนส่งเมลให้ผู้ตรวจสอบ");
    } catch {
      setMessage("ไม่สามารถใช้ไมค์ได้ กรุณาอนุญาตไมค์ใน browser หรืออัปโหลดคลิปเสียงแทน");
    }
  };

  const stopRecording = () => {
    recorderRef.current?.stop();
    recognitionRef.current?.stop();
  };

  const clearAudio = () => {
    setAudioFile(null);
    setRecorderState("idle");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const onAudioSelected = (file: File | undefined) => {
    if (!file) return;

    if (file.size > MAX_AUDIO_SIZE) {
      setMessage("คลิปเสียงต้องมีขนาดไม่เกิน 25 MB");
      return;
    }

    setAudioFile(file);
    setRecorderState("ready");
    setMessage("แนบคลิปเสียงแล้ว กรุณาตรวจหรือพิมพ์ข้อความที่จะส่งให้ผู้ตรวจสอบ");
  };

  const submitBreakdown = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage("");

    const formData = new FormData(event.currentTarget);

    if (audioFile) {
      formData.set("audio", audioFile);
    }

    const nextMissing = getMissingBreakdownFields(formData);

    if (nextMissing.length > 0) {
      setMissingFields(nextMissing);
      setMessage("กรุณากรอกข้อมูลที่จำเป็นให้ครบก่อนส่งเมล");
      scrollToField(nextMissing[0]?.name);
      setIsSubmitting(false);
      return;
    }

    try {
      const response = await fetch(withAppBasePath("/api/jr-breakdown"), {
        method: "POST",
        body: formData,
      });
      const result = (await response.json()) as ApiResponse;

      if (!response.ok || !result.success) {
        setMessage(result.success ? "ส่งข้อมูลไม่สำเร็จ" : result.error || "ส่งข้อมูลไม่สำเร็จ");
        return;
      }

      setMessage(
        result.data.status === "sent"
          ? `ส่งเมลให้ผู้ตรวจสอบแล้ว เลขอ้างอิง ${result.data.id}`
          : `ยังไม่ได้ส่งเมล: ${result.data.reason || "SMTP ยังไม่พร้อมใช้งาน"}`,
      );
      setMachineCode("");
      setBreakdownDate(getTodayDateInputValue());
      setTranscript("");
      setNote("");
      rawSpeechTextRef.current = "";
      setRawSpeechText("");
      clearAudio();
    } catch {
      setMessage("เชื่อมต่อ server ไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      setIsSubmitting(false);
    }
  };

  async function searchInspectorEmployees(searchValue: string, page = 1) {
    const searchText = searchValue.trim();
    const requestId = inspectorSearchRequestId.current + 1;
    inspectorSearchRequestId.current = requestId;
    inspectorSearchAbortController.current?.abort();
    const abortController = new AbortController();
    inspectorSearchAbortController.current = abortController;
    setIsInspectorLoading(true);
    setInspectorError("");

    try {
      const params = new URLSearchParams({
        q: searchText,
        page: page.toString(),
        pageSize: "10",
        fast: "1",
        includeManagers: "1",
      });
      const response = await fetch(`${withAppBasePath("/api/employees/search")}?${params.toString()}`, {
        signal: abortController.signal,
      });

      if (response.status === 401) {
        throw new Error("unauthorized");
      }

      if (!response.ok) {
        throw new Error("search failed");
      }

      const data = (await response.json()) as {
        employees: Employee[];
        pagination?: Pagination;
      };

      if (requestId !== inspectorSearchRequestId.current) return;

      if (data.employees.length > 0 || page === 1) {
        setInspectorEmployees(data.employees);
      }
      setInspectorPagination(data.pagination ?? {
        page,
        pageSize: 10,
        total: data.employees.length,
        totalPages: 1,
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      if (requestId === inspectorSearchRequestId.current) {
        setInspectorError(
          error instanceof Error && error.message === "unauthorized"
            ? "Session หมดอายุ กรุณาเข้าสู่ระบบใหม่"
            : "ค้นหาพนักงานไม่สำเร็จ",
        );
      }
    } finally {
      if (requestId === inspectorSearchRequestId.current) {
        setIsInspectorLoading(false);
      }
    }
  }

  const openInspectorLookup = () => {
    setIsInspectorLookupOpen(true);
    setInspectorQuery("");
    setInspectorEmployees([]);
    setInspectorError("");
  };

  const closeInspectorLookup = () => {
    inspectorSearchAbortController.current?.abort();
    inspectorSearchRequestId.current += 1;
    setIsInspectorLookupOpen(false);
    setIsInspectorLoading(false);
    setInspectorQuery("");
    setInspectorEmployees([]);
    setInspectorError("");
  };

  const selectInspector = (employee: Employee) => {
    setInspector(employee);
    closeInspectorLookup();
  };

  const invalidNames = new Set(missingFields.map((field) => field.name));
  const inspectorInvalid =
    invalidNames.has("inspectorEmail") || invalidNames.has("inspectorName");

  return (
    <form
      ref={formRef}
      onSubmit={submitBreakdown}
      noValidate
      className="jr-breakdown-form grid gap-5 xl:grid-cols-[0.95fr_1.05fr]"
    >
      <section className="order-2 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-lg font-bold text-[#111827]">ข้อมูลที่บันทึกลงฟอร์ม</h2>
            <p className="mt-1 text-sm font-medium text-slate-600">
              ตรวจข้อมูลที่ได้จากเสียงหรือแก้ไขเองก่อนส่งเมลให้ผู้ตรวจสอบ
            </p>
          </div>
          <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-bold text-[#7f1d1d] ring-1 ring-red-100">
            ส่งตรวจสอบ
          </span>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[220px_1fr]">
          <Field label="JR NO." name="jrNo" invalid={invalidNames.has("jrNo")} required>
            <input
              name="jrNo"
              value={jrNo}
              readOnly
              className="h-11 w-full rounded-md border border-[#7f1d1d] bg-[#111827] px-3 text-center text-sm font-bold tracking-wide text-white outline-none"
            />
          </Field>
          <div
            className="rounded-md"
            data-jr-breakdown-field="inspectorEmail inspectorName"
            data-jr-invalid={inspectorInvalid ? "true" : undefined}
          >
            <div className="mb-1 block text-[13px] font-bold text-slate-700">
              ผู้ตรวจสอบ<span className="text-red-600">*</span>
            </div>
            <div className="flex h-11">
              <input
                name="inspectorName"
                value={formatEmployee(inspector)}
                readOnly
                className="min-w-0 flex-1 rounded-l-md border border-r-0 border-slate-300 bg-slate-100 px-3 text-sm font-semibold text-slate-900 outline-none"
              />
              <button
                type="button"
                onClick={openInspectorLookup}
                className="flex w-11 items-center justify-center rounded-r-md bg-[#7f1d1d] text-white hover:bg-[#991b1b]"
                title="ค้นหาผู้ตรวจสอบ"
              >
                <Search size={18} />
              </button>
            </div>
            <input type="hidden" name="inspectorId" value={inspector.id} />
            <input type="hidden" name="inspectorUsername" value={inspector.username ?? ""} />
            <input type="hidden" name="inspectorEmail" value={inspector.email ?? ""} />
            <div className="mt-1 text-[12px] font-semibold text-slate-500">
              {inspector.email || "ยังไม่มีอีเมลในข้อมูลพนักงาน"}
            </div>
          </div>
        </div>

        <div
          className="mt-4 rounded-md"
          data-jr-breakdown-field="requesterId requesterName requesterDepartment"
          data-jr-invalid={
            invalidNames.has("requesterId") ||
            invalidNames.has("requesterName") ||
            invalidNames.has("requesterDepartment")
              ? "true"
              : undefined
          }
        >
          <EmployeeRequesterLookup initialEmployee={initialRequester} mobileStack />
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="รหัสเครื่องจักร" name="machineCode" invalid={invalidNames.has("machineCode")} required>
            <input
              name="machineCode"
              value={machineCode}
              onChange={(event) => setMachineCode(event.target.value)}
              required
              maxLength={40}
              placeholder="เช่น MC-001"
              className="h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-[#7f1d1d]"
            />
          </Field>
          <Field label="วันที่" name="breakdownDate" invalid={invalidNames.has("breakdownDate")} required>
            <input
              type="date"
              name="breakdownDate"
              value={breakdownDate}
              onChange={(event) => setBreakdownDate(event.target.value)}
              required
              className="h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-[#7f1d1d]"
            />
          </Field>
          <Field
            label="Operation status"
            name="operationStatus"
            invalid={invalidNames.has("operationStatus")}
            required
          >
            <div className="grid h-11 grid-cols-2 overflow-hidden rounded-md border border-slate-300 bg-white">
              {["Downtime", "NO-Downtime"].map((value) => (
                <label
                  key={value}
                  className={`flex cursor-pointer items-center justify-center text-sm font-bold ${
                    operationStatus === value
                      ? "bg-[#181b22] text-white"
                      : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <input
                    type="radio"
                    name="operationStatus"
                    value={value}
                    checked={operationStatus === value}
                    onChange={() => setOperationStatus(value)}
                    className="sr-only"
                  />
                  {value}
                </label>
              ))}
            </div>
          </Field>
        </div>

        <div className="mt-4">
          <Field
            label="ข้อความที่แปลงจากเสียง / รายละเอียดงาน"
            name="transcript"
            invalid={invalidNames.has("transcript")}
            required
          >
            <textarea
              name="transcript"
              value={transcript}
              onChange={(event) => setTranscript(event.target.value)}
              required
              maxLength={MAX_TEXT_LENGTH}
              placeholder="พูดว่า รายละเอียดงาน ตามด้วยอาการเสีย หรือพิมพ์รายละเอียด เช่น อาการเสีย จุดที่พบ และผลกระทบต่อการผลิต"
              className="min-h-48 w-full resize-y rounded-md border border-slate-300 bg-white p-3 text-sm font-medium text-slate-900 outline-none focus:border-[#7f1d1d]"
            />
          </Field>
        </div>

        <div className="mt-4">
          <Field label="หมายเหตุเพิ่มเติม">
            <textarea
              name="note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={MAX_TEXT_LENGTH}
              placeholder="ข้อมูลเสริมสำหรับผู้ตรวจสอบ"
              className="min-h-24 w-full resize-y rounded-md border border-slate-300 bg-white p-3 text-sm font-medium text-slate-900 outline-none focus:border-[#7f1d1d]"
            />
          </Field>
        </div>

        <div className="jr-breakdown-submit-panel mt-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-[#111827]">ส่งข้อมูล</h2>
          <p className="mt-1 text-sm font-medium text-slate-600">
            ระบบจะส่ง JR NO., ข้อความที่ตรวจแล้ว, metadata และข้อมูลคลิปเสียงให้ผู้ตรวจสอบ
          </p>
          {missingFields.length > 0 ? (
            <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-800">
              ยังขาด {missingFields.length} รายการ:{" "}
              {missingFields.map((field) => field.label).join(", ")}
            </div>
          ) : null}
          {message ? (
            <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-800">
              {message}
            </div>
          ) : null}
          <button
            type="submit"
            disabled={isSubmitting}
            className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-md bg-[#7f1d1d] px-4 text-sm font-bold text-white shadow-md transition hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:bg-slate-400"
          >
            <Send size={18} />
            {isSubmitting ? "กำลังส่งเมล" : "ส่งเมลหาผู้ตรวจสอบ"}
          </button>
        </div>
      </section>

      <section className="order-1 flex flex-col gap-5">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-[#111827]">กดเพื่อพูด</h2>
          <p className="mt-1 text-sm font-medium text-slate-600">
            พูดเป็นหัวข้อ เช่น รหัสเครื่องจักร, วันที่, รายละเอียดงาน, หมายเหตุเพิ่มเติม แล้วระบบจะลงช่องให้
          </p>

          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs font-bold text-slate-700">Checklist ตอนพูด</div>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {SPEECH_CHECKLIST.map((item) => (
                <div
                  key={item}
                  className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-800"
                >
                  <span className="h-2 w-2 rounded-full bg-[#7f1d1d]" />
                  {item}
                </div>
              ))}
            </div>
            <div className="mt-3 rounded-md bg-white px-3 py-2 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">
              ถ้าพูดผิด ให้พูดว่า พูดใหม่ แล้วตามด้วยหัวข้อ เช่น พูดใหม่ รายละเอียด สายไฟขาด
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={recorderState === "recording" ? stopRecording : startRecording}
              className={`jr-breakdown-voice-button flex h-12 items-center justify-center gap-2 rounded-md px-4 text-sm font-bold transition ${
                recorderState === "recording"
                  ? "bg-red-100 text-red-700 hover:bg-red-200"
                  : "bg-[#7f1d1d] text-white hover:bg-[#991b1b]"
              }`}
            >
              {recorderState === "recording" ? <MicOff size={18} /> : <Mic size={18} />}
              {recorderState === "recording" ? "หยุดรับเสียง" : "กดเพื่อพูด"}
            </button>

            <label className="jr-breakdown-voice-button flex h-12 cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50">
              <UploadCloud size={18} />
              อัปโหลดคลิป
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                onChange={(event) => onAudioSelected(event.target.files?.[0])}
                className="sr-only"
              />
            </label>
          </div>

          <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4">
            {audioFile ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-slate-900">{audioFile.name}</div>
                  <div className="mt-1 text-xs font-semibold text-slate-500">
                    {(audioFile.size / 1024 / 1024).toFixed(2)} MB
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearAudio}
                  className="flex h-9 items-center gap-2 rounded-md bg-white px-3 text-xs font-bold text-red-700 ring-1 ring-red-200 hover:bg-red-50"
                >
                  <Trash2 size={14} />
                  ลบคลิป
                </button>
              </div>
            ) : (
              <div className="text-sm font-semibold text-slate-600">
                ยังไม่มีคลิปเสียง แนบได้ไม่เกิน 25 MB
              </div>
            )}
          </div>

          <div className="mt-4 rounded-lg border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-slate-900">บันทึกข้อความที่พูด</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={saveRawSpeechTextToFields}
                  className="rounded-md bg-[#181b22] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#2b303a]"
                >
                  บันทึกลงฟอร์ม
                </button>
                {rawSpeechText ? (
                  <button
                    type="button"
                    onClick={() => {
                      rawSpeechTextRef.current = "";
                      setRawSpeechText("");
                    }}
                    className="rounded-md px-2 py-1 text-xs font-bold text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  >
                    ล้างบันทึก
                  </button>
                ) : null}
              </div>
            </div>
            <textarea
              value={rawSpeechText}
              onChange={(event) => {
                rawSpeechTextRef.current = event.target.value;
                setRawSpeechText(event.target.value);
              }}
              maxLength={MAX_TEXT_LENGTH}
              placeholder="ข้อความที่พูดจะแสดงที่นี่ สามารถแก้ไขก่อนกดบันทึกลงฟอร์ม"
              className="mt-3 min-h-28 w-full resize-y rounded-md border border-slate-200 bg-slate-50 p-3 text-sm font-medium leading-6 text-slate-800 outline-none focus:border-[#7f1d1d]"
            />
          </div>
        </div>

      </section>
      {isInspectorLookupOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="w-full max-w-3xl rounded-xl border border-slate-700 bg-[#f4f4f5] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#7f1d1d]">ค้นหาผู้ตรวจสอบ</h2>
              <button
                type="button"
                onClick={closeInspectorLookup}
                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex h-9">
              <input
                value={inspectorQuery}
                onChange={(event) => setInspectorQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void searchInspectorEmployees(inspectorQuery, 1);
                  }
                }}
                placeholder="พิมพ์เลขพนักงาน, username, ชื่อ หรือ นามสกุล"
                className="min-w-0 flex-1 rounded-l-md border border-r-0 border-slate-300 px-3 text-sm text-slate-700 outline-none focus:border-[#7f1d1d]"
                autoFocus
              />
              <button
                type="button"
                onClick={() => searchInspectorEmployees(inspectorQuery, 1)}
                className="flex w-24 items-center justify-center gap-2 rounded-r-md bg-[#7f1d1d] text-xs font-semibold text-white hover:bg-[#991b1b]"
              >
                <Search size={16} />
                ค้นหา
              </button>
            </div>

            {inspectorError ? <p className="mt-2 text-xs text-red-600">{inspectorError}</p> : null}
            {isInspectorLoading && inspectorEmployees.length > 0 ? (
              <p className="mt-2 text-xs font-semibold text-[#7f1d1d]">กำลังอัปเดตข้อมูล...</p>
            ) : null}

            <div className="mt-4 max-h-80 overflow-auto rounded-md border border-slate-300 bg-white">
              <table className="w-full table-fixed border-collapse text-xs text-slate-700">
                <colgroup>
                  <col className="w-[120px]" />
                  <col />
                  <col className="w-[150px]" />
                  <col className="w-[180px]" />
                  <col className="w-[82px]" />
                </colgroup>
                <thead className="sticky top-0 bg-[#181b22] text-center text-[11px] font-semibold text-white">
                  <tr>
                    <th className="border-b border-r border-slate-300 px-2 py-2">รหัส</th>
                    <th className="border-b border-r border-slate-300 px-2 py-2">ชื่อ-นามสกุล</th>
                    <th className="border-b border-r border-slate-300 px-2 py-2">แผนก</th>
                    <th className="border-b border-r border-slate-300 px-2 py-2">อีเมล</th>
                    <th className="border-b border-slate-300 px-2 py-2">เลือก</th>
                  </tr>
                </thead>
                <tbody>
                  {inspectorEmployees.length > 0 ? (
                    inspectorEmployees.map((employee, index) => (
                      <tr
                        key={employee.rowKey ?? `${employee.id}-${employee.username ?? ""}-${index}`}
                        onClick={() => selectInspector(employee)}
                        tabIndex={0}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            selectInspector(employee);
                          }
                        }}
                        className="cursor-pointer border-t border-slate-200 hover:bg-red-50 focus:bg-red-50 focus:outline-none"
                      >
                        <td className="border-r border-slate-200 px-2 py-2">{employee.id}</td>
                        <td className="border-r border-slate-200 px-2 py-2">{employee.name}</td>
                        <td className="border-r border-slate-200 px-2 py-2">{employee.department ?? "-"}</td>
                        <td className="border-r border-slate-200 px-2 py-2">{employee.email || "-"}</td>
                        <td className="px-2 py-1 text-center">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              selectInspector(employee);
                            }}
                            className="h-7 w-14 rounded-sm bg-[#7f1d1d] text-[11px] font-semibold text-white hover:bg-[#991b1b]"
                          >
                            เลือก
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : isInspectorLoading ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-5 text-center text-xs text-slate-500">
                        กำลังค้นหา...
                      </td>
                    </tr>
                  ) : (
                    <tr>
                      <td colSpan={5} className="px-3 py-5 text-center text-xs text-slate-500">
                        พิมพ์คำค้นหาแล้วกดค้นหา
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <LookupPagination
              page={inspectorPagination.page}
              totalPages={inspectorPagination.totalPages}
              total={inspectorPagination.total}
              isLoading={isInspectorLoading}
              onGoPage={(targetPage) => searchInspectorEmployees(inspectorQuery, targetPage)}
            />
          </div>
        </div>
      ) : null}
    </form>
  );
}

function Field({
  label,
  name,
  invalid = false,
  required = false,
  children,
}: {
  label: string;
  name?: string;
  invalid?: boolean;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label
      className="block rounded-md"
      data-jr-breakdown-field={name}
      data-jr-invalid={invalid ? "true" : undefined}
    >
      <span className="mb-1 block text-[13px] font-bold text-slate-700">
        {label}
        {required ? <span className="text-red-600">*</span> : null}
      </span>
      {children}
    </label>
  );
}

function getMissingBreakdownFields(formData: FormData) {
  const missingFields = REQUIRED_FIELDS.filter((field) => !getFormText(formData, field.name));
  const email = getFormText(formData, "inspectorEmail");

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    const invalidEmailField: BreakdownRequiredField = {
      name: "inspectorEmail",
      label: "อีเมลผู้ตรวจสอบไม่ถูกต้อง",
    };

    return [
      ...missingFields.filter((field) => field.name !== "inspectorEmail"),
      invalidEmailField,
    ];
  }

  return missingFields;
}

function getFormText(formData: FormData, name: string) {
  const value = formData.get(name);

  return typeof value === "string" ? value.trim() : "";
}

function scrollToField(name: BreakdownFieldName | undefined) {
  if (!name) return;

  window.setTimeout(() => {
    const anchor = document.querySelector<HTMLElement>(
      `[data-jr-breakdown-field="${name}"]`,
    );
    const focusTarget = anchor?.querySelector<HTMLElement>("input, select, textarea, button");

    anchor?.scrollIntoView({ behavior: "smooth", block: "center" });
    focusTarget?.focus({ preventScroll: true });
  }, 0);
}

type Pagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

function formatEmployee(employee: Employee) {
  return `${employee.id} ${employee.name}`.trim();
}

function getTodayDateInputValue() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function parseStructuredSpeech(text: string): ParsedSpeechFields {
  const sections = splitSpeechIntoSections(text);
  const parsedFields: ParsedSpeechFields = {};
  const dateText = sections.get("breakdownDate");

  if (sections.has("machineCode")) {
    parsedFields.machineCode = cleanSpeechValue(sections.get("machineCode") ?? "");
  }

  if (dateText) {
    parsedFields.breakdownDate = parseSpokenDate(dateText);
  }

  if (sections.has("transcript")) {
    parsedFields.transcript = cleanSpeechValue(sections.get("transcript") ?? "");
  }

  if (sections.has("note")) {
    parsedFields.note = cleanSpeechValue(sections.get("note") ?? "");
  }

  return parsedFields;
}

function hasParsedSpeechFields(fields: ParsedSpeechFields) {
  return Boolean(fields.machineCode || fields.breakdownDate || fields.transcript || fields.note);
}

function splitSpeechIntoSections(text: string) {
  const labelPatterns: readonly {
    readonly field: keyof ParsedSpeechFields;
    readonly pattern: RegExp;
  }[] = [
    { field: "machineCode", pattern: /รหัส\s*เครื่องจักร|machine\s*code|machine/i },
    { field: "breakdownDate", pattern: /วันที่|วัน\s*ที่|date/i },
    { field: "transcript", pattern: /รายละเอียด\s*งาน|รายเอียด\s*งาน|รายละเอียด|detail/i },
    { field: "note", pattern: /หมายเหตุ\s*เพิ่มเติม|หมายเหตุ|note/i },
  ];
  const matches = labelPatterns
    .map(({ field, pattern }) => {
      const match = pattern.exec(text);

      return match ? { field, index: match.index, end: match.index + match[0].length } : null;
    })
    .filter((match): match is { field: keyof ParsedSpeechFields; index: number; end: number } =>
      Boolean(match),
    )
    .sort((left, right) => left.index - right.index);
  const sections = new Map<keyof ParsedSpeechFields, string>();

  matches.forEach((match, index) => {
    const nextMatch = matches[index + 1];
    const value = text.slice(match.end, nextMatch?.index).trim();

    if (value) {
      sections.set(match.field, value);
    }
  });

  return sections;
}

function parseSpokenDate(value: string) {
  const text = cleanSpeechValue(value);
  const numericDate = text.match(
    /(\d{1,2})\s*(?:เดือน|\/|-|\.)\s*(\d{1,2})(?:\s*(?:ปี|พ\.ศ\.|ค\.ศ\.)?\s*(\d{2,4}))?/,
  );

  if (numericDate) {
    return toDateInputValue(
      Number(numericDate[1]),
      Number(numericDate[2]),
      normalizeSpokenYear(numericDate[3]),
    );
  }

  const monthNameDate = text.match(
    /(\d{1,2})\s*(มกราคม|ม\.ค\.|กุมภาพันธ์|ก\.พ\.|มีนาคม|มี\.ค\.|เมษายน|เม\.ย\.|พฤษภาคม|พ\.ค\.|มิถุนายน|มิ\.ย\.|กรกฎาคม|ก\.ค\.|สิงหาคม|ส\.ค\.|กันยายน|ก\.ย\.|ตุลาคม|ต\.ค\.|พฤศจิกายน|พ\.ย\.|ธันวาคม|ธ\.ค\.)(?:\s*(?:ปี|พ\.ศ\.|ค\.ศ\.)?\s*(\d{2,4}))?/,
  );

  if (monthNameDate) {
    return toDateInputValue(
      Number(monthNameDate[1]),
      getThaiMonthNumber(monthNameDate[2]),
      normalizeSpokenYear(monthNameDate[3]),
    );
  }

  return undefined;
}

function normalizeSpokenYear(value: string | undefined) {
  if (!value) {
    return new Date().getFullYear();
  }

  const year = Number(value);

  if (!Number.isFinite(year)) {
    return new Date().getFullYear();
  }

  if (year > 2400) return year - 543;
  if (year < 100) return 2500 + year - 543;

  return year;
}

function toDateInputValue(day: number, month: number, year: number) {
  if (!Number.isInteger(day) || !Number.isInteger(month) || !Number.isInteger(year)) {
    return undefined;
  }

  const date = new Date(year, month - 1, day);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return undefined;
  }

  return [
    String(year).padStart(4, "0"),
    String(month).padStart(2, "0"),
    String(day).padStart(2, "0"),
  ].join("-");
}

function getThaiMonthNumber(value: string) {
  const months: Record<string, number> = {
    "มกราคม": 1,
    "ม.ค.": 1,
    "กุมภาพันธ์": 2,
    "ก.พ.": 2,
    "มีนาคม": 3,
    "มี.ค.": 3,
    "เมษายน": 4,
    "เม.ย.": 4,
    "พฤษภาคม": 5,
    "พ.ค.": 5,
    "มิถุนายน": 6,
    "มิ.ย.": 6,
    "กรกฎาคม": 7,
    "ก.ค.": 7,
    "สิงหาคม": 8,
    "ส.ค.": 8,
    "กันยายน": 9,
    "ก.ย.": 9,
    "ตุลาคม": 10,
    "ต.ค.": 10,
    "พฤศจิกายน": 11,
    "พ.ย.": 11,
    "ธันวาคม": 12,
    "ธ.ค.": 12,
  };

  return months[value] ?? 0;
}

function cleanSpeechValue(value: string) {
  return value.replace(/^[\s:：,，-]+|[\s:：,，-]+$/g, "").replace(/\s+/g, " ").trim();
}

function limitText(value: string, maxLength = MAX_TEXT_LENGTH) {
  return value.slice(0, maxLength);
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
      return "ระบบแปลงเสียงเป็นข้อความหยุดทำงาน กรุณาลองใหม่";
  }
}
