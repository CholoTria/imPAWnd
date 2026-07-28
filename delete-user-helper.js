require('dotenv').config({ path: '.env' });
const { createClient } = require('@supabase/supabase-js');

// Standard service role client bypasses RLS and allows auth management
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

async function deleteUserByEmail(emailInput) {
  if (!emailInput) {
    console.error('❌ Please provide the email address or email prefix of the user to delete.');
    console.error('Usage: node delete-user-helper.js <email>');
    process.exit(1);
  }

  try {
    console.log(`🔍 Searching for user matching: "${emailInput}"...`);

    // 1. Fetch user from Supabase Auth
    const { data: { users }, error: listError } = await supabase.auth.admin.listUsers();
    if (listError) throw listError;

    const user = users.find(u => 
      u.email.toLowerCase() === emailInput.toLowerCase() ||
      u.email.toLowerCase().startsWith(emailInput.toLowerCase() + '@') ||
      u.email.toLowerCase().split('@')[0] === emailInput.toLowerCase()
    );

    if (!user) {
      console.error(`❌ User with email/prefix "${emailInput}" not found in Supabase Authentication.`);
      process.exit(1);
    }

    const userId = user.id;
    console.log(`✅ Found User: ${user.email} (ID: ${userId})`);

    // 2. Clear/Delete references in public tables
    console.log(`\n🧹 Cleaning up database references for user ${userId}...`);

    // A. Clean verifications
    const { error: verifErr } = await supabase
      .from('verifications')
      .delete()
      .eq('user_id', userId);
    if (verifErr) {
      console.warn(`⚠️ Warning: Failed to delete verifications:`, verifErr.message);
    } else {
      console.log('✅ Deleted user verification records.');
    }

    // B. Clean reports (nullify or delete - here we delete them)
    const { error: reportsErr } = await supabase
      .from('reports')
      .delete()
      .eq('user_id', userId);
    if (reportsErr) {
      console.warn(`⚠️ Warning: Failed to delete reports:`, reportsErr.message);
    } else {
      console.log('✅ Deleted user reports.');
    }

    // C. Nullify verified_by on incidents instead of deleting them (to preserve incident logs)
    const { error: incidentsErr } = await supabase
      .from('incidents')
      .update({ verified_by: null })
      .eq('verified_by', userId);
    if (incidentsErr) {
      console.warn(`⚠️ Warning: Failed to update incidents:`, incidentsErr.message);
    } else {
      console.log('✅ Cleared user associations from incidents.');
    }

    // D. Delete from public.users table
    const { error: publicUsersErr } = await supabase
      .from('users')
      .delete()
      .eq('user_id', userId);
    if (publicUsersErr) {
      console.warn(`⚠️ Warning: Failed to delete from public.users table:`, publicUsersErr.message);
    } else {
      console.log('✅ Deleted profile from public.users.');
    }

    // 3. Delete from Supabase Auth
    console.log(`\n🔥 Deleting user from Supabase Auth...`);
    const { error: authDeleteErr } = await supabase.auth.admin.deleteUser(userId);
    if (authDeleteErr) throw authDeleteErr;

    console.log(`\n🎉 Successfully deleted user ${user.email} from both Database and Supabase Auth!`);
    process.exit(0);

  } catch (err) {
    console.error('\n❌ Deletion failed:', err.message || err);
    process.exit(1);
  }
}

// Get email argument from command line
const emailArg = process.argv[2];
deleteUserByEmail(emailArg);
