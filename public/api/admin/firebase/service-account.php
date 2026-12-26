<?php
define('SWARIBET_API_ENTRYPOINT', true);
require_once __DIR__ . '/_bootstrap.php';

$admin = swaribet_require_admin();
$method = isset($_SERVER['REQUEST_METHOD']) ? strtoupper((string) $_SERVER['REQUEST_METHOD']) : 'GET';

if ($method === 'GET') {
    swaribet_send_json(200, array(
        'ok' => true,
        'serviceAccount' => swaribet_get_service_account_meta(),
    ));
}

$isDeleteMethod = ($method === 'DELETE');
$actor = !empty($admin['email']) ? (string) $admin['email'] : (string) $admin['uid'];

if ($method === 'POST') {
    $rawInput = null;
    if (!empty($_FILES['file']['tmp_name']) || !empty($_FILES['serviceAccount']['tmp_name'])) {
        $fileItem = !empty($_FILES['file']['tmp_name']) ? $_FILES['file'] : $_FILES['serviceAccount'];
        if (!isset($fileItem['error']) || (int) $fileItem['error'] !== UPLOAD_ERR_OK) {
            swaribet_send_json(400, array('ok' => false, 'error' => 'Service-account JSON file upload failed.'));
        }
        if ((int) ($fileItem['size'] ?? 0) > SWARIBET_MAX_SERVICE_ACCOUNT_BYTES) {
            swaribet_send_json(400, array('ok' => false, 'error' => 'Selected file is too large (max 32 KB JSON).'));
        }
        $rawInput = @file_get_contents((string) $fileItem['tmp_name']);
        if ($rawInput === false) {
            swaribet_send_json(400, array('ok' => false, 'error' => 'Could not read uploaded JSON file.'));
        }
    } else {
        $body = swaribet_read_json_body();
        if (isset($body['action']) && strtolower((string) $body['action']) === 'delete') {
            $isDeleteMethod = true;
        } elseif (isset($body['serviceAccountJson'])) {
            $rawInput = $body['serviceAccountJson'];
        }
    }

    if (!$isDeleteMethod) {
        $saved = swaribet_save_service_account($rawInput, $actor);
        if (!$saved['ok']) {
            swaribet_send_json(400, array('ok' => false, 'error' => $saved['error']));
        }
        $env = swaribet_get_env_status_payload();
        $projectId = !empty($saved['meta']['projectId']) ? $saved['meta']['projectId'] : (!empty($env['FIREBASE_PROJECT_ID']) ? $env['FIREBASE_PROJECT_ID'] : SWARIBET_DEFAULT_PROJECT_ID);
        $databaseId = !empty($env['FIREBASE_DATABASE_ID']) ? $env['FIREBASE_DATABASE_ID'] : SWARIBET_DEFAULT_DATABASE_ID;
        $saInternal = swaribet_read_service_account_internal();
        $probe = swaribet_probe_firestore_rest($projectId, $databaseId, $saInternal);

        swaribet_send_json(200, array(
            'ok' => true,
            'target' => 'primary',
            'storageBackend' => 'php_file',
            'storageLocation' => $saved['meta']['storageLocation'],
            'storageLabel' => $saved['meta']['storageLabel'],
            'primary' => array(
                'projectId' => $projectId,
                'databaseId' => $databaseId,
                'configured' => true,
                'status' => $probe['status'],
                'message' => $probe['message'],
            ),
            'serviceAccount' => $saved['meta'],
        ));
    }
}

if ($isDeleteMethod) {
    if (!swaribet_delete_vault_file('service-account.vault.php')) {
        swaribet_send_json(500, array('ok' => false, 'error' => 'Could not remove stored service-account JSON file.'));
    }
    $env = swaribet_get_env_status_payload();
    $projectId = !empty($env['FIREBASE_PROJECT_ID']) ? $env['FIREBASE_PROJECT_ID'] : SWARIBET_DEFAULT_PROJECT_ID;
    $databaseId = !empty($env['FIREBASE_DATABASE_ID']) ? $env['FIREBASE_DATABASE_ID'] : SWARIBET_DEFAULT_DATABASE_ID;

    swaribet_send_json(200, array(
        'ok' => true,
        'target' => 'primary',
        'primary' => array(
            'projectId' => $projectId,
            'databaseId' => $databaseId,
            'configured' => true,
            'status' => 'client_active',
        ),
        'serviceAccount' => swaribet_get_service_account_meta(),
    ));
}

swaribet_send_json(405, array('ok' => false, 'error' => 'Method not allowed. Use GET, POST, or DELETE.'));
