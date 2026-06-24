"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { withAppBasePath } from "@/lib/app-paths";

const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const ACTIVITY_EVENTS = ["mousemove", "keydown", "click", "scroll", "touchstart"];
const PUBLIC_PATHS = ["/login"];

export default function IdleTimeout() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (PUBLIC_PATHS.includes(pathname)) {
      return;
    }

    let timer: ReturnType<typeof window.setTimeout>;
    let isLoggingOut = false;

    const logout = async () => {
      if (isLoggingOut) return;

      isLoggingOut = true;

      await fetch(withAppBasePath("/api/logout"), {
        method: "POST",
      });

      router.push("/login");
      router.refresh();
    };

    const resetTimer = () => {
      clearTimeout(timer);

      timer = setTimeout(() => {
        void logout();
      }, IDLE_TIMEOUT_MS);
    };

    ACTIVITY_EVENTS.forEach((event) => {
      window.addEventListener(event, resetTimer);
    });

    resetTimer();

    return () => {
      clearTimeout(timer);

      ACTIVITY_EVENTS.forEach((event) => {
        window.removeEventListener(event, resetTimer);
      });
    };
  }, [pathname, router]);

  return null;
}
