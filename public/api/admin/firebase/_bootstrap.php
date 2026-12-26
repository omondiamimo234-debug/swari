<?php
/**
 * SWARIBET InfinityFree PHP Core Bootstrap for Firebase Configuration Management
 *
 * Security invariants:
 * - Always emits application/json for all success, error, warning, and fatal states.
 * - Verifies Firebase ID token (RS256) against Google's X.509 certificates.
 * - Enforces verified Google Sign-In for admin email amivoncompanyltd@gmail.com.
 * - Stores service-account JSON & secrets exclusively server-side (prefers outside
 *   web root when permitted by open_basedir, otherwise .htaccess-locked /private/firebase).
 * - Never echoes private_key or raw service-account JSON to browsers or HTML.
 */

if (
    !defined('SWARIBET_API_ENTRYPOINT') &&
    isset($_SERVER['SCRIPT_FILENAME']) &&
    basename((string) $_SERVER['SCRIPT_FILENAME']) === '_bootstrap.php'
) {
    http_response_code(403);
    header('Content-Type: application/json; charset=UTF-8');
    header('Cache-Control: no-store');
    echo json_encode(array('ok' => false, 'error' => 'Direct access to internal bootstrap is forbidden.'));
    exit;
}

define('SWARIBET_ADMIN_EMAIL', 'amivoncompanyltd@gmail.com');
define('SWARIBET_DEFAULT_PROJECT_ID', 'gen-lang-client-0944318272');
define('SWARIBET_DEFAULT_AUTH_DOMAIN', 'gen-lang-client-0944318272.firebaseapp.com');
define('SWARIBET_DEFAULT_DATABASE_ID', 'ai-studio-8ca8d73f-d019-4a23-bafc-1364be878146');
define('SWARIBET_DEFAULT_STORAGE_BUCKET', 'gen-lang-client-0944318272.firebasestorage.app');
define('SWARIBET_DEFAULT_MESSAGING_SENDER_ID', '1007381340996');
define('SWARIBET_DEFAULT_APP_ID', '1:1007381340996:web:2426f173eb9b5217b82d11');
define('SWARIBET_MAX_SERVICE_ACCOUNT_BYTES', 32768);
define('SWARIBET_GOOGLE_CERTS_URL', 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com');

@ini_set('display_errors', '0');
@ini_set('html_errors', '0');
if (!ob_get_level()) {
    ob_start();
}

$GLOBALS['swaribet_json_sent'] = false;

function swaribet_send_cors_and_security_headers()
{
    if (headers_sent()) {
        return;
    }
    header('Content-Type: application/json; charset=UTF-8');
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    header('Pragma: no-cache');
    header('X-Content-Type-Options: nosniff');
    header('X-Robots-Tag: noindex, nofollow');

    $origin = isset($_SERVER['HTTP_ORIGIN']) ? trim((string) $_SERVER['HTTP_ORIGIN']) : '';
    if ($origin !== '') {
        $allowedExact = array(
            'https://swaribet.shop',
            'https://www.swaribet.shop',
            'https://swaribet.gt.tc',
            'https://www.swaribet.gt.tc',
        );
        $allowed = in_array(strtolower($origin), $allowedExact, true);
        if (!$allowed && preg_match('#^https?://(localhost|127\.0\.0\.1)(:\d+)?$#i', $origin)) {
            $allowed = true;
        }
        if ($allowed) {
            header('Access-Control-Allow-Origin: ' . $origin);
            header('Access-Control-Allow-Credentials: true');
            header('Vary: Origin');
        }
    }
    header('Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Firebase-Auth, Cache-Control, Pragma, Accept');
}

function swaribet_send_json($statusCode, $payload)
{
    if ($GLOBALS['swaribet_json_sent']) {
        return;
    }
    $GLOBALS['swaribet_json_sent'] = true;

    while (ob_get_level() > 0) {
        @ob_end_clean();
    }

    http_response_code((int) $statusCode);
    swaribet_send_cors_and_security_headers();
    $encoded = json_encode($payload, JSON_UNESCAPED_SLASHES);
    if ($encoded === false) {
        $encoded = '{"ok":false,"error":"Failed to encode JSON response."}';
    }
    echo $encoded;
    exit;
}

set_error_handler(function ($severity, $message, $file, $line) {
    if (!(error_reporting() & $severity)) {
        return true;
    }
    // Suppress non-fatal notices/warnings from triggering HTML output; promote fatal-class errors cleanly.
    if ($severity === E_USER_ERROR || $severity === E_RECOVERABLE_ERROR) {
        throw new ErrorException((string) $message, 0, $severity, (string) $file, (int) $line);
    }
    return true;
});

set_exception_handler(function ($ex) {
    $msg = $ex instanceof Throwable ? $ex->getMessage() : 'Unexpected PHP server error.';
    swaribet_send_json(500, array(
        'ok' => false,
        'error' => substr((string) $msg, 0, 200),
    ));
});

register_shutdown_function(function () {
    if ($GLOBALS['swaribet_json_sent']) {
        return;
    }
    $err = error_get_last();
    if ($err && in_array($err['type'], array(E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR, E_USER_ERROR), true)) {
        $GLOBALS['swaribet_json_sent'] = false;
        swaribet_send_json(500, array(
            'ok' => false,
            'error' => 'Server execution error: ' . substr((string) $err['message'], 0, 160),
        ));
    }
});

swaribet_send_cors_and_security_headers();

if (isset($_SERVER['REQUEST_METHOD']) && strtoupper((string) $_SERVER['REQUEST_METHOD']) === 'OPTIONS') {
    while (ob_get_level() > 0) {
        @ob_end_clean();
    }
    http_response_code(204);
    exit;
}

function swaribet_detect_web_root()
{
    $docRoot = isset($_SERVER['DOCUMENT_ROOT']) ? trim((string) $_SERVER['DOCUMENT_ROOT']) : '';
    if ($docRoot !== '' && @is_dir($docRoot)) {
        $real = @realpath($docRoot);
        if ($real !== false) {
            return rtrim($real, "/\\");
        }
    }
    // Fallback relative to /api/admin/firebase/_bootstrap.php -> three levels up is htdocs/
    $rel = @realpath(__DIR__ . '/../../..');
    if ($rel !== false) {
        return rtrim($rel, "/\\");
    }
    return dirname(dirname(dirname(__DIR__)));
}

function swaribet_is_path_allowed_by_open_basedir($candidatePath)
{
    $ob = (string) @ini_get('open_basedir');
    if ($ob === '') {
        return true;
    }
    $sep = DIRECTORY_SEPARATOR === '\\' ? ';' : ':';
    $roots = explode($sep, $ob);
    $normTarget = str_replace('\\', '/', $candidatePath);
    foreach ($roots as $root) {
        $cleanRoot = rtrim(str_replace('\\', '/', trim($root)), '/');
        if ($cleanRoot === '') {
            continue;
        }
        if ($normTarget === $cleanRoot || strpos($normTarget, $cleanRoot . '/') === 0) {
            return true;
        }
    }
    return false;
}

function swaribet_ensure_dir_writable($dirPath)
{
    if (!swaribet_is_path_allowed_by_open_basedir($dirPath)) {
        return false;
    }
    if (!@is_dir($dirPath)) {
        if (!@mkdir($dirPath, 0700, true) && !@is_dir($dirPath)) {
            return false;
        }
    }
    @chmod($dirPath, 0700);
    $probe = $dirPath . '/.write_probe_' . @getmypid();
    $ok = @file_put_contents($probe, '1', LOCK_EX) !== false;
    if ($ok) {
        @unlink($probe);
    }
    return $ok;
}

function swaribet_ensure_private_htaccess($dirPath)
{
    $htaccessPath = $dirPath . '/.htaccess';
    $htaccessBody = "Options -Indexes\n\n<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n\n<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n\n<IfModule mod_rewrite.c>\n  RewriteEngine On\n  RewriteRule ^ - [F,L]\n</IfModule>\n";
    if (!@file_exists($htaccessPath)) {
        @file_put_contents($htaccessPath, $htaccessBody, LOCK_EX);
        @chmod($htaccessPath, 0644);
    }
    $indexPath = $dirPath . '/index.php';
    if (!@file_exists($indexPath)) {
        @file_put_contents(
            $indexPath,
            "<?php\nhttp_response_code(403);\nheader('Content-Type: application/json; charset=UTF-8');\necho '{\"ok\":false,\"error\":\"Forbidden\"}';\nexit;\n",
            LOCK_EX
        );
        @chmod($indexPath, 0644);
    }
}

function swaribet_resolve_storage_info()
{
    static $cached = null;
    if ($cached !== null) {
        return $cached;
    }

    if (defined('SWARIBET_CUSTOM_STORAGE_DIR') && SWARIBET_CUSTOM_STORAGE_DIR !== '') {
        $custom = rtrim((string) SWARIBET_CUSTOM_STORAGE_DIR, "/\\");
        if (swaribet_ensure_dir_writable($custom)) {
            swaribet_ensure_private_htaccess($custom);
            $cached = array(
                'dir' => $custom,
                'location' => 'outside_web_root',
                'label' => 'Protected PHP server storage (custom private folder)',
            );
            return $cached;
        }
    }

    $webRoot = swaribet_detect_web_root();
    $parentDir = dirname($webRoot);
    if ($parentDir !== '' && $parentDir !== $webRoot) {
        $outsideCandidate = $parentDir . '/swaribet_private/firebase';
        if (swaribet_ensure_dir_writable($outsideCandidate)) {
            swaribet_ensure_private_htaccess($parentDir . '/swaribet_private');
            swaribet_ensure_private_htaccess($outsideCandidate);
            $cached = array(
                'dir' => $outsideCandidate,
                'location' => 'outside_web_root',
                'label' => 'Protected PHP storage outside web root',
            );
            return $cached;
        }
    }

    $privateParent = $webRoot . '/private';
    $insideCandidate = $privateParent . '/firebase';
    if (swaribet_ensure_dir_writable($insideCandidate)) {
        swaribet_ensure_private_htaccess($privateParent);
        swaribet_ensure_private_htaccess($insideCandidate);
        $cached = array(
            'dir' => $insideCandidate,
            'location' => 'protected_private_dir',
            'label' => 'Protected PHP storage (htdocs/private/.htaccess locked)',
        );
        return $cached;
    }

    throw new RuntimeException('Protected PHP storage directory is not writable. Check folder permissions (0755/0700) on htdocs/private/firebase.');
}

function swaribet_get_or_create_seal_key($storageDir)
{
    if (!function_exists('openssl_encrypt') || !function_exists('openssl_decrypt')) {
        return null;
    }
    $ciphers = @openssl_get_cipher_methods(true);
    if (!is_array($ciphers) || !in_array('aes-256-gcm', $ciphers, true)) {
        return null;
    }

    $keyFile = $storageDir . '/.server-seal.key.php';
    if (@file_exists($keyFile)) {
        $raw = (string) @file_get_contents($keyFile);
        $lines = explode("\n", trim($raw), 2);
        if (isset($lines[1])) {
            $decoded = @base64_decode(trim($lines[1]), true);
            if ($decoded !== false && strlen($decoded) === 32) {
                return $decoded;
            }
        }
    }

    $newKey = @random_bytes(32);
    if ($newKey === false || strlen($newKey) !== 32) {
        return null;
    }
    $guard = "<?php http_response_code(403); header('Content-Type: application/json'); echo '{\"ok\":false,\"error\":\"Forbidden\"}'; exit; ?>\n";
    if (@file_put_contents($keyFile, $guard . base64_encode($newKey) . "\n", LOCK_EX) !== false) {
        @chmod($keyFile, 0600);
        return $newKey;
    }
    return null;
}

function swaribet_write_vault_json($filename, $data)
{
    $safeName = basename((string) $filename);
    if (!preg_match('/^[a-z0-9._-]+$/i', $safeName)) {
        return false;
    }
    $info = swaribet_resolve_storage_info();
    $dir = $info['dir'];
    $fullPath = $dir . '/' . $safeName;

    $json = json_encode($data, JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    if ($json === false) {
        return false;
    }

    $payloadToStore = $json;
    $sealKey = swaribet_get_or_create_seal_key($dir);
    if ($sealKey !== null) {
        $iv = @random_bytes(12);
        if ($iv !== false && strlen($iv) === 12) {
            $tag = '';
            $cipherText = @openssl_encrypt($json, 'aes-256-gcm', $sealKey, OPENSSL_RAW_DATA, $iv, $tag);
            if ($cipherText !== false && $tag !== '') {
                $envelope = array(
                    'v' => 1,
                    'alg' => 'aes-256-gcm',
                    'iv' => base64_encode($iv),
                    'tag' => base64_encode($tag),
                    'ct' => base64_encode($cipherText),
                );
                $encodedEnv = json_encode($envelope, JSON_UNESCAPED_SLASHES);
                if ($encodedEnv !== false) {
                    $payloadToStore = $encodedEnv;
                }
            }
        }
    }

    $guard = "<?php http_response_code(403); header('Content-Type: application/json; charset=UTF-8'); echo '{\"ok\":false,\"error\":\"Forbidden\"}'; exit; ?>\n";
    $content = $guard . $payloadToStore . "\n";

    $fp = @fopen($fullPath, 'c+');
    if ($fp === false) {
        return false;
    }
    if (!@flock($fp, LOCK_EX)) {
        @fclose($fp);
        return false;
    }
    @ftruncate($fp, 0);
    @rewind($fp);
    $written = @fwrite($fp, $content);
    @fflush($fp);
    @flock($fp, LOCK_UN);
    @fclose($fp);
    @chmod($fullPath, 0600);
    return $written !== false;
}

function swaribet_read_vault_json($filename)
{
    $safeName = basename((string) $filename);
    if (!preg_match('/^[a-z0-9._-]+$/i', $safeName)) {
        return null;
    }
    $info = swaribet_resolve_storage_info();
    $dir = $info['dir'];
    $fullPath = $dir . '/' . $safeName;
    if (!@file_exists($fullPath) || !@is_readable($fullPath)) {
        return null;
    }
    $raw = @file_get_contents($fullPath);
    if ($raw === false || trim($raw) === '') {
        return null;
    }
    $lines = explode("\n", $raw, 2);
    $body = isset($lines[1]) ? trim($lines[1]) : trim($raw);
    if (strpos($body, '<?php') === 0) {
        return null;
    }

    $decoded = @json_decode($body, true);
    if (!is_array($decoded)) {
        return null;
    }

    if (
        isset($decoded['alg']) &&
        $decoded['alg'] === 'aes-256-gcm' &&
        isset($decoded['iv'], $decoded['tag'], $decoded['ct'])
    ) {
        $sealKey = swaribet_get_or_create_seal_key($dir);
        if ($sealKey === null) {
            return null;
        }
        $iv = @base64_decode((string) $decoded['iv'], true);
        $tag = @base64_decode((string) $decoded['tag'], true);
        $ct = @base64_decode((string) $decoded['ct'], true);
        if ($iv === false || $tag === false || $ct === false) {
            return null;
        }
        $plain = @openssl_decrypt($ct, 'aes-256-gcm', $sealKey, OPENSSL_RAW_DATA, $iv, $tag);
        if ($plain === false) {
            return null;
        }
        $inner = @json_decode($plain, true);
        return is_array($inner) ? $inner : null;
    }

    return $decoded;
}

function swaribet_delete_vault_file($filename)
{
    $safeName = basename((string) $filename);
    if (!preg_match('/^[a-z0-9._-]+$/i', $safeName)) {
        return false;
    }
    $info = swaribet_resolve_storage_info();
    $fullPath = $info['dir'] . '/' . $safeName;
    if (@file_exists($fullPath)) {
        return @unlink($fullPath);
    }
    return true;
}

function swaribet_base64url_decode($input)
{
    $str = strtr((string) $input, '-_', '+/');
    $rem = strlen($str) % 4;
    if ($rem !== 0) {
        $str .= str_repeat('=', 4 - $rem);
    }
    return @base64_decode($str, true);
}

function swaribet_base64url_encode($input)
{
    return rtrim(strtr(base64_encode((string) $input), '+/', '-_'), '=');
}

function swaribet_http_request($url, $method = 'GET', $headers = array(), $body = null, $timeoutSec = 8)
{
    if (function_exists('curl_init')) {
        $ch = @curl_init($url);
        if ($ch !== false) {
            $respHeaders = array();
            @curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            @curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $method);
            @curl_setopt($ch, CURLOPT_TIMEOUT, $timeoutSec);
            @curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, min(5, $timeoutSec));
            @curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
            @curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 2);
            @curl_setopt($ch, CURLOPT_FOLLOWLOCATION, false);
            @curl_setopt($ch, CURLOPT_HEADERFUNCTION, function ($curl, $headerLine) use (&$respHeaders) {
                $len = strlen($headerLine);
                $parts = explode(':', $headerLine, 2);
                if (count($parts) === 2) {
                    $respHeaders[strtolower(trim($parts[0]))] = trim($parts[1]);
                }
                return $len;
            });
            if (!empty($headers)) {
                @curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
            }
            if ($body !== null) {
                @curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
            }
            $respBody = @curl_exec($ch);
            $status = (int) @curl_getinfo($ch, CURLINFO_HTTP_CODE);
            $curlErr = @curl_error($ch);
            @curl_close($ch);
            return array(
                'ok' => ($respBody !== false && $status > 0),
                'status' => $status,
                'headers' => $respHeaders,
                'body' => $respBody !== false ? (string) $respBody : '',
                'error' => $curlErr,
            );
        }
    }

    // Stream fallback when cURL extension is unavailable
    $headerStr = implode("\r\n", $headers);
    $ctx = @stream_context_create(array(
        'http' => array(
            'method' => $method,
            'header' => $headerStr,
            'content' => $body !== null ? $body : '',
            'timeout' => $timeoutSec,
            'ignore_errors' => true,
        ),
        'ssl' => array(
            'verify_peer' => true,
            'verify_peer_name' => true,
        ),
    ));
    $respBody = @file_get_contents($url, false, $ctx);
    $status = 0;
    $respHeaders = array();
    if (isset($http_response_header) && is_array($http_response_header)) {
        foreach ($http_response_header as $hLine) {
            if (preg_match('#^HTTP/\S+\s+(\d{3})#', $hLine, $m)) {
                $status = (int) $m[1];
            } else {
                $parts = explode(':', $hLine, 2);
                if (count($parts) === 2) {
                    $respHeaders[strtolower(trim($parts[0]))] = trim($parts[1]);
                }
            }
        }
    }
    return array(
        'ok' => ($respBody !== false && $status > 0),
        'status' => $status,
        'headers' => $respHeaders,
        'body' => $respBody !== false ? (string) $respBody : '',
        'error' => $respBody === false ? 'HTTP stream request failed.' : '',
    );
}

