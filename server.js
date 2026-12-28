// Bare denne PC-en:       node server.js
// Også mobil på samme wifi: node server.js --mobil
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const PORT = process.env.PORT || 4826;
const MOBILE = process.argv.includes('--mobil');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const FILES = ['index.html', 'style.css', 'logic.js', 'app.js', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest', 'sw.js'];
http.createServer((req, res) => {
  const name = req.url.split('?')[0].slice(1) || 'index.html';
  if (!FILES.includes(name)) return res.writeHead(404).end('Finnes ikke');
  fs.readFile(path.join(__dirname, name), (err, data) => {
    if (err) return res.writeHead(500).end('Kunne ikke lese filen');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(name)] + '; charset=utf-8', 'Cache-Control': 'no-cache' }).end(data);
  });
}).listen(PORT, MOBILE ? '0.0.0.0' : 'localhost', () => {
  console.log(`Dagvev: http://localhost:${PORT}`);
  if (MOBILE) for (const [name, list] of Object.entries(os.networkInterfaces()))
    for (const a of list) if (a.family === 'IPv4' && !a.internal) console.log(`På mobilen: http://${a.address}:${PORT}  (${name})`);
});
