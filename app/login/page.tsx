"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { LogIn, Mail } from "lucide-react";

const testRoleUsers = [
  "TEST_C_ADMIN",
  "TEST_C_NE1",
  "TEST_C_HK1",
  "TEST_C_NK1",
  "TEST_C_NK2",
];

const testRoleDefaultPlant: Record<string, string> = {
  TEST_C_ADMIN: "NKIE",
  TEST_C_NE1: "NKIE",
  TEST_C_HK1: "HK",
  TEST_C_NK1: "NK1",
  TEST_C_NK2: "NK2",
};

export default function LoginPage() {
  const router = useRouter();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [plantCode, setPlantCode] = useState("");
  const [lastLoginError, setLastLoginError] = useState("");

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!plantCode) {
      const message = "โปรดระบุ Plant ก่อน";
      setLastLoginError(message);
      alert(message);
      return;
    }

    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password, plantCode }),
    });

    const data = await res.json();

    if (data.success) {
      router.push(getSafeNextPath());
    } else {
      const message = data.message ?? "Login ไม่สำเร็จ";
      setLastLoginError(message);
      alert(message);
    }
  };

  const handleSupportEmail = () => {
    window.open(buildSupportMailHref(username, lastLoginError), "_blank", "noopener,noreferrer");
  };

  const selectTestRoleUser = (testUsername: string) => {
    setUsername(testUsername);
    setPassword("test");
    setPlantCode(testRoleDefaultPlant[testUsername] ?? "NKIE");
    setLastLoginError("");
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0f1115] px-4 py-8 sm:px-6">
      <div className="relative min-h-[720px] w-full max-w-[1120px] overflow-hidden rounded-2xl border border-white/10 bg-[#181b22] shadow-2xl lg:min-h-[660px]">
        <div className="absolute inset-0 bg-[linear-gradient(135deg,rgba(127,29,29,0.35)_0%,rgba(24,27,34,0)_44%)]" />
        <div className="absolute -left-24 top-14 h-80 w-80 rounded-full border border-red-900/40" />
        <div className="absolute bottom-10 left-12 h-36 w-96 rounded-full bg-black/30 blur-2xl" />

        <div className="relative z-10 grid min-h-[720px] grid-cols-1 lg:min-h-[660px] lg:grid-cols-[1fr_520px]">
          <section className="relative min-h-[430px] overflow-hidden px-8 pt-9 text-white sm:min-h-[510px] sm:px-12 lg:min-h-0 lg:pt-16">
            <Image
              src="/login-chibi-technician.png"
              alt=""
              fill
              priority
              sizes="(min-width: 1024px) 580px, 100vw"
              className="object-cover object-[50%_64%]"
            />

            <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(15,17,21,0.82)_0%,rgba(15,17,21,0.34)_42%,rgba(15,17,21,0.1)_100%)] lg:bg-[linear-gradient(90deg,rgba(15,17,21,0.78)_0%,rgba(15,17,21,0.28)_34%,rgba(15,17,21,0.08)_100%)]" />

            <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_15%,rgba(127,29,29,0.32),transparent_34%)]" />

            <div className="absolute inset-y-0 right-0 hidden w-24 bg-gradient-to-r from-transparent to-[#181b22] lg:block" />

            <div className="relative z-10 ml-auto mt-28 max-w-[280px] text-right drop-shadow-[0_2px_16px_rgba(0,0,0,0.75)] sm:mt-36 sm:max-w-[330px] lg:mt-32 lg:max-w-[270px]">
              <p className="mb-3 inline-flex rounded-full border border-red-300/25 bg-black/35 px-3 py-1 text-xs font-semibold uppercase tracking-[0.24em] text-red-200 backdrop-blur-sm">
                JR Online
              </p>

              <h1 className="text-3xl font-semibold leading-tight sm:text-4xl lg:text-[38px]">
                Job Request Management
              </h1>

              <p className="ml-auto mt-4 max-w-[260px] text-sm leading-6 text-slate-300">
                Secure access for request creation, approval routing, and work
                tracking.
              </p>
            </div>
          </section>

          <form
            onSubmit={handleLogin}
            className="relative z-20 mx-5 mb-6 mt-0 self-center overflow-hidden rounded-xl border border-white/10 bg-[#0f1115]/95 shadow-2xl sm:mx-8 lg:mx-10 lg:mb-0"
          >
            <div className="relative border-b border-white/10 px-8 py-7 text-white">
              <h2 className="text-3xl font-semibold">Sign In</h2>

              <p className="mt-1 text-base text-slate-400">
                Use your corporate account
              </p>

              <div className="absolute right-7 top-7 flex h-10 w-10 items-center justify-center rounded-full bg-[#7f1d1d] text-base font-semibold text-white">
                JR
              </div>
            </div>

            <div className="space-y-5 p-8">
              <div className="flex">
                <div className="flex w-12 items-center justify-center bg-[#7f1d1d] text-lg font-semibold text-white">
                  U
                </div>

                <input
                  className="h-12 w-full bg-white px-4 text-base text-slate-900 outline-none"
                  placeholder="User Email ไม่ต้องใส่ @scg.com"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </div>

              <div className="flex">
                <div className="flex w-12 items-center justify-center bg-[#7f1d1d] text-lg font-semibold text-white">
                  P
                </div>

                <input
                  type="password"
                  className="h-12 w-full bg-white px-4 text-base text-slate-900 outline-none"
                  placeholder="Password Email"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              <select
                value={plantCode}
                onChange={(event) => setPlantCode(event.target.value)}
                className="h-12 w-full bg-white px-4 text-base text-slate-900 outline-none"
              >
                <option value="">-- Select Plant --</option>
                {/* <option value="SCG">SCG Ceramics</option> */}
                <option value="NKIE">NKIE</option>
                <option value="HK">HK</option>
                <option value="NK1">NK1</option>
                <option value="NK2">NK2</option>
              </select>

              <button
                type="submit"
                className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#7f1d1d] text-base font-bold text-white shadow-lg shadow-red-950/30 transition hover:bg-[#991b1b] focus:outline-none focus:ring-2 focus:ring-red-300/60"
              >
                <LogIn size={19} />
                Login
              </button>

              {/* {process.env.NODE_ENV !== "production" ? (
                <div className="rounded-xl border border-white/10 bg-[#181b22]/80 p-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-white">Test Role Login</p>
                      <p className="text-xs font-semibold text-slate-500">
                        Password: test
                      </p>
                    </div>
                    <span className="rounded-full bg-red-950/50 px-2 py-1 text-[11px] font-bold text-red-100">
                      DEV
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {testRoleUsers.map((testUsername) => (
                      <button
                        key={testUsername}
                        type="button"
                        onClick={() => selectTestRoleUser(testUsername)}
                        className="h-9 rounded-md border border-white/10 bg-white/5 px-3 text-left text-xs font-bold text-slate-200 transition hover:border-red-800/80 hover:bg-[#7f1d1d]/35"
                      >
                        {testUsername}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null} */}

              <p className="pt-3 text-center text-sm text-slate-500">
                * Version: 1.0 (JR Online) *
              </p>

              <div className="rounded-xl border border-white/10 bg-[#181b22]/80 p-4 shadow-lg">
                <button
                  type="button"
                  onClick={handleSupportEmail}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-red-900/50 bg-white/5 text-sm font-bold text-red-100 transition hover:border-red-700/70 hover:bg-[#7f1d1d]/40 focus:outline-none focus:ring-2 focus:ring-red-300/40"
                >
                  <Mail size={17} />
                  แจ้งปัญหาหรือติดต่อสอบถาม
                </button>
                <p className="mt-2 text-center text-[11px] text-slate-500">
                  ระบบจะเตรียมอีเมลแจ้งปัญหาให้โดยอัตโนมัติ
                </p>
              </div>
            </div>
          </form>
        </div>
      </div>
    </main>
  );
}

function buildSupportMailHref(username: string, loginError: string) {
  const readableParams = new URLSearchParams({
    to: "phongpwi@scg.com",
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
  if (typeof window === "undefined") return "/main";

  const next = new URLSearchParams(window.location.search).get("next");

  if (!next || !next.startsWith("/") || next.startsWith("//")) {
    return "/main";
  }

  return next;
}