function swaribet_get_google_public_certs($forceRefresh = false)
{
    if (defined('SWARIBET_TEST_CERT_MAP_JSON')) {
        $testCerts = @json_decode((string) SWARIBET_TEST_CERT_MAP_JSON, true);
        if (is_array($testCerts)) {
            return $testCerts;
        }
    }

    $cacheFile = 'google-x509-certs.vault.php';
    if (!$forceRefresh) {
        $cached = swaribet_read_vault_json($cacheFile);
        if (is_array($cached) && isset($cached['certs'], $cached['expiresAt']) && is_array($cached['certs']) && (int) $cached['expiresAt'] > time()) {
            return $cached['certs'];
        }
    }

    $resp = swaribet_http_request(SWARIBET_GOOGLE_CERTS_URL, 'GET', array('Accept: application/json'), null, 8);
    if (!$resp['ok'] || $resp['status'] < 200 || $resp['status'] >= 300) {
        throw new RuntimeException('Could not fetch Google public signing certificates.');
    }
    $certs = @json_decode($resp['body'], true);
    if (!is_array($certs) || empty($certs)) {
        throw new RuntimeException('Invalid Google signing certificate payload.');
    }

    $maxAge = 3600;
    if (isset($resp['headers']['cache-control']) && preg_match('/max-age=(\d+)/i', $resp['headers']['cache-control'], $m)) {
        $maxAge = max(60, min(86400, (int) $m[1]));
    }
    swaribet_write_vault_json($cacheFile, array(
        'certs' => $certs,
        'expiresAt' => time() + $maxAge,
    ));
    return $certs;
}

