'use strict';
const fs = require('fs');

function loadCatalog(file) {
  const cat = JSON.parse(fs.readFileSync(file, 'utf8'));
  const ports = new Map();
  for (const game of cat.games) for (const port of game.ports) ports.set(port.id, { game, port });
  return {
    ...cat,
    ports,
    find(portId) {
      const hit = ports.get(portId);
      if (!hit) throw new Error('unknown_port');
      return hit;
    },
    game(id) {
      const g = cat.games.find((x) => x.id === id);
      if (!g) throw new Error('unknown_game');
      return g;
    }
  };
}
module.exports = { loadCatalog };
