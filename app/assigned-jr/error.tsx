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
      title="โหลดหน้ามอบหมายงานไม่สำเร็จ"
      description="ระบบยังไม่สามารถดึงคิวงานมอบหมายได้ กรุณากด Reload เพื่อลองใหม่"
    />
  );
}
