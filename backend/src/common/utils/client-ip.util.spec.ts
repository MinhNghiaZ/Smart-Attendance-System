import { getClientIp } from './client-ip.util';

describe('getClientIp', () => {
  it('returns "0.0.0.0" when req is null or undefined', () => {
    expect(getClientIp(null as any)).toBe('0.0.0.0');
    expect(getClientIp(undefined as any)).toBe('0.0.0.0');
  });

  it('extracts IP from cf-connecting-ip header when present', () => {
    const req = {
      headers: {
        'cf-connecting-ip': '113.161.20.5',
        'x-forwarded-for': '172.68.1.1',
      },
      ip: '172.68.1.1',
      socket: { remoteAddress: '127.0.0.1' },
    } as any;

    expect(getClientIp(req)).toBe('113.161.20.5');
  });

  it('handles cf-connecting-ip as an array of strings and trims whitespace', () => {
    const req = {
      headers: {
        'cf-connecting-ip': ['  113.161.20.5  '],
      },
    } as any;

    expect(getClientIp(req)).toBe('113.161.20.5');
  });

  it('extracts leftmost client IP from x-forwarded-for multi-proxy chain', () => {
    const req = {
      headers: {
        'x-forwarded-for': '14.161.50.10, 172.68.0.1, 10.0.0.2',
      },
      ip: '10.0.0.2',
      socket: { remoteAddress: '10.0.0.2' },
    } as any;

    expect(getClientIp(req)).toBe('14.161.50.10');
  });

  it('handles x-forwarded-for as an array of strings', () => {
    const req = {
      headers: {
        'x-forwarded-for': ['14.161.50.10, 172.68.0.1'],
      },
    } as any;

    expect(getClientIp(req)).toBe('14.161.50.10');
  });

  it('extracts IP from x-real-ip when cf-connecting-ip and x-forwarded-for are absent', () => {
    const req = {
      headers: {
        'x-real-ip': '  192.168.1.50  ',
      },
      socket: { remoteAddress: '127.0.0.1' },
    } as any;

    expect(getClientIp(req)).toBe('192.168.1.50');
  });

  it('falls back to req.ip when headers are empty', () => {
    const req = {
      headers: {},
      ip: '172.16.5.99',
      socket: { remoteAddress: '127.0.0.1' },
    } as any;

    expect(getClientIp(req)).toBe('172.16.5.99');
  });

  it('falls back to req.socket.remoteAddress when headers and req.ip are absent', () => {
    const req = {
      headers: {},
      socket: { remoteAddress: '10.10.10.10' },
    } as any;

    expect(getClientIp(req)).toBe('10.10.10.10');
  });

  it('falls back to "0.0.0.0" when no IP source is available', () => {
    const req = {
      headers: {},
      socket: {},
    } as any;

    expect(getClientIp(req)).toBe('0.0.0.0');
  });
});
