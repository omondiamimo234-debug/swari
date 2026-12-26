<?php
define('SWARIBET_API_ENTRYPOINT', true);
require_once __DIR__ . '/../firebase/_bootstrap.php';

/**
 * Validates that a candidate IP string is a real public IPv4/IPv6 address.
 * Never accepts private LAN, loopback, link-local, or reserved ranges, and never
 * reads visitor browser IP headers (REMOTE_ADDR / X-Forwarded-For / CF-Connecting-IP).
 */
function swaribet_is_valid_public_ip($value)
{
    $clean = trim((string) $value);
    if ($clean === '' || strlen($clean) > 64) {
        return false;
    }
    if (filter_var($clean, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) === false) {
        return false;
    }
    return true;
}

/**
 * Sanitizes low-level network error strings before returning them in admin JSON.
 */
function swaribet_sanitize_probe_error($rawErr, $statusCode)
{
    $msg = trim(preg_replace('/\s+/', ' ', (string) $rawErr));
    $msg = preg_replace('/\/[^\s]+\.php/i', '[server-script]', $msg);
    if ($msg === '') {
        return $statusCode > 0 ? 'HTTP ' . (int) $statusCode : 'Connection failed or timed out';
    }
    return substr($msg, 0, 140);
}

$admin = swaribet_require_admin();
$method = isset($_SERVER['REQUEST_METHOD']) ? strtoupper((string) $_SERVER['REQUEST_METHOD']) : 'GET';
if ($method !== 'GET') {
    swaribet_send_json(405, array(
        'ok' => false,
        'error' => 'Method not allowed. Use GET.',
    ));
}

$forceRefresh = isset($_GET['refresh']) && in_array(strtolower((string) $_GET['refresh']), array('1', 'true', 'yes'), true);
$cacheFile = 'outbound-ip.vault.php';
$ttlSec = 300; // 5-minute cache to avoid hammering IP services while still letting Refresh bypass

$hasCurl = function_exists('curl_init');
$allowUrlFopen = filter_var((string) @ini_get('allow_url_fopen'), FILTER_VALIDATE_BOOLEAN);
$hasOpenSsl = extension_loaded('openssl');

$capabilities = array(
    'curl' => $hasCurl,
    'allowUrlFopen' => $allowUrlFopen,
    'openssl' => $hasOpenSsl,
);

if (!$forceRefresh) {
    $cached = swaribet_read_vault_json($cacheFile);
    if (
        is_array($cached) &&
        !empty($cached['ip']) &&
        swaribet_is_valid_public_ip((string) $cached['ip']) &&
        isset($cached['checkedAtTs']) &&
        (time() - (int) $cached['checkedAtTs']) < $ttlSec
    ) {
        swaribet_send_json(200, array(
            'ok' => true,
            'ip' => (string) $cached['ip'],
            'source' => isset($cached['source']) ? (string) $cached['source'] : 'cache',
            'runtime' => 'infinityfree_php',
            'outboundPermitted' => true,
            'cached' => true,
            'checkedAtIso' => isset($cached['checkedAtIso']) ? (string) $cached['checkedAtIso'] : gmdate('c'),
            'sharedHostingNotice' => 'Detected via InfinityFree PHP outbound request. Note: free shared hosting IPs can rotate and InfinityFree may still block payment provider connections; a separate Node.js backend with a static outbound IP is recommended for live SasaPay.',
            'capabilities' => $capabilities,
        ));
    }
}

if (!$hasCurl && !$allowUrlFopen) {
    $checkedAtIso = gmdate('c');
    swaribet_send_json(502, array(
        'ok' => false,
        'ip' => '',
        'source' => 'blocked',
        'runtime' => 'infinityfree_php',
        'outboundPermitted' => false,
        'requiresSeparateBackend' => true,
        'checkedAtIso' => $checkedAtIso,
        'capabilities' => $capabilities,
        'attempts' => array(),
        'error' => 'InfinityFree PHP disabled both cURL (curl_init) and HTTP wrappers (allow_url_fopen=Off), so server outbound IP detection cannot run here. Deploy the SWARIBET Node.js backend on a host with outbound HTTPS access and a stable outbound IP, then set VITE_API_BASE_URL.',
    ));
}

