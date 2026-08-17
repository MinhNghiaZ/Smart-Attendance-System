import { ipInCidr, isValidCidr } from './cidr.utils';

describe('cidr.utils', () => {
  describe('isValidCidr()', () => {
    it('accepts a well-formed IPv4 CIDR', () => {
      expect(isValidCidr('172.16.0.0/12')).toBe(true);
    });

    it('accepts a host-only /32 CIDR', () => {
      expect(isValidCidr('192.168.1.5/32')).toBe(true);
    });

    it('rejects a non-CIDR string', () => {
      expect(isValidCidr('not-a-cidr')).toBe(false);
    });

    it('rejects an out-of-range prefix length', () => {
      expect(isValidCidr('172.16.0.0/99')).toBe(false);
    });
  });

  describe('ipInCidr()', () => {
    it('returns true when the IP is inside the CIDR', () => {
      expect(ipInCidr('172.16.3.9', '172.16.0.0/12')).toBe(true);
    });

    it('returns false when the IP is outside the CIDR', () => {
      expect(ipInCidr('8.8.8.8', '172.16.0.0/12')).toBe(false);
    });

    it('returns true for the exact subnet base address', () => {
      expect(ipInCidr('172.16.0.0', '172.16.0.0/12')).toBe(true);
    });

    it('returns true for the last host address in the range', () => {
      expect(ipInCidr('10.10.255.255', '10.10.0.0/16')).toBe(true);
    });

    it('returns false for an invalid IP string', () => {
      expect(ipInCidr('999.999.999.999', '172.16.0.0/12')).toBe(false);
    });

    it('returns false for a malformed CIDR', () => {
      expect(ipInCidr('172.16.3.9', 'not-a-cidr')).toBe(false);
    });

    it('returns true for an IPv4-mapped IPv6 address matching IPv4 CIDR', () => {
      expect(ipInCidr('::ffff:127.0.0.1', '127.0.0.1/32')).toBe(true);
      expect(ipInCidr('::ffff:172.16.3.9', '172.16.0.0/12')).toBe(true);
      expect(ipInCidr('::ffff:8.8.8.8', '172.16.0.0/12')).toBe(false);
    });

    it('returns false for an IPv6 IP against an IPv4 range', () => {
      expect(ipInCidr('fe80::1', '172.16.0.0/12')).toBe(false);
    });
  });
});
