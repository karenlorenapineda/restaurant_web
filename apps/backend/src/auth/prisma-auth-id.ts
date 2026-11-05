// Keep the auth domain's string IDs while Prisma uses PostgreSQL INTEGER keys.
export function prismaUserId(id: string): number | null {
  if (!/^[1-9]\d*$/.test(id)) return null;
  const value = Number(id);
  return Number.isSafeInteger(value) && value <= 2147483647 ? value : null;
}
