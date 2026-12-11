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

// Generador de Mapa Estilo Tibia (50x50)
// 0=Hierba | 1=Agua | 2=Camino | 3=Árbol (Talable) | 4=Piso Ciudad | 5=Muro Piedra | 6=Muelle | 7=Roca Mineral | 8=Yunque
const SIZE = 50;
const MAPA = Array.from({ length: SIZE }, () => Array(SIZE).fill(1));

// Continente Principal (Izquierda)
for (let y = 3; y < 46; y++) {
  for (let x = 3; x < 28; x++) {
    MAPA[y][x] = 0;
    if (Math.random() < 0.14) MAPA[y][x] = 3; // Árboles
    if (Math.random() < 0.05 && y > 25) MAPA[y][x] = 7; // Minas al sur
  }
}

// Isla Volcánica / Salvaje (Derecha)
for (let y = 8; y < 42; y++) {
  for (let x = 35; x < 47; x++) {
    MAPA[y][x] = 0;
    if (Math.random() < 0.12) MAPA[y][x] = 3;
    if (Math.random() < 0.08) MAPA[y][x] = 7;
  }
}

// Ciudad Principal (Thais-style)
for (let y = 5; y <= 14; y++) {
  for (let x = 5; x <= 15; x++) {
    MAPA[y][x] = (y === 5 || y === 14 || x === 5 || x === 15) ? 5 : 4;
  }
}
MAPA[14][10] = 4; // Puerta Sur
MAPA[10][15] = 4; // Puerta Este hacia el puerto
MAPA[8][8] = 8;   // Yunque de Herrería

// Camino hacia el puerto y muelle
for (let x = 16; x <= 28; x++) MAPA[10][x] = 2;
MAPA[10][28] = 6; MAPA[10][29] = 6; // Muelle Continente
MAPA[10][34] = 6; MAPA[10][35] = 6; // Muelle Isla
for (let x = 36; x <= 40; x++) MAPA[10][x] = 2;

// Camino hacia las minas del sur
for (let y = 15; y <= 35; y++) MAPA[y][10] = 2;

const ARMAS = {
  'Daga Oxidada': { dano: 8, alcance: 1 },
  'Espada de Hierro': { dano: 18, alcance: 1 },
  'Hacha de Guerra': { dano: 30, alcance: 1 },
  'Arco de Cazador': { dano: 22, alcance: 4 }
};

const jugadores = {};
let monstruos = [
  { id: 'm1', nombre: 'Lobo Salvaje', x: 12, y: 19, hp: 40, maxHp: 40, xp: 20, nivel: 1, color: '#6c757d' },
  { id: 'm2', nombre: 'Orco Guerrero', x: 14, y: 26, hp: 80, maxHp: 80, xp: 45, nivel: 3, color: '#386641' },
  { id: 'm3', nombre: 'Cíclope', x: 9, y: 34, hp: 140, maxHp: 140, xp: 90, nivel: 5, color: '#bc4749' },
  { id: 'm4', nombre: 'Dragón Joven', x: 41, y: 22, hp: 250, maxHp: 250, xp: 200, nivel: 8, color: '#d00000' }
];

