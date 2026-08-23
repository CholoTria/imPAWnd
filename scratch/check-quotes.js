const fs = require('fs');
const code = fs.readFileSync('client/src/js/smart-refresh.js', 'utf8');
const lines = code.split('\n');

lines.forEach((line, idx) => {
  const codeOnly = line.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '');
  const singles = (codeOnly.match(/'/g) || []).length;
  if (singles % 2 !== 0) {
    console.log(`Odd single quotes on line ${idx + 1}: ${line.trim()}`);
  }
});
