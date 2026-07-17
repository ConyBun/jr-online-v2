"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import LookupPagination from "@/components/lookup-pagination";
import SpeechSearchButton from "@/components/speech-search-button";
import { withAppBasePath } from "@/lib/app-paths";

type Machine = {
  code: string;
  name: string;
  location: string;
  model: string;
  plant: string;
};

type Pagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

type MachineLookupProps = {
  initialCode?: string;
  initialName?: string;
};

export default function MachineLookup({
  initialCode = "",
  initialName = "",
}: MachineLookupProps) {
  const [code, setCode] = useState(initialCode);
  const [name, setName] = useState(initialName);

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");

  const [items, setItems] = useState<Machine[]>([]);

  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
  });

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const searchRequestId = useRef(0);
  const nameLookupRequestId = useRef(0);

  const searchMachines = useCallback(
    async (searchValue: string, page = 1) => {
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

        const response = await fetch(
          `${withAppBasePath("/api/machines/search")}?${params.toString()}`
        );

        if (!response.ok) {
          throw new Error("Search failed");
        }

        const data = (await response.json()) as {
          machines: Machine[];
          pagination?: Pagination;
        };

        if (requestId !== searchRequestId.current) {
          return;
        }

        setItems(data.machines);

        setPagination(
          data.pagination ?? {
            page,
            pageSize: 10,
            total: data.machines.length,
            totalPages: 1,
          }
        );
      } catch {
        if (requestId === searchRequestId.current) {
          setError("Search machine failed");
        }
      } finally {
        if (requestId === searchRequestId.current) {
          setIsLoading(false);
        }
      }
    },
    []
  );

  const loadMachineName = useCallback(async (machineCode: string) => {
    const lookupCode = machineCode.trim();
    const requestId = nameLookupRequestId.current + 1;
    nameLookupRequestId.current = requestId;

    if (!lookupCode) {
      setName("");
      return;
    }

    try {
      const params = new URLSearchParams({
        q: lookupCode,
        page: "1",
        pageSize: "5",
        fast: "1",
      });
      const response = await fetch(`${withAppBasePath("/api/machines/search")}?${params.toString()}`);

      if (!response.ok) {
        throw new Error("lookup failed");
      }

      const data = (await response.json()) as { machines: Machine[] };
      if (requestId !== nameLookupRequestId.current) {
        return;
      }

      const exactMatch = data.machines.find(
        (item) => item.code.trim().toUpperCase() === lookupCode.toUpperCase(),
      );
      setName((exactMatch ?? data.machines[0])?.name ?? "");
    } catch {
      if (requestId === nameLookupRequestId.current) {
        setName("");
      }
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const timer = window.setTimeout(() => {
      void searchMachines(query, 1);
    }, 300);

    return () => window.clearTimeout(timer);
  }, [isOpen, query, searchMachines]);

  useEffect(() => {
    if (initialName) return;

    const timer = window.setTimeout(() => {
      void loadMachineName(code);
    }, 250);

    return () => window.clearTimeout(timer);
  }, [code, initialName, loadMachineName]);

  const openSearch = () => {
    setQuery("");
    setIsOpen(true);
  };

  const selectMachine = (item: Machine) => {
    setCode(item.code);
    setName(item.name);

    setIsOpen(false);
    setQuery("");
    setItems([]);
    setError("");
  };

  return (
    <>
      <div>
        <FieldLabel>รหัสเครื่องจักร</FieldLabel>

        <div className="flex h-8">
          <input
            name="machineCode"
            value={code}
            onChange={(event) => {
              setCode(event.target.value);
              setName("");
            }}
            onBlur={() => {
              void loadMachineName(code);
            }}
            placeholder="ค้นหารหัสเครื่อง"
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
        <FieldLabel>ชื่อเครื่องจักร</FieldLabel>

        <input
          name="machineName"
          value={name}
          readOnly
          placeholder="Auto Machine Name"
          className="h-8 w-full rounded-sm border border-slate-300 bg-slate-100 px-3 text-center text-xs text-slate-500 outline-none"
        />
      </div>

      {isOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="w-full max-w-5xl rounded-xl border border-slate-700 bg-[#f4f4f5] p-5 shadow-2xl">

            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#7f1d1d]">
                ค้นหาเครื่องจักร
              </h2>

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
                    void searchMachines(query, 1);
                  }
                }}
                placeholder="รหัสเครื่องจักร,ชื่อเครื่องจักร,หรือสถานที่"
                className="min-w-0 flex-1 rounded-l-md border border-r-0 border-slate-300 px-3 text-sm text-slate-700 outline-none focus:border-[#7f1d1d]"
                autoFocus
              />

              <SpeechSearchButton
                onText={setQuery}
                title="พูดเพื่อค้นหาเครื่องจักร"
                className="rounded-r-md"
              />
            </div>

            {error ? (
              <p className="mt-2 text-xs text-red-600">
                {error}
              </p>
            ) : null}

            <div className="mt-4 max-h-80 overflow-auto rounded-md border border-slate-300 bg-white">
              <table className="w-full table-fixed border-collapse text-xs text-slate-700">

                <thead className="sticky top-0 bg-[#181b22] text-center text-[11px] font-semibold text-white">
                  <tr>
                    <th className="border-r px-2 py-2">
                      Code
                    </th>

                    <th className="border-r px-2 py-2">
                      Machine Name
                    </th>

                    <th className="border-r px-2 py-2">
                      Location
                    </th>

                    <th className="border-r px-2 py-2">
                      Model
                    </th>

                    <th className="border-r px-2 py-2">
                      Plant
                    </th>

                    <th className="px-2 py-2">
                      Select
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {items.length > 0 ? (
                    items.map((item, index) => (
                      <tr
                        key={`${item.code}-${item.name}-${pagination.page}-${index}`}
                        onClick={() => selectMachine(item)}
                        className="cursor-pointer border-t border-slate-200 hover:bg-red-50"
                      >
                        <td className="border-r px-2 py-2 font-semibold">
                          {item.code}
                        </td>

                        <td className="border-r px-2 py-2">
                          {item.name}
                        </td>

                        <td className="border-r px-2 py-2">
                          {item.location}
                        </td>

                        <td className="border-r px-2 py-2">
                          {item.model}
                        </td>

                        <td className="border-r px-2 py-2 text-center font-semibold">
                          {item.plant}
                        </td>

                        <td className="px-2 py-1 text-center">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              selectMachine(item);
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
                      <td
                        colSpan={6}
                        className="px-3 py-5 text-center text-xs text-slate-500"
                      >
                        Searching...
                      </td>
                    </tr>
                  ) : (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-3 py-5 text-center text-xs text-slate-500"
                      >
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
              onGoPage={(targetPage) =>
                searchMachines(query, targetPage)
              }
            />
          </div>
        </div>
      ) : null}
    </>
  );
}

function FieldLabel({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <label className="block text-[13px] font-medium leading-5 text-[#374151]">
      {children}
    </label>
  );
}