function swaribet_extract_bearer_token()
{
    $candidates = array();
    if (!empty($_SERVER['HTTP_AUTHORIZATION'])) {
        $candidates[] = (string) $_SERVER['HTTP_AUTHORIZATION'];
    }
    if (!empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
        $candidates[] = (string) $_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
    }
    if (function_exists('apache_request_headers')) {
        $hdrs = @apache_request_headers();
        if (is_array($hdrs)) {
            foreach ($hdrs as $k => $v) {
                $lk = strtolower((string) $k);
                if ($lk === 'authorization' || $lk === 'x-firebase-auth') {
                    $candidates[] = (string) $v;
                }
            }
        }
    }
    if (!empty($_SERVER['HTTP_X_FIREBASE_AUTH'])) {
        $candidates[] = (string) $_SERVER['HTTP_X_FIREBASE_AUTH'];
    }

    foreach ($candidates as $raw) {
        $trimmed = trim($raw);
        if (stripos($trimmed, 'Bearer ') === 0) {
            $token = trim(substr($trimmed, 7));
            if ($token !== '') {
                return $token;
            }
        }
    }
    return '';
}

function swaribet_get_allowed_project_ids()
{
    $ids = array(SWARIBET_DEFAULT_PROJECT_ID);
    $stored = swaribet_read_vault_json('firebase-env.vault.php');
    if (is_array($stored) && !empty($stored['projectId']) && preg_match('/^[a-z0-9][a-z0-9-]{3,64}$/', (string) $stored['projectId'])) {
        $p = (string) $stored['projectId'];
        if (!in_array($p, $ids, true)) {
            $ids[] = $p;
        }
    }
    return $ids;
}

