import { useState } from "react";

export function DefaultAvatar({
  name,
  large = false,
  src,
}: {
  name: string;
  large?: boolean;
  src?: string | null;
}) {
  const [unavailable, setUnavailable] = useState<string>();
  const size = large ? "h-14 w-14 text-lg" : "h-10 w-10 text-sm";
  if (src && unavailable !== src) {
    return (
      <img
        src={src}
        alt=""
        className={`shrink-0 rounded-full border border-[#e8b45f]/50 object-cover ${size}`}
        onError={() => setUnavailable(src)}
      />
    );
  }
  const initials = name
    .trim()
    .split(/\s+/u)
    .slice(0, 2)
    .map((part) => Array.from(part)[0] ?? "")
    .join("")
    .toLocaleUpperCase();
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full border border-[#e8b45f]/50 bg-[#e8b45f]/10 font-bold text-[#e8b45f] ${size}`}
    >
      {initials || "?"}
    </span>
  );
}
