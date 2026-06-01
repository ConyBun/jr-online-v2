"use client";

import { useState } from "react";

type LookupPaginationProps = {
  page: number;
  totalPages: number;
  total: number;
  isLoading?: boolean;
  onGoPage: (page: number) => void;
};

export default function LookupPagination({
  page,
  totalPages,
  total,
  isLoading = false,
  onGoPage,
}: LookupPaginationProps) {
  const [pageInput, setPageInput] = useState(page.toString());
  const safeTotalPages = Math.max(1, totalPages);
  const pages = getVisiblePages(page, safeTotalPages);

  const goPage = (targetPage: number) => {
    const nextPage = Math.min(Math.max(targetPage, 1), safeTotalPages);
    setPageInput(nextPage.toString());
    onGoPage(nextPage);
  };

  const submitPage = () => {
    const nextPage = Number(pageInput);

    if (Number.isInteger(nextPage)) {
      goPage(nextPage);
    } else {
      setPageInput(page.toString());
    }
  };

  return (
    <div className="mt-3 flex min-h-9 items-center justify-between gap-3 overflow-x-auto text-xs font-semibold text-slate-600">
      <span className="shrink-0 whitespace-nowrap">
        Page {page} / {safeTotalPages} ({total} items)
        {isLoading ? (
          <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-bold text-[#7f1d1d]">
            Loading...
          </span>
        ) : null}
      </span>

      <div className="flex shrink-0 flex-nowrap items-center gap-1 whitespace-nowrap">
        <PagerButton disabled={page <= 1} onClick={() => goPage(1)} title="First page">
          {"<<"}
        </PagerButton>
        <PagerButton disabled={page <= 1} onClick={() => goPage(page - 1)} title="Previous page">
          {"<"}
        </PagerButton>

        {pages.map((item, index) =>
          item === "dots" ? (
            <span key={`dots-${index}`} className="px-1 text-slate-400">
              ...
            </span>
          ) : (
            <button
              key={item}
              type="button"
              onClick={() => goPage(item)}
              className={[
                "h-8 w-8 rounded-md border text-xs font-bold",
                item === page
                  ? "border-[#7f1d1d] bg-[#7f1d1d] text-white"
                  : "border-slate-300 bg-white text-[#111827] hover:bg-red-50",
              ].join(" ")}
            >
              {item}
            </button>
          ),
        )}

        <div className="ml-2 flex shrink-0 items-center gap-1">
          <span className="text-slate-500">Page</span>
          <input
            value={pageInput}
            onChange={(event) => setPageInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                submitPage();
              }
            }}
            onBlur={() => setPageInput(page.toString())}
            className="h-8 w-14 rounded-md border border-slate-300 bg-white px-2 text-center text-xs font-bold text-[#111827] outline-none focus:border-[#7f1d1d]"
            inputMode="numeric"
          />
        </div>

        <PagerButton disabled={page >= safeTotalPages} onClick={() => goPage(page + 1)} title="Next page">
          {">"}
        </PagerButton>
        <PagerButton
          disabled={page >= safeTotalPages}
          onClick={() => goPage(safeTotalPages)}
          title="Last page"
        >
          {">>"}
        </PagerButton>
      </div>
    </div>
  );
}

function PagerButton({
  disabled,
  onClick,
  title,
  children,
}: {
  disabled: boolean;
  onClick: () => void;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="h-8 min-w-8 rounded-md border border-slate-300 bg-white px-2 text-xs font-bold text-[#111827] hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function getVisiblePages(page: number, totalPages: number) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages = new Set<number>([1, totalPages]);
  const start = Math.max(2, page - 2);
  const end = Math.min(totalPages - 1, page + 2);

  for (let item = start; item <= end; item += 1) {
    pages.add(item);
  }

  const sortedPages = Array.from(pages).sort((a, b) => a - b);
  const result: Array<number | "dots"> = [];

  for (const item of sortedPages) {
    const previous = result[result.length - 1];

    if (typeof previous === "number" && item - previous > 1) {
      result.push("dots");
    }

    result.push(item);
  }

  return result;
}