function swaribet_verify_firebase_id_token($token)
{
    if (!function_exists('openssl_verify') || !function_exists('openssl_pkey_get_public')) {
        throw new RuntimeException('PHP OpenSSL extension is required for Firebase token verification.');
    }
    $parts = explode('.', (string) $token);
    if (count($parts) !== 3) {
        throw new RuntimeException('Invalid Firebase token format.');
    }
    list($headerB64, $payloadB64, $sigB64) = $parts;

    $headerJson = swaribet_base64url_decode($headerB64);
    $payloadJson = swaribet_base64url_decode($payloadB64);
    $sigBytes = swaribet_base64url_decode($sigB64);
    if ($headerJson === false || $payloadJson === false || $sigBytes === false || $sigBytes === '') {
        throw new RuntimeException('Malformed Firebase token encoding.');
    }

    $header = @json_decode($headerJson, true);
    $payload = @json_decode($payloadJson, true);
    if (!is_array($header) || !is_array($payload)) {
        throw new RuntimeException('Malformed Firebase token JSON.');
    }

    if (!isset($header['alg']) || $header['alg'] !== 'RS256' || empty($header['kid'])) {
        throw new RuntimeException('Unsupported Firebase token algorithm or missing key ID.');
    }
    $kid = (string) $header['kid'];

    $aud = isset($payload['aud']) ? (string) $payload['aud'] : '';
    $allowedAuds = swaribet_get_allowed_project_ids();
    if ($aud === '' || !in_array($aud, $allowedAuds, true)) {
        throw new RuntimeException('Invalid Firebase project audience in token.');
    }
    $expectedIss = 'https://securetoken.google.com/' . $aud;
    if (!isset($payload['iss']) || (string) $payload['iss'] !== $expectedIss) {
        throw new RuntimeException('Invalid Firebase token issuer.');
    }
    $now = time();
    if (empty($payload['sub']) || !is_string($payload['sub']) || !isset($payload['exp']) || !is_numeric($payload['exp']) || (int) $payload['exp'] <= $now) {
        throw new RuntimeException('Firebase token expired or missing subject.');
    }
    if (isset($payload['iat']) && is_numeric($payload['iat']) && (int) $payload['iat'] > $now + 300) {
        throw new RuntimeException('Firebase token issued-at timestamp is invalid.');
    }

    $certs = swaribet_get_google_public_certs(false);
    $certPem = isset($certs[$kid]) ? $certs[$kid] : null;
    if (!$certPem) {
        $certs = swaribet_get_google_public_certs(true);
        $certPem = isset($certs[$kid]) ? $certs[$kid] : null;
    }
    if (!$certPem) {
        throw new RuntimeException('Unknown Firebase token signing certificate.');
    }

    $pubKey = @openssl_pkey_get_public($certPem);
    if ($pubKey === false) {
        throw new RuntimeException('Invalid Google signing certificate.');
    }
    $verified = @openssl_verify($headerB64 . '.' . $payloadB64, $sigBytes, $pubKey, OPENSSL_ALGO_SHA256);
    if (PHP_VERSION_ID < 80000 && is_resource($pubKey)) {
        @openssl_free_key($pubKey);
    }
    if ($verified !== 1) {
        throw new RuntimeException('Invalid Firebase token signature.');
    }

    return array(
        'uid' => (string) $payload['sub'],
        'email' => isset($payload['email']) ? (string) $payload['email'] : '',
        'emailVerified' => !empty($payload['email_verified']),
        'signInProvider' => isset($payload['firebase']['sign_in_provider']) ? (string) $payload['firebase']['sign_in_provider'] : '',
    );
}

