const https = require('https');

function get(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const options = {
      hostname: u.hostname,
      port: u.port,
      path: u.pathname + u.search,
      method: 'GET',
      headers
    };
    const req = https.request(options, (res) => {
      let rawData = '';
      res.on('data', (chunk) => { rawData += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(rawData);
          resolve({ status: res.statusCode, data: parsed });
        } catch (e) {
          resolve({ status: res.statusCode, data: rawData });
        }
      });
    });
    req.on('error', reject);
    req.end();
  });
}

async function querySystem() {
  const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt3eHprbmpycW5jdG5xd2l4ZHF1Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4Mzc1MDAzNywiZXhwIjoyMDk5MzI2MDM3fQ.8dBKmqsSYRQvICaQVPoOxtdCJyDohP9MnRu9qcqnea8';
  const supabaseUrl = 'https://kwxzknjrqnctnqwixdqu.supabase.co';

  const endpoints = [
    { table: 'pg_constraint', schema: 'pg_catalog' },
    { table: 'check_constraints', schema: 'information_schema' },
    { table: 'table_constraints', schema: 'information_schema' },
    { table: 'constraint_column_usage', schema: 'information_schema' }
  ];

  for (const ep of endpoints) {
    console.log(`🐾 Querying ${ep.schema}.${ep.table}...`);
    try {
      const headers = {
        'apikey': token,
        'Authorization': `Bearer ${token}`,
        'Accept-Profile': ep.schema,
        'Content-Profile': ep.schema
      };
      
      const res = await get(`${supabaseUrl}/rest/v1/${ep.table}?select=*`, headers);
      console.log(`Response Status: ${res.status}`);
      if (res.status === 200) {
        console.log(`✅ Success (showing first 3 items):`);
        console.log(JSON.stringify(res.data.slice(0, 3), null, 2));
        
        // Let's filter for reports_status_check
        const match = res.data.filter(c => c.conname === 'reports_status_check' || c.constraint_name === 'reports_status_check');
        if (match.length > 0) {
          console.log('🎯🎯🎯 FOUND CONSTR DETAILS:', JSON.stringify(match, null, 2));
        }
      } else {
        console.log(`❌ Failed:`, res.data);
      }
    } catch (err) {
      console.error(err);
    }
    console.log('--------------------------------------------------');
  }
}

querySystem();
