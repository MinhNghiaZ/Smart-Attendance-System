import ipaddr from 'ipaddr.js';

/**
 * True when `cidr` is a well-formed CIDR string (e.g. "172.16.0.0/12").
 */
export function isValidCidr(cidr: string): boolean {
  return ipaddr.isValidCIDR(cidr);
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
