const fs = require('fs');

const code = fs.readFileSync('client/src/js/smart-refresh.js', 'utf8');

// Strip multi-line comments, single-line comments, strings
let clean = code
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\/\/.*/g, '')
  .replace(/(`(?:\\`|[^`])*`|'(?:\\'|[^'])*'|"(?:\\"|[^"])*")/g, '""');

const lines = clean.split('\n');
let depth = 0;
lines.forEach((l, idx) => {
  for (let c of l) {
    if (c === '{') depth++;
    if (c === '}') depth--;
  }
  if (depth < 0) console.log('Depth < 0 on line', idx + 1);
});
console.log('Final clean depth:', depth);