function swaribet_require_admin()
{
    $token = swaribet_extract_bearer_token();
    if ($token === '') {
        swaribet_send_json(401, array(
            'ok' => false,
            'error' => 'Sign in required.',
        ));
    }

    try {
        $user = swaribet_verify_firebase_id_token($token);
    } catch (Throwable $ex) {
        swaribet_send_json(401, array(
            'ok' => false,
            'error' => 'Session verification failed. Please sign in again.',
        ));
    }

    $emailLower = strtolower(trim((string) $user['email']));
    if (
        $emailLower !== SWARIBET_ADMIN_EMAIL ||
        !$user['emailVerified'] ||
        $user['signInProvider'] !== 'google.com'
    ) {
        swaribet_send_json(403, array(
            'ok' => false,
            'error' => 'Administrator access requires verified Google Sign-In with ' . SWARIBET_ADMIN_EMAIL . '.',
        ));
    }

    return $user;
}

function swaribet_read_json_body()
{
    $raw = @file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return array();
    }
    if (strlen($raw) > 262144) {
        swaribet_send_json(413, array('ok' => false, 'error' => 'Request payload too large.'));
    }
    $decoded = @json_decode($raw, true);
    if (!is_array($decoded)) {
        swaribet_send_json(400, array('ok' => false, 'error' => 'Request body must be valid JSON.'));
    }
    return $decoded;
}

function swaribet_validate_service_account_json($rawInput)
{
    if (is_array($rawInput)) {
        $serialized = json_encode($rawInput);
        if ($serialized === false || strlen($serialized) > SWARIBET_MAX_SERVICE_ACCOUNT_BYTES) {
            return array('ok' => false, 'error' => 'Service-account JSON is too large (max 32 KB).');
        }
        $rec = $rawInput;
    } elseif (is_string($rawInput)) {
        $trimmed = trim($rawInput);
        if ($trimmed === '') {
            return array('ok' => false, 'error' => 'Provide a Firebase service-account JSON object.');
        }
        if (strlen($trimmed) > SWARIBET_MAX_SERVICE_ACCOUNT_BYTES) {
            return array('ok' => false, 'error' => 'Service-account JSON file is too large (max 32 KB).');
        }
        $rec = @json_decode($trimmed, true);
        if (!is_array($rec)) {
            return array('ok' => false, 'error' => 'Invalid JSON syntax in service-account file.');
        }
    } else {
        return array('ok' => false, 'error' => 'Provide a valid Firebase service-account JSON object.');
    }

    if (array_keys($rec) === range(0, count($rec) - 1)) {
        return array('ok' => false, 'error' => 'Service-account JSON must be a JSON object.');
    }

    $type = isset($rec['type']) ? trim((string) $rec['type']) : '';
    $projectId = isset($rec['project_id']) ? trim((string) $rec['project_id']) : '';
    $clientEmail = isset($rec['client_email']) ? trim((string) $rec['client_email']) : '';
    $privateKeyRaw = isset($rec['private_key']) ? (string) $rec['private_key'] : '';
    $privateKey = trim(str_replace(array("\\r\\n", "\\n"), "\n", $privateKeyRaw));
    $privateKeyId = isset($rec['private_key_id']) ? trim((string) $rec['private_key_id']) : '';

    if ($type !== 'service_account') {
        return array('ok' => false, 'error' => 'Expected "type": "service_account" in the JSON file.');
    }
    if (!preg_match('/^[a-z0-9][a-z0-9-]{4,62}$/', $projectId)) {
        return array('ok' => false, 'error' => 'Missing or invalid "project_id" in service-account JSON.');
    }
    if (
        strlen($clientEmail) > 180 ||
        strpos($clientEmail, '@') === false ||
        strpos($clientEmail, '.iam.gserviceaccount.com') === false ||
        !filter_var($clientEmail, FILTER_VALIDATE_EMAIL)
    ) {
        return array(
            'ok' => false,
            'error' => 'Missing or invalid "client_email" (expected a *.iam.gserviceaccount.com address).',
        );
    }
    if (
        strpos($privateKey, '-----BEGIN PRIVATE KEY-----') === false ||
        strpos($privateKey, '-----END PRIVATE KEY-----') === false
    ) {
        return array('ok' => false, 'error' => 'Missing or invalid PEM "private_key" in service-account JSON.');
    }
    if (function_exists('openssl_pkey_get_private')) {
        $parsedKey = @openssl_pkey_get_private($privateKey);
        if ($parsedKey === false) {
            return array('ok' => false, 'error' => 'The "private_key" in the JSON file is corrupted or unreadable by OpenSSL.');
        }
        if (PHP_VERSION_ID < 80000 && is_resource($parsedKey)) {
            @openssl_free_key($parsedKey);
        }
    }

    if (substr($privateKey, -1) !== "\n") {
        $privateKey .= "\n";
    }

    $sanitized = array(
        'type' => 'service_account',
        'project_id' => $projectId,
        'private_key' => $privateKey,
        'client_email' => $clientEmail,
    );
    if ($privateKeyId !== '') {
        $sanitized['private_key_id'] = substr($privateKeyId, 0, 128);
    }
    $optionalStrFields = array(
        'client_id' => 64,
        'auth_uri' => 200,
        'token_uri' => 200,
        'auth_provider_x509_cert_url' => 200,
        'client_x509_cert_url' => 240,
        'universe_domain' => 120,
    );
    foreach ($optionalStrFields as $field => $maxLen) {
        if (!empty($rec[$field]) && is_string($rec[$field])) {
            $sanitized[$field] = substr(trim($rec[$field]), 0, $maxLen);
        }
    }

    return array('ok' => true, 'data' => $sanitized);
}

