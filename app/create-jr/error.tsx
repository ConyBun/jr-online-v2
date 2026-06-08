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
      title="โหลดหน้าสร้าง JR ไม่สำเร็จ"
      description="ระบบยังไม่สามารถโหลดฟอร์มสร้าง JR ได้ กรุณากด Reload เพื่อลองอีกครั้ง"
    />
  );
}
