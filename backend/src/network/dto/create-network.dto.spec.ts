import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateNetworkDto } from './create-network.dto';

describe('CreateNetworkDto validation', () => {
  it('passes validation for valid bare IPv4', async () => {
    const dto = plainToInstance(CreateNetworkDto, {
      networkName: 'Campus LAN',
      ipAddress: '192.168.1.1',
    });
    const errors = await validate(dto);
    expect(errors.length).toBe(0);
  });

  it('passes validation for valid bare IPv6', async () => {
    const dto = plainToInstance(CreateNetworkDto, {
      networkName: 'Campus IPv6',
      ipAddress: '2001:db8::1',
    });
    const errors = await validate(dto);
    expect(errors.length).toBe(0);
  });

  it('passes validation for valid CIDR', async () => {
    const dto = plainToInstance(CreateNetworkDto, {
      networkName: 'Campus Subnet',
      ipAddress: '10.0.0.0/16',
    });
    const errors = await validate(dto);
    expect(errors.length).toBe(0);
  });

  it('fails validation when ipAddress is invalid', async () => {
    const dto = plainToInstance(CreateNetworkDto, {
      networkName: 'Bad Network',
      ipAddress: '999.999.999.999',
    });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].property).toBe('ipAddress');
    expect(errors[0].constraints?.isIpOrCidr).toContain(
      'ipAddress must be a valid IP address or CIDR notation',
    );
  });
});
