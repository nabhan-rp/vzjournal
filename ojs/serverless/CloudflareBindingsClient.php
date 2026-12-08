<?php

declare(strict_types=1);

namespace VzJournal\Serverless;

use RuntimeException;

/**
 * Zero-credential Cloudflare bindings client for OJS 3.6 running inside Cloudflare Containers.
 * Communicates over outbound HTTP intercept (`http://cf-bindings.internal`) into `ResourceGateway`.
 */
final class CloudflareBindingsClient
{
    public const MODE_GATEWAY = 'gateway';
    public const MODE_LOCAL = 'local';

    private readonly string $mode;
    private readonly string $gatewayBaseUrl;
    private readonly string $internalSecret;

    public function __construct(
        ?string $mode = null,
        ?string $gatewayBaseUrl = null,
        ?string $internalSecret = null
    ) {
        $this->mode = $mode ?? self::detectMode();
        $this->gatewayBaseUrl = rtrim(
            $gatewayBaseUrl ?? (getenv('CF_BINDINGS_GATEWAY_URL') ?: 'http://cf-bindings.internal'),
            '/'
        );
        $this->internalSecret = $internalSecret ?? (getenv('CF_INTERNAL_SECRET') ?: '');
    }

    public static function detectMode(): string
    {
        $configured = getenv('CF_BINDINGS_MODE');
        if (is_string($configured) && $configured !== '') {
            return strtolower($configured);
        }

        if (getenv('CF_BINDINGS_GATEWAY_URL') || getenv('CLOUDFLARE_DURABLE_OBJECT_ID')) {
            return self::MODE_GATEWAY;
        }

        return self::MODE_LOCAL;
    }

    public function isLocal(): bool
    {
        return $this->mode === self::MODE_LOCAL;
    }

    public function kvGet(string $key): ?string
    {
        if ($this->isLocal()) {
            $file = '/tmp/vzr2-cache/kv_' . sha1($key);
            return is_file($file) ? (string) file_get_contents($file) : null;
        }

        $res = $this->gatewayRaw('GET', '/kv/' . rawurlencode($key));
        return $res['status'] === 200 ? $res['body'] : null;
    }

    public function kvPut(string $key, string $value, ?int $expirationTtl = null): bool
    {
        if ($expirationTtl !== null && $expirationTtl < 60) {
            $expirationTtl = 60;
        }

        if ($this->isLocal()) {
            @mkdir('/tmp/vzr2-cache', 0775, true);
            return file_put_contents('/tmp/vzr2-cache/kv_' . sha1($key), $value) !== false;
        }

        $query = $expirationTtl !== null ? '?ttl=' . $expirationTtl : '';
        $res = $this->gatewayRaw('PUT', '/kv/' . rawurlencode($key) . $query, $value, [
            'Content-Type' => 'application/octet-stream',
        ]);

        return $res['status'] >= 200 && $res['status'] < 300;
    }

    public function kvDelete(string $key): bool
    {
        if ($this->isLocal()) {
            $file = '/tmp/vzr2-cache/kv_' . sha1($key);
            return !is_file($file) || @unlink($file);
        }

        $res = $this->gatewayRaw('DELETE', '/kv/' . rawurlencode($key));
        return $res['status'] >= 200 && $res['status'] < 300;
    }

    /**
     * @return array{key: string, size: int, uploaded: int, contentType: string}|null
     */
    public function r2Head(string $key): ?array
    {
        $normalized = ltrim($key, '/');
        if ($this->isLocal()) {
            $path = '/tmp/vzr2-local/' . $normalized;
            if (!is_file($path)) {
                return null;
            }
            return [
                'key' => $normalized,
                'size' => (int) filesize($path),
                'uploaded' => (int) filemtime($path),
                'contentType' => 'application/octet-stream',
            ];
        }

        $res = $this->gatewayRaw('HEAD', '/r2/object/' . $this->encodePath($normalized));
        if ($res['status'] !== 200) {
            return null;
        }

        return [
            'key' => $normalized,
            'size' => (int) ($res['headers']['content-length'] ?? 0),
            'uploaded' => (int) ($res['headers']['x-r2-uploaded'] ?? time()),
            'contentType' => $res['headers']['content-type'] ?? 'application/octet-stream',
        ];
    }

    public function r2Get(string $key): ?string
    {
        $normalized = ltrim($key, '/');
        if ($this->isLocal()) {
            $path = '/tmp/vzr2-local/' . $normalized;
            return is_file($path) ? (string) file_get_contents($path) : null;
        }

        $res = $this->gatewayRaw('GET', '/r2/object/' . $this->encodePath($normalized));
        return $res['status'] === 200 ? $res['body'] : null;
    }

    public function r2Put(string $key, string $contents, string $contentType = 'application/octet-stream'): bool
    {
        $normalized = ltrim($key, '/');
        if ($this->isLocal()) {
            $path = '/tmp/vzr2-local/' . $normalized;
            @mkdir(dirname($path), 0775, true);
            return file_put_contents($path, $contents) !== false;
        }

        $res = $this->gatewayRaw('PUT', '/r2/object/' . $this->encodePath($normalized), $contents, [
            'Content-Type' => $contentType,
        ]);

        return $res['status'] >= 200 && $res['status'] < 300;
    }

