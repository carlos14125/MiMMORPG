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

// 0=Hierba | 1=Agua | 2=Camino | 3=Pino | 4=Piso Ciudad | 5=Muro | 6=Muelle | 7=Hierro | 8=Yunque | 9=Oro | 10=Nieve
const SIZE = 55;
const MAPA = Array.from({ length: SIZE }, () => Array(SIZE).fill(1));

// 1. Continente Principal (Oeste)
for (let y = 14; y < 48; y++) {
  for (let x = 3; x < 28; x++) {
    MAPA[y][x] = 0;
    if (Math.random() < 0.13) MAPA[y][x] = 3;
    if (Math.random() < 0.04 && y > 28) MAPA[y][x] = 7;
  }
}

// 2. Isla Volcánica (Este)
for (let y = 16; y < 45; y++) {
  for (let x = 35; x < 50; x++) {
    MAPA[y][x] = 0;
    if (Math.random() < 0.10) MAPA[y][x] = 3;
    if (Math.random() < 0.08) MAPA[y][x] = 9;
  }
}

// 3. Isla Helada (Norte)
for (let y = 2; y < 10; y++) {
  for (let x = 8; x < 32; x++) {
    MAPA[y][x] = 10;
    if (Math.random() < 0.12) MAPA[y][x] = 3;
    if (Math.random() < 0.06) MAPA[y][x] = 9;
  }
}

// Ciudad Principal (Thais-style)
for (let y = 16; y <= 25; y++) {
  for (let x = 5; x <= 15; x++) {
    MAPA[y][x] = (y === 16 || y === 25 || x === 5 || x === 15) ? 5 : 4;
  }
}
MAPA[25][10] = 4; // Puerta Sur
MAPA[21][15] = 4; // Puerta Este
MAPA[16][10] = 4; // Puerta Norte
MAPA[19][7] = 8;   // Yunque Herrería

// Caminos y Muelles
for (let x = 16; x <= 28; x++) MAPA[21][x] = 2;
MAPA[21][28] = 6; MAPA[21][29] = 6; // Muelle Este Continente
MAPA[21][34] = 6; MAPA[21][35] = 6; // Muelle Isla Volcánica
for (let x = 36; x <= 41; x++) MAPA[21][x] = 2;

// Muelle Norte hacia Isla Helada
MAPA[15][10] = 2; MAPA[14][10] = 6; MAPA[13][10] = 6;
MAPA[10][10] = 6; MAPA[9][10] = 6;
for (let x = 11; x <= 24; x++) MAPA[7][x] = 10;

// Camino Sur de caza
for (let y = 26; y <= 42; y++) MAPA[y][10] = 2;

const NPCS = [
  { id: 'npc_alquimista', nombre: 'Alquimista Maya', sprite: 'npc_maya', x: 12, y: 18, rol: 'tienda' },
  { id: 'npc_capitan', nombre: 'Capitán Jack', sprite: 'npc_jack', x: 13, y: 23, rol: 'mision' }
];

const MISIONES_POOL = [
  { objetivo: 'Lobo Salvaje', meta: 3, recompensaOro: 45, recompensaXp: 60 },
  { objetivo: 'Orco Guerrero', meta: 2, recompensaOro: 80, recompensaXp: 110 },
  { objetivo: 'Yeti Ancestral', meta: 2, recompensaOro: 130, recompensaXp: 180 },
  { objetivo: 'Dragón Rojo', meta: 1, recompensaOro: 250, recompensaXp: 350 }
];

const ARMAS = {
  'Daga Oxidada': { dano: 12, alcance: 1, tipo: 'melee', manaCost: 0 },
  'Espada de Hierro': { dano: 24, alcance: 1, tipo: 'melee', manaCost: 0 },
  'Mandoble Real': { dano: 40, alcance: 1, tipo: 'melee', manaCost: 0 },
  'Arco de Cazador': { dano: 26, alcance: 4, tipo: 'flecha', manaCost: 0 },
  'Vara de Fuego': { dano: 36, alcance: 4, tipo: 'magia', manaCost: 8 }
};

