const fs = require('fs');

const code = fs.readFileSync('client/src/js/smart-refresh.js', 'utf8');

let clean = code
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\/\/.*/g, '')
  .replace(/(`(?:\\`|[^`])*`|'(?:\\'|[^'])*'|"(?:\\"|[^"])*")/g, '""');

const lines = clean.split('\n');
let depth = 0;
lines.forEach((l, idx) => {
  let prev = depth;
  for (let c of l) {
    if (c === '{') depth++;
    if (c === '}') depth--;
  }
  if (depth !== prev) {
    console.log(`Line ${idx + 1} (depth ${depth}): ${lines[idx].trim()}`);
  }
});
