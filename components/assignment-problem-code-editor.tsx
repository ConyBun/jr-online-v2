"use client";

import { CheckCircle2, Loader2, Save, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import LookupPagination from "@/components/lookup-pagination";
import SpeechSearchButton from "@/components/speech-search-button";
import { withAppBasePath } from "@/lib/app-paths";

type AssignmentProblemCodeEditorProps = {
  jrId: string;
  initialCode: string;
  initialDetail: string;
  canEdit: boolean;
};

type Problem = { code: string; detail: string };
type Pagination = { page: number; pageSize: number; total: number; totalPages: number };
type CodeLookupState = "idle" | "loading" | "matched" | "notFound";

const PROBLEM_CODE_NOT_FOUND = "ไม่พบรหัสปัญหา";

export default function AssignmentProblemCodeEditor({
  jrId,
  initialCode,
  initialDetail,
  canEdit,
}: AssignmentProblemCodeEditorProps) {
  const router = useRouter();
  const [selectedCode, setSelectedCode] = useState(initialCode.trim().toUpperCase());
  const [savedCode, setSavedCode] = useState(initialCode.trim().toUpperCase());
  const [selectedDetail, setSelectedDetail] = useState(initialDetail);
  const [savedDetail, setSavedDetail] = useState(initialDetail);
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Problem[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, pageSize: 10, total: 0, totalPages: 1 });
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [codeLookupState, setCodeLookupState] = useState<CodeLookupState>("idle");
  const searchRequestId = useRef(0);
  const codeLookupRequestId = useRef(0);
  const codeLookupAbortController = useRef<AbortController | null>(null);
  const hasChanges = selectedCode !== savedCode || selectedDetail !== savedDetail;

  const searchProblems = useCallback(async (searchValue: string, page = 1) => {
    const requestId = searchRequestId.current + 1;
    searchRequestId.current = requestId;
    setIsLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({ q: searchValue.trim(), page: page.toString(), pageSize: "10", fast: "1" });
      const response = await fetch(`${withAppBasePath("/api/problems/search")}?${params.toString()}`);
      if (!response.ok) throw new Error("Search failed");

      const data = (await response.json()) as { problems: Problem[]; pagination?: Pagination };
      if (requestId !== searchRequestId.current) return;

      setItems(data.problems);
      setPagination(data.pagination ?? { page, pageSize: 10, total: data.problems.length, totalPages: 1 });
    } catch {
      if (requestId === searchRequestId.current) setError("ค้นหารหัสปัญหาไม่สำเร็จ");
    } finally {
      if (requestId === searchRequestId.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => void searchProblems(query), 300);
    return () => window.clearTimeout(timer);
  }, [isOpen, query, searchProblems]);

  useEffect(() => () => codeLookupAbortController.current?.abort(), []);

  useEffect(() => {
    const problemCode = selectedCode.trim().toUpperCase();

    if (!canEdit || !hasChanges || !problemCode) {
      return;
    }

    const timer = window.setTimeout(async () => {
      const requestId = codeLookupRequestId.current + 1;
      codeLookupRequestId.current = requestId;
      codeLookupAbortController.current?.abort();
      const abortController = new AbortController();
      codeLookupAbortController.current = abortController;
      setCodeLookupState("loading");

      try {
        const params = new URLSearchParams({ q: problemCode, page: "1", pageSize: "20", fast: "1" });
        const response = await fetch(`${withAppBasePath("/api/problems/search")}?${params.toString()}`, {
          signal: abortController.signal,
        });
        if (!response.ok) throw new Error("Search failed");

        const data = (await response.json()) as { problems: Problem[] };
        if (requestId !== codeLookupRequestId.current) return;

        const exactMatch = data.problems.find(
          (item) => item.code.trim().toUpperCase() === problemCode,
        );
        setSelectedDetail(exactMatch?.detail || PROBLEM_CODE_NOT_FOUND);
        setCodeLookupState(exactMatch ? "matched" : "notFound");
      } catch (lookupError) {
        if (lookupError instanceof Error && lookupError.name === "AbortError") return;
        if (requestId === codeLookupRequestId.current) {
          setSelectedDetail("");
          setCodeLookupState("idle");
          setError("ค้นหารหัสปัญหาไม่สำเร็จ");
        }
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [canEdit, hasChanges, selectedCode]);

  const openSearch = () => {
    setQuery("");
    setItems([]);
    setError("");
    setIsOpen(true);
  };

  const selectProblem = (item: Problem) => {
    setSelectedCode(item.code.trim().toUpperCase());
    setSelectedDetail(item.detail);
    setMessage("");
    setError("");
    setCodeLookupState("matched");
    setIsOpen(false);
  };

  const saveProblemCode = async () => {
    const problemCode = selectedCode.trim().toUpperCase();
    if (!problemCode) {
      setError("กรุณาเลือกรหัสปัญหา");
      return;
    }

    if (codeLookupState === "loading" || selectedDetail === PROBLEM_CODE_NOT_FOUND) {
      setError("กรุณาเลือกรหัสปัญหาที่มีในระบบก่อนบันทึก");
      return;
    }

    setIsSaving(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch(withAppBasePath("/api/jr-assignments/problem-code"), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jrId, problemCode, problemDetail: selectedDetail }),
      });
      const data = (await response.json()) as { success?: boolean; error?: string };
      if (!response.ok || !data.success) throw new Error(data.error || "Update problem code failed");

      setSelectedCode(problemCode);
      setSavedCode(problemCode);
      setSavedDetail(selectedDetail);
      setMessage("บันทึกรหัสปัญหาเรียบร้อยแล้ว");
      router.refresh();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "บันทึกรหัสปัญหาไม่สำเร็จ");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="mt-5 rounded-md border border-slate-200 bg-slate-50 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[#111827]">รหัสปัญหา</h3>
          <p className="mt-0.5 text-xs text-slate-500">แสดงรหัสจาก User และ Center สามารถค้นหาเลือกทับก่อนจ่ายงานได้</p>
        </div>
        {canEdit ? (
          <button type="button" onClick={saveProblemCode} disabled={!hasChanges || isSaving || codeLookupState === "loading" || codeLookupState === "notFound"} className="flex h-8 items-center gap-1 rounded-md bg-[#7f1d1d] px-3 text-xs font-bold text-white shadow-sm hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:bg-slate-300">
            {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            บันทึก
          </button>
        ) : <span className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-500">จ่ายงานให้ช่างแล้ว หากต้องการแก้ไขให้ดึงงานกลับก่อน</span>}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-[13px] font-medium leading-5 text-[#374151]">Problem Code</label>
          <div className="mt-1 flex h-9">
            <input value={selectedCode} onChange={(event) => { setSelectedCode(event.target.value.toUpperCase()); setSelectedDetail(""); setCodeLookupState("idle"); setMessage(""); setError(""); }} disabled={!canEdit || isSaving} placeholder="พิมพ์รหัสปัญหา" className="min-w-0 flex-1 rounded-l-sm border border-r-0 border-slate-300 bg-white px-3 text-center text-sm font-semibold text-slate-700 outline-none focus:border-[#7f1d1d] disabled:bg-slate-100" />
            <button type="button" onClick={openSearch} disabled={!canEdit || isSaving} className="flex w-10 items-center justify-center rounded-r-sm bg-[#7f1d1d] text-white hover:bg-[#991b1b] disabled:bg-slate-300" title="ค้นหารหัสปัญหา">
              <Search size={18} />
            </button>
          </div>
        </div>
        <div>
          <label className="block text-[13px] font-medium leading-5 text-[#374151]">Problem Detail</label>
          <input value={codeLookupState === "loading" ? "กำลังค้นหารหัสปัญหา..." : selectedDetail} readOnly placeholder="พิมพ์รหัสปัญหาเพื่อแสดงรายละเอียด" className="mt-1 h-9 w-full rounded-sm border border-slate-300 bg-slate-100 px-3 text-sm text-slate-600 outline-none" />
        </div>
      </div>

      {message ? <div className="mt-3 flex items-center gap-2 rounded-md border border-green-200 bg-green-50 px-3 py-2 text-xs font-bold text-green-800"><CheckCircle2 size={15} />{message}</div> : null}
      {error ? <div className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-800">{error}</div> : null}

      {isOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="w-full max-w-4xl rounded-xl border border-slate-700 bg-[#f4f4f5] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between"><h2 className="text-sm font-semibold text-[#7f1d1d]">ค้นหารหัสปัญหา</h2><button type="button" onClick={() => setIsOpen(false)} className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-white" aria-label="ปิด"><X size={18} /></button></div>
            <div className="flex h-9"><input value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void searchProblems(query); } }} placeholder="พิมพ์ pbm_code หรือ pbm_detail" className="min-w-0 flex-1 rounded-l-md border border-r-0 border-slate-300 px-3 text-sm text-slate-700 outline-none focus:border-[#7f1d1d]" autoFocus /><SpeechSearchButton onText={setQuery} title="พูดเพื่อค้นหารหัสปัญหา" className="rounded-r-md" /></div>
            <div className="mt-4 max-h-80 overflow-auto rounded-md border border-slate-300 bg-white"><table className="w-full table-fixed border-collapse text-xs text-slate-700"><colgroup><col className="w-[140px]" /><col /><col className="w-[82px]" /></colgroup><thead className="sticky top-0 bg-[#181b22] text-center text-[11px] font-semibold text-white"><tr><th className="border-r px-2 py-2">Problem Code</th><th className="border-r px-2 py-2">Problem Detail</th><th className="px-2 py-2">Select</th></tr></thead><tbody>{items.length > 0 ? items.map((item, index) => <tr key={`${item.code}-${item.detail}-${pagination.page}-${index}`} onClick={() => selectProblem(item)} className="cursor-pointer border-t border-slate-200 hover:bg-red-50"><td className="border-r px-2 py-2 font-semibold">{item.code}</td><td className="border-r px-2 py-2">{item.detail || "-"}</td><td className="px-2 py-1 text-center"><button type="button" onClick={(event) => { event.stopPropagation(); selectProblem(item); }} className="h-7 w-14 rounded-sm bg-[#7f1d1d] text-[11px] font-semibold text-white">เลือก</button></td></tr>) : <tr><td colSpan={3} className="px-3 py-5 text-center text-xs text-slate-500">{isLoading ? "กำลังค้นหา..." : "พิมพ์คำค้นหาเพื่อดูรายการ"}</td></tr>}</tbody></table></div>
            <LookupPagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} isLoading={isLoading} onGoPage={(page) => searchProblems(query, page)} />
          </div>
        </div>
      ) : null}
    </section>
  );
}
