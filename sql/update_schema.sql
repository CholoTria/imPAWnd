-- Schema updates to align the database with imPAWnd's design and requirements

-- 1. Add missing 'sex' column to 'users' table if it doesn't exist
ALTER TABLE users ADD COLUMN IF NOT EXISTS sex text CHECK (sex IN ('Male', 'Female'));

-- 2. Drop the old restrictive 'barangay' check constraint
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_barangay_check;

-- 3. Add updated constraint with all real Orani Bataan Barangays matching register.html
ALTER TABLE users ADD CONSTRAINT users_barangay_check CHECK (barangay IN (
  'Apollo', 
  'Bagong Paraiso', 
  'Balut', 
  'Bayan', 
  'Calero', 
  'Centro I', 
  'Centro II', 
  'Doña', 
  'Kabalutan', 
  'Kaparangan', 
  'Maria Fe', 
  'Masantol', 
  'Mulawin', 
  'Pag-asa', 
  'Palo Alto', 
  'Pantalan Bago', 
  'Pantalan Luma', 
  'Paraiso', 
  'Pukugo', 
  'Sibul', 
  'Silahis', 
  'Tagumpay', 
  'Tala', 
  'Talimundoc', 
  'Tenejero', 
  'Tugatog', 
  'Wawa'
));

-- 4. Drop and recreate the 'role' check constraint to ensure 'Resident' is allowed
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('Resident', 'Caretaker', 'Dog Catcher', 'Admin'));

-- 5. Alter table role default value to 'Resident'
ALTER TABLE users ALTER COLUMN role SET DEFAULT 'Resident';


-- 6. Add id_verified column to users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS id_verified boolean not null default false;