const jugadores = {};
let monstruos = [
  { id: 'm1', sprite: 'lobo', nombre: 'Lobo Salvaje', x: 12, y: 29, hp: 45, maxHp: 45, atk: 6, xp: 25, nivel: 1 },
  { id: 'm2', sprite: 'lobo', nombre: 'Lobo Salvaje', x: 8, y: 32, hp: 45, maxHp: 45, atk: 6, xp: 25, nivel: 1 },
  { id: 'm3', sprite: 'orco', nombre: 'Orco Guerrero', x: 14, y: 36, hp: 95, maxHp: 95, atk: 12, xp: 55, nivel: 3 },
  { id: 'm4', sprite: 'orco', nombre: 'Orco Guerrero', x: 9, y: 39, hp: 95, maxHp: 95, atk: 12, xp: 55, nivel: 3 },
  { id: 'm5', sprite: 'yeti', nombre: 'Yeti Ancestral', x: 18, y: 5, hp: 160, maxHp: 160, atk: 18, xp: 110, nivel: 5 },
  { id: 'm6', sprite: 'yeti', nombre: 'Yeti Ancestral', x: 25, y: 6, hp: 160, maxHp: 160, atk: 18, xp: 110, nivel: 5 },
  { id: 'm7', sprite: 'dragon', nombre: 'Dragón Rojo', x: 42, y: 28, hp: 320, maxHp: 320, atk: 28, xp: 260, nivel: 8 }
];

