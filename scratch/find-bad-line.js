const fs = require('fs');
const vm = require('vm');

const code = fs.readFileSync('client/src/js/smart-refresh.js', 'utf8');
const lines = code.split('\n');

// Test removing blocks from the middle of smart-refresh.js
// Header: lines 1-10
// Footer: line 423-424

for (let removeLine = 11; removeLine < 422; removeLine++) {
  const testLines = [...lines];
  testLines[removeLine] = '// ' + testLines[removeLine];
  const testCode = testLines.join('\n');
  try {
    new vm.Script(testCode);
    console.log(`Fixing line ${removeLine + 1} makes script VALID! Line content:`, lines[removeLine]);
  } catch (e) {}
}
