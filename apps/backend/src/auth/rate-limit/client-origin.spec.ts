import { clientOrigin, trustedProxyHops } from "./client-origin";
describe("Rate-limit client identity", () => {
  it.each([
    ["192.0.2.1", "192.0.2.1"],
    ["::ffff:192.0.2.1", "192.0.2.1"],
    ["::ffff:c000:201", "192.0.2.1"],
    ["2001:db8:1234:abcd::1", "2001:0db8:1234:abcd::/64"],
    ["2001:0DB8:1234:ABCD:ffff:ffff:ffff:ffff", "2001:0db8:1234:abcd::/64"],
    ["::1", "0000:0000:0000:0000::/64"],
    [undefined, "unknown"],
    ["forged", "unknown"],
    ["1.2.3.4, 5.6.7.8", "unknown"],
  ])("groups %s as %s", (input, expected) =>
    expect(clientOrigin(input)).toBe(expected),
  );
  it.each([undefined, "", "0"])(
    "defaults to direct connections for %s",
    (value) => expect(trustedProxyHops(value)).toBe(0),
  );
  it("accepts one explicitly configured private gateway", () =>
    expect(trustedProxyHops("1")).toBe(1));
  it.each(["true", "2", "-1", "1.0", "1,2"])(
    "rejects unsafe or unsupported proxy configuration %s",
    (value) =>
      expect(() => trustedProxyHops(value)).toThrow("AUTH_TRUST_PROXY_HOPS"),
  );
});
