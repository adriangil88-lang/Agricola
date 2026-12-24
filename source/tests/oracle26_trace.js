// Huella de comportamiento: 70 partidas con decisiones aleatorias (1-6 jugadores, con/sin cartas) -> hash de decisiones, opciones y puntuaciones.
const crypto = require('crypto');
const E = require('../src/engine.js'), C = require('../src/cards.js'); require('../src/cards_minor_fx.js'); require('../src/cards_occ_fx.js');
let x = 26001; const rnd = () => { x |= 0; x = x + 0x6D2B79F5 | 0; let z = Math.imul(x ^ x >>> 15, 1 | x); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
const h = crypto.createHash('sha1');
for (let g = 0; g < 70; g++) {
  const np = 1 + (g % 6), cards = (g >> 1) % 2 === 0, seed = 26100 + g * 7;
  try {
    const G = (cards ? C : E).newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed, settings: { notices: false, cards } }); E.run(G); let st = 0;
    while (G.pending && !G.over && st++ < 9000) { const pd = G.pending; h.update(pd.kind + pd.pid + pd.options.map(o => o.id || o.label).join(',')); const i = Math.floor(rnd() * pd.options.length); h.update(String(i)); E.choose(G, i); }
    h.update(JSON.stringify(G.result ? G.result.rows : 'no') + G.round);
  } catch (e) { h.update('ERR' + String(e.message).slice(0, 60)); }
}
console.log(h.digest('hex'));