function swaribet_save_service_account($rawInput, $actorEmail = '')
{
    $validated = swaribet_validate_service_account_json($rawInput);
    if (!$validated['ok']) {
        return $validated;
    }
    $sa = $validated['data'];
    $sa['savedBy'] = substr(trim((string) $actorEmail), 0, 140);
    $sa['updatedAtIso'] = gmdate('c');

    if (!swaribet_write_vault_json('service-account.vault.php', $sa)) {
        return array('ok' => false, 'error' => 'Failed to write service-account credentials to protected server storage.');
    }

    return array('ok' => true, 'meta' => swaribet_get_service_account_meta());
}

function swaribet_read_service_account_internal()
{
    $stored = swaribet_read_vault_json('service-account.vault.php');
    if (!is_array($stored)) {
        return null;
    }
    $validated = swaribet_validate_service_account_json($stored);
    if (!$validated['ok']) {
        return null;
    }
    $data = $validated['data'];
    $data['updatedAtIso'] = isset($stored['updatedAtIso']) ? (string) $stored['updatedAtIso'] : '';
    return $data;
}

function swaribet_get_service_account_meta()
{
    $info = swaribet_resolve_storage_info();
    $sa = swaribet_read_service_account_internal();
    if ($sa === null) {
        return array(
            'configured' => false,
            'activeSource' => 'none',
            'projectId' => '',
            'clientEmail' => '',
            'privateKeyId' => '',
            'storageLabel' => $info['label'],
            'storageLocation' => $info['location'],
            'updatedAtIso' => '',
        );
    }

    // NEVER return private_key here — metadata only.
    return array(
        'configured' => true,
        'activeSource' => 'service_account',
        'projectId' => $sa['project_id'],
        'clientEmail' => $sa['client_email'],
        'privateKeyId' => isset($sa['private_key_id']) ? (string) $sa['private_key_id'] : '',
        'storageLabel' => $info['label'],
        'storageLocation' => $info['location'],
        'updatedAtIso' => isset($sa['updatedAtIso']) ? (string) $sa['updatedAtIso'] : '',
    );
}

function swaribet_default_web_env()
{
    $defaults = array(
        'apiKey' => '',
        'authDomain' => SWARIBET_DEFAULT_AUTH_DOMAIN,
        'projectId' => SWARIBET_DEFAULT_PROJECT_ID,
        'databaseUrl' => '',
        'storageBucket' => SWARIBET_DEFAULT_STORAGE_BUCKET,
        'messagingSenderId' => SWARIBET_DEFAULT_MESSAGING_SENDER_ID,
        'appId' => SWARIBET_DEFAULT_APP_ID,
        'measurementId' => '',
        'databaseId' => SWARIBET_DEFAULT_DATABASE_ID,
        'vapidKey' => '',
        'viteVapidKey' => '',
        'updatedBy' => '',
        'updatedAtIso' => '',
    );

    // If firebase-applet-config.json is present outside or inside repo, merge its public web config.
    $webRoot = swaribet_detect_web_root();
    $candidates = array(
        dirname($webRoot) . '/firebase-applet-config.json',
        $webRoot . '/firebase-applet-config.json',
    );
    foreach ($candidates as $path) {
        if (swaribet_is_path_allowed_by_open_basedir($path) && @file_exists($path) && @is_readable($path)) {
            $parsed = @json_decode((string) @file_get_contents($path), true);
            if (is_array($parsed)) {
                if (!empty($parsed['apiKey'])) $defaults['apiKey'] = (string) $parsed['apiKey'];
                if (!empty($parsed['authDomain'])) $defaults['authDomain'] = (string) $parsed['authDomain'];
                if (!empty($parsed['projectId'])) $defaults['projectId'] = (string) $parsed['projectId'];
                if (!empty($parsed['databaseURL'])) $defaults['databaseUrl'] = (string) $parsed['databaseURL'];
                if (!empty($parsed['storageBucket'])) $defaults['storageBucket'] = (string) $parsed['storageBucket'];
                if (!empty($parsed['messagingSenderId'])) $defaults['messagingSenderId'] = (string) $parsed['messagingSenderId'];
                if (!empty($parsed['appId'])) $defaults['appId'] = (string) $parsed['appId'];
                if (!empty($parsed['measurementId'])) $defaults['measurementId'] = (string) $parsed['measurementId'];
                if (!empty($parsed['firestoreDatabaseId'])) $defaults['databaseId'] = (string) $parsed['firestoreDatabaseId'];
                break;
            }
        }
    }
    return $defaults;
}

function swaribet_read_stored_env()
{
    $defaults = swaribet_default_web_env();
    $stored = swaribet_read_vault_json('firebase-env.vault.php');
    if (!is_array($stored)) {
        return $defaults;
    }
    return array_merge($defaults, $stored);
}

function swaribet_get_env_status_payload()
{
    $stored = swaribet_read_stored_env();
    $info = swaribet_resolve_storage_info();
    $saMeta = swaribet_get_service_account_meta();

    return array(
        'FIREBASE_API_KEY' => (string) ($stored['apiKey'] ?? ''),
        'FIREBASE_AUTH_DOMAIN' => (string) ($stored['authDomain'] ?? SWARIBET_DEFAULT_AUTH_DOMAIN),
        'FIREBASE_PROJECT_ID' => (string) ($stored['projectId'] ?? SWARIBET_DEFAULT_PROJECT_ID),
        'FIREBASE_DATABASE_URL' => (string) ($stored['databaseUrl'] ?? ''),
        'FIREBASE_STORAGE_BUCKET' => (string) ($stored['storageBucket'] ?? ''),
        'FIREBASE_MESSAGING_SENDER_ID' => (string) ($stored['messagingSenderId'] ?? SWARIBET_DEFAULT_MESSAGING_SENDER_ID),
        'FIREBASE_APP_ID' => (string) ($stored['appId'] ?? SWARIBET_DEFAULT_APP_ID),
        'FIREBASE_MEASUREMENT_ID' => (string) ($stored['measurementId'] ?? ''),
        'FIREBASE_DATABASE_ID' => (string) ($stored['databaseId'] ?? SWARIBET_DEFAULT_DATABASE_ID),
        'FIREBASE_VAPID_KEY' => (string) ($stored['vapidKey'] ?? ''),
        'VITE_FIREBASE_VAPID_KEY' => (string) ($stored['viteVapidKey'] ?? ''),
        'FIREBASE_SERVICE_ACCOUNT_JSON_SET' => (bool) $saMeta['configured'],
        'storageBackend' => 'php_file',
        'storageLocation' => $info['location'],
        'storageLabel' => $info['label'],
        'updatedBy' => (string) ($stored['updatedBy'] ?? ''),
        'updatedAtIso' => (string) ($stored['updatedAtIso'] ?? ''),
    );
}

