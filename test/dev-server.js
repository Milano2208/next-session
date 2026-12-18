'use strict';
// Tiny local server for previews: serves /public and the demo API. Not used in production.
const http = require('http');
const fs = require('fs');
const path = require('path');
const insights = require('../api/insights');

const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };
const port = Number(process.argv[2]) || 4173;

http
  .createServer((req, res) => {
    if (req.url.startsWith('/api/insights')) return insights(req, res);
    const file = req.url === '/' || req.url.startsWith('/?') ? '/index.html' : req.url.split('?')[0];
    const full = path.join(__dirname, '..', 'public', path.normalize(file));
    fs.readFile(full, (err, buf) => {
      if (err) {
        res.statusCode = 404;
        return res.end('not found');
      }
      res.setHeader('Content-Type', types[path.extname(full)] || 'text/plain');
      res.end(buf);
    });
  })
  .listen(port, () => console.log(`preview on http://localhost:${port}`));
