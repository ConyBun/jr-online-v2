"use client";

import RouteErrorFallback from "@/components/route-error-fallback";

export default function Error({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  return (
    <RouteErrorFallback
      error={error}
      unstable_retry={unstable_retry}
      title="โหลดหน้ารออนุมัติไม่สำเร็จ"
      description="ระบบยังไม่สามารถดึงรายการอนุมัติได้ กรุณากด Reload เพื่อลองโหลดอีกครั้ง"
    />
  );
}
