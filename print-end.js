const fs = require('fs');
const path = require('path');

try {
  const content = fs.readFileSync(path.join(__dirname, 'git_log_report_type.txt'), 'utf16le');
  const lines = content.split(/\r?\n/);
  console.log('--- Git Log Lines 900 to 979 ---');
  for (let i = 899; i < Math.min(lines.length, 979); i++) {
    console.log(`[Line ${i + 1}]: ${lines[i]}`);
  }
} catch (err) {
  console.error(err);
}