function swaribet_clean_str_field($val, $fallback, $maxLen = 220)
{
    if ($val === null) {
        return trim((string) $fallback);
    }
    $cleaned = trim((string) $val);
    $cleaned = trim($cleaned, "\"'`");
    return substr($cleaned, 0, $maxLen);
}

function swaribet_save_web_env($body, $actorEmail = '')
{
    $prev = swaribet_read_stored_env();
    $strOrNull = function ($k) use ($body) {
        return isset($body[$k]) && is_string($body[$k]) ? $body[$k] : null;
    };

    $apiKey = swaribet_clean_str_field($strOrNull('FIREBASE_API_KEY'), $prev['apiKey'], 120);
    $authDomain = swaribet_clean_str_field($strOrNull('FIREBASE_AUTH_DOMAIN'), $prev['authDomain'], 180);
    $authDomain = rtrim(preg_replace('#^https?://#i', '', $authDomain), '/');
    $projectId = swaribet_clean_str_field($strOrNull('FIREBASE_PROJECT_ID'), $prev['projectId'] ?: SWARIBET_DEFAULT_PROJECT_ID, 140);
    $databaseUrl = swaribet_clean_str_field($strOrNull('FIREBASE_DATABASE_URL'), !empty($prev['updatedAtIso']) ? $prev['databaseUrl'] : '', 240);
    $storageBucket = swaribet_clean_str_field($strOrNull('FIREBASE_STORAGE_BUCKET'), !empty($prev['updatedAtIso']) ? $prev['storageBucket'] : '', 180);
    $storageBucket = rtrim(preg_replace('#^gs://#i', '', $storageBucket), '/');
    $messagingSenderId = swaribet_clean_str_field($strOrNull('FIREBASE_MESSAGING_SENDER_ID'), $prev['messagingSenderId'], 40);
    $appId = swaribet_clean_str_field($strOrNull('FIREBASE_APP_ID'), $prev['appId'], 140);
    $measurementId = swaribet_clean_str_field($strOrNull('FIREBASE_MEASUREMENT_ID'), !empty($prev['updatedAtIso']) ? $prev['measurementId'] : '', 40);
    $databaseId = swaribet_clean_str_field($strOrNull('FIREBASE_DATABASE_ID'), $prev['databaseId'] ?: SWARIBET_DEFAULT_DATABASE_ID, 140);
    $vapidKey = swaribet_clean_str_field($strOrNull('FIREBASE_VAPID_KEY'), $prev['vapidKey'], 200);
    $viteVapidKey = swaribet_clean_str_field($strOrNull('VITE_FIREBASE_VAPID_KEY'), $prev['viteVapidKey'], 200);

    if ($vapidKey !== '' && $viteVapidKey === '') {
        $viteVapidKey = $vapidKey;
    } elseif ($viteVapidKey !== '' && $vapidKey === '') {
        $vapidKey = $viteVapidKey;
    }

    if ($projectId !== '' && !preg_match('/^[a-z0-9][a-z0-9-]{3,64}$/', $projectId)) {
        return array('ok' => false, 'error' => 'Invalid FIREBASE_PROJECT_ID (expected lowercase letters, numbers, and hyphens, 4-64 chars).');
    }
    if ($apiKey !== '' && !preg_match('/^[A-Za-z0-9_-]{20,120}$/', $apiKey)) {
        return array('ok' => false, 'error' => 'Invalid FIREBASE_API_KEY format.');
    }
    if ($authDomain !== '' && !preg_match('/^[a-zA-Z0-9][a-zA-Z0-9.-]*\.[a-zA-Z]{2,}$/', $authDomain)) {
        return array('ok' => false, 'error' => 'Invalid FIREBASE_AUTH_DOMAIN (expected e.g. your-project.firebaseapp.com).');
    }
    if ($databaseUrl !== '') {
        $parsedUrl = @parse_url($databaseUrl);
        if (!is_array($parsedUrl) || empty($parsedUrl['scheme']) || strtolower((string) $parsedUrl['scheme']) !== 'https' || empty($parsedUrl['host'])) {
            return array('ok' => false, 'error' => 'FIREBASE_DATABASE_URL must start with https:// (or leave blank if Realtime DB is unused).');
        }
        $databaseUrl = 'https://' . $parsedUrl['host'] . (isset($parsedUrl['port']) ? ':' . (int) $parsedUrl['port'] : '');
    }
    if ($storageBucket !== '' && !preg_match('/^[a-z0-9][a-z0-9._-]{2,120}$/i', $storageBucket)) {
        return array('ok' => false, 'error' => 'Invalid FIREBASE_STORAGE_BUCKET format (leave blank if Firebase Storage is unused).');
    }
    if ($messagingSenderId !== '' && !preg_match('/^\d{5,24}$/', $messagingSenderId)) {
        return array('ok' => false, 'error' => 'Invalid FIREBASE_MESSAGING_SENDER_ID (expected numeric sender ID).');
    }
    if ($appId !== '' && !preg_match('/^\d+:\d+:(?:web|android|ios):[a-zA-Z0-9_-]+$/', $appId)) {
        return array('ok' => false, 'error' => 'Invalid FIREBASE_APP_ID format (expected e.g. 1:1007381340996:web:...).');
    }
    if ($measurementId !== '' && !preg_match('/^G-[A-Z0-9]+$/i', $measurementId)) {
        return array('ok' => false, 'error' => 'Invalid FIREBASE_MEASUREMENT_ID format (expected e.g. G-XXXXXXXXXX or blank).');
    }
    if ($databaseId !== '' && !preg_match('/^(?:\(default\)|[a-z0-9][a-z0-9-]{2,64})$/', $databaseId)) {
        return array('ok' => false, 'error' => 'Invalid FIREBASE_DATABASE_ID (expected "(default)" or a valid Firestore database ID).');
    }

    $next = array(
        'apiKey' => $apiKey,
        'authDomain' => $authDomain,
        'projectId' => $projectId,
        'databaseUrl' => $databaseUrl,
        'storageBucket' => $storageBucket,
        'messagingSenderId' => $messagingSenderId,
        'appId' => $appId,
        'measurementId' => $measurementId,
        'databaseId' => $databaseId,
        'vapidKey' => $vapidKey,
        'viteVapidKey' => $viteVapidKey,
        'updatedBy' => substr(trim((string) $actorEmail), 0, 140),
        'updatedAtIso' => gmdate('c'),
    );

    if (!swaribet_write_vault_json('firebase-env.vault.php', $next)) {
        return array('ok' => false, 'error' => 'Failed to save Firebase Web App configuration to protected PHP storage.');
    }

    return array('ok' => true, 'env' => swaribet_get_env_status_payload());
}

