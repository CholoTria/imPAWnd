-- Update existing verified users: set id_verified = true for users who have verified ID records
UPDATE users SET id_verified = true 
WHERE user_id IN (
  SELECT DISTINCT user_id FROM verifications 
  WHERE verification_status = 'verified'
);