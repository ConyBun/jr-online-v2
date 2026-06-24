"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import LookupPagination from "@/components/lookup-pagination";
import { withAppBasePath } from "@/lib/app-paths";

type CostCenter = {
  code: string;
  name: string;
};

type Pagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

type RequesterCostCenterFieldProps = {
  initialValue?: string | null;
};

type RequesterSelectedEvent = CustomEvent<{
  requester?: {
    department?: string | null;
    costCenter?: string | null;
  } | null;
}>;

export default function RequesterCostCenterField({
  initialValue = "",
}: RequesterCostCenterFieldProps) {
  const [costCenter, setCostCenter] = useState(initialValue ?? "");
  const [costCenterName, setCostCenterName] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<CostCenter[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    pageSize: 5,
    total: 0,
    totalPages: 1,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const searchRequestId = useRef(0);
  const nameLookupRequestId = useRef(0);

  const searchCostCenters = useCallback(async (searchValue: string, page = 1) => {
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
      const response = await fetch(`${withAppBasePath("/api/cost-centers/search")}?${params.toString()}`);

      if (!response.ok) {
        throw new Error("search failed");
      }

      const data = (await response.json()) as {
        costCenters: CostCenter[];
        pagination?: Pagination;
      };
      if (requestId !== searchRequestId.current) {
        return;
      }
      if (data.costCenters.length > 0 || page === 1) {
        setItems(data.costCenters);
      }
      setPagination(data.pagination ?? {
        page,
        pageSize: 10,
        total: data.costCenters.length,
        totalPages: 1,
      });
    } catch {
      if (requestId === searchRequestId.current) {
        setError("Search Cost Center failed");
      }
    } finally {
      if (requestId === searchRequestId.current) {
        setIsLoading(false);
      }
    }
  }, []);

  const loadCostCenterName = useCallback(async (code: string) => {
    const costCenterCode = code.trim();
    const requestId = nameLookupRequestId.current + 1;
    nameLookupRequestId.current = requestId;

    if (!costCenterCode) {
      setCostCenterName("");
      return;
    }

    try {
      const params = new URLSearchParams({
        q: costCenterCode,
        page: "1",
        pageSize: "5",
        fast: "1",
      });
      const response = await fetch(`${withAppBasePath("/api/cost-centers/search")}?${params.toString()}`);

      if (!response.ok) {
        throw new Error("lookup failed");
      }

      const data = (await response.json()) as { costCenters: CostCenter[] };
      if (requestId !== nameLookupRequestId.current) {
        return;
      }

      const exactMatch = data.costCenters.find(
        (item) => item.code.trim().toUpperCase() === costCenterCode.toUpperCase(),
      );
      setCostCenterName((exactMatch ?? data.costCenters[0])?.name ?? "");
    } catch {
      if (requestId === nameLookupRequestId.current) {
        setCostCenterName("");
      }
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const timer = window.setTimeout(() => {
      void searchCostCenters(query, 1);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [isOpen, query, searchCostCenters]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCostCenterName(costCenter);
    }, 250);

    return () => window.clearTimeout(timer);
  }, [costCenter, loadCostCenterName]);

  useEffect(() => {
    const updateCostCenter = (event: Event) => {
      const requester = (event as RequesterSelectedEvent).detail?.requester;
      const requesterCostCenter = requester?.costCenter ?? "";
      setCostCenter(requesterCostCenter);
      void loadCostCenterName(requesterCostCenter);
    };

    window.addEventListener("jr-requester-selected", updateCostCenter);

    return () => {
      window.removeEventListener("jr-requester-selected", updateCostCenter);
    };
  }, [loadCostCenterName]);

  const openSearch = () => {
    setQuery(costCenter);
    setIsOpen(true);
  };

  const closeSearch = () => {
    setIsOpen(false);
    setQuery("");
    setItems([]);
    setError("");
  };

  const selectCostCenter = (item: CostCenter) => {
    setCostCenter(item.code);
    setCostCenterName(item.name);
    closeSearch();
  };

  return (
    <>
      <div className="rounded-md" data-jr-field="requesterCostCenter">
        <FieldLabel required>Cost Center</FieldLabel>
        <div className="flex h-8">
          <input
            name="requesterCostCenter"
            value={costCenter}
            onChange={(event) => {
              setCostCenter(event.target.value);
              setCostCenterName("");
            }}
            onBlur={() => {
              void loadCostCenterName(costCenter);
            }}
            required
            placeholder="Cost Center"
            className="min-w-0 flex-1 rounded-l-sm border border-r-0 border-slate-300 bg-white px-3 text-center text-xs font-semibold text-slate-700 outline-none focus:border-[#7f1d1d] focus:ring-1 focus:ring-[#7f1d1d]/20"
          />
          <button
            type="button"
            onClick={openSearch}
            className="flex w-8 items-center justify-center rounded-r-sm bg-[#7f1d1d] text-white"
            title="Search Cost Center"
          >
            <Search size={20} />
          </button>
        </div>
      </div>

      <div>
        <FieldLabel>Cost Center Name</FieldLabel>
        <input
          name="requesterCostCenterName"
          value={costCenterName}
          readOnly
          placeholder="Auto Name Cost Center"
          className="h-8 w-full rounded-sm border border-slate-300 bg-slate-100 px-3 text-center text-xs text-slate-500 outline-none"
        />
      </div>

      {isOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="w-full max-w-4xl rounded-xl border border-slate-700 bg-[#f4f4f5] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#7f1d1d]">Search Cost Center</h2>
              <button
                type="button"
                onClick={closeSearch}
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
                    void searchCostCenters(query, 1);
                  }
                }}
                placeholder="Type cost center code or English description"
                className="min-w-0 flex-1 rounded-l-md border border-r-0 border-slate-300 px-3 text-sm text-slate-700 outline-none focus:border-[#7f1d1d]"
                autoFocus
              />
              <button
                type="button"
                onClick={() => searchCostCenters(query, 1)}
                className="flex w-24 items-center justify-center gap-2 rounded-r-md bg-[#7f1d1d] text-xs font-semibold text-white hover:bg-[#991b1b]"
              >
                <Search size={16} />
                Search
              </button>
            </div>

            {error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}
            {isLoading && items.length > 0 ? (
              <p className="mt-2 text-xs font-semibold text-[#7f1d1d]">Updating results...</p>
            ) : null}

            <div className="mt-4 max-h-80 overflow-auto rounded-md border border-slate-300 bg-white">
              <table className="w-full table-fixed border-collapse text-xs text-slate-700">
                <colgroup>
                  <col className="w-[150px]" />
                  <col />
                  <col className="w-[82px]" />
                </colgroup>
                <thead className="sticky top-0 bg-[#181b22] text-center text-[11px] font-semibold text-white">
                  <tr>
                    <th className="border-b border-r border-slate-300 px-2 py-2">Cost Center</th>
                    <th className="border-b border-r border-slate-300 px-2 py-2">Description Eng</th>
                    <th className="border-b border-slate-300 px-2 py-2">Select</th>
                  </tr>
                </thead>
                <tbody>
                  {items.length > 0 ? (
                    items.map((item, index) => (
                      <tr
                        key={`${item.code}-${item.name}-${pagination.page}-${index}`}
                        onClick={() => selectCostCenter(item)}
                        tabIndex={0}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            selectCostCenter(item);
                          }
                        }}
                        className="cursor-pointer border-t border-slate-200 hover:bg-red-50 focus:bg-red-50 focus:outline-none"
                      >
                        <td className="border-r border-slate-200 px-2 py-2 font-semibold">{item.code}</td>
                        <td className="border-r border-slate-200 px-2 py-2">{item.name || "-"}</td>
                        <td className="px-2 py-1 text-center">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              selectCostCenter(item);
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
                      <td colSpan={3} className="px-3 py-5 text-center text-xs text-slate-500">
                        Searching...
                      </td>
                    </tr>
                  ) : (
                    <tr>
                      <td colSpan={3} className="px-3 py-5 text-center text-xs text-slate-500">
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
              onGoPage={(targetPage) => searchCostCenters(query, targetPage)}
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
