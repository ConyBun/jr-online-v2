"use client";

import { useEffect, useState } from "react";

type RankingOption = {
  value: string;
  label: string;
};

type RankingSelectGateProps = {
  options: RankingOption[];
  defaultValue?: string;
  initialWorkType?: string;
};

const WORK_TYPE_CHANGED_EVENT = "jr-work-type-changed";

export default function RankingSelectGate({
  options,
  defaultValue = "",
  initialWorkType = "",
}: RankingSelectGateProps) {
  const [workType, setWorkType] = useState(initialWorkType);
  const [ranking, setRanking] = useState(defaultValue);

  const isBreakdown = workType.includes("Breakdown");
  const visibleRanking = ranking === "B1" ? "" : ranking;

  useEffect(() => {
    const updateWorkType = (event: Event) => {
      const selectedWorkType = (
        event as CustomEvent<{ workType?: string }>
      ).detail?.workType;

      setWorkType(selectedWorkType ?? "");
    };

    window.addEventListener(WORK_TYPE_CHANGED_EVENT, updateWorkType);

    return () => {
      window.removeEventListener(
        WORK_TYPE_CHANGED_EVENT,
        updateWorkType,
      );
    };
  }, []);

  if (isBreakdown) {
    return <input type="hidden" name="ranking" value="B1" />;
  }

  return (
    <>
      <label className="block text-[13px] font-medium leading-5 text-[#374151]">
        Ranking<span className="text-red-600">*</span>
      </label>

      <div className="mt-1 rounded-md border border-slate-200 bg-slate-50 p-4">
        <select
          name="ranking"
          value={visibleRanking}
          onChange={(e) => setRanking(e.target.value)}
          required
          className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none focus:border-[#7f1d1d] sm:w-72"
        >
          <option value="" disabled>
            เลือก Ranking
          </option>

          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}

export { WORK_TYPE_CHANGED_EVENT };
