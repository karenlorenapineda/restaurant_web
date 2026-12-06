import { prismaUserId } from "./prisma-auth-id";
describe("auth domain to PostgreSQL ID conversion", () => {
  it.each([
    "0",
    "-1",
    "1.5",
    "1e2",
    "1 OR 1=1",
    " 1",
    "01",
    "2147483648",
    "9007199254740993",
    "user-42",
  ])("rejects invalid key %s", (id) => expect(prismaUserId(id)).toBeNull());
  it.each([
    ["1", 1],
    ["42", 42],
    ["2147483647", 2147483647],
  ])("converts canonical key %s", (id, expected) =>
    expect(prismaUserId(String(id))).toBe(expected),
  );
});
