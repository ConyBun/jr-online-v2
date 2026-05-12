"use client";

import Image from "next/image";
import { useState } from "react";

type UserAvatarProps = {
  name: string;
  username: string;
};

export default function UserAvatar({ name, username }: UserAvatarProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const initials = getInitials(username || name);

  if (imageFailed) {
    return (
      <div className="h-11 w-11 rounded-full bg-[#7f1d1d] text-white flex items-center justify-center text-sm font-bold">
        {initials}
      </div>
    );
  }

  return (
    <Image
      src="/api/me/photo"
      alt={name || username}
      width={44}
      height={44}
      unoptimized
      className="h-11 w-11 rounded-full object-cover bg-[#7f1d1d]"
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
