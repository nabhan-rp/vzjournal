<?php

declare(strict_types=1);

/**
 * Zero-secret sendmail drop-in bridge for OJS 3.6 inside Cloudflare Containers.
 *
 * Reads an RFC 2822 / MIME message from STDIN (invoked by Symfony Mailer / PHPMailer
 * via `/usr/local/bin/vz-sendmail -t`) and dispatches it over the intercepted
 * `http://cf-bindings.internal/email/send` ResourceGateway to Brevo v3 API.
 */

require_once __DIR__ . '/CloudflareBindingsClient.php';

use VzJournal\Serverless\CloudflareBindingsClient;

/**
 * Unfold RFC 2822 headers into lowercase-keyed map.
 *
 * @return array<string, string>
 */
function vzParseHeaders(string $rawHeaders): array
{
    $unfolded = preg_replace("/\r?\n[ \t]+/", ' ', $rawHeaders) ?? $rawHeaders;
    $lines = preg_split("/\r?\n/", $unfolded) ?: [];
    $headers = [];
    foreach ($lines as $line) {
        $colon = strpos($line, ':');
        if ($colon === false) {
            continue;
        }
        $name = strtolower(trim(substr($line, 0, $colon)));
        $value = trim(substr($line, $colon + 1));
        if ($name === '') {
            continue;
        }
        if (isset($headers[$name])) {
            $headers[$name] .= ', ' . $value;
        } else {
            $headers[$name] = $value;
        }
    }
    return $headers;
}

function vzDecodeMimeHeader(string $value): string
{
    $value = trim($value);
    if ($value === '') {
        return '';
    }
    if (function_exists('mb_decode_mimeheader')) {
        $decoded = @mb_decode_mimeheader($value);
        if (is_string($decoded) && $decoded !== '') {
            return $decoded;
        }
    }
    if (function_exists('iconv_mime_decode')) {
        $decoded = @iconv_mime_decode($value, ICONV_MIME_DECODE_CONTINUE_ON_ERROR, 'UTF-8');
        if (is_string($decoded) && $decoded !== '') {
            return $decoded;
        }
    }
    return $value;
}

/**
 * Split comma-separated recipient headers while respecting quoted display names.
 *
 * @return array<int, string>
 */
function vzSplitAddressList(string $raw): array
{
    $raw = trim($raw);
    if ($raw === '') {
        return [];
    }
    $results = [];
    $buffer = '';
    $inQuotes = false;
    $angleDepth = 0;
    $len = strlen($raw);

    for ($i = 0; $i < $len; $i++) {
        $ch = $raw[$i];
        if ($ch === '"' && ($i === 0 || $raw[$i - 1] !== '\\')) {
            $inQuotes = !$inQuotes;
        } elseif (!$inQuotes) {
            if ($ch === '<') {
                $angleDepth++;
            } elseif ($ch === '>' && $angleDepth > 0) {
                $angleDepth--;
            } elseif ($ch === ',' && $angleDepth === 0) {
                $addr = trim(vzDecodeMimeHeader($buffer));
                if ($addr !== '') {
                    $results[] = $addr;
                }
                $buffer = '';
                continue;
            }
        }
        $buffer .= $ch;
    }

    $last = trim(vzDecodeMimeHeader($buffer));
    if ($last !== '') {
        $results[] = $last;
    }
    return $results;
}

function vzDecodeTransferEncoding(string $body, string $encoding): string
{
    $enc = strtolower(trim($encoding));
    if ($enc === 'base64') {
        $decoded = base64_decode(preg_replace('/\s+/', '', $body) ?? '', true);
        return $decoded !== false ? $decoded : $body;
    }
    if ($enc === 'quoted-printable') {
        return quoted_printable_decode($body);
    }
    return $body;
}

/**
 * Recursively extract plain text, HTML, and base64 attachments from MIME entity.
 *
 * @param array{text: string, html: string, attachments: array<int, array{name: string, content: string}>} $acc
 */