    public function r2Delete(string $key): bool
    {
        $normalized = ltrim($key, '/');
        if ($this->isLocal()) {
            $path = '/tmp/vzr2-local/' . $normalized;
            return !is_file($path) || @unlink($path);
        }

        $res = $this->gatewayRaw('DELETE', '/r2/object/' . $this->encodePath($normalized));
        return $res['status'] >= 200 && $res['status'] < 300;
    }

    /**
     * @return array<int, array{key: string, size: int, uploaded: int, contentType: string}>
     */
    public function r2List(string $prefix = ''): array
    {
        $normalized = ltrim($prefix, '/');
        if ($this->isLocal()) {
            $base = '/tmp/vzr2-local/' . $normalized;
            if (!is_dir($base)) {
                return [];
            }
            $items = [];
            foreach (scandir($base) ?: [] as $entry) {
                if ($entry === '.' || $entry === '..') {
                    continue;
                }
                $full = rtrim($base, '/') . '/' . $entry;
                if (is_file($full)) {
                    $items[] = [
                        'key' => rtrim($normalized, '/') . '/' . $entry,
                        'size' => (int) filesize($full),
                        'uploaded' => (int) filemtime($full),
                        'contentType' => 'application/octet-stream',
                    ];
                }
            }
            return $items;
        }

        $res = $this->gatewayJson('GET', '/r2/list?prefix=' . rawurlencode($normalized));
        return is_array($res['objects'] ?? null) ? $res['objects'] : [];
    }

    /**
     * @param array<string, mixed> $message
     */
    public function queueSend(array $message): bool
    {
        if ($this->isLocal()) {
            return true;
        }
        $res = $this->gatewayJson('POST', '/queue/send', $message);
        return ($res['success'] ?? false) === true;
    }

    /**
     * @param array{
     *   from?: string,
     *   fromName?: string,
     *   to: array<int, string>,
     *   cc?: array<int, string>,
     *   bcc?: array<int, string>,
     *   replyTo?: string,
     *   subject: string,
     *   text?: string,
     *   html?: string,
     *   messageId?: string,
     *   attachments?: array<int, array{name: string, content: string}>
     * } $payload
     */
    public function sendEmail(array $payload): bool
    {
        if ($this->isLocal()) {
            return true;
        }
        $res = $this->gatewayJson('POST', '/email/send', $payload);
        return ($res['success'] ?? false) === true;
    }

    /**
     * @param array<string, mixed> $payload
     */
    public function logError(array $payload): void
    {
        if ($this->isLocal()) {
            return;
        }
        try {
            $this->gatewayJson('POST', '/log/error', $payload);
        } catch (\Throwable) {
            // Swallow secondary telemetry transport failures
        }
    }

    /**
     * @param array<string, mixed>|null $payload
     * @return array<string, mixed>
     */
    private function gatewayJson(string $method, string $path, ?array $payload = null): array
    {
        $body = $payload !== null ? json_encode($payload, JSON_THROW_ON_ERROR) : null;
        $headers = ['Accept' => 'application/json'];
        if ($body !== null) {
            $headers['Content-Type'] = 'application/json';
        }

        $res = $this->gatewayRaw($method, $path, $body, $headers);
        $decoded = json_decode($res['body'], true);
        return is_array($decoded) ? $decoded : [];
    }

    /**
     * @param array<string, string> $headers
     * @return array{status: int, headers: array<string, string>, body: string}
     */
    private function gatewayRaw(string $method, string $path, ?string $body = null, array $headers = []): array
    {
        $url = $this->gatewayBaseUrl . '/' . ltrim($path, '/');
        if ($this->internalSecret !== '') {
            $headers['X-CF-Internal-Secret'] = $this->internalSecret;
        }

        $headerLines = [];
        foreach ($headers as $k => $v) {
            $headerLines[] = "{$k}: {$v}";
        }

        $ctx = stream_context_create([
            'http' => [
                'method' => $method,
                'header' => implode("\r\n", $headerLines),
                'content' => $body ?? '',
                'ignore_errors' => true,
                'timeout' => 25,
            ],
        ]);

        $raw = @file_get_contents($url, false, $ctx);
        if ($raw === false) {
            throw new RuntimeException("Failed connecting to Cloudflare ResourceGateway at {$url}");
        }

        $status = 500;
        $parsedHeaders = [];
        /** @var array<int, string> $responseHeaders */
        $responseHeaders = $http_response_header ?? [];
        foreach ($responseHeaders as $idx => $line) {
            if ($idx === 0 && preg_match('#^HTTP/\S+\s+(\d{3})#', $line, $m)) {
                $status = (int) $m[1];
                continue;
            }
            $pos = strpos($line, ':');
            if ($pos !== false) {
                $name = strtolower(trim(substr($line, 0, $pos)));
                $parsedHeaders[$name] = trim(substr($line, $pos + 1));
            }
        }

        return [
            'status' => $status,
            'headers' => $parsedHeaders,
            'body' => $raw,
        ];
    }

    private function encodePath(string $key): string
    {
        return implode('/', array_map('rawurlencode', explode('/', $key)));
    }
}
