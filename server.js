const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const fs = require('fs');
const os = require('os');
const QRCode = require('qrcode');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 25e6 });
const PORT = process.env.PORT || 3000;
const FILE = 'messages.json';
const ROOM_PASSWORD = process.env.ROOM_PASSWORD || '1234';

app.use(express.static('public'));

let messages = [];
try { messages = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) {}
function save() { try { fs.writeFileSync(FILE, JSON.stringify(messages)); } catch (e) {} }

function getIP() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    if (/vmware|virtual|vethernet|bluetooth|vbox/i.test(name)) continue;
    for (const i of nets[name]) {
      if (i.family === 'IPv4' && !i.internal) return i.address;
    }
  }
  return 'localhost';
}

app.get('/qr', async (req, res) => {
  const proto = req.get('x-forwarded-proto') || req.protocol;
  let host = req.get('host');
  if (host.startsWith('localhost') || host.startsWith('127.0.0.1')) {
    host = getIP() + ':' + PORT;
  }
  const url = `${proto}://${host}`;
  res.json({ url, qr: await QRCode.toDataURL(url, { width: 300 }) });
});

io.on('connection', (socket) => {
  socket.on('join', (pass) => {
    if (pass !== ROOM_PASSWORD) {
      socket.emit('denied');
      return;
    }
    socket.authed = true;
    socket.emit('accepted');
    socket.emit('history', messages);
  });

  socket.on('message', (m) => {
    if (!socket.authed) return;
    m.time = Date.now();
    messages.push(m);
    save();
    io.emit('message', m);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('Server running on port ' + PORT);
  console.log('Phone: http://' + getIP() + ':' + PORT);
});