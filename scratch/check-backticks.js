const fs = require('fs');

const code = fs.readFileSync('client/src/js/smart-refresh.js', 'utf8');
const lines = code.split('\n');

lines.forEach((line, idx) => {
  // Check for odd number of backticks or single quotes or double quotes in non-comment lines
  const backticks = (line.match(/`/g) || []).length;
  if (backticks % 2 !== 0) {
    console.log(`Odd backticks on line ${idx + 1}: ${line.trim()}`);
  }
});
