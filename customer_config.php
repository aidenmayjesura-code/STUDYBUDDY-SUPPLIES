<?php
declare(strict_types=1);

$customerDbHost = getenv('STUDYBUDDY_DB_HOST') ?: '127.0.0.1';
$customerDbName = 'studybuddy_supplies';
$customerDbUser = getenv('STUDYBUDDY_DB_USER') ?: 'root';
$customerDbPassword = getenv('STUDYBUDDY_DB_PASSWORD') ?: '';
$customerDbCharset = 'utf8mb4';

$customerDsn = "mysql:host={$customerDbHost};dbname={$customerDbName};charset={$customerDbCharset}";

return new PDO($customerDsn, $customerDbUser, $customerDbPassword, [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES => false,
]);
