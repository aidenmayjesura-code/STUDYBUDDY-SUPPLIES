<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

function sendJson(int $status, array $payload): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function inputPayload(): array
{
    $raw = file_get_contents('php://input');
    $payload = json_decode($raw ?: '', true);
    return is_array($payload) ? $payload : [];
}

function valueLength(string $value): int
{
    return function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : strlen($value);
}

function requestMethodIs(string $method): bool
{
    return strtoupper($_SERVER['REQUEST_METHOD'] ?? '') === $method;
}

function publicCustomer(array $row): array
{
    return [
        'id' => (int) $row['id'],
        'name' => $row['full_name'],
        'phone' => $row['phone_number'],
        'username' => $row['username'],
        'email' => $row['email'],
        'role' => 'customer',
    ];
}

require_once __DIR__ . '/customer_session.php';
require_once __DIR__ . '/admin_auth_config.php';
startCustomerSession();
$action = strtolower((string) ($_GET['action'] ?? ''));

if ($action === 'session') {
    if (!requestMethodIs('GET')) {
        sendJson(405, ['ok' => false, 'message' => 'GET requests only.']);
    }

    $admin = isset($_SESSION['admin']) && is_array($_SESSION['admin'])
        ? $_SESSION['admin']
        : null;
    if ($admin && ($admin['role'] ?? '') === 'admin' && isset($admin['id'])) {
        try {
            $pdo = require __DIR__ . '/customer_config.php';
            $adminQuery = $pdo->prepare(
                'SELECT id, email FROM admin_accounts
                 WHERE id = :id AND email = :email
                 LIMIT 1'
            );
            $adminQuery->execute([
                ':id' => (int) $admin['id'],
                ':email' => STUDYBUDDY_ADMIN_EMAIL,
            ]);
            $authorizedAdmin = $adminQuery->fetch();

            if ($authorizedAdmin) {
                $admin = [
                    'id' => (int) $authorizedAdmin['id'],
                    'role' => 'admin',
                ];
                $_SESSION['admin'] = $admin;
            } else {
                unset($_SESSION['admin']);
                $admin = null;
            }
        } catch (PDOException $error) {
            error_log('Admin session lookup error: ' . $error->getMessage());
            sendJson(503, ['ok' => false, 'message' => 'Admin account information is unavailable. Please try again later.']);
        }
    }

    if ($admin) {
        sendJson(200, [
            'ok' => true,
            'user' => ['name' => 'Administrator', 'role' => 'admin'],
        ]);
    }

    $customer = isset($_SESSION['customer']) && is_array($_SESSION['customer'])
        ? $_SESSION['customer']
        : null;
    if ($customer && ($customer['role'] ?? '') === 'customer' && isset($customer['id'])) {
        try {
            $pdo = require __DIR__ . '/customer_config.php';
            $phoneQuery = $pdo->prepare(
                'SELECT phone_number FROM customers WHERE id = :id LIMIT 1'
            );
            $phoneQuery->execute([':id' => (int) $customer['id']]);
            $phoneNumber = $phoneQuery->fetchColumn();

            if ($phoneNumber === false) {
                unset($_SESSION['customer']);
                $customer = null;
            } else {
                $_SESSION['customer']['phone'] = (string) $phoneNumber;
                $customer = $_SESSION['customer'];
            }
        } catch (PDOException $error) {
            error_log('Customer profile lookup error: ' . $error->getMessage());
            sendJson(503, ['ok' => false, 'message' => 'Account information is unavailable. Please try again later.']);
        }
    }

    sendJson(200, [
        'ok' => true,
        'user' => $customer,
    ]);
}

if (!in_array($action, ['register', 'login', 'logout'], true)) {
    sendJson(404, ['ok' => false, 'message' => 'Authentication action not found.']);
}

if (!requestMethodIs('POST')) {
    sendJson(405, ['ok' => false, 'message' => 'POST requests only.']);
}

if ($action === 'logout') {
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $cookie = session_get_cookie_params();
        setcookie(session_name(), '', [
            'expires' => time() - 42000,
            'path' => $cookie['path'],
            'domain' => $cookie['domain'],
            'secure' => $cookie['secure'],
            'httponly' => $cookie['httponly'],
            'samesite' => $cookie['samesite'] ?? 'Lax',
        ]);
    }
    session_destroy();
    sendJson(200, ['ok' => true]);
}

$input = inputPayload();

