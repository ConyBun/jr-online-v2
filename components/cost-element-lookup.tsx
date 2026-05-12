"use client";

import { useState } from "react";
import { Search, X } from "lucide-react";

type CostElement = {
  code: string;
  descriptionThai: string;
  descriptionEnglishShort: string;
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
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const searchCostElements = async (searchValue = query) => {
    const searchText = searchValue.trim();
    setIsLoading(true);
    setError("");

    try {
      const response = await fetch(`/api/cost-elements/search?q=${encodeURIComponent(searchText)}`);

      if (!response.ok) {
        throw new Error("search failed");
      }

      const data = (await response.json()) as { costElements: CostElement[] };
      setItems(data.costElements);
    } catch {
      setError("ค้นหา Cost Element ไม่สำเร็จ");
    } finally {
      setIsLoading(false);
    }
  };

  const openSearch = () => {
    setQuery(code);
    setIsOpen(true);
    void searchCostElements(code);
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
                    searchCostElements();
                  }
                }}
                placeholder="พิมพ์ ac_code เพื่อค้นหา Cost Element"
                className="min-w-0 flex-1 rounded-l-md border border-r-0 border-slate-300 px-3 text-sm text-slate-700 outline-none focus:border-[#7f1d1d]"
                autoFocus
              />
              <button
                type="button"
                onClick={() => searchCostElements()}
                className="flex w-24 items-center justify-center gap-2 rounded-r-md bg-[#7f1d1d] text-xs font-semibold text-white hover:bg-[#991b1b]"
              >
                <Search size={16} />
                ค้นหา
              </button>
            </div>

            {error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}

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
                    <th className="border-b border-r border-slate-300 px-2 py-2">ac_code</th>
                    <th className="border-b border-r border-slate-300 px-2 py-2">ac_desc_thai</th>
                    <th className="border-b border-r border-slate-300 px-2 py-2">ac_desc_eng short</th>
                    <th className="border-b border-slate-300 px-2 py-2">เลือก</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-5 text-center text-xs text-slate-500">
                        กำลังค้นหา...
                      </td>
                    </tr>
                  ) : items.length > 0 ? (
                    items.map((item) => (
                      <tr key={item.code} className="border-t border-slate-200">
                        <td className="border-r border-slate-200 px-2 py-2 font-semibold">{item.code}</td>
                        <td className="border-r border-slate-200 px-2 py-2">{item.descriptionThai || "-"}</td>
                        <td className="border-r border-slate-200 px-2 py-2">{item.descriptionEnglishShort || "-"}</td>
                        <td className="px-2 py-1 text-center">
                          <button
                            type="button"
                            onClick={() => selectCostElement(item)}
                            className="h-7 w-14 rounded-sm bg-[#7f1d1d] text-[11px] font-semibold text-white hover:bg-[#991b1b]"
                          >
                            เลือก
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4} className="px-3 py-5 text-center text-xs text-slate-500">
                        พิมพ์คำค้นหาแล้วกดค้นหา
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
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
