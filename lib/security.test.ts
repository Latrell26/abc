import { describe, expect, it } from "vitest";
import {
  assertSafePublicUrl,
  checkRateLimit,
  isPrivateOrReservedIp,
} from "./security";

describe("isPrivateOrReservedIp", () => {
  it("flags loopback, RFC1918, link-local, and IPv6 private ranges", () => {
    expect(isPrivateOrReservedIp("127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("10.0.0.5")).toBe(true);
    expect(isPrivateOrReservedIp("172.16.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("192.168.1.10")).toBe(true);
    expect(isPrivateOrReservedIp("169.254.169.254")).toBe(true);
    expect(isPrivateOrReservedIp("::1")).toBe(true);
    expect(isPrivateOrReservedIp("fe80::1")).toBe(true);
    expect(isPrivateOrReservedIp("::ffff:127.0.0.1")).toBe(true);
  });

  it("allows public IPv4 and IPv6 addresses", () => {
    expect(isPrivateOrReservedIp("8.8.8.8")).toBe(false);
    expect(isPrivateOrReservedIp("1.1.1.1")).toBe(false);
    expect(isPrivateOrReservedIp("2606:4700:4700::1111")).toBe(false);
  });
});

describe("assertSafePublicUrl", () => {
  it("blocks non-http protocols, localhost, internal hosts, and private IPs", async () => {
    await expect(assertSafePublicUrl("file:///etc/passwd")).rejects.toThrow();
    await expect(assertSafePublicUrl("http://localhost:3000")).rejects.toThrow();
    await expect(assertSafePublicUrl("http://metadata.google.internal/computeMetadata/v1/")).rejects.toThrow();
    await expect(assertSafePublicUrl("http://169.254.169.254/latest/meta-data/")).rejects.toThrow();
    await expect(assertSafePublicUrl("http://192.168.1.1")).rejects.toThrow();
  });

  it("allows public https URLs and public IP literals", async () => {
    const parsed = await assertSafePublicUrl("https://1.1.1.1/dns-query");
    expect(parsed.hostname).toBe("1.1.1.1");
  });
});

describe("checkRateLimit", () => {
  it("allows requests up to the limit and blocks subsequent ones", () => {
    const key = `test-rate-${Date.now()}`;
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);

    const blocked = checkRateLimit(key, 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
  });
});
