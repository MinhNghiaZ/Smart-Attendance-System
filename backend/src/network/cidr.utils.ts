import ipaddr from 'ipaddr.js';

/**
 * True when `cidr` is a well-formed CIDR string (e.g. "172.16.0.0/12").
 */
export function isValidCidr(cidr: string): boolean {
  return ipaddr.isValidCIDR(cidr);
}

/**
 * True when `input` is either a valid CIDR string or a valid bare IP address (IPv4 or IPv6).
 */
export function isValidIpOrCidr(input: string): boolean {
  if (typeof input !== 'string') return false;
  const trimmed = input.trim();
  if (!trimmed) return false;
  return ipaddr.isValidCIDR(trimmed) || ipaddr.isValid(trimmed);
}

/**
 * Normalizes input to a standard CIDR string.
 * - If already a valid CIDR, returns it trimmed.
 * - If a bare IPv4 address, appends `/32`.
 * - If a bare IPv6 address, appends `/128`.
 * - If an IPv4-mapped IPv6 address (e.g. `::ffff:192.168.1.1`), normalizes to IPv4 and appends `/32`.
 * - If invalid, returns the original input.
 */
export function normalizeToCidr(input: string): string {
  if (typeof input !== 'string') return input;
  const trimmed = input.trim();
  if (ipaddr.isValidCIDR(trimmed)) {
    return trimmed;
  }
  if (ipaddr.isValid(trimmed)) {
    try {
      const parsed = ipaddr.parse(trimmed);
      if (parsed.kind() === 'ipv4') {
        return `${parsed.toString()}/32`;
      }
      if (parsed.kind() === 'ipv6') {
        const v6 = parsed as ipaddr.IPv6;
        if (v6.isIPv4MappedAddress()) {
          return `${v6.toIPv4Address().toString()}/32`;
        }
        return `${v6.toString()}/128`;
      }
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

/**
 * True when `ip` falls within `cidr`.
 * Malformed IPs/CIDRs and cross-family comparisons (IPv6 vs IPv4 range)
 * return false rather than throwing, so callers can safely iterate a list.
 */
export function ipInCidr(ip: string, cidr: string): boolean {
  let addr: ipaddr.IPv4 | ipaddr.IPv6;
  try {
    addr = ipaddr.parse(ip);
    if (addr.kind() === 'ipv6' && (addr as ipaddr.IPv6).isIPv4MappedAddress()) {
      addr = (addr as ipaddr.IPv6).toIPv4Address();
    }
  } catch {
    return false;
  }

  let prefix: ipaddr.IPv4 | ipaddr.IPv6;
  let bits: number;
  try {
    [prefix, bits] = ipaddr.parseCIDR(cidr);
    if (
      prefix.kind() === 'ipv6' &&
      (prefix as ipaddr.IPv6).isIPv4MappedAddress()
    ) {
      prefix = (prefix as ipaddr.IPv6).toIPv4Address();
    }
  } catch {
    return false;
  }

  try {
    return addr.match(prefix, bits);
  } catch {
    return false;
  }
}
