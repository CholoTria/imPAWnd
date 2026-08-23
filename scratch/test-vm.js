const fs = require('fs');
const vm = require('vm');

const code = fs.readFileSync('client/src/js/smart-refresh.js', 'utf8');

try {
  const script = new vm.Script(code, { filename: 'smart-refresh.js', lineOffset: 0 });
  console.log('SUCCESS! vm.Script parsed smart-refresh.js perfectly!');
} catch (e) {
  console.error('PARSE ERROR:', e);
}