wss.on('connection', (ws) => {
  const id = 'Heroe_' + Math.floor(Math.random() * 900 + 100);
  jugadores[id] = {
    id, x: 10, y: 10, hp: 100, maxHp: 100, nivel: 1, xp: 0,
    montura: false, arma: 'Daga Oxidada',
    inv: { madera: 0, hierro: 0, oro: 15 },
    skills: { tala: 1, mineria: 1, herreria: 1 }
  };

  ws.send(JSON.stringify({ tipo: 'init', id, mapa: MAPA, jugadores, monstruos }));
  broadcast({ tipo: 'nuevo', jugador: jugadores[id] });

  ws.on('message', (msg) => {
    const data = JSON.parse(msg);
    const p = jugadores[id];
    if (!p) return;

    if (data.tipo === 'mover') {
      const nx = p.x + data.dx;
      const ny = p.y + data.dy;
      const t = MAPA[ny] && MAPA[ny][nx];
      // Caminable: 0 (Hierba), 2 (Camino), 4 (Ciudad), 6 (Muelle)
      if ([0, 2, 4, 6].includes(t)) {
        p.x = nx; p.y = ny;
        broadcast({ tipo: 'actualizar', jugador: p });
      }
    }

    if (data.tipo === 'montura') {
      p.montura = !p.montura;
      broadcast({ tipo: 'actualizar', jugador: p });
    }

    if (data.tipo === 'viajar') {
      // Barco entre muelles (29,10) <-> (34,10)
      if (p.x === 29 && p.y === 10) { p.x = 34; p.y = 10; }
      else if (p.x === 34 && p.y === 10) { p.x = 29; p.y = 10; }
      broadcast({ tipo: 'actualizar', jugador: p });
    }

    if (data.tipo === 'interactuar') {
      // Buscar alrededor (tala, minería, yunque)
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const tx = p.x + dx, ty = p.y + dy;
          const tile = MAPA[ty] && MAPA[ty][tx];
          if (tile === 3) { // Talar árbol
            p.inv.madera += 1;
            p.skills.tala += 1;
            MAPA[ty][tx] = 0;
            setTimeout(() => { MAPA[ty][tx] = 3; broadcast({ tipo: 'mapa_tile', x: tx, y: ty, val: 3 }); }, 15000);
            broadcast({ tipo: 'mapa_tile', x: tx, y: ty, val: 0 });
            broadcast({ tipo: 'actualizar', jugador: p });
            return;
          }
          if (tile === 7) { // Minar hierro
            p.inv.hierro += 1;
            p.skills.mineria += 1;
            MAPA[ty][tx] = 0;
            setTimeout(() => { MAPA[ty][tx] = 7; broadcast({ tipo: 'mapa_tile', x: tx, y: ty, val: 7 }); }, 20000);
            broadcast({ tipo: 'mapa_tile', x: tx, y: ty, val: 0 });
            broadcast({ tipo: 'actualizar', jugador: p });
            return;
          }
          if (tile === 8) { // Yunque (Forjar mejor arma)
            if (p.inv.hierro >= 3 && p.inv.madera >= 2) {
              p.inv.hierro -= 3; p.inv.madera -= 2;
              p.arma = p.arma === 'Daga Oxidada' ? 'Espada de Hierro' : 'Hacha de Guerra';
              p.skills.herreria += 1;
              broadcast({ tipo: 'actualizar', jugador: p });
            }
            return;
          }
        }
      }
    }

    if (data.tipo === 'atacar') {
      const stats = ARMAS[p.arma] || ARMAS['Daga Oxidada'];
      monstruos.forEach(m => {
        const dist = Math.abs(m.x - p.x) + Math.abs(m.y - p.y);
        if (dist <= stats.alcance && m.hp > 0) {
          m.hp -= stats.dano;
          broadcast({ tipo: 'efecto', x: m.x, y: m.y, texto: `-${stats.dano}` });
          if (m.hp <= 0) {
            p.xp += m.xp;
            p.inv.oro += m.nivel * 10;
            if (p.xp >= p.nivel * 50) { p.nivel += 1; p.maxHp += 25; p.hp = p.maxHp; }
            setTimeout(() => { m.hp = m.maxHp; broadcast({ tipo: 'monstruos', monstruos }); }, 12000);
          }
          broadcast({ tipo: 'monstruos', monstruos });
          broadcast({ tipo: 'actualizar', jugador: p });
        }
      });
    }
  });

  ws.on('close', () => {
    delete jugadores[id];
    broadcast({ tipo: 'desconectar', id });
  });
});

// IA básica de monstruos
setInterval(() => {
  monstruos.forEach(m => {
    if (m.hp <= 0) return;
    const dirs = [[0,1],[0,-1],[1,0],[-1,0]];
    const [dx, dy] = dirs[Math.floor(Math.random() * dirs.length)];
    if ([0, 2].includes(MAPA[m.y + dy]?.[m.x + dx])) { m.x += dx; m.y += dy; }
  });
  broadcast({ tipo: 'monstruos', monstruos });
}, 2500);

function broadcast(data) {
  const str = JSON.stringify(data);
  wss.clients.forEach(c => { if (c.readyState === WebSocket.OPEN) c.send(str); });
}

server.listen(3000, () => console.log('Servidor MMORPG v2 listo en puerto 3000'));
