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

// 0=Hierba | 1=Agua | 2=Camino | 3=Pino | 4=Piso Ciudad | 5=Muro Piedra | 6=Muelle | 7=Roca Hierro | 8=Yunque | 9=Roca Oro
const SIZE = 50;
const MAPA = Array.from({ length: SIZE }, () => Array(SIZE).fill(1));

// Continente Principal
for (let y = 3; y < 46; y++) {
  for (let x = 3; x < 28; x++) {
    MAPA[y][x] = 0;
    if (Math.random() < 0.13) MAPA[y][x] = 3;
    if (Math.random() < 0.04 && y > 22) MAPA[y][x] = 7;
    if (Math.random() < 0.02 && y > 32) MAPA[y][x] = 9;
  }
}

// Isla Volcánica / Dragones (Derecha)
for (let y = 8; y < 42; y++) {
  for (let x = 35; x < 47; x++) {
    MAPA[y][x] = 0;
    if (Math.random() < 0.10) MAPA[y][x] = 3;
    if (Math.random() < 0.07) MAPA[y][x] = 9;
  }
}

// Ciudad Principal (Thais-style)
for (let y = 5; y <= 14; y++) {
  for (let x = 5; x <= 15; x++) {
    MAPA[y][x] = (y === 5 || y === 14 || x === 5 || x === 15) ? 5 : 4;
  }
}
MAPA[14][10] = 4; // Puerta Sur
MAPA[10][15] = 4; // Puerta Este
MAPA[8][8] = 8;   // Yunque de Herrería

// Camino al puerto y muelle
for (let x = 16; x <= 28; x++) MAPA[10][x] = 2;
MAPA[10][28] = 6; MAPA[10][29] = 6;
MAPA[10][34] = 6; MAPA[10][35] = 6;
for (let x = 36; x <= 40; x++) MAPA[10][x] = 2;

// Camino al sur
for (let y = 15; y <= 36; y++) MAPA[y][10] = 2;

const ARMAS = {
  'Daga Oxidada': { dano: 10, alcance: 1, tipo: 'melee' },
  'Espada de Hierro': { dano: 22, alcance: 1, tipo: 'melee' },
  'Mandoble Real': { dano: 38, alcance: 1, tipo: 'melee' },
  'Arco de Cazador': { dano: 24, alcance: 4, tipo: 'flecha' },
  'Vara de Fuego': { dano: 28, alcance: 4, tipo: 'magia' }
};

const jugadores = {};
let monstruos = [
  { id: 'm1', sprite: 'lobo', nombre: 'Lobo Salvaje', x: 12, y: 19, hp: 45, maxHp: 45, xp: 25, nivel: 1 },
  { id: 'm2', sprite: 'lobo', nombre: 'Lobo Alfa', x: 8, y: 22, hp: 60, maxHp: 60, xp: 35, nivel: 2 },
  { id: 'm3', sprite: 'orco', nombre: 'Orco Guerrero', x: 14, y: 27, hp: 95, maxHp: 95, xp: 55, nivel: 3 },
  { id: 'm4', sprite: 'orco', nombre: 'Orco Berserker', x: 11, y: 31, hp: 130, maxHp: 130, xp: 75, nivel: 4 },
  { id: 'm5', sprite: 'dragon', nombre: 'Dragón Rojo', x: 40, y: 20, hp: 300, maxHp: 300, xp: 250, nivel: 8 }
];

