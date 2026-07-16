-- Verification script to check if the database schema matches the code expectations
-- Run this in your Supabase SQL Editor to verify your database is set up correctly

-- 1. Check if users table exists and has all required columns
SELECT 
  column_name,
  data_type,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_name = 'users'
  AND table_schema = 'public'
ORDER BY ordinal_position;

-- 2. Check the role column constraint
SELECT 
  pg_get_constraintdef(c.oid) as constraint_definition
FROM pg_constraint c
JOIN pg_namespace n ON n.oid = c.connamespace
WHERE c.conrelid = 'users'::regclass
  AND c.conname LIKE '%role%';

-- 3. Check the barangay column constraint
SELECT 
  pg_get_constraintdef(c.oid) as constraint_definition
FROM pg_constraint c
JOIN pg_namespace n ON n.oid = c.connamespace
WHERE c.conrelid = 'users'::regclass
  AND c.conname LIKE '%barangay%';

-- 4. Check if email column has unique constraint
SELECT 
  pg_get_constraintdef(c.oid) as constraint_definition
FROM pg_constraint c
JOIN pg_namespace n ON n.oid = c.connamespace
WHERE c.conrelid = 'users'::regclass
  AND c.conname LIKE '%email%';

-- 5. Check if verifications table exists
SELECT 
  column_name,
  data_type,
  is_nullable
FROM information_schema.columns
WHERE table_name = 'verifications'
  AND table_schema = 'public'
ORDER BY ordinal_position;

-- 6. Count existing users
SELECT COUNT(*) as total_users FROM users;

-- 7. Sample user data (first 5 users)
SELECT 
  user_id,
  given_name,
  last_name,
  email,
  role,
  email_verified,
  created_at
FROM users
LIMIT 5;