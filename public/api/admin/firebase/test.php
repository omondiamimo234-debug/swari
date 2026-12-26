<?php
define('SWARIBET_API_ENTRYPOINT', true);
require_once __DIR__ . '/_bootstrap.php';

swaribet_require_admin();
$method = isset($_SERVER['REQUEST_METHOD']) ? strtoupper((string) $_SERVER['REQUEST_METHOD']) : 'GET';
if ($method !== 'POST' && $method !== 'GET') {
    swaribet_send_json(405, array('ok' => false, 'error' => 'Method not allowed. Use POST.'));
}

$checkedAtIso = gmdate('c');
$env = swaribet_get_env_status_payload();
$info = swaribet_resolve_storage_info();

$requiredMap = array(
    'FIREBASE_API_KEY' => (string) ($env['FIREBASE_API_KEY'] ?? ''),
    'FIREBASE_AUTH_DOMAIN' => (string) ($env['FIREBASE_AUTH_DOMAIN'] ?? ''),
    'FIREBASE_PROJECT_ID' => (string) ($env['FIREBASE_PROJECT_ID'] ?? ''),
    'FIREBASE_MESSAGING_SENDER_ID' => (string) ($env['FIREBASE_MESSAGING_SENDER_ID'] ?? ''),
    'FIREBASE_APP_ID' => (string) ($env['FIREBASE_APP_ID'] ?? ''),
);
$missingRequired = array();
foreach ($requiredMap as $k => $v) {
    if (trim($v) === '') {
        $missingRequired[] = $k;
    }
}

$optionalUnused = array();
if (trim((string) ($env['FIREBASE_DATABASE_URL'] ?? '')) === '') {
    $optionalUnused[] = 'FIREBASE_DATABASE_URL';
}
if (trim((string) ($env['FIREBASE_STORAGE_BUCKET'] ?? '')) === '') {
    $optionalUnused[] = 'FIREBASE_STORAGE_BUCKET';
}

$projectId = trim((string) ($env['FIREBASE_PROJECT_ID'] ?? '')) ?: SWARIBET_DEFAULT_PROJECT_ID;
$authDomain = trim((string) ($env['FIREBASE_AUTH_DOMAIN'] ?? '')) ?: SWARIBET_DEFAULT_AUTH_DOMAIN;
$databaseId = trim((string) ($env['FIREBASE_DATABASE_ID'] ?? '')) ?: SWARIBET_DEFAULT_DATABASE_ID;
$apiKey = trim((string) ($env['FIREBASE_API_KEY'] ?? ''));

$authLookup = array(
    'ok' => false,
    'status' => 0,
    'message' => 'Missing FIREBASE_API_KEY. Save Firebase Web App configuration first.',
);

if ($apiKey !== '') {
    $resp = swaribet_http_request(
        'https://identitytoolkit.googleapis.com/v1/accounts:createAuthUri?key=' . rawurlencode($apiKey),
        'POST',
        array('Content-Type: application/json'),
        json_encode(array(
            'identifier' => 'healthcheck@swaribet.invalid',
            'continueUri' => 'https://swaribet.shop',
        )),
        8
    );
    $bodyJson = @json_decode($resp['body'], true);
    $errMsg = is_array($bodyJson) && isset($bodyJson['error']['message'])
        ? (string) $bodyJson['error']['message']
        : '';
    if (($resp['ok'] && $resp['status'] >= 200 && $resp['status'] < 300) || $errMsg === 'INVALID_CONTINUE_URI' || $errMsg === 'UNAUTHORIZED_DOMAIN') {
        $authLookup = array(
            'ok' => true,
            'status' => $resp['status'],
            'message' => 'Firebase Identity API reachable with API key for project "' . $projectId . '".',
        );
    } else {
        $authLookup = array(
            'ok' => false,
            'status' => $resp['status'],
            'message' => $errMsg !== '' ? $errMsg : ($resp['error'] ?: 'Firebase Auth API check returned HTTP ' . $resp['status'] . '.'),
        );
    }
}

$saInternal = swaribet_read_service_account_internal();
$firestoreAdmin = swaribet_probe_firestore_rest($projectId, $databaseId, $saInternal);

$webConfigOk = count($missingRequired) === 0;
$overallOk = $webConfigOk && $authLookup['ok'];

swaribet_send_json($overallOk ? 200 : 400, array(
    'ok' => $overallOk,
    'checkedAtIso' => $checkedAtIso,
    'storageBackend' => 'php_file',
    'storageLocation' => $info['location'],
    'storageLabel' => $info['label'],
    'webConfig' => array(
        'ok' => $webConfigOk,
        'missingRequired' => $missingRequired,
        'optionalUnused' => $optionalUnused,
        'projectId' => $projectId,
        'authDomain' => $authDomain,
        'firestoreDatabaseId' => $databaseId,
    ),
    'authLookup' => $authLookup,
    'neonPersistence' => array(
        'configured' => false,
        'ok' => true,
        'hasSavedRow' => false,
        'message' => 'Not required on InfinityFree PHP — using ' . $info['label'] . '.',
    ),
    'firestoreAdmin' => $firestoreAdmin,
));
