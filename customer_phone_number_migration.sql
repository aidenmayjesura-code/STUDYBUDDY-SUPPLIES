USE studybuddy_supplies;

SET @customer_phone_column_exists = (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'customers'
    AND COLUMN_NAME = 'phone'
);

SET @customer_phone_number_column_exists = (
  SELECT COUNT(*)
  FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'customers'
    AND COLUMN_NAME = 'phone_number'
);

SET @customer_phone_number_migration = CASE
  WHEN @customer_phone_number_column_exists = 0 AND @customer_phone_column_exists = 1 THEN
    CONCAT(
      'ALTER TABLE customers CHANGE COLUMN phone phone_number VARCHAR(20) NOT NULL DEFAULT ',
      CHAR(39),
      CHAR(39)
    )
  WHEN @customer_phone_number_column_exists = 0 THEN
    CONCAT(
      'ALTER TABLE customers ADD COLUMN phone_number VARCHAR(20) NOT NULL DEFAULT ',
      CHAR(39),
      CHAR(39),
      ' AFTER full_name'
    )
  ELSE 'SELECT 1'
END;

PREPARE customer_phone_number_statement FROM @customer_phone_number_migration;
EXECUTE customer_phone_number_statement;
DEALLOCATE PREPARE customer_phone_number_statement;

SET @customer_phone_copy = IF(
  @customer_phone_column_exists = 1 AND @customer_phone_number_column_exists = 1,
  CONCAT(
    'UPDATE customers SET phone_number = phone WHERE (phone_number IS NULL OR phone_number = ',
    CHAR(39),
    CHAR(39),
    ') AND phone IS NOT NULL AND phone <> ',
    CHAR(39),
    CHAR(39)
  ),
  'SELECT 1'
);

PREPARE customer_phone_copy_statement FROM @customer_phone_copy;
EXECUTE customer_phone_copy_statement;
DEALLOCATE PREPARE customer_phone_copy_statement;
