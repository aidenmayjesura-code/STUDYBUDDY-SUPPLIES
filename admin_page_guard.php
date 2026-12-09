<?php
declare(strict_types=1);

require_once __DIR__ . '/admin_auth_config.php';
require_once __DIR__ . '/customer_session.php';
startCustomerSession();

header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');

$page = strtolower((string) ($_GET['page'] ?? ''));
$allowedPages = [
    'dashboard.html',
    'products.html',
    'orders.html',
    'inventory.html',
    'customers.html',
    'settings.html',
];

if (!in_array($page, $allowedPages, true)) {
    http_response_code(404);
    exit('Page not found.');
}

$admin = isset($_SESSION['admin']) && is_array($_SESSION['admin'])
    ? $_SESSION['admin']
    : null;
$applicationPath = str_replace('\\', '/', dirname((string) ($_SERVER['SCRIPT_NAME'] ?? '')));
if ($applicationPath === '/' || $applicationPath === '.') {
    $applicationPath = '';
}
$loginPath = $applicationPath . '/login.html';

if (!$admin || ($admin['role'] ?? '') !== 'admin' || !isset($admin['id'])) {
    header('Location: ' . $loginPath);
    exit;
}

try {
    $pdo = require __DIR__ . '/customer_config.php';
    $query = $pdo->prepare(
        'SELECT id, email FROM admin_accounts
         WHERE id = :id AND email = :email
         LIMIT 1'
    );
    $query->execute([
        ':id' => (int) $admin['id'],
        ':email' => STUDYBUDDY_ADMIN_EMAIL,
    ]);
    $authorizedAdmin = $query->fetch();
} catch (PDOException $error) {
    error_log('Admin page authorization error: ' . $error->getMessage());
    http_response_code(503);
    exit('Admin access is temporarily unavailable.');
}

if (!$authorizedAdmin) {
    unset($_SESSION['admin']);
    header('Location: ' . $loginPath);
    exit;
}

$pagePath = __DIR__ . DIRECTORY_SEPARATOR . 'admin' . DIRECTORY_SEPARATOR . $page;
if (!is_file($pagePath)) {
    http_response_code(404);
    exit('Page not found.');
}

header('Content-Type: text/html; charset=utf-8');
readfile($pagePath);
