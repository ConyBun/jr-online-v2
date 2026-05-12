"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });

    const data = await res.json();

    if (data.success) {
      router.push("/main");
    } else {
      alert(data.message ?? "Login ไม่สำเร็จ");
    }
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
                Secure access for request creation, approval routing, and work tracking.
              </p>
            </div>

          </section>

        <form
          onSubmit={handleLogin}
            className="relative z-20 mx-5 mb-6 mt-0 self-center overflow-hidden rounded-xl border border-white/10 bg-[#0f1115]/95 shadow-2xl sm:mx-8 lg:mx-10 lg:mb-0"
        >
          <div className="relative border-b border-white/10 px-8 py-7 text-white">
            <h2 className="text-3xl font-semibold">Sign In</h2>
            <p className="mt-1 text-base text-slate-400">Use your corporate account</p>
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
                placeholder="user email ไม่ต้องใส่ @scg.com"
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
                placeholder="password email"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <select className="h-12 w-full bg-white px-4 text-base text-slate-900 outline-none">
              <option>Select Plant</option>
              <option>NKIE</option>
              <option>SCG Ceramics</option>
            </select>

            <div className="flex justify-end">
              <button className="h-12 rounded-md bg-[#7f1d1d] px-8 text-base font-semibold text-white shadow-md hover:bg-[#991b1b]">
                Login
              </button>
            </div>

            <p className="pt-3 text-center text-sm text-slate-500">
              * Version: 1.0 (JR Online) *
            </p>
          </div>
        </form>
        </div>
      </div>
    </main>
  );
}
