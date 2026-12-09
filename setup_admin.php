<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/admin_auth_config.php';

$payload = json_decode(stream_get_contents(STDIN), true);
$password = is_array($payload) && isset($payload['password']) && is_string($payload['password'])
    ? $payload['password']
    : '';

if (strlen($password) < 12 || strlen($password) > 72) {
    fwrite(STDERR, "Password must be between 12 and 72 bytes.\n");
    exit(1);
}

try {
    $pdo = require __DIR__ . '/customer_config.php';
    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS admin_accounts (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            email VARCHAR(254) NOT NULL,
            password_hash VARCHAR(255) NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uq_admin_accounts_email (email)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    $customerCheck = $pdo->prepare('SELECT id FROM customers WHERE email = :email LIMIT 1');
    $customerCheck->execute([':email' => STUDYBUDDY_ADMIN_EMAIL]);
    if ($customerCheck->fetch()) {
        fwrite(STDERR, "The authorized admin email is already registered as a customer. Resolve that account before setup.\n");
        exit(1);
    }

    $adminCheck = $pdo->prepare('SELECT id FROM admin_accounts WHERE email = :email LIMIT 1');
    $adminCheck->execute([':email' => STUDYBUDDY_ADMIN_EMAIL]);
    if ($adminCheck->fetch()) {
        fwrite(STDERR, "The authorized admin account is already configured.\n");
        exit(1);
    }

    $insert = $pdo->prepare(
        'INSERT INTO admin_accounts (email, password_hash)
         VALUES (:email, :password_hash)'
    );
    $insert->execute([
        ':email' => STUDYBUDDY_ADMIN_EMAIL,
        ':password_hash' => password_hash($password, PASSWORD_DEFAULT),
    ]);

    fwrite(STDOUT, "Admin account configured. Only the password hash was stored.\n");
} catch (PDOException $error) {
    error_log('Admin account setup database error: ' . $error->getMessage());
    fwrite(STDERR, "Could not configure the admin account. Check the XAMPP MySQL service and database configuration.\n");
    exit(1);
}
