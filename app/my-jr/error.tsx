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
      title="โหลดหน้า My JR ไม่สำเร็จ"
      description="รายการเอกสารอาจโหลดนานหรือฐานข้อมูลตอบสนองชั่วคราว กรุณากด Reload เพื่อลองใหม่"
    />
  );
}
