import { isIP } from "node:net";

export const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "metadata.google.internal",
  "169.254.169.254",
  "fd00:ec2::254",
]);

export function parseIpv4ToUint(ipStr: unknown): number | null {
  const parts = String(ipStr ?? "").trim().split(".");
  if (parts.length !== 4) return null;
  let val = 0;
  for (let i = 0; i < 4; i++) {
    if (!/^\d{1,3}$/.test(parts[i])) return null;
    const n = Number.parseInt(parts[i], 10);
    if (n < 0 || n > 255) return null;
    val = ((val << 8) | n) >>> 0;
  }
  return val >>> 0;
}

function parseIpv4Cidr(ip: string, prefixLength: number): { network: number; mask: number } {
  const val = parseIpv4ToUint(ip);
  const mask = prefixLength === 0 ? 0 : (0xffffffff << (32 - prefixLength)) >>> 0;
  return { network: (val! & mask) >>> 0, mask };
}

const BLOCKED_IPV4_CIDRS = [
  parseIpv4Cidr("0.0.0.0", 8),
  parseIpv4Cidr("10.0.0.0", 8),
  parseIpv4Cidr("100.64.0.0", 10),
  parseIpv4Cidr("127.0.0.0", 8),
  parseIpv4Cidr("169.254.0.0", 16),
  parseIpv4Cidr("172.16.0.0", 12),
  parseIpv4Cidr("192.0.0.0", 24),
  parseIpv4Cidr("192.0.2.0", 24),
  parseIpv4Cidr("192.168.0.0", 16),
  parseIpv4Cidr("198.18.0.0", 15),
  parseIpv4Cidr("198.51.100.0", 24),
  parseIpv4Cidr("203.0.113.0", 24),
  parseIpv4Cidr("224.0.0.0", 4),
  parseIpv4Cidr("240.0.0.0", 4),
];

export function isBlockedIpv4Uint(val: number): boolean {
  for (const { network, mask } of BLOCKED_IPV4_CIDRS) {
    if (((val & mask) >>> 0) === network) return true;
  }
  return false;
}

function hasLeadingBytes(bytes: Uint8Array, leading: number[]): boolean {
  return leading.every((value, i) => bytes[i] === value);
}

function isBlockedIpv6Prefix(bytes: Uint8Array): boolean {
  // Unspecified ::/128 or Loopback ::1/128
  const allZeroPrefix = bytes.slice(0, 15).every((b) => b === 0);
  if (allZeroPrefix && (bytes[15] === 0 || bytes[15] === 1)) {
    return true;
  }

  // Unique Local fc00::/7
  if ((bytes[0] & 0xfe) === 0xfc) return true;

  // Link-Local fe80::/10 or Site-Local fec0::/10
  if (bytes[0] === 0xfe && ((bytes[1] & 0xc0) === 0x80 || (bytes[1] & 0xc0) === 0xc0)) return true;

  // Multicast ff00::/8
  if (bytes[0] === 0xff) return true;

  // Discard 100::/64 (RFC 6666)
  if (hasLeadingBytes(bytes, [0x01, 0x00, 0, 0, 0, 0, 0, 0])) return true;

  // Documentation 2001:db8::/32 (RFC 3849)
  if (hasLeadingBytes(bytes, [0x20, 0x01, 0x0d, 0xb8])) return true;

  // NAT64 prefix space 64:ff9b::/32 (covering RFC 6052 well-known 64:ff9b::/96, RFC 8215
  // local-use 64:ff9b:1::/48, and organizational NAT64 subnets)
  return hasLeadingBytes(bytes, [0x00, 0x64, 0xff, 0x9b]);
}

function isBlockedIpv6EmbeddedV4(bytes: Uint8Array): boolean {
  // 6to4 2002::/16 wrapping blocked IPv4
  if (bytes[0] === 0x20 && bytes[1] === 0x02) {
    const embeddedV4 = (((bytes[2] << 24) | (bytes[3] << 16) | (bytes[4] << 8) | bytes[5]) >>> 0);
    if (isBlockedIpv4Uint(embeddedV4)) return true;
  }

  // IPv4-mapped IPv6 ::ffff:0:0/96
  let isV4Mapped = true;
  for (let i = 0; i < 10; i++) {
    if (bytes[i] !== 0) {
      isV4Mapped = false;
      break;
    }
  }
  if (isV4Mapped && bytes[10] === 0xff && bytes[11] === 0xff) {
    const mappedV4 = (((bytes[12] << 24) | (bytes[13] << 16) | (bytes[14] << 8) | bytes[15]) >>> 0);
    return isBlockedIpv4Uint(mappedV4);
  }

  return false;
}

export function isBlockedIpv6Bytes(bytes: Uint8Array): boolean {
  return isBlockedIpv6Prefix(bytes) || isBlockedIpv6EmbeddedV4(bytes);
}

function expandIpv4Tail(working: string): string | null {
  const lastColon = working.lastIndexOf(":");
  if (lastColon >= 0 && working.slice(lastColon + 1).includes(".")) {
    const v4Uint = parseIpv4ToUint(working.slice(lastColon + 1));
    if (v4Uint === null) return null;
    const hi = ((v4Uint >>> 16) & 0xffff).toString(16);
    const lo = (v4Uint & 0xffff).toString(16);
    return `${working.slice(0, lastColon)}:${hi}:${lo}`;
  }
  return working;
}

function splitHextets(working: string): string[] | null {
  let head: string[] = [];
  let tail: string[] = [];
  if (working.includes("::")) {
    const parts = working.split("::");
    if (parts.length !== 2) return null;
    head = parts[0] ? parts[0].split(":") : [];
    tail = parts[1] ? parts[1].split(":") : [];
  } else {
    head = working.split(":");
    if (head.length !== 8) return null;
  }

  const missing = 8 - (head.length + tail.length);
  if (missing < 0) return null;
  const hextets = [...head, ...Array(missing).fill("0"), ...tail];
  return hextets.length === 8 ? hextets : null;
}

export function parseIpv6ToBytes(ipStr: unknown): Uint8Array | null {
  const clean = String(ipStr ?? "").trim().replace(/^\[|\]$/g, "").toLowerCase();
  if (isIP(clean) !== 6) return null;

  const working = expandIpv4Tail(clean);
  if (working === null) return null;
  const hextets = splitHextets(working);
  if (!hextets) return null;

  const bytes = new Uint8Array(16);
  for (let i = 0; i < 8; i++) {
    const val = Number.parseInt(hextets[i] || "0", 16);
    if (Number.isNaN(val) || val < 0 || val > 0xffff) return null;
    bytes[i * 2] = (val >>> 8) & 0xff;
    bytes[i * 2 + 1] = val & 0xff;
  }
  return bytes;
}
