-- Add cost column to users table with default value of 0
ALTER TABLE users ADD COLUMN cost DECIMAL(10,2) NOT NULL DEFAULT 0.00; 