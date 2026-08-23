const fs = require('fs');

const code = fs.readFileSync('client/src/js/smart-refresh.js', 'utf8');
const lines = code.split('\n');

let openParens = 0;
lines.forEach((line, idx) => {
  // Ignore comments
  const codeLine = line.replace(/\/\/.*/, '').replace(/\/\*.*?\*\//g, '');
  for (let c of codeLine) {
    if (c === '(') openParens++;
    if (c === ')') openParens--;
  }
  if (openParens < 0) {
    console.log(`Line ${idx + 1} parens dropped below 0! (${openParens}): ${line.trim()}`);
  }
});
console.log('Final open parens balance:', openParens);