function vzExtractMimeParts(array $headers, string $body, array &$acc): void
{
    $contentTypeHeader = $headers['content-type'] ?? 'text/plain; charset=UTF-8';
    $mimeType = 'text/plain';
    if (preg_match('/^\s*([^;\s]+)/', $contentTypeHeader, $m)) {
        $mimeType = strtolower(trim($m[1]));
    }

    if (str_starts_with($mimeType, 'multipart/')) {
        if (preg_match('/boundary=(?:"([^"]+)"|([^\s;]+))/i', $contentTypeHeader, $bm)) {
            $boundary = $bm[1] !== '' ? $bm[1] : ($bm[2] ?? '');
            if ($boundary !== '') {
                $delim = '--' . $boundary;
                $segments = explode($delim, $body);
                foreach ($segments as $segment) {
                    $trimmed = ltrim($segment, "\r\n");
                    if ($trimmed === '' || str_starts_with($segment, '--')) {
                        continue;
                    }
                    $partSplit = preg_split("/\r?\n\r?\n/", $trimmed, 2);
                    if (!$partSplit || count($partSplit) < 2) {
                        continue;
                    }
                    $partHeaders = vzParseHeaders($partSplit[0]);
                    $partBody = rtrim($partSplit[1], "\r\n");
                    vzExtractMimeParts($partHeaders, $partBody, $acc);
                }
                return;
            }
        }
    }

    $encoding = $headers['content-transfer-encoding'] ?? '8bit';
    $decodedBody = vzDecodeTransferEncoding($body, $encoding);
    $disposition = strtolower($headers['content-disposition'] ?? '');

    $filename = '';
    if (preg_match('/filename\*?=(?:UTF-8\'\')?(?:"([^"]+)"|([^\s;]+))/i', $disposition, $fm)) {
        $filename = rawurldecode(vzDecodeMimeHeader($fm[1] !== '' ? $fm[1] : ($fm[2] ?? '')));
    } elseif (preg_match('/name=(?:"([^"]+)"|([^\s;]+))/i', $contentTypeHeader, $nm)) {
        $filename = rawurldecode(vzDecodeMimeHeader($nm[1] !== '' ? $nm[1] : ($nm[2] ?? '')));
    }

    $isAttachment = str_starts_with($disposition, 'attachment') ||
        ($filename !== '' && !in_array($mimeType, ['text/plain', 'text/html'], true));

    if ($isAttachment && $filename !== '') {
        $acc['attachments'][] = [
            'name' => $filename,
            'content' => base64_encode($decodedBody),
        ];
        return;
    }

    if ($mimeType === 'text/html') {
        $acc['html'] = $acc['html'] === '' ? $decodedBody : ($acc['html'] . "\n" . $decodedBody);
    } else {
        $acc['text'] = $acc['text'] === '' ? $decodedBody : ($acc['text'] . "\n" . $decodedBody);
    }
}

$rawInput = stream_get_contents(STDIN);
if (!is_string($rawInput) || trim($rawInput) === '') {
    fwrite(STDERR, "vz-sendmail: empty message received on STDIN.\n");
    exit(1);
}

$split = preg_split("/\r?\n\r?\n/", $rawInput, 2);
$rawHeaders = $split[0] ?? '';
$rawBody = $split[1] ?? '';

$headers = vzParseHeaders($rawHeaders);
$parts = ['text' => '', 'html' => '', 'attachments' => []];
vzExtractMimeParts($headers, $rawBody, $parts);

$toList = vzSplitAddressList($headers['to'] ?? '');
$ccList = vzSplitAddressList($headers['cc'] ?? '');
$bccList = vzSplitAddressList($headers['bcc'] ?? '');

// Fallback: collect positional recipient args when `-t` is not used
foreach (array_slice($argv, 1) as $arg) {
    if ($arg === '' || str_starts_with($arg, '-')) {
        continue;
    }
    if (str_contains($arg, '@')) {
        $toList[] = $arg;
    }
}

$toList = array_values(array_unique(array_filter($toList)));
if ($toList === []) {
    fwrite(STDERR, "vz-sendmail: no recipient address found in headers or CLI arguments.\n");
    exit(1);
}

$defaultFrom = (string) (getenv('OJS_EMAIL_FROM') ?: 'noreply@imy.li');
$defaultName = (string) (getenv('OJS_EMAIL_FROM_NAME') ?: 'VZ Journal');
$fromHeader = isset($headers['from']) ? vzDecodeMimeHeader($headers['from']) : '';
$replyToHeader = isset($headers['reply-to']) ? vzDecodeMimeHeader($headers['reply-to']) : '';
$subject = vzDecodeMimeHeader($headers['subject'] ?? '(No Subject)');

$payload = [
    'from' => $fromHeader !== '' ? $fromHeader : "{$defaultName} <{$defaultFrom}>",
    'fromName' => $defaultName,
    'to' => $toList,
    'subject' => $subject,
];

if ($ccList !== []) {
    $payload['cc'] = $ccList;
}
if ($bccList !== []) {
    $payload['bcc'] = $bccList;
}
if ($replyToHeader !== '') {
    $payload['replyTo'] = $replyToHeader;
}
if (!empty($headers['message-id'])) {
    $payload['messageId'] = trim($headers['message-id']);
}
if ($parts['text'] !== '') {
    $payload['text'] = $parts['text'];
}
if ($parts['html'] !== '') {
    $payload['html'] = $parts['html'];
}
if ($parts['attachments'] !== []) {
    $payload['attachments'] = $parts['attachments'];
}

try {
    $client = new CloudflareBindingsClient();
    $ok = $client->sendEmail($payload);
    if (!$ok) {
        fwrite(STDERR, "vz-sendmail: ResourceGateway failed to deliver email via Brevo.\n");
        exit(1);
    }
    exit(0);
} catch (\Throwable $e) {
    fwrite(STDERR, 'vz-sendmail: ' . $e->getMessage() . "\n");
    exit(1);
}
