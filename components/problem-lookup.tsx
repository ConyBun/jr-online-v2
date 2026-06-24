"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import LookupPagination from "@/components/lookup-pagination";
import { withAppBasePath } from "@/lib/app-paths";

type Problem = {
  code: string;
  detail: string;
};

type Pagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

type ProblemLookupProps = {
  initialCode?: string;
  initialDetail?: string;
};

export default function ProblemLookup({
  initialCode = "",
  initialDetail = "",
}: ProblemLookupProps) {
  const [code, setCode] = useState(initialCode);
  const [detail, setDetail] = useState(initialDetail);
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Problem[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const searchRequestId = useRef(0);

  const searchProblems = useCallback(async (searchValue: string, page = 1) => {
    const searchText = searchValue.trim();
    const requestId = searchRequestId.current + 1;
    searchRequestId.current = requestId;

    setIsLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        q: searchText,
        page: page.toString(),
        pageSize: "10",
        fast: "1",
      });
      const response = await fetch(`${withAppBasePath("/api/problems/search")}?${params.toString()}`);

      if (!response.ok) {
        throw new Error("Search failed");
      }

      const data = (await response.json()) as {
        problems: Problem[];
        pagination?: Pagination;
      };

      if (requestId !== searchRequestId.current) {
        return;
      }

      setItems(data.problems);
      setPagination(
        data.pagination ?? {
          page,
          pageSize: 10,
          total: data.problems.length,
          totalPages: 1,
        },
      );
    } catch {
      if (requestId === searchRequestId.current) {
        setError("Search problem failed");
      }
    } finally {
      if (requestId === searchRequestId.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const timer = window.setTimeout(() => {
      void searchProblems(query, 1);
    }, 300);

    return () => window.clearTimeout(timer);
  }, [isOpen, query, searchProblems]);

  const openSearch = () => {
    setQuery("");
    setIsOpen(true);
  };

  const selectProblem = (item: Problem) => {
    setCode(item.code);
    setDetail(item.detail);
    setIsOpen(false);
    setQuery("");
    setItems([]);
    setError("");
  };

  return (
    <>
      <div>
        <FieldLabel>ปัญหา</FieldLabel>
        <div className="flex h-8">
          <input
            name="problemCode"
            value={code}
            onChange={(event) => {
              setCode(event.target.value);
              setDetail("");
            }}
            placeholder="ค้นหารหัสปัญหา"
            className="min-w-0 flex-1 rounded-l-sm border border-r-0 border-slate-300 bg-white px-3 text-center text-xs text-slate-700 outline-none focus:border-[#7f1d1d]"
          />
          <button
            type="button"
            onClick={openSearch}
            className="flex w-8 items-center justify-center rounded-r-sm bg-[#7f1d1d] text-white"
          >
            <Search size={20} />
          </button>
        </div>
      </div>

      <div>
        <FieldLabel>รายละเอียดปัญหา</FieldLabel>
        <input
          name="problemDetail"
          value={detail}
          readOnly
          placeholder="Auto Problem Detail"
          className="h-8 w-full rounded-sm border border-slate-300 bg-slate-100 px-3 text-center text-xs text-slate-500 outline-none"
        />
      </div>

      {isOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="w-full max-w-4xl rounded-xl border border-slate-700 bg-[#f4f4f5] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#7f1d1d]">ค้นหาปัญหา</h2>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex h-9">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void searchProblems(query, 1);
                  }
                }}
                placeholder="พิมพ์ pbm_code หรือ pbm_detail"
                className="min-w-0 flex-1 rounded-l-md border border-r-0 border-slate-300 px-3 text-sm text-slate-700 outline-none focus:border-[#7f1d1d]"
                autoFocus
              />
              <button
                type="button"
                onClick={() => searchProblems(query, 1)}
                className="flex w-24 items-center justify-center gap-2 rounded-r-md bg-[#7f1d1d] text-xs font-semibold text-white hover:bg-[#991b1b]"
              >
                <Search size={16} />
                ค้นหา
              </button>
            </div>

            {error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}
            {isLoading && items.length > 0 ? (
              <p className="mt-2 text-xs font-semibold text-[#7f1d1d]">Updating results...</p>
            ) : null}

            <div className="mt-4 max-h-80 overflow-auto rounded-md border border-slate-300 bg-white">
              <table className="w-full table-fixed border-collapse text-xs text-slate-700">
                <colgroup>
                  <col className="w-[140px]" />
                  <col />
                  <col className="w-[82px]" />
                </colgroup>
                <thead className="sticky top-0 bg-[#181b22] text-center text-[11px] font-semibold text-white">
                  <tr>
                    <th className="border-r px-2 py-2">Problem Code</th>
                    <th className="border-r px-2 py-2">Problem Detail</th>
                    <th className="px-2 py-2">Select</th>
                  </tr>
                </thead>
                <tbody>
                  {items.length > 0 ? (
                    items.map((item, index) => (
                      <tr
                        key={`${item.code}-${item.detail}-${pagination.page}-${index}`}
                        onClick={() => selectProblem(item)}
                        className="cursor-pointer border-t border-slate-200 hover:bg-red-50"
                      >
                        <td className="border-r px-2 py-2 font-semibold">{item.code}</td>
                        <td className="border-r px-2 py-2">{item.detail || "-"}</td>
                        <td className="px-2 py-1 text-center">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              selectProblem(item);
                            }}
                            className="h-7 w-14 rounded-sm bg-[#7f1d1d] text-[11px] font-semibold text-white"
                          >
                            Select
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : isLoading ? (
                    <tr>
                      <td colSpan={3} className="px-3 py-5 text-center text-xs text-slate-500">
                        Searching...
                      </td>
                    </tr>
                  ) : (
                    <tr>
                      <td colSpan={3} className="px-3 py-5 text-center text-xs text-slate-500">
                        Type keyword to search
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <LookupPagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              isLoading={isLoading}
              onGoPage={(targetPage) => searchProblems(query, targetPage)}
            />
          </div>
        </div>
      ) : null}
    </>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <label className="block text-[13px] font-medium leading-5 text-[#374151]">
      {children}
    </label>
  );
}
