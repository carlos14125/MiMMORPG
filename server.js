const WebSocket = require('ws');
const http = require('http');
const fs = require('fs');
const path = require('path');

const server = http.createServer((req, res) => {
  const filePath = path.join(__dirname, 'www', 'index.html');
  fs.readFile(filePath, (err, content) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(content);
  });
});

const wss = new WebSocket.Server({ server });

// 0=Hierba | 1=Agua | 2=Camino | 3=Árbol | 4=Ciudad (Zona Segura)
const MAPA = [
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
  [1,4,4,4,4,4,2,0,0,0,3,0,0,0,0,0,0,3,0,1],
  [1,4,4,4,4,4,2,2,2,0,0,0,0,3,0,0,0,0,0,1],
  [1,4,4,4,4,4,4,4,2,0,0,0,0,0,0,0,3,0,0,1],
  [1,4,4,4,4,4,4,4,2,2,2,2,0,0,0,0,0,0,0,1],
  [1,1,1,2,1,1,1,1,0,0,0,2,0,3,0,0,0,0,0,1],
  [1,0,0,2,0,0,0,0,0,0,0,2,2,2,2,0,0,3,0,1],
  [1,0,3,2,0,0,3,0,0,0,0,0,0,0,2,0,0,0,0,1],
  [1,0,0,2,2,2,2,2,2,0,0,0,3,0,2,2,2,0,0,1],
  [1,0,0,0,0,0,0,0,2,0,0,0,0,0,0,0,2,0,0,1],
  [1,0,3,0,0,0,0,0,2,2,2,0,0,0,0,0,2,0,0,1],
  [1,0,0,0,0,3,0,0,0,0,2,0,0,3,0,0,0,0,0,1],
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,3,0,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
];

const jugadores = {};

wss.on('connection', (ws) => {
  const id = 'Heroe_' + Math.floor(Math.random() * 1000);
  jugadores[id] = { id, x: 3, y: 2, color: '#e63946', profesion: 'Aprendiz', arma: 'Espada Corta' };

  ws.send(JSON.stringify({ tipo: 'init', id, mapa: MAPA, jugadores }));
  broadcast({ tipo: 'nuevo', jugador: jugadores[id] });

  ws.on('message', (mensaje) => {
    const data = JSON.parse(mensaje);
    const p = jugadores[id];
    if (!p) return;

    if (data.tipo === 'mover') {
      const nx = p.x + data.dx;
      const ny = p.y + data.dy;
      if (MAPA[ny] && MAPA[ny][nx] !== undefined && MAPA[ny][nx] !== 1 && MAPA[ny][nx] !== 3) {
        p.x = nx;
        p.y = ny;
        broadcast({ tipo: 'actualizar', jugador: p });
      }
    }
  });

  ws.on('close', () => {
    delete jugadores[id];
    broadcast({ tipo: 'desconectar', id });
  });
});

function broadcast(data) {
  const str = JSON.stringify(data);
  wss.clients.forEach(c => { if (c.readyState === WebSocket.OPEN) c.send(str); });
}

server.listen(3000, () => console.log('Servidor listo en puerto 3000'));
