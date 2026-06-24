"use client";

import Image from "next/image";
import { useState } from "react";
import { withAppBasePath } from "@/lib/app-paths";

type UserAvatarProps = {
  name: string;
  username: string;
  size?: number;
};

export default function UserAvatar({ name, username, size = 44 }: UserAvatarProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const initials = getInitials(username || name);
  const dimensionClass = size >= 56 ? "h-14 w-14 text-base" : "h-11 w-11 text-sm";

  if (imageFailed) {
    return (
      <div className={`${dimensionClass} flex shrink-0 items-center justify-center rounded-full bg-[#7f1d1d] font-bold text-white`}>
        {initials}
      </div>
    );
  }

  return (
    <Image
      src={withAppBasePath("/api/me/photo")}
      alt={name || username}
      width={size}
      height={size}
      unoptimized
      className={`${dimensionClass} shrink-0 rounded-full bg-[#7f1d1d] object-cover`}
      onError={() => setImageFailed(true)}
    />
  );
}

function getInitials(value: string) {
  const englishInitials = value
    .trim()
    .replace(/@.*/, "")
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return englishInitials || "?";
}
