import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

/**
 * RedisService — thin wrapper around ioredis providing typed methods for
 * token blacklisting and refresh-token fingerprint storage.
 *
 * Fail-closed contract: if Redis is unavailable during a blacklist check,
 * this service throws so that JwtAuthGuard returns 401 rather than letting
 * the request through. Callers must NOT catch errors silently.
 */
@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis;
  private subscriberClient: Redis | null = null;
  private readonly subscriberHandlers = new Map<
    string,
    Set<(message: string) => void>
  >();

  constructor(private readonly configService: ConfigService) {}

  onModuleInit(): void {
    const host = this.configService.get<string>('redis.host', 'localhost');
    const port = this.configService.get<number>('redis.port', 6379);
    const password = this.configService.get<string | undefined>(
      'redis.password',
    );

    this.client = new Redis({
      host,
      port,
      password: password ?? undefined,
      // Limit retries to fail fast on startup rather than hanging indefinitely.
      maxRetriesPerRequest: 3,
      connectTimeout: 5000,
      lazyConnect: false,
    });

    this.client.on('connect', () => {
      this.logger.log(`Redis connected — ${host}:${port}`);
    });

    this.client.on('error', (err: Error) => {
      this.logger.error(`Redis connection error: ${err.message}`);
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.quit();
    await this.subscriberClient?.quit();
  }

  /**
   * Store a key-value pair with an expiry.
   * @param key   Redis key
   * @param value String value to store
   * @param ttlSeconds  Expiry in seconds. If 0 or negative, the SET is skipped.
   */
  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    if (ttlSeconds <= 0) return;
    await this.client.set(key, value, 'EX', ttlSeconds);
  }

  /**
   * Retrieve a value by key. Returns null if the key does not exist.
   */
  async get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  /**
   * Delete a key. Safe to call if the key does not exist.
   */
  async del(key: string): Promise<void> {
    await this.client.del(key);
  }

  /**
   * Expose the raw ioredis client for advanced operations such as distributed
   * lock acquisition (SET NX PX) and Lua eval scripts.
   * Only use this for operations that are not covered by the typed helpers above.
   */
  /**
   * Get the remaining time to live of a key in seconds.
   * Returns -2 if the key does not exist, -1 if the key exists but has no expiry.
   */
  async ttl(key: string): Promise<number> {
    return this.client.ttl(key);
  }

  /**
   * Atomically increment a counter.
   */
  async incr(key: string): Promise<number> {
    return this.client.incr(key);
  }

  /**
   * Set expiry on an existing key.
   */
  async expire(key: string, ttlSeconds: number): Promise<boolean> {
    const res = await this.client.expire(key, ttlSeconds);
    return res === 1;
  }

  getClient(): Redis {
    return this.client;
  }

  /**
   * Returns true if the key exists in Redis.
   * Used by JwtAuthGuard to check the access-token blacklist.
   *
   * SECURITY: This method must NOT swallow errors. If Redis is unavailable,
   * the error propagates to the caller so the guard can fail closed (401).
   */
  async exists(key: string): Promise<boolean> {
    const count = await this.client.exists(key);
    return count > 0;
  }

  /**
   * Publish a message to a channel. Used by the attendance realtime relay.
   */
  async publish(channel: string, message: string): Promise<void> {
    await this.client.publish(channel, message);
  }

  /**
   * Subscribe to a channel and route messages to the given handler.
   * Returns an unsubscribe function. A channel is only subscribed once on
   * the underlying connection regardless of how many handlers it has.
   */
  async subscribe(
    channel: string,
    handler: (message: string) => void,
  ): Promise<() => void> {
    const client = this.getSubscriberClient();
    const handlers =
      this.subscriberHandlers.get(channel) ??
      new Set<(message: string) => void>();
    handlers.add(handler);
    this.subscriberHandlers.set(channel, handlers);
    if (handlers.size === 1) {
      await client.subscribe(channel);
    }
    return () => {
      handlers.delete(handler);
      if (handlers.size === 0) {
        this.subscriberHandlers.delete(channel);
        void client.unsubscribe(channel);
      }
    };
  }

  private getSubscriberClient(): Redis {
    if (this.subscriberClient) return this.subscriberClient;
    this.subscriberClient = this.client.duplicate({
      maxRetriesPerRequest: null,
      connectTimeout: 5000,
    });
    this.subscriberClient.on('message', (channel: string, message: string) => {
      this.subscriberHandlers.get(channel)?.forEach((h) => h(message));
    });
    this.subscriberClient.on('ready', () => {
      const channels = [...this.subscriberHandlers.keys()];
      if (channels.length > 0) {
        void this.subscriberClient?.subscribe(...channels);
      }
    });
    return this.subscriberClient;
  }
}
