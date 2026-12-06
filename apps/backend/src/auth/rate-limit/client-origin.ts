import { isIP } from "node:net";
// Equivalent spellings share a bucket; IPv6 clients cannot rotate interface IDs.
export function clientOrigin(address: string | undefined): string {
  if (!address) return "unknown";
  if (isIP(address) === 4) return address;
  if (isIP(address) !== 6) return "unknown";
  try {
    const normalized = new URL(`http://[${address}]/`).hostname.slice(1, -1);
    const parts = normalized.split("::");
    const left = parts[0] ? parts[0].split(":") : [];
    const right = parts[1] ? parts[1].split(":") : [];
    const groups =
      parts.length === 2
        ? [
            ...left,
            ...Array(8 - left.length - right.length).fill("0"),
            ...right,
          ]
        : left;
    const values = groups.map((group) => parseInt(group, 16));
    if (values.length !== 8 || values.some((value) => !Number.isInteger(value)))
      return "unknown";
    if (
      values.slice(0, 5).every((value) => value === 0) &&
      values[5] === 65535
    ) {
      return [
        values[6]! >> 8,
        values[6]! & 255,
        values[7]! >> 8,
        values[7]! & 255,
      ].join(".");
    }
    return (
      values
        .slice(0, 4)
        .map((value) => value.toString(16).padStart(4, "0"))
        .join(":") + "::/64"
    );
  } catch {
    return "unknown";
  }
}
export function trustedProxyHops(value: string | undefined): 0 | 1 {
  if (value === undefined || value === "" || value === "0") return 0;
  if (value === "1") return 1;
  throw new Error(
    "AUTH_TRUST_PROXY_HOPS must be 0 (direct) or 1 (private backend behind one gateway)",
  );
}
