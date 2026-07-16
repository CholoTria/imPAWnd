-- Check for user_id mismatches between Supabase Auth and public.users table
-- This diagnostic will help identify why login fails after password change

-- 1. Show all users in the public.users table
SELECT 
  user_id,
  given_name,
  last_name,
  email,
  role,
  email_verified
FROM public.users
ORDER BY created_at;

-- 2. Show all users in Supabase Auth (this requires admin access)
-- Note: You may need to run this in Supabase Dashboard > Authentication > Users
-- or use the Supabase Admin API to get this list

-- 3. Check if there are any orphaned auth users (exist in auth but not in public.users)
-- This query shows auth.users that don't have a matching record in public.users
SELECT 
  au.id as auth_user_id,
  au.email,
  au.email_confirmed_at,
  pu.user_id as public_user_id,
  pu.given_name,
  pu.last_name
FROM auth.users au
LEFT JOIN public.users pu ON au.id = pu.user_id
WHERE pu.user_id IS NULL;

-- 4. Check if there are any orphaned public users (exist in public.users but not in auth)
SELECT 
  pu.user_id,
  pu.given_name,
  pu.last_name,
  pu.email,
  au.id as auth_user_id
FROM public.users pu
LEFT JOIN auth.users au ON pu.user_id = au.id
WHERE au.id IS NULL;

-- 5. Show the specific user you're trying to log in with
-- Replace 'your-email@example.com' with the actual email you're using
-- SELECT 
--   au.id as auth_user_id,
--   au.email,
--   au.email_confirmed_at,
--   pu.user_id as public_user_id,
--   pu.given_name,
--   pu.last_name,
--   pu.role
-- FROM auth.users au
-- LEFT JOIN public.users pu ON au.id = pu.user_id
-- WHERE au.email = 'your-email@example.com';