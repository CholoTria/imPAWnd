const fs = require('fs');
const vm = require('vm');

const code = fs.readFileSync('client/src/js/smart-refresh.js', 'utf8');
const lines = code.split('\n');

// Find where closing is missing inside SmartRefresh object
for (let i = 126; i <= lines.length; i++) {
  const testObj = lines.slice(126, i).join('\n') + '\n};';
  try {
    new vm.Script(testObj);
    console.log(`SmartRefresh object parses OK up to line ${i}`);
  } catch (e) {
    if (!e.message.includes('Unexpected end of input') && !e.message.includes('Unexpected token \';\'')) {
      console.log(`Error at line ${i}: ${e.message}`);
    }
  }
}
