"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  BadgeHelp,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  FilePlus2,
  Home,
  Search,
  ShieldCheck,
  Stamp,
  Users,
  Wrench,
} from "lucide-react";
import SpeechSearchButton from "@/components/speech-search-button";
import type { HelpSection } from "@/lib/help-content";

type HelpCenterProps = {
  sections: HelpSection[];
  initialSection: string;
  roleLabels: string[];
};

const sectionIcons: Record<string, React.ReactNode> = {
  overview: <Home size={18} />,
  create: <FilePlus2 size={18} />,
  list: <ClipboardList size={18} />,
  approval: <Stamp size={18} />,
  assigned: <Users size={18} />,
  technician: <Wrench size={18} />,
  admin: <ShieldCheck size={18} />,
  status: <CheckCircle2 size={18} />,
  troubleshooting: <ShieldCheck size={18} />,
};

export default function HelpCenter({ sections, initialSection, roleLabels }: HelpCenterProps) {
  const firstSection = sections.find((section) => section.key === initialSection) ?? sections[0];
  const [activeKey, setActiveKey] = useState(firstSection?.key ?? "overview");
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLocaleLowerCase("th-TH");
  const activeSection = sections.find((section) => section.key === activeKey) ?? firstSection;
  const searchResults = useMemo(() => {
    if (!normalizedQuery) return [];

    return sections
      .map((section) => ({
        ...section,
        faqs: section.faqs.filter((faq) =>
          [section.title, section.summary, faq.question, faq.answer]
            .join(" ")
            .toLocaleLowerCase("th-TH")
            .includes(normalizedQuery),
        ),
      }))
      .filter(
        (section) =>
          section.faqs.length > 0 ||
          [section.title, section.summary, ...section.steps]
            .join(" ")
            .toLocaleLowerCase("th-TH")
            .includes(normalizedQuery),
      );
  }, [normalizedQuery, sections]);

  return (
    <div className="mx-auto w-full max-w-7xl">
      <header className="rounded-xl bg-[#181b22] px-5 py-6 text-white shadow-xl sm:px-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-red-200">
              <BadgeHelp size={20} />
              คู่มือ JR Online
            </div>
            <h1 className="text-2xl font-bold">คู่มือการใช้งาน</h1>
            <p className="mt-2 max-w-[65ch] text-sm leading-6 text-slate-300">
              ค้นหาวิธีใช้งานแต่ละเมนู ขั้นตอนที่ต้องทำ และคำตอบของปัญหาที่พบบ่อย
            </p>
            <div className="mt-4 flex flex-wrap gap-2" aria-label="สิทธิ์ที่ใช้แสดงคู่มือ">
              {roleLabels.map((role) => (
                <span
                  key={role}
                  className="rounded-full border border-white/10 bg-white/10 px-2.5 py-1 text-xs font-semibold text-slate-200"
                >
                  {role}
                </span>
              ))}
            </div>
          </div>

          <label className="block w-full max-w-xl">
            <span className="sr-only">ค้นหาคำแนะนำการใช้งาน</span>
            <span className="flex h-12 items-center gap-3 rounded-md bg-white px-4 text-slate-700 focus-within:ring-2 focus-within:ring-red-300">
              <Search size={20} className="shrink-0 text-[#7f1d1d]" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="ค้นหา เช่น ส่ง JR, อนุมัติ, เลือกช่าง"
                className="min-w-0 flex-1 bg-transparent text-sm font-medium outline-none placeholder:text-slate-500"
              />
              <SpeechSearchButton
                onText={setQuery}
                title="พูดเพื่อค้นหาวิธีใช้งาน"
                className="h-9 rounded-md"
              />
            </span>
          </label>
        </div>
      </header>

      {normalizedQuery ? (
        <SearchResults query={query.trim()} sections={searchResults} onClear={() => setQuery("")} />
      ) : activeSection ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
          <nav aria-label="หัวข้อคู่มือ" className="min-w-0">
            <div className="flex gap-2 overflow-x-auto pb-2 lg:block lg:space-y-1 lg:overflow-visible lg:pb-0">
              {sections.map((section) => {
                const isActive = section.key === activeSection.key;

                return (
                  <button
                    key={section.key}
                    type="button"
                    onClick={() => setActiveKey(section.key)}
                    aria-current={isActive ? "page" : undefined}
                    className={`flex min-h-11 shrink-0 items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d] lg:w-full ${
                      isActive
                        ? "bg-[#7f1d1d] text-white"
                        : "bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <span className={isActive ? "text-white" : "text-[#7f1d1d]"}>
                      {sectionIcons[section.key] ?? <BadgeHelp size={18} />}
                    </span>
                    {section.shortTitle}
                  </button>
                );
              })}
            </div>
          </nav>

          <HelpSectionDetail section={activeSection} />
        </div>
      ) : null}
    </div>
  );
}

function HelpSectionDetail({ section }: { section: HelpSection }) {
  return (
    <article className="min-w-0 rounded-xl bg-white p-5 shadow-sm sm:p-7">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900">{section.title}</h2>
          <p className="mt-2 max-w-[65ch] text-sm leading-6 text-slate-600">{section.summary}</p>
        </div>
        <Link
          href={section.href}
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-md bg-[#7f1d1d] px-4 text-sm font-semibold text-white hover:bg-[#991b1b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d] focus-visible:ring-offset-2"
        >
          {section.linkLabel}
        </Link>
      </div>

      <section className="py-6" aria-labelledby={`${section.key}-steps`}>
        <h3 id={`${section.key}-steps`} className="text-base font-bold text-slate-900">
          ขั้นตอนแนะนำ
        </h3>
        <ol className="mt-4 space-y-3">
          {section.steps.map((step, index) => (
            <li key={step} className="flex gap-3 text-sm leading-6 text-slate-700">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-red-50 text-xs font-bold text-[#7f1d1d]">
                {index + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-t border-slate-200 pt-6" aria-labelledby={`${section.key}-faq`}>
        <h3 id={`${section.key}-faq`} className="text-base font-bold text-slate-900">
          คำถามที่พบบ่อย
        </h3>
        <FaqList faqs={section.faqs} />
      </section>
    </article>
  );
}

function SearchResults({
  query,
  sections,
  onClear,
}: {
  query: string;
  sections: HelpSection[];
  onClear: () => void;
}) {
  return (
    <section className="mt-6 rounded-xl bg-white p-5 shadow-sm sm:p-7" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">ผลการค้นหา “{query}”</h2>
          <p className="mt-1 text-sm text-slate-600">พบ {sections.length} หัวข้อที่เกี่ยวข้อง</p>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="min-h-11 rounded-md border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d]"
        >
          ล้างคำค้นหา
        </button>
      </div>

      {sections.length > 0 ? (
        <div className="divide-y divide-slate-200">
          {sections.map((section) => (
            <article key={section.key} className="py-6 first:pt-5 last:pb-0">
              <div className="flex items-center gap-2 text-[#7f1d1d]">
                {sectionIcons[section.key] ?? <BadgeHelp size={18} />}
                <h3 className="font-bold text-slate-900">{section.title}</h3>
              </div>
              <p className="mt-2 max-w-[65ch] text-sm leading-6 text-slate-600">{section.summary}</p>
              <FaqList faqs={section.faqs} />
            </article>
          ))}
        </div>
      ) : (
        <div className="py-12 text-center">
          <BadgeHelp size={36} className="mx-auto text-slate-400" />
          <h3 className="mt-3 font-bold text-slate-800">ยังไม่พบคำตอบที่ตรงกัน</h3>
          <p className="mt-1 text-sm text-slate-600">
            ลองค้นหาด้วยชื่อเมนู สถานะ หรือคำสั้น ๆ เช่น “Draft” หรือ “ช่าง”
          </p>
        </div>
      )}
    </section>
  );
}

function FaqList({ faqs }: { faqs: HelpSection["faqs"] }) {
  if (faqs.length === 0) return null;

  return (
    <div className="mt-4 divide-y divide-slate-200 border-y border-slate-200">
      {faqs.map((faq) => (
        <details key={faq.question} className="group py-1">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-3 text-sm font-semibold text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7f1d1d] [&::-webkit-details-marker]:hidden">
            {faq.question}
            <ChevronDown
              size={18}
              className="shrink-0 text-slate-500 transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <p className="max-w-[70ch] pb-4 pr-8 text-sm leading-6 text-slate-600">{faq.answer}</p>
        </details>
      ))}
    </div>
  );
}
