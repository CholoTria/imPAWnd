const { supabaseAdmin } = require('../config/supabaseAdmin');

/**
 * Seeding script to create an Admin user in Supabase Auth and the public "users" table.
 * Run this from the root directory with: node server/utils/seedAdmin.js
 */
async function seedAdmin() {
  const adminEmail = 'admin@impawnd.com';
  const adminPassword = 'AdminPassword123!'; // Make sure to change this in production!
  const givenName = 'System';
  const lastName = 'Administrator';
  const sex = 'Male';
  const barangay = 'Bayan';

  console.log(`🐾 Attempting to seed admin account: ${adminEmail}...`);

  try {
    // 1. Create the user in Supabase Auth via Admin API (pre-confirms email)
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: adminEmail,
      password: adminPassword,
      email_confirm: true,
    });

    if (authError) {
      if (authError.message.includes('already exists') || authError.message.includes('already registered')) {
        console.warn('⚠️ User already exists in Supabase Auth. Proceeding to check database profile...');
      } else {
        throw authError;
      }
    }

    // Retrieve user ID from Auth (either from newly created or by fetching existing)
    let userId;
    if (authData && authData.user) {
      userId = authData.user.id;
    } else {
      // Find existing auth user ID
      const { data: users, error: listError } = await supabaseAdmin.auth.admin.listUsers();
      if (listError) throw listError;
      const found = users.users.find(u => u.email === adminEmail);
      if (!found) throw new Error('Could not find existing user ID in Supabase Auth.');
      userId = found.id;
    }

    // 2. Check if profile already exists in the "users" table
    const { data: existingProfile } = await supabaseAdmin
      .from('users')
      .select('user_id')
      .eq('user_id', userId)
      .single();

    if (existingProfile) {
      // Profile exists, update it to ensure it is an Admin and verified
      console.log('🔄 Profile found. Updating role to Admin and setting email_verified to true...');
      const { error: updateError } = await supabaseAdmin
        .from('users')
        .update({
          role: 'Admin',
          email_verified: true,
        })
        .eq('user_id', userId);

      if (updateError) throw updateError;
    } else {
      // Insert new profile record
      console.log('✨ Creating new admin profile in "users" table...');
      const { error: profileError } = await supabaseAdmin
        .from('users')
        .insert({
          user_id: userId,
          given_name: givenName,
          last_name: lastName,
          email: adminEmail,
          sex: sex,
          barangay: barangay,
          role: 'Admin',
          email_verified: true,
        });

      if (profileError) throw profileError;
    }

    console.log('\n✅ Admin account seeded successfully!');
    console.log(`📧 Email: ${adminEmail}`);
    console.log(`🔑 Password: ${adminPassword}\n`);
    process.exit(0);

  } catch (err) {
    console.error('❌ Failed to seed admin user:', err.message || err);
    process.exit(1);
  }
}

seedAdmin();
