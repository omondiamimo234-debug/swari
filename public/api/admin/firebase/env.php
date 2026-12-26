<?php
define('SWARIBET_API_ENTRYPOINT', true);
require_once __DIR__ . '/_bootstrap.php';

$admin = swaribet_require_admin();
$method = isset($_SERVER['REQUEST_METHOD']) ? strtoupper((string) $_SERVER['REQUEST_METHOD']) : 'GET';

if ($method === 'GET') {
    $env = swaribet_get_env_status_payload();
    $info = swaribet_resolve_storage_info();
    swaribet_send_json(200, array(
        'ok' => true,
        'storageBackend' => 'php_file',
        'storageLocation' => $info['location'],
        'storageLabel' => $info['label'],
        'env' => $env,
        'serviceAccount' => swaribet_get_service_account_meta(),
    ));
}

if ($method === 'POST') {
    $body = swaribet_read_json_body();
    $actor = !empty($admin['email']) ? (string) $admin['email'] : (string) $admin['uid'];

    if (isset($body['FIREBASE_SERVICE_ACCOUNT_JSON']) && is_string($body['FIREBASE_SERVICE_ACCOUNT_JSON'])) {
        $rawSa = trim($body['FIREBASE_SERVICE_ACCOUNT_JSON']);
        if ($rawSa !== '') {
            $saRes = swaribet_save_service_account($rawSa, $actor);
            if (!$saRes['ok']) {
                swaribet_send_json(400, array(
                    'ok' => false,
                    'error' => 'FIREBASE_SERVICE_ACCOUNT_JSON: ' . $saRes['error'],
                ));
            }
        }
    }

    $saved = swaribet_save_web_env($body, $actor);
    if (!$saved['ok']) {
        swaribet_send_json(400, array(
            'ok' => false,
            'error' => $saved['error'],
        ));
    }

    $info = swaribet_resolve_storage_info();
    $saMeta = swaribet_get_service_account_meta();
    $saInternal = swaribet_read_service_account_internal();
    $projectId = !empty($saved['env']['FIREBASE_PROJECT_ID']) ? $saved['env']['FIREBASE_PROJECT_ID'] : SWARIBET_DEFAULT_PROJECT_ID;
    $databaseId = !empty($saved['env']['FIREBASE_DATABASE_ID']) ? $saved['env']['FIREBASE_DATABASE_ID'] : SWARIBET_DEFAULT_DATABASE_ID;

    swaribet_send_json(200, array(
        'ok' => true,
        'storageBackend' => 'php_file',
        'storageLocation' => $info['location'],
        'storageLabel' => $info['label'],
        'env' => $saved['env'],
        'primary' => array(
            'projectId' => $projectId,
            'databaseId' => $databaseId,
            'configured' => true,
            'status' => $saMeta['configured'] ? 'ok' : 'client_active',
            'message' => $saInternal !== null
                ? 'Saved to protected PHP server storage with service-account metadata.'
                : 'Web App config saved to protected PHP server storage.',
        ),
        'serviceAccount' => $saMeta,
    ));
}

swaribet_send_json(405, array('ok' => false, 'error' => 'Method not allowed. Use GET or POST.'));
