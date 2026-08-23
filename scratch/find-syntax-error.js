const fs = require('fs');
const vm = require('vm');

const code = fs.readFileSync('client/src/js/smart-refresh.js', 'utf8');
const lines = code.split('\n');

for (let i = 1; i <= lines.length; i++) {
  const snippet = lines.slice(0, i).join('\n') + '\n})(window);';
  try {
    new vm.Script(snippet);
    console.log(`Lines 1..${i}: PARSED OK`);
  } catch (e) {
    if (!e.message.includes('Unexpected token \')\'')) {
      console.log(`Lines 1..${i}: ERROR: ${e.message}`);
    }
  }
}
