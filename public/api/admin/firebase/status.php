<?php
define('SWARIBET_API_ENTRYPOINT', true);
require_once __DIR__ . '/_bootstrap.php';

swaribet_require_admin();
$method = isset($_SERVER['REQUEST_METHOD']) ? strtoupper((string) $_SERVER['REQUEST_METHOD']) : 'GET';
if ($method !== 'GET') {
    swaribet_send_json(405, array('ok' => false, 'error' => 'Method not allowed. Use GET.'));
}

$env = swaribet_get_env_status_payload();
$projectId = !empty($env['FIREBASE_PROJECT_ID']) ? $env['FIREBASE_PROJECT_ID'] : SWARIBET_DEFAULT_PROJECT_ID;
$databaseId = !empty($env['FIREBASE_DATABASE_ID']) ? $env['FIREBASE_DATABASE_ID'] : SWARIBET_DEFAULT_DATABASE_ID;
$saMeta = swaribet_get_service_account_meta();
$saInternal = swaribet_read_service_account_internal();

$status = 'client_active';
$message = 'Web App config active in protected PHP storage (upload optional service account for REST admin verification).';
if ($saInternal !== null) {
    $probe = swaribet_probe_firestore_rest($projectId, $databaseId, $saInternal);
    $status = $probe['status'];
    $message = $probe['message'];
}

swaribet_send_json(200, array(
    'ok' => true,
    'storageBackend' => 'php_file',
    'authProjectId' => $projectId,
    'authDatabaseId' => $databaseId,
    'projectId' => $projectId,
    'primary' => array(
        'projectId' => $projectId,
        'databaseId' => $databaseId,
        'configured' => true,
        'status' => $status,
        'message' => $message,
    ),
    'serviceAccount' => $saMeta,
));
