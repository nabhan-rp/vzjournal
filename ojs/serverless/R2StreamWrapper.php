<?php

declare(strict_types=1);

namespace VzJournal\Serverless;

/**
 * Custom PHP Stream Wrapper `vzr2://` backing OJS `files_dir` (`vzr2://private/...`)
 * and `public_files_dir` mirroring with Cloudflare R2.
 *
 * Works seamlessly with both League Flysystem (`LocalFilesystemAdapter` / stream operations)
 * and legacy OJS plugin file calls (`fopen`, `file_get_contents`, `file_put_contents`, `is_file`, `unlink`).
 */
final class R2StreamWrapper
{
    /** @var resource|null */
    public $context;

    private static ?CloudflareBindingsClient $sharedClient = null;

    /** @var resource|null */
    private $bufferStream = null;
    private string $objectKey = '';
    private bool $dirty = false;
    private bool $writable = false;

    /** @var array<int, string> */
    private array $dirEntries = [];
    private int $dirIndex = 0;

    public static function register(CloudflareBindingsClient $client): void
    {
        self::$sharedClient = $client;
        if (in_array('vzr2', stream_get_wrappers(), true)) {
            stream_wrapper_unregister('vzr2');
        }
        stream_wrapper_register('vzr2', self::class);
    }

    private static function client(): CloudflareBindingsClient
    {
        return self::$sharedClient ??= new CloudflareBindingsClient();
    }

    private static function parseKey(string $path): string
    {
        $stripped = preg_replace('#^vzr2://#i', '', $path) ?? $path;
        return trim(str_replace('\\', '/', $stripped), '/');
    }

    private static function detectMimeType(string $key): string
    {
        $ext = strtolower(pathinfo($key, PATHINFO_EXTENSION));
        return match ($ext) {
            'pdf' => 'application/pdf',
            'xml', 'jats' => 'application/xml',
            'html', 'htm' => 'text/html; charset=utf-8',
            'css' => 'text/css; charset=utf-8',
            'js' => 'application/javascript; charset=utf-8',
            'json' => 'application/json',
            'csv' => 'text/csv; charset=utf-8',
            'png' => 'image/png',
            'jpg', 'jpeg' => 'image/jpeg',
            'webp' => 'image/webp',
            'avif' => 'image/avif',
            'svg' => 'image/svg+xml',
            'epub' => 'application/epub+zip',
            'zip' => 'application/zip',
            default => 'application/octet-stream',
        };
    }

    public function stream_open(string $path, string $mode, int $options, ?string &$opened_path): bool
    {
        $this->objectKey = self::parseKey($path);
        if ($this->objectKey === '') {
            return false;
        }

        $cleanMode = str_replace(['b', 't'], '', $mode);
        $this->writable = strpbrk($cleanMode, 'waxc+') !== false;
        $buffer = fopen('php://temp/maxmemory:8388608', 'w+b');
        if ($buffer === false) {
            return false;
        }
        $this->bufferStream = $buffer;

        if (str_starts_with($cleanMode, 'r') || str_starts_with($cleanMode, 'a') || str_starts_with($cleanMode, 'c')) {
            $existing = self::client()->r2Get($this->objectKey);
            if ($existing === null && str_starts_with($cleanMode, 'r')) {
                fclose($this->bufferStream);
                $this->bufferStream = null;
                return false;
            }
            if ($existing !== null) {
                fwrite($this->bufferStream, $existing);
                if (str_starts_with($cleanMode, 'a')) {
                    fseek($this->bufferStream, 0, SEEK_END);
                } else {
                    rewind($this->bufferStream);
                }
            }
        } elseif (str_starts_with($cleanMode, 'w') || str_starts_with($cleanMode, 'x')) {
            $this->dirty = true;
        }

        $opened_path = $path;
        return true;
    }

    public function stream_read(int $count): string|false
    {
        return $this->bufferStream ? fread($this->bufferStream, $count) : false;
    }

    public function stream_write(string $data): int
    {
        if (!$this->bufferStream || !$this->writable) {
            return 0;
        }
        $written = fwrite($this->bufferStream, $data);
        if ($written !== false && $written > 0) {
            $this->dirty = true;
        }
        return $written === false ? 0 : $written;
    }

    public function stream_eof(): bool
    {
        return !$this->bufferStream || feof($this->bufferStream);
    }

    public function stream_tell(): int
    {
        $pos = $this->bufferStream ? ftell($this->bufferStream) : 0;
        return $pos === false ? 0 : $pos;
    }