wss.on('connection', (ws) => {
  const id = 'Heroe_' + Math.floor(Math.random() * 900 + 100);
  jugadores[id] = {
    id, x: 10, y: 10, hp: 100, maxHp: 100, mana: 50, maxMana: 50, nivel: 1, xp: 0,
    clase: 'Caballero', montura: false, arma: 'Daga Oxidada',
    arsenal: ['Daga Oxidada', 'Arco de Cazador', 'Vara de Fuego'],
    inv: { madera: 0, hierro: 0, oro: 25 },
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
      if ([0, 2, 4, 6].includes(t)) {
        p.x = nx; p.y = ny;
        broadcast({ tipo: 'actualizar', jugador: p });
      }
    }

    if (data.tipo === 'equipar' && p.arsenal.includes(data.arma)) {
      p.arma = data.arma;
      if (data.arma.includes('Arco')) p.clase = 'Arquero';
      else if (data.arma.includes('Vara')) p.clase = 'Mago';
      else p.clase = 'Caballero';
      broadcast({ tipo: 'actualizar', jugador: p });
    }

    if (data.tipo === 'montura') {
      p.montura = !p.montura;
      broadcast({ tipo: 'actualizar', jugador: p });
    }

    if (data.tipo === 'viajar') {
      if (p.x === 29 && p.y === 10) { p.x = 34; p.y = 10; }
      else if (p.x === 34 && p.y === 10) { p.x = 29; p.y = 10; }
      broadcast({ tipo: 'actualizar', jugador: p });
    }

    if (data.tipo === 'interactuar') {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const tx = p.x + dx, ty = p.y + dy;
          const tile = MAPA[ty] && MAPA[ty][tx];
          if (tile === 3) {
            p.inv.madera += 1; p.skills.tala += 1; MAPA[ty][tx] = 0;
            setTimeout(() => { MAPA[ty][tx] = 3; broadcast({ tipo: 'mapa_tile', x: tx, y: ty, val: 3 }); }, 15000);
            broadcast({ tipo: 'mapa_tile', x: tx, y: ty, val: 0 });
            broadcast({ tipo: 'efecto', x: tx, y: ty, texto: '+1 Madera', color: '#a3b18a' });
            broadcast({ tipo: 'actualizar', jugador: p });
            return;
          }
          if (tile === 7 || tile === 9) {
            const cant = tile === 9 ? 2 : 1;
            p.inv.hierro += cant; p.skills.mineria += 1; MAPA[ty][tx] = 0;
            setTimeout(() => { MAPA[ty][tx] = tile; broadcast({ tipo: 'mapa_tile', x: tx, y: ty, val: tile }); }, 20000);
            broadcast({ tipo: 'mapa_tile', x: tx, y: ty, val: 0 });
            broadcast({ tipo: 'efecto', x: tx, y: ty, texto: `+${cant} Hierro`, color: '#adb5bd' });
            broadcast({ tipo: 'actualizar', jugador: p });
            return;
          }
          if (tile === 8) {
            if (p.inv.hierro >= 3 && p.inv.madera >= 2) {
              p.inv.hierro -= 3; p.inv.madera -= 2;
              const nueva = !p.arsenal.includes('Espada de Hierro') ? 'Espada de Hierro' : 'Mandoble Real';
              if (!p.arsenal.includes(nueva)) p.arsenal.push(nueva);
              p.arma = nueva; p.clase = 'Caballero'; p.skills.herreria += 1;
              broadcast({ tipo: 'efecto', x: p.x, y: p.y, texto: `¡Forjado: ${nueva}!`, color: '#ffd166' });
              broadcast({ tipo: 'actualizar', jugador: p });
            } else {
              broadcast({ tipo: 'efecto', x: p.x, y: p.y, texto: 'Falta 3 Hierro y 2 Madera', color: '#ef476f' });
            }
            return;
          }
        }
      }
    }

    if (data.tipo === 'atacar') {
      const stats = ARMAS[p.arma] || ARMAS['Daga Oxidada'];
      let golpeo = false;
      monstruos.forEach(m => {
        if (golpeo || m.hp <= 0) return;
        const dist = Math.abs(m.x - p.x) + Math.abs(m.y - p.y);
        if (dist <= stats.alcance) {
          golpeo = true;
          m.hp -= stats.dano;
          if (stats.tipo !== 'melee') {
            broadcast({ tipo: 'proyectil', x1: p.x, y1: p.y, x2: m.x, y2: m.y, subtipo: stats.tipo });
          }
          broadcast({ tipo: 'efecto', x: m.x, y: m.y, texto: `-${stats.dano}`, color: '#ff4d6d' });
          if (m.hp <= 0) {
            p.xp += m.xp;
            p.inv.oro += m.nivel * 12;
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

setInterval(() => {
  monstruos.forEach(m => {
    if (m.hp <= 0) return;
    const dirs = [[0,1],[0,-1],[1,0],[-1,0]];
    const [dx, dy] = dirs[Math.floor(Math.random() * dirs.length)];
    if ([0, 2].includes(MAPA[m.y + dy]?.[m.x + dx])) { m.x += dx; m.y += dy; }
  });
  broadcast({ tipo: 'monstruos', monstruos });
}, 2400);

function broadcast(data) {
  const str = JSON.stringify(data);
  wss.clients.forEach(c => { if (c.readyState === WebSocket.OPEN) c.send(str); });
}

server.listen(3000, () => console.log('Servidor MMORPG Pixel-Art v3 listo'));
