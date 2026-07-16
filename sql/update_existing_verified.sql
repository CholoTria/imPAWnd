-- Update all existing users to id_verified = true
-- This covers admins and any users created before the id_verified column was added
UPDATE users SET id_verified = true;

-- Alternative: If you only want to update specific roles, use:
-- UPDATE users SET id_verified = true WHERE role IN ('Admin', 'Resident', 'Caretaker', 'Dog Catcher');