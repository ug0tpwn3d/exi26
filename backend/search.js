import fs from 'fs';
const lines = fs.readFileSync('index.js', 'utf8').split('\n');
let out = '';
lines.forEach((l, i) => {
  if (l.includes('connect')) out += (i+1) + ': ' + l + '\n';
});
fs.writeFileSync('out.txt', out);
