const { exec } = require('child_process');

console.log('Installing pg module...');
exec('npm install pg', (err, stdout, stderr) => {
  if (err) {
    console.error('Failed to install pg:', err);
    return;
  }
  console.log('pg installed successfully.');

  const { Client } = require('pg');
  const password = 'AdminPassword123!';
  const host = '2406:da14:1d4f:7402:9722:6cda:e289:721';
  const user = 'postgres';
  const database = 'postgres';

  const client = new Client({
    host,
    port: 5432,
    user,
    password,
    database,
    ssl: { rejectUnauthorized: false }
  });

  console.log(`Attempting to connect to postgres@${host} using password: ${password}...`);
  client.connect((err) => {
    if (err) {
      console.error('❌ Connection failed:', err.message);
      return;
    }
    console.log('✅ Connected successfully!');

    // Query the constraint definition
    const query = `
      SELECT pg_get_constraintdef(c.oid) as def
      FROM pg_constraint c
      WHERE c.conname = 'reports_status_check';
    `;

    client.query(query, (err, res) => {
      if (err) {
        console.error('❌ Query failed:', err.message);
      } else {
        console.log('🎯 CONSTRAINT DEFINITION:', res.rows[0] ? res.rows[0].def : 'Not found');
      }
      client.end();
    });
  });
});
