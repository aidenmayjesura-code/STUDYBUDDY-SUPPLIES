<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

function sendJson(int $status, array $payload): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function postString(string $key): ?string
{
    return isset($_POST[$key]) && is_string($_POST[$key])
        ? trim($_POST[$key])
        : null;
}

function stringLength(string $value): int
{
    return function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : strlen($value);
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    sendJson(405, ['success' => false, 'error' => 'POST requests only.']);
}

$name = postString('name');
$priceInput = postString('price');
$category = postString('category');
$description = postString('description') ?? '';
$stockInput = postString('stock');

if ($name === null || $name === '' || stringLength($name) > 255) {
    sendJson(400, ['success' => false, 'error' => 'Name is required and must be at most 255 characters.']);
}

if ($priceInput === null || !preg_match('/^\d+(?:\.\d{1,2})?$/D', $priceInput) || (float) $priceInput > 99999999.99) {
    sendJson(400, ['success' => false, 'error' => 'Price must be a non-negative number with at most two decimal places.']);
}

if ($category === null || $category === '' || stringLength($category) > 100) {
    sendJson(400, ['success' => false, 'error' => 'Category is required and must be at most 100 characters.']);
}

$stock = $stockInput !== null ? filter_var($stockInput, FILTER_VALIDATE_INT) : false;
if ($stock === false || $stock < 0) {
    sendJson(400, ['success' => false, 'error' => 'Stock must be a non-negative whole number.']);
}

if (!isset($_FILES['image']) || !is_array($_FILES['image'])) {
    sendJson(400, ['success' => false, 'error' => 'An image upload is required.']);
}

$imageUpload = $_FILES['image'];
if (($imageUpload['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
    sendJson(400, ['success' => false, 'error' => 'Image upload failed.']);
}

$maximumImageSize = 2 * 1024 * 1024;
if (!isset($imageUpload['size']) || $imageUpload['size'] <= 0 || $imageUpload['size'] > $maximumImageSize) {
    sendJson(400, ['success' => false, 'error' => 'Image must be larger than 0 bytes and no larger than 2 MB.']);
}

$temporaryPath = $imageUpload['tmp_name'] ?? '';
$originalName = $imageUpload['name'] ?? '';
if (!is_string($temporaryPath) || !is_uploaded_file($temporaryPath) || !is_string($originalName)) {
    sendJson(400, ['success' => false, 'error' => 'Invalid image upload.']);
}

$allowedExtensionsByMime = [
    'image/jpeg' => ['jpg', 'jpeg'],
    'image/png' => ['png'],
    'image/webp' => ['webp'],
];
$submittedExtension = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
$fileInfo = finfo_open(FILEINFO_MIME_TYPE);
$mimeType = $fileInfo !== false ? finfo_file($fileInfo, $temporaryPath) : false;
if ($fileInfo !== false) {
    finfo_close($fileInfo);
}

$imageInfo = @getimagesize($temporaryPath);
if (
    !is_string($mimeType)
    || !isset($allowedExtensionsByMime[$mimeType])
    || !in_array($submittedExtension, $allowedExtensionsByMime[$mimeType], true)
    || $imageInfo === false
    || ($imageInfo['mime'] ?? '') !== $mimeType
) {
    sendJson(400, ['success' => false, 'error' => 'Image must be a valid JPG, JPEG, PNG, or WEBP file.']);
}

$extension = $mimeType === 'image/jpeg' ? 'jpg' : ($mimeType === 'image/png' ? 'png' : 'webp');
$baseName = strtolower(pathinfo($originalName, PATHINFO_FILENAME));
$baseName = trim((string) preg_replace('/[^a-z0-9]+/', '-', $baseName), '-');
if ($baseName === '') {
    $baseName = strtolower((string) preg_replace('/[^a-z0-9]+/', '-', $name));
    $baseName = trim($baseName, '-') ?: 'product';
}

$imageDirectory = __DIR__ . DIRECTORY_SEPARATOR . 'images' . DIRECTORY_SEPARATOR . 'products';
$imagePath = null;

try {
    $pdo = require __DIR__ . '/config.php';

    if (!is_dir($imageDirectory) && !mkdir($imageDirectory, 0755, true) && !is_dir($imageDirectory)) {
        throw new RuntimeException('Could not create the product image directory.');
    }
    if (!is_writable($imageDirectory)) {
        throw new RuntimeException('The product image directory is not writable.');
    }

    do {
        $fileName = $baseName . '-' . bin2hex(random_bytes(8)) . '.' . $extension;
        $destination = $imageDirectory . DIRECTORY_SEPARATOR . $fileName;
    } while (file_exists($destination));

    if (!move_uploaded_file($temporaryPath, $destination)) {
        throw new RuntimeException('Could not store the uploaded image.');
    }
    $imagePath = 'images/products/' . $fileName;

    $statement = $pdo->prepare(
        'INSERT INTO products (name, price, category, description, stock, image)
         VALUES (:name, :price, :category, :description, :stock, :image)'
    );
    $statement->execute([
        ':name' => $name,
        ':price' => $priceInput,
        ':category' => $category,
        ':description' => $description,
        ':stock' => $stock,
        ':image' => $imagePath,
    ]);

    sendJson(201, [
        'success' => true,
        'message' => 'Product added successfully.',
        'product' => [
            'id' => (int) $pdo->lastInsertId(),
            'name' => $name,
            'price' => (float) $priceInput,
            'category' => $category,
            'description' => $description,
            'stock' => $stock,
            'image' => $imagePath,
        ],
    ]);
} catch (Throwable $error) {
    if ($imagePath !== null) {
        @unlink(__DIR__ . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $imagePath));
    }
    error_log($error->getMessage());
    sendJson(500, ['success' => false, 'error' => 'Could not save the product.']);
}
