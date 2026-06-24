"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import LookupPagination from "@/components/lookup-pagination";
import { withAppBasePath } from "@/lib/app-paths";

type CostElement = {
  code: string;
  descriptionThai: string;
  descriptionEnglishShort: string;
};

type Pagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

type CostElementLookupProps = {
  initialCode?: string;
  initialName?: string;
};

export default function CostElementLookup({
  initialCode = "",
  initialName = "",
}: CostElementLookupProps) {
  const [code, setCode] = useState(initialCode);
  const [name, setName] = useState(initialName);
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<CostElement[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    pageSize: 5,
    total: 0,
    totalPages: 1,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const searchRequestId = useRef(0);

  const searchCostElements = useCallback(async (searchValue: string, page = 1) => {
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
      const response = await fetch(`${withAppBasePath("/api/cost-elements/search")}?${params.toString()}`);

      if (!response.ok) {
        throw new Error("search failed");
      }

      const data = (await response.json()) as {
        costElements: CostElement[];
        pagination?: Pagination;
      };
      if (requestId !== searchRequestId.current) {
        return;
      }
      if (data.costElements.length > 0 || page === 1) {
        setItems(data.costElements);
      }
      setPagination(data.pagination ?? {
        page,
        pageSize: 10,
        total: data.costElements.length,
        totalPages: 1,
      });
    } catch {
      if (requestId === searchRequestId.current) {
        setError("Search Cost Element failed");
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
      void searchCostElements(query, 1);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [isOpen, query, searchCostElements]);

  const openSearch = () => {
    setQuery(code);
    setIsOpen(true);
  };

  const selectCostElement = (item: CostElement) => {
    setCode(item.code);
    setName(item.descriptionThai);
    setIsOpen(false);
    setQuery("");
    setItems([]);
    setError("");
  };

  return (
    <>
      <div>
        <FieldLabel>Cost Element (ถ้ามี)</FieldLabel>
        <div className="flex h-8">
          <input
            name="costElement"
            value={code}
            onChange={(event) => {
              setCode(event.target.value);
              setName("");
            }}
            placeholder="พิมพ์เลข Cost Element"
            className="min-w-0 flex-1 rounded-l-sm border border-r-0 border-slate-300 bg-white px-3 text-center text-xs text-slate-700 outline-none focus:border-[#7f1d1d]"
          />
          <button
            type="button"
            onClick={openSearch}
            className="flex w-8 items-center justify-center rounded-r-sm bg-[#7f1d1d] text-white"
            title="ค้นหา Cost Element"
          >
            <Search size={20} />
          </button>
        </div>
      </div>

      <div>
        <FieldLabel>Cost Element Name</FieldLabel>
        <input
          name="costElementName"
          value={name}
          readOnly
          placeholder="Auto Name Cost Element"
          className="h-8 w-full rounded-sm border border-slate-300 bg-slate-100 px-3 text-center text-xs text-slate-500 outline-none"
        />
      </div>

      {isOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="w-full max-w-4xl rounded-xl border border-slate-700 bg-[#f4f4f5] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#7f1d1d]">ค้นหา Cost Element</h2>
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
                    void searchCostElements(query, 1);
                  }
                }}
                placeholder="Type cost element code or Thai description"
                className="min-w-0 flex-1 rounded-l-md border border-r-0 border-slate-300 px-3 text-sm text-slate-700 outline-none focus:border-[#7f1d1d]"
                autoFocus
              />
              <button
                type="button"
                onClick={() => searchCostElements(query, 1)}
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
                  <col className="w-[120px]" />
                  <col />
                  <col />
                  <col className="w-[82px]" />
                </colgroup>
                <thead className="sticky top-0 bg-[#181b22] text-center text-[11px] font-semibold text-white">
                  <tr>
                    <th className="border-b border-r border-slate-300 px-2 py-2">Code</th>
                    <th className="border-b border-r border-slate-300 px-2 py-2">Thai Description</th>
                    <th className="border-b border-r border-slate-300 px-2 py-2">English Description</th>
                    <th className="border-b border-slate-300 px-2 py-2">Select</th>
                  </tr>
                </thead>
                <tbody>
                  {items.length > 0 ? (
                    items.map((item, index) => (
                      <tr
                        key={`${item.code}-${item.descriptionThai}-${pagination.page}-${index}`}
                        onClick={() => selectCostElement(item)}
                        tabIndex={0}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            selectCostElement(item);
                          }
                        }}
                        className="cursor-pointer border-t border-slate-200 hover:bg-red-50 focus:bg-red-50 focus:outline-none"
                      >
                        <td className="border-r border-slate-200 px-2 py-2 font-semibold">{item.code}</td>
                        <td className="border-r border-slate-200 px-2 py-2">{item.descriptionThai || "-"}</td>
                        <td className="border-r border-slate-200 px-2 py-2">{item.descriptionEnglishShort || "-"}</td>
                        <td className="px-2 py-1 text-center">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              selectCostElement(item);
                            }}
                            className="h-7 w-14 rounded-sm bg-[#7f1d1d] text-[11px] font-semibold text-white hover:bg-[#991b1b]"
                          >
                            Select
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : isLoading ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-5 text-center text-xs text-slate-500">
                        Searching...
                      </td>
                    </tr>
                  ) : (
                    <tr>
                      <td colSpan={4} className="px-3 py-5 text-center text-xs text-slate-500">
                        Type a keyword to search.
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
              onGoPage={(targetPage) => searchCostElements(query, targetPage)}
            />
          </div>
        </div>
      ) : null}
    </>
  );
}

function FieldLabel({
  children,
  required = false,
}: {
  children: React.ReactNode;
  required?: boolean;
}) {
  return (
    <label className="block text-[13px] font-medium leading-5 text-[#374151]">
      {children}
      {required ? <span className="text-red-600">*</span> : null}
    </label>
  );
}
