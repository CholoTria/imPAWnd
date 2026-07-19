const fs = require('fs');
const path = require('path');

try {
  const content = fs.readFileSync(path.join(__dirname, 'git_log_report_type.txt'), 'utf16le');
  console.log('File read successfully. Length:', content.length);

  // Find occurrences of "status" check or constraints around "reports"
  const lines = content.split(/\r?\n/);
  console.log('Total lines:', lines.length);

  // Search for lines containing "reports" and "status"
  lines.forEach((line, index) => {
    if (line.toLowerCase().includes('status') && line.toLowerCase().includes('check') && line.toLowerCase().includes('report')) {
      console.log(`[Line ${index + 1}]: ${line}`);
    }
  });

  // Search for lines around CREATE TABLE reports
  let found = false;
  lines.forEach((line, index) => {
    if (line.toLowerCase().includes('create table reports')) {
      console.log(`--- Found table reports creation at line ${index + 1} ---`);
      for (let i = Math.max(0, index - 2); i < Math.min(lines.length, index + 30); i++) {
        console.log(`[Line ${i + 1}]: ${lines[i]}`);
      }
    }
  });
} catch (err) {
  console.error(err);
}