try {
    if ($action === 'register') {
        $fullName = isset($input['fullName']) && is_string($input['fullName'])
            ? trim($input['fullName'])
            : '';
        $phoneInput = isset($input['phone']) && is_string($input['phone'])
            ? trim($input['phone'])
            : '';
        $username = isset($input['username']) && is_string($input['username'])
            ? trim($input['username'])
            : '';
        $email = isset($input['email']) && is_string($input['email'])
            ? strtolower(trim($input['email']))
            : '';
        $password = isset($input['password']) && is_string($input['password'])
            ? $input['password']
            : '';

        if ($fullName === '' || $phoneInput === '' || $username === '' || $email === '' || $password === '') {
            sendJson(400, ['ok' => false, 'message' => 'Please complete all fields.']);
        }
        if ($email === STUDYBUDDY_ADMIN_EMAIL) {
            sendJson(409, ['ok' => false, 'message' => 'That email is reserved for the administrator.']);
        }
        if (strlen($phoneInput) > 32) {
            sendJson(400, ['ok' => false, 'message' => 'Enter a valid Philippine phone number.']);
        }
        $phoneDigits = preg_replace('/[\s()-]/', '', $phoneInput);
        if (!is_string($phoneDigits) || !preg_match('/^(?:09\d{9}|\+639\d{9})$/D', $phoneDigits)) {
            sendJson(400, ['ok' => false, 'message' => 'Enter a valid Philippine number, such as 09XXXXXXXXX or +639XXXXXXXXX.']);
        }
        $phone = substr($phoneDigits, 0, 2) === '09'
            ? '+63' . substr($phoneDigits, 1)
            : $phoneDigits;
        if (valueLength($fullName) > 255 || valueLength($username) > 50) {
            sendJson(400, ['ok' => false, 'message' => 'Your name or username is too long.']);
        }
        if (strlen($email) > 254 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            sendJson(400, ['ok' => false, 'message' => 'Please enter a valid email address.']);
        }
        if (strlen($password) < 8 || strlen($password) > 72) {
            sendJson(400, ['ok' => false, 'message' => 'Your password must be between 8 and 72 bytes.']);
        }

        $pdo = require __DIR__ . '/customer_config.php';
        $emailCheck = $pdo->prepare('SELECT id FROM customers WHERE email = :email LIMIT 1');
        $emailCheck->execute([':email' => $email]);
        if ($emailCheck->fetch()) {
            sendJson(409, ['ok' => false, 'message' => 'That email is already registered. Please log in.']);
        }

        $usernameCheck = $pdo->prepare('SELECT id FROM customers WHERE username = :username LIMIT 1');
        $usernameCheck->execute([':username' => $username]);
        if ($usernameCheck->fetch()) {
            sendJson(409, ['ok' => false, 'message' => 'That username is already in use. Please choose another.']);
        }

        $passwordHash = password_hash($password, PASSWORD_DEFAULT);
        $insert = $pdo->prepare(
            'INSERT INTO customers (full_name, phone_number, username, email, password)
             VALUES (:full_name, :phone, :username, :email, :password)'
        );
        $insert->execute([
            ':full_name' => $fullName,
            ':phone' => $phone,
            ':username' => $username,
            ':email' => $email,
            ':password' => $passwordHash,
        ]);

        sendJson(201, ['ok' => true, 'message' => 'Your account was created successfully.']);
    }

    $email = isset($input['email']) && is_string($input['email'])
        ? strtolower(trim($input['email']))
        : '';
    $password = isset($input['password']) && is_string($input['password'])
        ? $input['password']
        : '';

    if ($email === '' || $password === '') {
        sendJson(400, ['ok' => false, 'message' => 'Email and password are required.']);
    }
    if (strlen($email) > 254 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
        sendJson(400, ['ok' => false, 'message' => 'Please enter a valid email address.']);
    }

    $pdo = require __DIR__ . '/customer_config.php';
    if ($email === STUDYBUDDY_ADMIN_EMAIL) {
        $adminQuery = $pdo->prepare(
            'SELECT id, email, password_hash
             FROM admin_accounts
             WHERE email = :email
             LIMIT 1'
        );
        $adminQuery->execute([':email' => STUDYBUDDY_ADMIN_EMAIL]);
        $admin = $adminQuery->fetch();

        if (!$admin || !password_verify($password, $admin['password_hash'])) {
            sendJson(401, ['ok' => false, 'message' => 'Email or password is incorrect.']);
        }

        session_regenerate_id(true);
        unset($_SESSION['customer']);
        $_SESSION['admin'] = [
            'id' => (int) $admin['id'],
            'role' => 'admin',
        ];
        sendJson(200, [
            'ok' => true,
            'user' => ['name' => 'Administrator', 'role' => 'admin'],
        ]);
    }

    $query = $pdo->prepare(
        'SELECT id, full_name, phone_number, username, email, password
         FROM customers
         WHERE email = :email
         LIMIT 1'
    );
    $query->execute([':email' => $email]);
    $customer = $query->fetch();

    if (!$customer || !password_verify($password, $customer['password'])) {
        sendJson(401, ['ok' => false, 'message' => 'Email or password is incorrect.']);
    }

    session_regenerate_id(true);
    unset($_SESSION['admin']);
    $_SESSION['customer'] = publicCustomer($customer);
    sendJson(200, ['ok' => true, 'user' => $_SESSION['customer']]);
} catch (PDOException $error) {
    error_log('Customer authentication database error: ' . $error->getMessage());
    if ($error->getCode() === '23000') {
        sendJson(409, ['ok' => false, 'message' => 'That email or username is already registered.']);
    }
    sendJson(503, ['ok' => false, 'message' => 'Account storage is unavailable. Please try again later.']);
} catch (Throwable $error) {
    error_log('Customer authentication error: ' . $error->getMessage());
    sendJson(500, ['ok' => false, 'message' => 'We could not complete your request. Please try again.']);
}