wss.on('connection', (ws) => {
  const id = 'Heroe_' + Math.floor(Math.random() * 900 + 100);
  jugadores[id] = {
    id, x: 10, y: 20, hp: 100, maxHp: 100, mana: 60, maxMana: 60, nivel: 1, xp: 0,
    clase: 'Caballero', montura: false, arma: 'Daga Oxidada',
    arsenal: ['Daga Oxidada', 'Arco de Cazador', 'Vara de Fuego'],
    inv: { madera: 0, hierro: 0, oro: 40, pocionHp: 2, pocionMp: 2 },
    skills: { tala: 1, mineria: 1, herreria: 1 },
    mision: null
  };

  ws.send(JSON.stringify({ tipo: 'init', id, mapa: MAPA, jugadores, monstruos, npcs: NPCS }));
  broadcast({ tipo: 'nuevo', jugador: jugadores[id] });

  ws.on('message', (msg) => {
    const data = JSON.parse(msg);
    const p = jugadores[id];
    if (!p) return;

    if (data.tipo === 'mover') {
      const nx = p.x + data.dx;
      const ny = p.y + data.dy;
      const t = MAPA[ny] && MAPA[ny][nx];
      if ([0, 2, 4, 6, 10].includes(t)) {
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

    if (data.tipo === 'usar_pocion') {
      if (data.clase === 'hp' && p.inv.pocionHp > 0 && p.hp < p.maxHp) {
        p.inv.pocionHp--;
        p.hp = Math.min(p.maxHp, p.hp + 50);
        broadcast({ tipo: 'efecto', x: p.x, y: p.y, texto: '+50 HP', color: '#06d6a0' });
      } else if (data.clase === 'mp' && p.inv.pocionMp > 0 && p.mana < p.maxMana) {
        p.inv.pocionMp--;
        p.mana = Math.min(p.maxMana, p.mana + 40);
        broadcast({ tipo: 'efecto', x: p.x, y: p.y, texto: '+40 MP', color: '#4cc9f0' });
      }
      broadcast({ tipo: 'actualizar', jugador: p });
    }

    if (data.tipo === 'comprar') {
      if (p.inv.oro >= 10) {
        p.inv.oro -= 10;
        if (data.item === 'hp') p.inv.pocionHp++;
        if (data.item === 'mp') p.inv.pocionMp++;
        broadcast({ tipo: 'efecto', x: p.x, y: p.y, texto: '¡Poción comprada!', color: '#ffd166' });
        broadcast({ tipo: 'actualizar', jugador: p });
      } else {
        broadcast({ tipo: 'efecto', x: p.x, y: p.y, texto: 'Oro insuficiente (10g)', color: '#ef476f' });
      }
    }

    if (data.tipo === 'montura') {
      p.montura = !p.montura;
      broadcast({ tipo: 'actualizar', jugador: p });
    }

    if (data.tipo === 'viajar') {
      // Puerto Este <-> Isla Volcánica
      if (p.x === 29 && p.y === 21) { p.x = 34; p.y = 21; }
      else if (p.x === 34 && p.y === 21) { p.x = 29; p.y = 21; }
      // Puerto Norte <-> Isla Helada
      else if (p.x === 10 && p.y === 13) { p.x = 10; p.y = 10; }
      else if (p.x === 10 && p.y === 10) { p.x = 10; p.y = 13; }
      broadcast({ tipo: 'actualizar', jugador: p });
    }

    if (data.tipo === 'interactuar') {
      // 1. Verificar NPCs cerca
      for (const npc of NPCS) {
        if (Math.abs(npc.x - p.x) <= 1 && Math.abs(npc.y - p.y) <= 1) {
          if (npc.rol === 'tienda') {
            ws.send(JSON.stringify({ tipo: 'abrir_tienda' }));
          } else if (npc.rol === 'mision') {
            if (!p.mision) {
              const m = MISIONES_POOL[Math.floor(Math.random() * MISIONES_POOL.length)];
              p.mision = { ...m, actual: 0 };
              broadcast({ tipo: 'efecto', x: p.x, y: p.y, texto: `Misión: ${m.meta}x ${m.objetivo}`, color: '#ffd166' });
            } else if (p.mision.actual >= p.mision.meta) {
              p.inv.oro += p.mision.recompensaOro;
              p.xp += p.mision.recompensaXp;
              broadcast({ tipo: 'efecto', x: p.x, y: p.y, texto: `¡Misión Lista! +${p.mision.recompensaOro}g`, color: '#06d6a0' });
              p.mision = null;
            } else {
              broadcast({ tipo: 'efecto', x: p.x, y: p.y, texto: `Progreso: ${p.mision.actual}/${p.mision.meta} ${p.mision.objetivo}`, color: '#4cc9f0' });
            }
            broadcast({ tipo: 'actualizar', jugador: p });
          }
          return;
        }
      }

      // 2. Verificar Recursos o Yunque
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
            p.inv.hierro += cant; p.skills.mineria += 1; MAPA[ty][tx] = tile === 9 ? 10 : 0;
            setTimeout(() => { MAPA[ty][tx] = tile; broadcast({ tipo: 'mapa_tile', x: tx, y: ty, val: tile }); }, 20000);
            broadcast({ tipo: 'mapa_tile', x: tx, y: ty, val: MAPA[ty][tx] });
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
              broadcast({ tipo: 'efecto', x: p.x, y: p.y, texto: 'Necesitas 3 Hierro + 2 Madera', color: '#ef476f' });
            }
            return;
          }
        }
      }
    }

    if (data.tipo === 'atacar') {
      const stats = ARMAS[p.arma] || ARMAS['Daga Oxidada'];
      if (stats.manaCost > 0) {
        if (p.mana < stats.manaCost) {
          broadcast({ tipo: 'efecto', x: p.x, y: p.y, texto: '¡Sin Maná!', color: '#4cc9f0' });
          return;
        }
        p.mana -= stats.manaCost;
      }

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
            if (p.mision && p.mision.objetivo === m.nombre) {
              p.mision.actual = Math.min(p.mision.meta, p.mision.actual + 1);
            }
            if (p.xp >= p.nivel * 60) {
              p.nivel += 1; p.maxHp += 25; p.hp = p.maxHp; p.maxMana += 15; p.mana = p.maxMana;
              broadcast({ tipo: 'efecto', x: p.x, y: p.y, texto: `¡SUBISTE A NIVEL ${p.nivel}!`, color: '#ffd166' });
            }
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

// IA y Contraataque de monstruos + Regeneración natural en ciudad
setInterval(() => {
  monstruos.forEach(m => {
    if (m.hp <= 0) return;
    // Buscar jugador adyacente para atacar
    let ataco = false;
    for (let id in jugadores) {
      const p = jugadores[id];
      const dist = Math.abs(m.x - p.x) + Math.abs(m.y - p.y);
      if (dist === 1 && MAPA[p.y]?.[p.x] !== 4) {
        p.hp = Math.max(0, p.hp - m.atk);
        broadcast({ tipo: 'efecto', x: p.x, y: p.y, texto: `-${m.atk}`, color: '#ff0055' });
        if (p.hp === 0) {
          p.x = 10; p.y = 20; p.hp = p.maxHp; p.mana = p.maxMana;
          broadcast({ tipo: 'efecto', x: p.x, y: p.y, texto: '¡Reviviste en el Templo!', color: '#ffd166' });
        }
        broadcast({ tipo: 'actualizar', jugador: p });
        ataco = true;
        break;
      }
    }
    if (!ataco) {
      const dirs = [[0,1],[0,-1],[1,0],[-1,0]];
      const [dx, dy] = dirs[Math.floor(Math.random() * dirs.length)];
      if ([0, 2, 10].includes(MAPA[m.y + dy]?.[m.x + dx])) { m.x += dx; m.y += dy; }
    }
  });

  // Regenerar HP/MP dentro de la ciudad (tile 4)
  for (let id in jugadores) {
    const p = jugadores[id];
    if (MAPA[p.y]?.[p.x] === 4 && (p.hp < p.maxHp || p.mana < p.maxMana)) {
      p.hp = Math.min(p.maxHp, p.hp + 5);
      p.mana = Math.min(p.maxMana, p.mana + 5);
      broadcast({ tipo: 'actualizar', jugador: p });
    }
  }
  broadcast({ tipo: 'monstruos', monstruos });
}, 2200);

function broadcast(data) {
  const str = JSON.stringify(data);
  wss.clients.forEach(c => { if (c.readyState === WebSocket.OPEN) c.send(str); });
}

server.listen(3000, () => console.log('Servidor MMORPG v4 (NPCs, Pociones, 3 Islas, Misiones) listo'));