    public function stream_seek(int $offset, int $whence = SEEK_SET): bool
    {
        return $this->bufferStream !== null && fseek($this->bufferStream, $offset, $whence) === 0;
    }

    /**
     * @return array<int|string, int>|false
     */
    public function stream_stat(): array|false
    {
        return $this->bufferStream ? fstat($this->bufferStream) : false;
    }

    public function stream_flush(): bool
    {
        if (!$this->dirty || !$this->writable || !$this->bufferStream) {
            return true;
        }

        $pos = ftell($this->bufferStream);
        rewind($this->bufferStream);
        $contents = stream_get_contents($this->bufferStream);
        if ($pos !== false) {
            fseek($this->bufferStream, $pos);
        }
        if ($contents === false) {
            return false;
        }

        $ok = self::client()->r2Put($this->objectKey, $contents, self::detectMimeType($this->objectKey));
        if ($ok) {
            $this->dirty = false;
        }
        return $ok;
    }

    public function stream_close(): void
    {
        $this->stream_flush();
        if ($this->bufferStream) {
            fclose($this->bufferStream);
            $this->bufferStream = null;
        }
    }

    /**
     * @return array<int|string, int>|false
     */
    public function url_stat(string $path, int $flags): array|false
    {
        $key = self::parseKey($path);
        if ($key === '' || $key === 'private' || $key === 'public') {
            return self::buildStat(true, 0, time());
        }

        try {
            $head = self::client()->r2Head($key);
            if ($head !== null) {
                return self::buildStat(false, $head['size'], $head['uploaded']);
            }

            // Virtual directory detection for prefix paths inside R2
            $children = self::client()->r2List(rtrim($key, '/') . '/');
            if ($children !== []) {
                return self::buildStat(true, 0, time());
            }
        } catch (\Throwable) {
            return false;
        }

        return false;
    }

    public function unlink(string $path): bool
    {
        $key = self::parseKey($path);
        return $key !== '' && self::client()->r2Delete($key);
    }

    public function rename(string $path_from, string $path_to): bool
    {
        $fromKey = self::parseKey($path_from);
        $toKey = self::parseKey($path_to);
        if ($fromKey === '' || $toKey === '') {
            return false;
        }
        $body = self::client()->r2Get($fromKey);
        if ($body === null) {
            return false;
        }
        if (!self::client()->r2Put($toKey, $body, self::detectMimeType($toKey))) {
            return false;
        }
        return self::client()->r2Delete($fromKey);
    }

    public function mkdir(string $path, int $mode, int $options): bool
    {
        // R2 is a flat object keyspace; directories exist implicitly by prefix.
        return true;
    }

    public function rmdir(string $path, int $options): bool
    {
        return true;
    }

    public function dir_opendir(string $path, int $options): bool
    {
        $prefix = rtrim(self::parseKey($path), '/');
        $prefixWithSlash = $prefix === '' ? '' : $prefix . '/';
        $objects = self::client()->r2List($prefixWithSlash);

        $seen = [];
        foreach ($objects as $obj) {
            $rel = substr($obj['key'], strlen($prefixWithSlash));
            if ($rel === '' || $rel === false) {
                continue;
            }
            $firstSegment = explode('/', $rel)[0];
            $seen[$firstSegment] = true;
        }

        $this->dirEntries = array_keys($seen);
        $this->dirIndex = 0;
        return true;
    }

    public function dir_readdir(): string|false
    {
        if (!isset($this->dirEntries[$this->dirIndex])) {
            return false;
        }
        return $this->dirEntries[$this->dirIndex++];
    }

    public function dir_rewinddir(): bool
    {
        $this->dirIndex = 0;
        return true;
    }

    public function dir_closedir(): bool
    {
        $this->dirEntries = [];
        $this->dirIndex = 0;
        return true;
    }

    /**
     * @return array<int|string, int>
     */
    private static function buildStat(bool $isDir, int $size, int $mtime): array
    {
        $mode = $isDir ? (0040000 | 0775) : (0100000 | 0664);
        $assoc = [
            'dev' => 0,
            'ino' => 0,
            'mode' => $mode,
            'nlink' => 1,
            'uid' => 0,
            'gid' => 0,
            'rdev' => 0,
            'size' => $size,
            'atime' => $mtime,
            'mtime' => $mtime,
            'ctime' => $mtime,
            'blksize' => 4096,
            'blocks' => (int) ceil($size / 512),
        ];
        return array_merge(array_values($assoc), $assoc);
    }
}