// Strict hardcoded allowlist of trusted HTTPS public IP detection services (no user-supplied URLs)
$probes = array(
    array(
        'name' => 'ipify',
        'url' => 'https://api.ipify.org?format=json',
        'kind' => 'json',
    ),
    array(
        'name' => 'ipify64',
        'url' => 'https://api64.ipify.org?format=json',
        'kind' => 'json',
    ),
    array(
        'name' => 'checkip',
        'url' => 'https://checkip.amazonaws.com/',
        'kind' => 'text',
    ),
    array(
        'name' => 'icanhazip',
        'url' => 'https://icanhazip.com/',
        'kind' => 'text',
    ),
    array(
        'name' => 'ifconfig',
        'url' => 'https://ifconfig.me/ip',
        'kind' => 'text',
    ),
);

$attempts = array();

foreach ($probes as $probe) {
    $resp = swaribet_http_request(
        $probe['url'],
        'GET',
        array(
            'Accept: application/json, text/plain',
            'User-Agent: SwariBet-Outbound-IP-Check/1.0',
        ),
        null,
        5
    );

    $candidate = '';
    if (!empty($resp['ok']) && $resp['status'] >= 200 && $resp['status'] < 300) {
        if ($probe['kind'] === 'json') {
            $decoded = @json_decode((string) $resp['body'], true);
            if (is_array($decoded) && isset($decoded['ip'])) {
                $candidate = trim((string) $decoded['ip']);
            }
        } else {
            $candidate = trim((string) $resp['body']);
        }
    }

    if (swaribet_is_valid_public_ip($candidate)) {
        $checkedAtTs = time();
        $checkedAtIso = gmdate('c', $checkedAtTs);
        swaribet_write_vault_json($cacheFile, array(
            'ip' => $candidate,
            'source' => $probe['name'],
            'checkedAtTs' => $checkedAtTs,
            'checkedAtIso' => $checkedAtIso,
            'checkedBy' => !empty($admin['email']) ? (string) $admin['email'] : (string) $admin['uid'],
        ));

        swaribet_send_json(200, array(
            'ok' => true,
            'ip' => $candidate,
            'source' => $probe['name'],
            'runtime' => 'infinityfree_php',
            'outboundPermitted' => true,
            'cached' => false,
            'checkedAtIso' => $checkedAtIso,
            'sharedHostingNotice' => 'Detected via InfinityFree PHP outbound request (' . $probe['name'] . '). Free shared hosting IPs may rotate and payment gateways may still fail if outbound API calls are rate-limited or differ across web workers — a separate Node.js backend with a static outbound IP is recommended for production SasaPay.',
            'capabilities' => $capabilities,
        ));
    }

    $reason = !empty($resp['ok']) && $resp['status'] >= 200 && $resp['status'] < 300
        ? 'Response did not contain a valid public IP literal'
        : swaribet_sanitize_probe_error(isset($resp['error']) ? $resp['error'] : '', isset($resp['status']) ? $resp['status'] : 0);

    $attempts[] = array(
        'service' => $probe['name'],
        'status' => isset($resp['status']) ? (int) $resp['status'] : 0,
        'reason' => $reason,
    );
}

$summaryParts = array();
foreach (array_slice($attempts, 0, 3) as $a) {
    $summaryParts[] = $a['service'] . ': ' . $a['reason'];
}
$detailSummary = implode('; ', $summaryParts);

swaribet_send_json(502, array(
    'ok' => false,
    'ip' => '',
    'source' => 'blocked',
    'runtime' => 'infinityfree_php',
    'outboundPermitted' => false,
    'requiresSeparateBackend' => true,
    'checkedAtIso' => gmdate('c'),
    'capabilities' => $capabilities,
    'attempts' => $attempts,
    'error' => 'InfinityFree PHP hosting blocked or failed all outbound HTTPS IP checks (' . ($detailSummary !== '' ? $detailSummary : 'no permitted outbound route') . '). A separate Node.js backend with permitted outbound HTTPS requests and a stable outbound IP is required for SasaPay IP whitelisting and live API calls.',
));
