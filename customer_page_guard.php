<?php
declare(strict_types=1);

require_once __DIR__ . '/customer_session.php';
startCustomerSession();

header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');

$page = strtolower((string) ($_GET['page'] ?? ''));
$allowedPages = [
    'cart.html',
    'checkout.html',
    'confirmation.html',
    'orders.html',
    'product-details.html',
    'shop.html',
];

if (!in_array($page, $allowedPages, true)) {
    http_response_code(404);
    exit('Page not found.');
}

if (!isset($_SESSION['customer']) || !is_array($_SESSION['customer'])) {
    header('Location: login.html');
    exit;
}

$pagePath = __DIR__ . DIRECTORY_SEPARATOR . $page;
if (!is_file($pagePath)) {
    http_response_code(404);
    exit('Page not found.');
}

header('Content-Type: text/html; charset=utf-8');
readfile($pagePath);
