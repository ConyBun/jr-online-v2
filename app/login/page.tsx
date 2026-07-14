"use client";

import { useState } from "react";
import Image from "next/image";
import {
  AlertCircle,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  LogIn,
  Mail,
  MapPin,
  Monitor,
  Scan,
  Smartphone,
  UserRound,
} from "lucide-react";
import { saveViewModeCookie, type ViewMode } from "@/lib/view-mode";
import { withAppBasePath } from "@/lib/app-paths";
import { PLANT_OPTIONS } from "@/lib/plant-codes";

type LoginResponse = {
  success: boolean;
  data?: unknown;
  error?: string;
  message?: string;
};

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [plantCode, setPlantCode] = useState("");
  const [lastLoginError, setLastLoginError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("auto");

  const handleLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedUsername = username.trim();

    if (!trimmedUsername || !password || !plantCode) {
      setLastLoginError("กรุณากรอกชื่อผู้ใช้ รหัสผ่าน และเลือกโรงงานให้ครบ");
      return;
    }

    setIsSubmitting(true);
    setLastLoginError("");

    try {
      const response = await fetch(withAppBasePath("/api/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: trimmedUsername,
          password,
          plantCode,
        }),
      });

      const data = (await response.json()) as LoginResponse;

      if (response.ok && data.success) {
        saveViewModeCookie(viewMode);
        window.location.assign(getSafeNextPath());
        return;
      }

      setLastLoginError(
        data.error ?? data.message ?? "เข้าสู่ระบบไม่สำเร็จ กรุณาลองอีกครั้ง",
      );
    } catch {
      setLastLoginError(
        "ไม่สามารถเชื่อมต่อระบบได้ กรุณาตรวจสอบเครือข่ายแล้วลองอีกครั้ง",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const clearLoginError = () => {
    if (lastLoginError) setLastLoginError("");
  };

  const handleSupportEmail = () => {
    window.open(
      buildSupportMailHref(username, lastLoginError),
      "_blank",
      "noopener,noreferrer",
    );
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0f1115] px-4 py-6 sm:px-6 sm:py-8">
      <div className="relative w-full max-w-[1120px] overflow-hidden rounded-2xl border border-white/10 bg-[#181b22] shadow-2xl">
        <div className="absolute inset-0 bg-[linear-gradient(135deg,rgba(127,29,29,0.35)_0%,rgba(24,27,34,0)_44%)]" />
        <div className="absolute -left-24 top-14 h-80 w-80 rounded-full border border-red-900/40" />
        <div className="absolute bottom-10 left-12 h-36 w-96 rounded-full bg-black/30 blur-2xl" />

        <div className="relative z-10 grid grid-cols-1 lg:min-h-[660px] lg:grid-cols-[1fr_520px]">
          <section className="relative min-h-[300px] overflow-hidden px-6 pt-7 text-white sm:min-h-[420px] sm:px-12 sm:pt-10 lg:min-h-0 lg:pt-16">
            <Image
              src={withAppBasePath("/login-chibi-technician.png")}
              alt=""
              fill
              priority
              sizes="(min-width: 1024px) 580px, 100vw"
              className="object-cover object-[50%_61%] sm:object-[50%_64%] lg:object-contain lg:object-left-bottom"
            />

            <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(15,17,21,0.76)_0%,rgba(15,17,21,0.2)_44%,rgba(15,17,21,0.08)_100%)] lg:bg-[linear-gradient(90deg,rgba(15,17,21,0.22)_0%,rgba(15,17,21,0.08)_42%,rgba(15,17,21,0.9)_76%,rgba(15,17,21,0.98)_100%)]" />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_15%,rgba(127,29,29,0.32),transparent_34%)]" />
            <div className="absolute inset-y-0 right-0 hidden w-24 bg-gradient-to-r from-transparent to-[#181b22] lg:block" />

            <div className="relative z-10 ml-auto mt-14 max-w-[235px] text-right drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)] sm:mt-24 sm:max-w-[300px] lg:absolute lg:right-7 lg:top-1/2 lg:mt-0 lg:w-[245px] lg:-translate-y-1/2">
              <p className="mb-3 inline-flex rounded-full bg-[#7f1d1d] px-3 py-1.5 text-xs font-bold tracking-[0.14em] text-white shadow-sm">
                JR ONLINE
              </p>

              <h1 className="text-2xl font-bold leading-tight text-balance sm:text-4xl lg:text-[36px]">
                Job Request Management
              </h1>

              <p className="ml-auto mt-3 hidden max-w-[260px] text-sm leading-6 text-slate-100 sm:block">
                บันทึกคำขอ ส่งอนุมัติ ติดตามสถานะงาน
              </p>

              <div className="mt-5 hidden items-center justify-end gap-2 text-xs font-semibold text-red-100 lg:flex">
                <span>สร้างคำขอ</span>
                <span aria-hidden="true" className="text-red-400">›</span>
                <span>ส่งอนุมัติ</span>
                <span aria-hidden="true" className="text-red-400">›</span>
                <span>ติดตามงาน</span>
              </div>
            </div>
          </section>

          <form
            onSubmit={handleLogin}
            action={withAppBasePath("/api/login")}
            method="post"
            noValidate
            className="relative z-20 mx-4 mb-5 self-center overflow-hidden rounded-xl bg-[#0f1115]/95 shadow-2xl sm:mx-8 sm:mb-7 lg:mx-10 lg:mb-0"
          >
            <div className="relative border-b border-white/10 px-6 py-6 text-white sm:px-8 sm:py-7">
              <h2 className="text-2xl font-semibold sm:text-3xl">เข้าสู่ระบบ</h2>
              <p className="mt-1 text-sm text-slate-300 sm:text-base">
                ใช้บัญชีผู้ใช้งานของบริษัท
              </p>

              <div
                aria-hidden="true"
                className="absolute right-6 top-6 flex h-10 w-10 items-center justify-center rounded-full bg-[#7f1d1d] text-base font-semibold text-white sm:right-7 sm:top-7"
              >
                JR
              </div>
            </div>

            <div className="space-y-5 p-6 sm:p-8">
              {lastLoginError ? (
                <div
                  id="login-error"
                  role="alert"
                  aria-live="assertive"
                  className="flex gap-3 rounded-lg bg-red-950/55 px-4 py-3 text-sm leading-5 text-red-100"
                >
                  <AlertCircle className="mt-0.5 shrink-0" size={18} aria-hidden="true" />
                  <span>{lastLoginError}</span>
                </div>
              ) : null}

              <div>
                <label htmlFor="username" className="mb-2 block text-sm font-semibold text-slate-100">
                  ชื่อผู้ใช้
                </label>
                <div className="flex overflow-hidden rounded-md bg-white focus-within:ring-2 focus-within:ring-red-300/70 focus-within:ring-offset-2 focus-within:ring-offset-[#0f1115]">
                  <span className="flex w-12 shrink-0 items-center justify-center bg-[#7f1d1d] text-white" aria-hidden="true">
                    <UserRound size={19} />
                  </span>
                  <input
                    id="username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    disabled={isSubmitting}
                    aria-describedby={lastLoginError ? "login-error username-help" : "username-help"}
                    className="h-12 min-w-0 w-full bg-white px-4 text-base text-slate-900 outline-none placeholder:text-slate-500 disabled:cursor-not-allowed disabled:bg-slate-200"
                    placeholder="ชื่อผู้ใช้ ไม่ต้องใส่ @scg.com"
                    value={username}
                    onChange={(event) => {
                      setUsername(event.target.value);
                      clearLoginError();
                    }}
                  />
                </div>
                <p id="username-help" className="mt-1.5 text-xs text-slate-400">
                  กรอกชื่อผู้ใช้หรืออีเมลบริษัท
                </p>
              </div>

              <div>
                <label htmlFor="password" className="mb-2 block text-sm font-semibold text-slate-100">
                  รหัสผ่าน
                </label>
                <div className="flex overflow-hidden rounded-md bg-white focus-within:ring-2 focus-within:ring-red-300/70 focus-within:ring-offset-2 focus-within:ring-offset-[#0f1115]">
                  <span className="flex w-12 shrink-0 items-center justify-center bg-[#7f1d1d] text-white" aria-hidden="true">
                    <LockKeyhole size={19} />
                  </span>
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    disabled={isSubmitting}
                    aria-describedby={lastLoginError ? "login-error" : undefined}
                    className="h-12 min-w-0 w-full bg-white px-4 text-base text-slate-900 outline-none placeholder:text-slate-500 disabled:cursor-not-allowed disabled:bg-slate-200"
                    placeholder="รหัสผ่านอีเมล"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      clearLoginError();
                    }}
                  />
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setShowPassword((current) => !current)}
                    className="flex h-12 w-12 shrink-0 items-center justify-center bg-white text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#7f1d1d] disabled:cursor-not-allowed disabled:text-slate-400"
                    aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="plant-code" className="mb-2 block text-sm font-semibold text-slate-100">
                  โรงงาน
                </label>
                <div className="relative rounded-md bg-white focus-within:ring-2 focus-within:ring-red-300/70 focus-within:ring-offset-2 focus-within:ring-offset-[#0f1115]">
                  <MapPin className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#7f1d1d]" size={19} aria-hidden="true" />
                  <select
                    id="plant-code"
                    name="plantCode"
                    value={plantCode}
                    required
                    disabled={isSubmitting}
                    aria-describedby={lastLoginError ? "login-error" : undefined}
                    onChange={(event) => {
                      setPlantCode(event.target.value);
                      clearLoginError();
                    }}
                    className="h-12 w-full rounded-md bg-white pl-12 pr-4 text-base text-slate-900 outline-none disabled:cursor-not-allowed disabled:bg-slate-200"
                  >
                    <option value="">เลือกโรงงาน</option>
                    {PLANT_OPTIONS.map((plant) => (
                      <option key={plant.plantCode} value={plant.plantCode}>
                        {plant.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <fieldset disabled={isSubmitting}>
                <legend className="mb-2 text-sm font-semibold text-slate-100">
                  รูปแบบหน้าจอ
                </legend>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-white/5 p-1" role="radiogroup">
                  {[
                    { value: "auto", label: "อัตโนมัติ", icon: Scan },
                    { value: "mobile", label: "Mobile", icon: Smartphone },
                    { value: "desktop", label: "PC", icon: Monitor },
                  ].map(({ value, label, icon: Icon }) => {
                    const selected = viewMode === value;

                    return (
                      <label
                        key={value}
                        className={`flex min-h-12 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 text-sm font-semibold transition-colors focus-within:ring-2 focus-within:ring-red-300/70 ${
                          selected
                            ? "bg-[#7f1d1d] text-white"
                            : "text-slate-300 hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        <input
                          type="radio"
                          name="viewMode"
                          value={value}
                          checked={selected}
                          onChange={() => setViewMode(value as ViewMode)}
                          className="sr-only"
                        />
                        <Icon size={17} aria-hidden="true" />
                        <span>{label}</span>
                      </label>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-xs text-slate-400">
                  เลือกอัตโนมัติเพื่อให้ระบบปรับตามขนาดหน้าจอ
                </p>
              </fieldset>

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-md bg-[#7f1d1d] text-base font-bold text-white shadow-md transition-colors hover:bg-[#991b1b] focus:outline-none focus:ring-2 focus:ring-red-300/70 focus:ring-offset-2 focus:ring-offset-[#0f1115] disabled:cursor-wait disabled:bg-red-950 disabled:text-red-100"
              >
                {isSubmitting ? (
                  <>
                    <LoaderCircle className="animate-spin motion-reduce:animate-none" size={19} aria-hidden="true" />
                    กำลังเข้าสู่ระบบ...
                  </>
                ) : (
                  <>
                    <LogIn size={19} aria-hidden="true" />
                    เข้าสู่ระบบ
                  </>
                )}
              </button>

              <div className="border-t border-white/10 pt-5">
                <button
                  type="button"
                  onClick={handleSupportEmail}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-red-900/60 bg-white/5 px-3 text-center text-sm font-bold text-red-100 transition-colors hover:border-red-700/80 hover:bg-[#7f1d1d]/35 focus:outline-none focus:ring-2 focus:ring-red-300/50"
                >
                  <Mail size={17} aria-hidden="true" />
                  แจ้งปัญหาหรือติดต่อสอบถาม
                </button>
                <p className="mt-2 text-center text-xs leading-5 text-slate-400">
                  ระบบจะเตรียมอีเมลแจ้งปัญหาให้โดยอัตโนมัติ
                </p>
              </div>

              <p className="text-center text-xs text-slate-400">
                JR Online เวอร์ชัน 1.0
              </p>
            </div>
          </form>
        </div>
      </div>
    </main>
  );
}

function buildSupportMailHref(username: string, loginError: string) {
  const supportEmail = ["phongpwi", "scg.com"].join("@");
  const readableParams = new URLSearchParams({
    to: supportEmail,
    subject: "[JR Online] แจ้งปัญหา",
    body: [
      "เรียน ทีมผู้ดูแลระบบ,",
      "",
      "พบปัญหาการใช้งานระบบ JROnline",
      "รายละเอียด:",
      `- ชื่อผู้ใช้: ${username.trim() || "-"}`,
      `- เวลาที่เกิดเหตุ: ${formatThaiDateTime(new Date())} น.`,
      `- ข้อความแจ้งเตือน: ${loginError || "-"}`,
      "สามารถแนบไฟล์หรือสกรีนช็อตเพิ่มเติมได้",
      "ขอบคุณครับ/ค่ะ",
    ].join("\n"),
  });

  return `https://outlook.cloud.microsoft/mail/deeplink/compose?${readableParams.toString()}`;
}

function formatThaiDateTime(date: Date) {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");

  return `${day}/${month}/${year} ${hours}:${minutes}`;
}

function getSafeNextPath() {
  if (typeof window === "undefined") return withAppBasePath("/main");

  const next = new URLSearchParams(window.location.search).get("next");

  if (!next || !next.startsWith("/") || next.startsWith("//")) {
    return withAppBasePath("/main");
  }

  return withAppBasePath(next as `/${string}`);
}
