import http from 'node:http';
import fs from 'node:fs';

fs.mkdirSync('frames', { recursive: true });
http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method !== 'POST') return res.end();
  const i = Number(new URL(req.url, 'http://x').searchParams.get('i'));
  const file = fs.createWriteStream(`frames/${String(i).padStart(4, '0')}.jpg`);
  req.pipe(file).on('finish', () => res.end('ok'));
}).listen(5199, '127.0.0.1');