const fs = require('fs');
const vm = require('vm');

const code = fs.readFileSync('client/src/js/smart-refresh.js', 'utf8');

try {
  new vm.Script(code, { filename: 'smart-refresh.js' });
  console.log('Script parses OK!');
} catch (e) {
  console.log('Line of error:', e.stack);
}
