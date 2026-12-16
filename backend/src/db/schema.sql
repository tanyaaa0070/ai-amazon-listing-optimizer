CREATE TABLE IF NOT EXISTS listing_optimizations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  asin VARCHAR(10) NOT NULL,
  original_title TEXT NOT NULL,
  original_bullets JSON NOT NULL,
  original_description TEXT NOT NULL,
  optimized_title TEXT NOT NULL,
  optimized_bullets JSON NOT NULL,
  optimized_description TEXT NOT NULL,
  suggested_keywords JSON NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_asin (asin),
  INDEX idx_created_at (created_at),
  INDEX idx_asin_created_at (asin, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