function swaribet_probe_firestore_rest($projectId, $databaseId, $sa)
{
    $startedAt = microtime(true);
    if (!is_array($sa)) {
        return array(
            'role' => 'primary',
            'projectId' => $projectId,
            'databaseId' => $databaseId,
            'appName' => 'php-rest',
            'status' => 'not_configured',
            'latencyMs' => 0,
            'credentialSource' => 'none',
            'message' => 'Web Config Only — upload service-account JSON if server-side Firestore Admin access is needed.',
        );
    }

    if (!function_exists('openssl_sign') || !function_exists('openssl_pkey_get_private')) {
        return array(
            'role' => 'primary',
            'projectId' => $projectId,
            'databaseId' => $databaseId,
            'appName' => 'php-rest',
            'status' => 'ok',
            'latencyMs' => 0,
            'credentialSource' => 'service_account',
            'message' => 'Service-account JSON validated and stored securely (OpenSSL signing unavailable for live REST probe).',
        );
    }

    try {
        $now = time();
        $headerB64 = swaribet_base64url_encode(json_encode(array('alg' => 'RS256', 'typ' => 'JWT')));
        $claimsB64 = swaribet_base64url_encode(json_encode(array(
            'iss' => $sa['client_email'],
            'sub' => $sa['client_email'],
            'aud' => 'https://oauth2.googleapis.com/token',
            'scope' => 'https://www.googleapis.com/auth/datastore',
            'iat' => $now,
            'exp' => $now + 300,
        )));

        $privKey = @openssl_pkey_get_private($sa['private_key']);
        if ($privKey === false) {
            throw new RuntimeException('Stored service-account private key could not be loaded.');
        }
        $signature = '';
        $signed = @openssl_sign($headerB64 . '.' . $claimsB64, $signature, $privKey, OPENSSL_ALGO_SHA256);
        if (PHP_VERSION_ID < 80000 && is_resource($privKey)) {
            @openssl_free_key($privKey);
        }
        if (!$signed || $signature === '') {
            throw new RuntimeException('Failed to sign Google OAuth assertion.');
        }

        $jwt = $headerB64 . '.' . $claimsB64 . '.' . swaribet_base64url_encode($signature);
        $tokenResp = swaribet_http_request(
            'https://oauth2.googleapis.com/token',
            'POST',
            array('Content-Type: application/x-www-form-urlencoded'),
            'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' . rawurlencode($jwt),
            8
        );
        $tokenJson = @json_decode($tokenResp['body'], true);
        if (!$tokenResp['ok'] || !is_array($tokenJson) || empty($tokenJson['access_token'])) {
            $errMsg = is_array($tokenJson) && isset($tokenJson['error_description'])
                ? (string) $tokenJson['error_description']
                : ($tokenResp['error'] ?: 'OAuth token exchange failed (HTTP ' . $tokenResp['status'] . ').');
            return array(
                'role' => 'primary',
                'projectId' => $projectId,
                'databaseId' => $databaseId,
                'appName' => 'php-rest',
                'status' => 'error',
                'latencyMs' => (int) round((microtime(true) - $startedAt) * 1000),
                'credentialSource' => 'service_account',
                'message' => substr($errMsg, 0, 180),
            );
        }

        $dbSegment = ($databaseId !== '' && $databaseId !== '(default)') ? $databaseId : '(default)';
        $fsUrl = 'https://firestore.googleapis.com/v1/projects/' . rawurlencode($projectId) .
            '/databases/' . rawurlencode($dbSegment) . '/documents/siteConfig/public';
        $fsResp = swaribet_http_request(
            $fsUrl,
            'GET',
            array(
                'Authorization: Bearer ' . $tokenJson['access_token'],
                'Accept: application/json',
            ),
            null,
            8
        );
        $latencyMs = (int) round((microtime(true) - $startedAt) * 1000);
        if ($fsResp['status'] === 200 || $fsResp['status'] === 404) {
            return array(
                'role' => 'primary',
                'projectId' => $projectId,
                'databaseId' => $databaseId,
                'appName' => 'php-rest',
                'status' => 'ok',
                'code' => $fsResp['status'],
                'latencyMs' => $latencyMs,
                'credentialSource' => 'service_account',
                'docExists' => ($fsResp['status'] === 200),
                'message' => 'Verified read-only Firestore REST access with stored service account.',
            );
        }
        if ($fsResp['status'] === 403) {
            return array(
                'role' => 'primary',
                'projectId' => $projectId,
                'databaseId' => $databaseId,
                'appName' => 'php-rest',
                'status' => 'permission_denied',
                'code' => 403,
                'latencyMs' => $latencyMs,
                'credentialSource' => 'service_account',
                'message' => 'Service account lacks Cloud Datastore User (roles/datastore.user) permission on project ' . $projectId . '.',
            );
        }
        return array(
            'role' => 'primary',
            'projectId' => $projectId,
            'databaseId' => $databaseId,
            'appName' => 'php-rest',
            'status' => 'error',
            'code' => $fsResp['status'],
            'latencyMs' => $latencyMs,
            'credentialSource' => 'service_account',
            'message' => 'Firestore REST check returned HTTP ' . $fsResp['status'] . '.',
        );
    } catch (Throwable $ex) {
        return array(
            'role' => 'primary',
            'projectId' => $projectId,
            'databaseId' => $databaseId,
            'appName' => 'php-rest',
            'status' => 'error',
            'latencyMs' => (int) round((microtime(true) - $startedAt) * 1000),
            'credentialSource' => 'service_account',
            'message' => substr($ex->getMessage(), 0, 180),
        );
    }
}
