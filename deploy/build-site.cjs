const { createHash } = require('node:crypto');
const { mkdirSync, readFileSync, readdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8'
};

function listFiles(dir) {
  return readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(entry => {
    const name = dir + '/' + entry.name;
    return entry.isDirectory() ? listFiles(name) : [name];
  });
}

const files = [
  'index.html', ...listFiles('src'),
  'art/index.html', 'art/library.js', 'art/library.css', ...listFiles('art/sprites')
];
const assets = Object.fromEntries(files.map(file => {
  const body = readFileSync(path.join(root, file), 'utf8');
  const type = contentTypes[path.extname(file)];
  if (!type) throw new Error('Unsupported public asset: ' + file);
  const etag = '"' + createHash('sha256').update(body).digest('hex') + '"';
  return ['/' + file, { body, type, etag }];
}));
for (const file of ['index.html', 'art/index.html']) {
  for (const [, asset] of assets['/' + file].body.matchAll(/(?:src|href)="([^"#:]+)"/g)) {
    const relative = path.posix.normalize(path.posix.join(path.posix.dirname(file), asset));
    if (!assets['/' + relative]) throw new Error(file + ' references a missing asset: ' + asset);
  }
}

const server = path.join(root, 'dist', 'server');
mkdirSync(server, { recursive: true });
const handler = readFileSync(path.join(__dirname, 'site-worker.js'), 'utf8');
writeFileSync(path.join(server, 'index.js'), 'const assets = ' + JSON.stringify(assets) + ';\n' + handler);
console.log('Packaged ' + files.length + ' public files with the feedback API.');
