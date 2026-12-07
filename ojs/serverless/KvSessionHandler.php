<?php

declare(strict_types=1);

namespace VzJournal\Serverless;

use SessionHandlerInterface;

/**
 * Stateless PHP Session Handler storing OJS `OJSSID` sessions in Cloudflare KV.
 * Ensures editors, reviewers, and authors stay authenticated across container scale-to-zero cycles.
 */
final class KvSessionHandler implements SessionHandlerInterface
{
    public function __construct(
        private readonly CloudflareBindingsClient $client,
        private readonly int $ttlSeconds = 604800,
        private readonly string $keyPrefix = 'ojs:sess:'
    ) {
    }

    public function open(string $path, string $name): bool
    {
        return true;
    }

    public function close(): bool
    {
        return true;
    }

    public function read(string $id): string|false
    {
        try {
            return $this->client->kvGet($this->keyPrefix . $id) ?? '';
        } catch (\Throwable) {
            return '';
        }
    }

    public function write(string $id, string $data): bool
    {
        try {
            return $this->client->kvPut($this->keyPrefix . $id, $data, $this->ttlSeconds);
        } catch (\Throwable) {
            return false;
        }
    }

    public function destroy(string $id): bool
    {
        try {
            return $this->client->kvDelete($this->keyPrefix . $id);
        } catch (\Throwable) {
            return false;
        }
    }

    public function gc(int $max_lifetime): int|false
    {
        // Cloudflare KV enforces TTL expiration automatically at the edge.
        return 0;
    }
}
