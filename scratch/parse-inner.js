const fs = require('fs');
const vm = require('vm');

const code = fs.readFileSync('client/src/js/smart-refresh.js', 'utf8');

// Strip IIFE wrapper: line 9 and line 423
const lines = code.split('\n');
console.log('Line count:', lines.length);

// Test wrapping in simple block
const innerCode = lines.slice(9, lines.length - 2).join('\n');

try {
  new vm.Script(innerCode);
  console.log('Inner code parses OK!');
} catch (e) {
  console.error('Inner code error:', e.message, 'at line', e.stack);
}
