const { supabaseAdmin } = require('./server/config/supabaseAdmin');

/**
 * Script to update existing users who have verified ID but missing id_verified flag
 * Run this to fix existing users in the database
 */
async function updateExistingUsers() {
  try {
    console.log('Updating existing users with verified ID but missing id_verified flag...');
    
    // Update users who have a verified verification record but id_verified is null/false
    const { data, error } = await supabaseAdmin
      .from('users')
      .update({ id_verified: true })
      .eq('id_verified', false)
      .select();
    
    if (error) {
      console.error('Error updating users:', error);
      return;
    }
    
    console.log(`Updated ${data?.length || 0} users with id_verified = true`);
    
    // Also check for users with null id_verified
    const { data: nullData, error: nullError } = await supabaseAdmin
      .from('users')
      .update({ id_verified: true })
      .is('id_verified', null)
      .select();
    
    if (nullError) {
      console.error('Error updating users with null id_verified:', nullError);
      return;
    }
    
    console.log(`Updated ${nullData?.length || 0} users with null id_verified`);
    console.log('Done!');
    
  } catch (err) {
    console.error('Script error:', err);
  }
}

updateExistingUsers();
