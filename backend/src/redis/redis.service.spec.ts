import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { RedisService } from './redis.service';

const emitted = jest.fn();

jest.mock('ioredis', () => {
  class MockRedis {
    static instances: MockRedis[] = [];
    private readonly handlers = new Map<
      string,
      Set<(...args: unknown[]) => void>
    >();
    readonly subscribedChannels: string[] = [];
    constructor(private readonly opts: Record<string, unknown> = {}) {
      MockRedis.instances.push(this);
    }
    on(event: string, handler: (...args: unknown[]) => void): this {
      const set =
        this.handlers.get(event) ?? new Set<(...args: unknown[]) => void>();
      set.add(handler);
      this.handlers.set(event, set);
      return this;
    }
    emit(event: string, ...args: unknown[]): void {
      this.handlers.get(event)?.forEach((h) => h(...args));
    }
    readonly publish = jest.fn(async () => 1);
    readonly subscribe = jest.fn(async (...channels: string[]) => {
      this.subscribedChannels.push(...channels);
    });
    readonly unsubscribe = jest.fn(async () => {});
    readonly quit = jest.fn(async () => {});
    duplicate = jest.fn(function (
      this: MockRedis,
      opts?: Record<string, unknown>,
    ) {
      return new MockRedis({ ...this.opts, ...opts });
    });
  }
  return { __esModule: true, default: MockRedis };
});

describe('RedisService pub/sub', () => {
  let service: RedisService;
  let mainClient: any;
  let subClient: any;

  beforeEach(async () => {
    emitted.mockClear();
    jest.requireMock('ioredis').default.instances = [];
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RedisService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, fallback?: unknown) =>
              key === 'redis.host'
                ? 'localhost'
                : key === 'redis.port'
                  ? 6379
                  : fallback,
            ),
          },
        },
      ],
    }).compile();

    service = module.get(RedisService);
    await service.onModuleInit();
    const instances = jest.requireMock('ioredis').default.instances;
    mainClient = instances[0];
    subClient = instances[1] ?? null;
  });

  afterEach(async () => {
    await service.onModuleDestroy();
  });

  it('publishes to a channel', async () => {
    await service.publish('ch:1', 'hello');
    expect(mainClient.publish).toHaveBeenCalledWith('ch:1', 'hello');
  });

  it('registers a handler and receives messages for the channel', async () => {
    const unsubscribe = await service.subscribe('ch:1', emitted);
    subClient = jest.requireMock('ioredis').default.instances[1];
    expect(subClient.subscribe).toHaveBeenCalledWith('ch:1');
    subClient.emit('message', 'ch:1', 'payload');
    expect(emitted).toHaveBeenCalledWith('payload');
    await unsubscribe();
    expect(subClient.unsubscribe).toHaveBeenCalledWith('ch:1');
    subClient.emit('message', 'ch:1', 'payload-2');
    expect(emitted).not.toHaveBeenCalledWith('payload-2');
  });

  it('subscribes a channel once for multiple handlers', async () => {
    await service.subscribe('ch:1', jest.fn());
    await service.subscribe('ch:1', jest.fn());
    subClient = jest.requireMock('ioredis').default.instances[1];
    expect(subClient.subscribe).toHaveBeenCalledTimes(1);
  });

  it('resubscribes all channels when the connection becomes ready', async () => {
    await service.subscribe('ch:1', emitted);
    subClient = jest.requireMock('ioredis').default.instances[1];
    subClient.emit('ready');
    expect(subClient.subscribe).toHaveBeenLastCalledWith('ch:1');
  });
});
