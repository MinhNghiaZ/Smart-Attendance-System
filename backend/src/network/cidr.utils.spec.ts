import {
  ipInCidr,
  isValidCidr,
  isValidIpOrCidr,
  normalizeToCidr,
} from './cidr.utils';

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

  describe('isValidIpOrCidr()', () => {
    it('accepts a bare IPv4 address', () => {
      expect(isValidIpOrCidr('192.168.1.1')).toBe(true);
    });

    it('accepts a bare IPv6 address', () => {
      expect(isValidIpOrCidr('2001:db8::1')).toBe(true);
    });

    it('accepts a valid IPv4 CIDR', () => {
      expect(isValidIpOrCidr('172.16.0.0/12')).toBe(true);
    });

    it('accepts a valid IPv6 CIDR', () => {
      expect(isValidIpOrCidr('2001:db8::/64')).toBe(true);
    });

    it('accepts IPv4-mapped IPv6 address', () => {
      expect(isValidIpOrCidr('::ffff:192.168.1.1')).toBe(true);
    });

    it('rejects invalid IP or CIDR strings', () => {
      expect(isValidIpOrCidr('not-an-ip')).toBe(false);
      expect(isValidIpOrCidr('999.999.999.999')).toBe(false);
      expect(isValidIpOrCidr('192.168.1.1/35')).toBe(false);
      expect(isValidIpOrCidr('')).toBe(false);
      expect(isValidIpOrCidr(null as any)).toBe(false);
    });
  });

  describe('normalizeToCidr()', () => {
    it('normalizes bare IPv4 to /32', () => {
      expect(normalizeToCidr('192.168.1.1')).toBe('192.168.1.1/32');
    });

    it('normalizes bare IPv6 to /128', () => {
      expect(normalizeToCidr('2001:db8::1')).toBe('2001:db8::1/128');
    });

    it('leaves valid IPv4 CIDR unchanged', () => {
      expect(normalizeToCidr('172.16.0.0/12')).toBe('172.16.0.0/12');
    });

    it('leaves valid IPv6 CIDR unchanged', () => {
      expect(normalizeToCidr('2001:db8::/64')).toBe('2001:db8::/64');
    });

    it('unpacks IPv4-mapped IPv6 and appends /32', () => {
      expect(normalizeToCidr('::ffff:192.168.1.1')).toBe('192.168.1.1/32');
    });

    it('canonicalizes uppercase and zero-padded IPv6 addresses', () => {
      expect(normalizeToCidr('2001:DB8::1')).toBe('2001:db8::1/128');
      expect(normalizeToCidr('2001:0db8::0001')).toBe('2001:db8::1/128');
    });

    it('trims whitespace before normalizing', () => {
      expect(normalizeToCidr('  10.0.0.1  ')).toBe('10.0.0.1/32');
      expect(normalizeToCidr('  10.0.0.0/8  ')).toBe('10.0.0.0/8');
    });

    it('returns original input if invalid', () => {
      expect(normalizeToCidr('invalid-ip')).toBe('invalid-ip');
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
