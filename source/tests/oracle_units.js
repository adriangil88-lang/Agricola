'use strict';
/* Pruebas unitarias del oráculo sobre estados construidos: reglas de la expansión 5-6 (copias dobles) y puntuación del apéndice */
const E = require('../src/engine.js'); let bad = 0; const t = (n, a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log('FALLA', n, 'motor', JSON.stringify(a), 'esperado', JSON.stringify(b)); } };
const mk = (np) => { const s = E.newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'P' + i })), seed: 3, settings: { notices: false } }); return s; };
const s = mk(6), p = s.players[0];
// hornear con copias dobles (010: "Clay Oven x2: hasta 2 grano a 5 c/u"; "Stone Oven x2: hasta 4 grano a 5 c/u")
const bake = (maj, g) => { p.majors = maj; return E.bakeFood(p, g); };
t('clayoven x1, 2 grano', bake(['clayoven'], 2), 0 + 5 + 0); // 1 grano a 5, el 2º sin cocina no se puede -> bakeFood suma free=0
t('clayoven x2, 2 grano', bake(['clayoven', 'clayoven2'], 2), 10);
t('stoneoven x1, 2 grano', bake(['stoneoven'], 2), 8);
t('stoneoven x2, 4 grano', bake(['stoneoven', 'stoneoven2'], 4), 20);
t('clayoven + hearth, 3 grano', bake(['clayoven', 'hearth1'], 3), 5 + 3 + 3);
t('fireplace, 3 grano', bake(['fire1'], 3), 6);
t('hearth, 3 grano', bake(['hearth1'], 3), 9);
// puntuación: pares de artesanía (cada copia por separado)
const sc = (maj, res) => { p.majors = maj; Object.assign(p, res); const R = E.scorePlayer(s, p); return R; };
p.food = 0; ['wood', 'clay', 'reed', 'stone', 'grain', 'veg'].forEach(k => p[k] = 0);
let R = sc(['joinery'], { wood: 7 }); t('joinery 7 madera: bonus', R.bonus != null ? R.bonus : (R.majorBonus != null ? R.majorBonus : R.cardBonus), 3);
R = sc(['joinery', 'joinery2'], { wood: 7 }); t('2 joinery 7 madera: bonus (los recursos se gastan: 010 "spend up to 7 wood twice")', R.bonus != null ? R.bonus : (R.majorBonus != null ? R.majorBonus : R.cardBonus), 3);
R = sc(['joinery', 'joinery2'], { wood: 14 }); t('2 joinery 14 madera: bonus', R.bonus != null ? R.bonus : (R.majorBonus != null ? R.majorBonus : R.cardBonus), 6);
R = sc(['joinery', 'joinery2'], { wood: 8 }); t('2 joinery 8 madera: bonus (5+3)', R.bonus != null ? R.bonus : (R.majorBonus != null ? R.majorBonus : R.cardBonus), 3);
console.log('Claves de puntuación:', Object.keys(R).join(','));
console.log(bad ? bad + ' FALLOS' : 'unitarias OK');
