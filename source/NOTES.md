# Agricola (Revised, scripted) digitalization — working notes

Workshop item: 1931752711 (EmielBoss). Save file: /home/claude/work/mod/mod.bin (TTS binary save, 379 KB).
Working CDN host for assets: https://cdn.steamusercontent.com + path of the URL in the save (cloud-3 host fails).
Assets downloaded: /home/claude/work/mod/img/NNN.bin (index = line in /home/claude/work/mod/urls.txt).

## Asset map (file numbers)
- 003 Table OBJ, 009 Rock OBJ, 119 Hay bale OBJ
- 007 rulebook PDF (txt: 007.txt), 008 appendix PDF (008.txt), 010 expansion 5-6 players rules (010.txt)
- 011-014,089,090 Family member OBJ (purple, red, white, blue, yellow, green); 015 stone,016 reed,017 vegetable,018 wood,019 clay,020 grain,
  021 wild boar,022 sheep,023 cattle OBJ; 024-031,091-094 stables/fences per colour OBJ; 032 starting player token OBJ
- 105 board bbox, 106 1-2p board ext, 108 side job tile, 109 game board, 112 3-4p variant tile, 115 3-4p ext, 117 5-6p ext OBJ
- 001,002,033,034 player farmyard boards (6910x4925); 104,107,110,111,113,114,116,118 board textures; 004,120 normal maps
- 005,006,035,037-072 piece/room/field/token textures (wood colours etc.), 083-088,095-103 misc card/token faces
- Card faces (grid sheets, cols x rows): 074 minor 10x6 (53 cards), 076 occ 10x5, 078 occ 10x5, 080 10x2, 081 8x2; backs 075,077,079,082
- Sliced cards: /home/claude/work/cards/<deck>_<idx>.png ; OCR: /home/claude/work/ocr/cards_ocr2.json (title + text)

## User rules (memory): exact rules frase a frase, FAQ > book; auto popups before auto actions; tables shown before rolls (n/a here);
choices as popups at decision time; AI optional decisions from self-learning (3 levels); one agent at a time; DON'T publish artifacts until user says;
zip max quality + separate adequate-quality build; iPhone 14 Pro target; schedule self message every 3 min while pending.

## Status
- [x] mod downloaded, assets downloaded (120/120), PDFs extracted to txt
- [x] card OCR done (ocr/cards_ocr2.json: 183 cards: minor_*, occA_*, occB_*, misc1_*, misc2_*) — needs manual verification vs images
- [x] rulebook+appendix(actions, scoring, terms)+expansion read
- [x] src/engine.js core rules (1-6 players, 14 rounds, majors, fences, harvest, scoring, linked spaces, 6p stacked majors); tests/random_play.js passes 180 random games (no cards yet)
- [ ] TODO engine: cards framework (s.cardHooks: minorOptions/applyMinor/playOcc/playMinor/ansOcc/ansMinor/onPrep/onFieldPhase/score/convertOptions/applyConvert/extraContainers), prereqs, traveling cards, 3p/4p lessons costs verified, solo rules (traveling cards removed)
- [ ] TODO open question: 5-6p Stone Oven x2 text says 'up to 4 grain into 5 food each' (looks like typo vs card 4 food) -> verify FAQ; engine currently 4 food per slot
- [ ] 3D view (three.js, OBJ+textures), AI (afterstate value fn, TD self-play, 3 levels), UI popups

## Cards progress (session 1)
- src/cards_minor_data.js: 52 minors transcribed (cost/vp/prereq/text) from images; minor_59 'Hidden' is just a placeholder back, ignore.
- Header contact sheets generated with tools/hdr.py <prefix> <start> <n> <out.png> (prefixes: minor, occA, occB, misc1, misc2) — view to read name/cost/VP/prereq; OCR text in ocr/cards_ocr2.json.
- TODO: occupations (occA 50ish, occB 50ish, misc1 20, misc2 16 = what exactly? check misc decks: likely occupations 4+/5+ and majors/other), then card effect code (hooks in engine).
- OPEN: Brook card says 'four action spaces above Fishing' but base column (Forest, Clay Pit, Reed Bank, Fishing) has only 3 above... check 3-4p / 5-6p extension boards (/tmp/b114 from img 114, 110 is base board).
- Broch: scoring exchange 2/4/6 stone -> 1/2/3 bonus. Mantelpiece -3 (bonus symbol) + 1 bonus/complete round left; no renovation.
- Hooks needed in engine: events (play, prep, useSpace, afterUseSpace, returnHome, harvestStart, fieldPhase, improvementBuilt, renovated, fenced, bake, familyGrew), modifiers (costMod, roomCost, fence alt cost, capacity+2, extra room, extra containers, score, convert).

## Cards progress (session 1, cont.)
- src/cards_occ_data.js: 96 occupations (occA = 48 base 1+/3+/4+, occB = 48 expansion 5+), text cleaned; the [farmer] symbol on 5-6p extension = the 6 linked spaces (lessons5a, copse5, lessons5b, modestWish, houseBuilding, travelPl5).
- misc1 (18 cards) = major improvements (10 base + 8 expansion); misc2 (14) = action space round cards. 'Hidden' cards = placeholders.
- Text of occupations is mostly OCR; re-verify against image (cards/occA_NN.png, occB_NN.png) when coding each effect.
- NEXT: engine card layer (events/modifiers), then effects for 52 minors + 96 occs; deal 7+7 hands; prerequisites; traveling cards; then AI + 3D + UI.

## Session 2 progress (card layer)
- engine.js: added H(s,ev,d) events (useSpace, improvementBuilt, renovated, familyGrew, plowed, baked, roundStart, returnHome, harvestStart, fieldPhase, fenced) and M(s,p,key,v,d) modifiers (roomCost, stableCost, renoCost, noRenovate, impCost, extraRoom, pastureBonus, fenceClay, fenceCost); frames cardAsk/cardAuto/cardPlay; credit() tracks building-resource gains (p.flags.bgain); roundGoods supports animals and 'plow'; fence frame f.free/f.one; api exports FR/ANS/etc. Backup of original at src/engine.bak1.js.
- src/cards.js: deal 7+7 (occ filtered by players, solo removes travelling minors), prereqs, minorOptions/applyMinor (travel -> left neighbour), occupation play frame (cost via payFood), event bus on(), modifiers mod(), score, convert, containers. Cards register with Cards.def(id,{on,mod,onPlay,fx,score,convert,applyConvert,containers}); player decisions via ASK/YN (cardAsk), automatic effects announced via AUTO (cardAuto -> OK popup for humans BEFORE effect).
- src/cards_minor_fx.js: effects for ~all 52 minors. NOT yet supported in engine: A026 Sleeping Corner (mod shareWish), B024 Lasso (mod lasso: two consecutive placements), B068 Beanfield (card field veg-only), L064 Highland Cattle container restricted to cattle ('only'), B056 Brook 'four spaces above Fishing' (currently forest/clayPit/reedBank, verify w/ board 115/116), Handplow ok via roundGoods 'plow'.
- tests: tests/random_cards.js (random), tests/cards_stress.js [N] (prefers card plays; N=3 fast, 40 slow). Never-played list printed at the end.
- OPTIONAL variant (rules appendix 008): extra action space tile (2p: Copse/Resource Market/Animal Market/Modest Wish; 3-4p: Animal Market + Modest Wish) — not in engine yet; implement as game option.
- NEXT: src/cards_occ_fx.js (96 occupations), engine support for the gaps above, sow field choice for human (engine auto-picks field), unit tests per card.

## Session 2 status (later)
- DONE: cards.js, cards_minor_fx.js (52), cards_occ_fx.js (95/96 occupations; only A171 Sidekick pending: needs board adjacency order). tests/cards_force.js passes for all defined cards (no crash/stuck), tests/random_cards.js 180 ok.
- Engine additions: card action spaces (cspace; B171,D170,D178,D179), Lasso, Sleeping Corner (shareWish), cost alternatives (costAlts: Frame Builder, Brushwood), renovation variants (Conservator direct stone), card fields (Beanfield p.cardFields cell 100), Highland Cattle container 'only', sow with field choice (+max), build max, free fencing/Hedge Keeper (fenceFree), beforePlace/workEnd/buildDone events, virtual use frames.
- TODO next: (1) verify each card text vs image (OCR risk) and the 5 open ambiguities; (2) Sidekick; (3) AI (afterstate value fn + TD self-play, 3 levels, learned optional decisions incl. card asks); (4) UI+3D (three.js, OBJ/textures, OK popups, draggable, stacking popups); (5) zip max quality + artifact (do NOT publish until user says); (6) optional extra action tile variant (2p/3-4p); (7) hand draft variant not needed.

## TTS layout info (from mod.bin BSON, parse with python bson (pymongo)); coords TTS units
- Game board mesh109 tex110 at (6.4,0.8,-0.8) rotY180; 5-6p extension mesh117 tex114 at (70.6,1.4,15.7) rotY180; other tiles (side/optional): mesh108/tex107 (61.3,-14.9), mesh112/tex113 (55.0,-14.9, 3-4p variant tile), mesh106/tex104 (67.5,-12.7, 1-2p ext), mesh115/tex116 (74.9,-12.7), mesh121/tex111 (58.1,-4.9). Table mesh003/tex120 scale 8.85 at (-1,0.5,0.1).
- Player pieces: Person (mesh 11,12,13,90 + other colours) scale 0.8; Fence/Stable per colour; farm boards Custom_Tile imgs 001/002/033/034 (scale ~7 at e.g. (-54.8,1.3,40) rotY135).
- AI: src/ai.js (linear afterstate value, softmax levels, MC regression), tests/train.js resumable -> ai/weights_state.json (snapshots easy@100, medium@500, hard@1500 games). Launch: nohup node tests/train.js 3000 3000 &
- Card text verification: sheets in /tmp/sheets (occA/occB/minor); occA_00 verified OK vs images (OCR quality high).

## Session 3 (3D)
- web/js/scene3d.js listo (Scene3D.create(canvas, {tex,obj}, opts) -> sync(state), focus('board'|'farm:i'|'majors'), render). Render OK en headless (/tmp/mkpage.py arma /tmp/test3d.html, /tmp/shot.py captura).
- Pendiente 3D: afinar celdas de granja (habitaciones/vallas), fichas de acción alineadas, tablero extensión posición.
- Siguiente: ui.js/app.js (popups, IA), build script, entrenar IA (ai/train.log), NO publicar.
- web/js/app.js listo (setup, popups arrastrables, bucle IA, HUD). Build de prueba: python3 /tmp/mkfull.py -> /tmp/full.html (8MB); /tmp/shot2.py prueba iPhone. Funciona de punta a punta.
- Pendiente UI: tocar espacios 3D (raycast) + popup apilado, selección de celdas, cartas con imágenes, tabla de puntuación, tras entrenar exportar pesos easy/medium/hard. Mover mkpage/mkfull a web/build/.
- Hecho: tocar espacios 3D (V.pick + tapBoard) probado con /tmp/shot3.py (web/build/). Pendiente: popup apilado, celdas/vallas, imágenes de cartas, pesos medium/hard (snap solo easy hasta 100 partidas).
- Hecho: selección de celdas 3D (V.pickCell, opciones con .cell). Pendiente: imágenes de cartas, popup apilado completo, pesos medium/hard.
- Hecho: imágenes de cartas (web/build/cardimgs.py -> /tmp/cardimgs.json, build 11.6MB). Entrenamiento relanzado con setsid (se moría con nohup). Pendiente: panel puntos, mayores, pesos medium/hard, auditoría reglas, zip HQ, Sidekick, ambigüedades.
- Hecho: panel Puntos (tabla por categoría). Entrenamiento vivo (~240 partidas, snap solo easy). Pendiente: panel Mayores, auditoría reglas, Sidekick, pesos medium/hard (esperar a 500/1500), zip HQ.
- Hecho: panel Mayores. Siguiente: auditoría de reglas.
- Build: python3 web/build/mkfull.py lite|hq -> /tmp/full.html | /tmp/full_hq.html; zip HQ provisional /tmp/Agricola_digital_HQ.zip (rehacer al final con pesos finales). Auditoría: solo/feeding/breeding OK; falta apéndice (acciones, puntuación, FAQ).
- Auditoría: puntuación/desempate/majors (incl. 5-6p costes y Horno piedra 4 comida) VERIFICADOS OK. Resuelto TODO stone oven. Falta: acciones del apéndice (Farm Expansion, Renovation, Fencing detalles, Wishes), Brook, Sidekick, variante ficha extra.
- Hecho: Sidekick A171 (engine FR/ANS.sidekick, SLOT_LEFT) y tests/rules_audit.js (Farm Expansion OK). Ya 96/96 ocupaciones. Falta auditar: renovación, vallas, deseos, cosecha; Brook; variante ficha extra; UI popup apilado; rebuild web tras cambios (python3 web/build/mkfull.py).
- Hecho: variante ficha extra (opts.variantTile; ids copseV,resMarketV,animalMarket,modestWish con tile:'vt'; checkbox en setup; tile 3D). Auditoría OK: farm expansion, renovación, houseRedev, deseo urgente, vallas costes. Brook: dudoso (3 espacios sobre Pesca en tablero) -> se deja como está. Pendiente: auditar cosecha/cría con tests, grain utilization, plow adyacencia, AI con variantTile, rebuild final con pesos, zip HQ final, MEMORIA.
- Hecho: 3D granja: personas en habitaciones, zoom granja. Tests cosecha: field phase + hambre OK. Pendiente: tests cría con pasto, grain utilization; AI+variantTile; esperar entrenamiento (500/1500); rebuild final + zip HQ; memoria.
- ENTRENAMIENTO: los procesos en background mueren al acabar el turno. Entrenar en primer plano: 'timeout 570 node tests/train.js 3000 3000 >> ai/train.log' (~190 partidas/9.5min). Estado: 580 partidas, snaps easy+medium. Hard a 1500.
- NIVELES verificados (tests/level_bench.js): hard 10/10 vs easy y medium, medium 8/10 vs easy. Snaps easy@100 medium@500 hard@1500 ya en build. Entrenamiento sigue (1590/3000) por si se quiere re-exportar. Build final lite 11.6MB y zip HQ regenerados.
- Verificación de textos de cartas vs imagen: occA COMPLETA (corregido A143 Stonecutter: ahora también mejoras impCost). Faltan hojas occB_00..05 y minor_00..05 (node tools/sheettxt.js <deck> <k> + ver /tmp/sheets/<deck>_0k.png).
- Verificadas occB_00..02 OK.
- occA y occB COMPLETAS verificadas. Faltan minor_00..05.
- minor_00..03 verificadas (Basket texto 'Immediately after'). Faltan minor_04, 05.
- VERIFICACIÓN DE TEXTOS COMPLETA (96 ocupaciones + 52 menores). Correcciones: A143, Basket, B108 comillas. Siguiente: más entrenamiento (primer plano), tests cría/grain util, rebuild final, zip HQ, avisar al usuario cuando todo listo y preguntar publicar.
- 3D: animales en pastos/establos/casa via Agricola.assign. Rebuild lite OK. Entrenamiento 1770/3000.
- Fix: assign() devuelve nulls si no hay animales (guard en scene3d).
- FINAL: entrenamiento 3000 completo; hard=final (gana 9/10 al snap1500). Build lite 11.6MB y zip HQ 44MB generados (/tmp/Agricola_digital_HQ.zip, /tmp/Agricola_digital_ligero.html). Pendiente: avisar usuario, preguntar si publicar artefacto.

## Session 3 — Auditoría por autojuego (tests/audit_selfplay.js)
- Verifica tras cada decisión: recursos/animales enteros>=0, personas 2-5, habitaciones conectadas, no degradar casa, vallas/establos contadores, campos/pastos adyacentes sin cartas, mayores únicos, un ocupante por espacio (salvo Deseo+A026, B178 Tag-Along), cartas de ronda por etapa, animales caben al inicio de turno, rondas 1..14, y puntuación final recalculada de forma independiente (todas las categorías + desempate).
- Resultado: ~700 partidas (np 1-6, con/sin cartas y variante, IA fácil/medio/difícil y aleatorio), ~120k comprobaciones: 0 violaciones del motor. Único hallazgo = B178 (legítimo, carta permite 2º ocupante).
- Pendiente: tests dirigidos de cría con pastos, Grain Utilization, popup de apilamiento; ambigüedades Brook/Mantelpiece/Sidekick; reconstruir lite+HQ+zip si cambia el motor. No publicar hasta que el usuario lo diga.
- Session 3 (cont.): tests/audit_capacity.js (canHold vs fuerza bruta independiente + capacidad de pastos = 2*celdas*2^establos): 13 028 comprobaciones, 0 discrepancias. tests/audit_grainutil.js: Grain Utilization siembra 3 granos, descuenta 1, bake omitido sin horno: OK. Cría verificada contra libro (máx 1 cría/tipo, requiere sitio, sin cocinar en fase de cría).
- Pendiente: test visual del popup de apilamiento (Playwright), ambigüedades Brook/Mantelpiece/Sidekick.

## Session 3 — UI v2 (app.js, scene3d.js)
Hecho: botón 👁 ocultar/mostrar fichas; ⚙ menú con «Confirmar mis acciones» (off por defecto, resumen+Confirmar/Cancelar, vale para todas las decisiones humanas incl. online); iluminado del rival (anillo pulsante + estela amarilla + toast «Rival»); animación de fichas deslizándose; doble toque en espacio/casilla = desglose, doble toque en carta = zoom; pantalla de inicio con partidas guardadas (se guarda semilla+historial de elecciones y se reproduce; determinismo verificado en tests/replay_det.js); orientación vertical/horizontal (horizontal: tablero a pantalla completa, barra lateral y desplegable de acción); clases phone/tablet/pc; online WebRTC directo (código manual, STUN público de Google solo para NAT, sin servidor de partida; lockstep por índices de elección; probado con 2 navegadores). Online = 2 jugadores, sin IA.
No publicado. Entregables: /tmp/Agricola_digital_HQ.zip, /tmp/Agricola_digital_ligero.html.

## Auditoría con oráculo (2026-12-14)
Ver tools/RULESAUDIT.md. Cambios: cría con elección, hornos dobles, bake slots, A056/A108 guard, A050, B175 (flags.hgf), B176 (occPlayable). Pendiente: reconstruir zip/ligero (hecho al final de esta sesión si aparece abajo), NO publicar hasta «Publica».
- 2da pasada: occKind (coste Lecciones), Mantelpiece x2, solo viajeras, verificación de cartas por imagen/OCR. Ver RULESAUDIT.md.
- Campaña solitaria (cards.js campGoal/campFood, deal(camp), app.js campMenu/campEnd), carátula cozy (Scene3D.cover), AI reentrenada (fine-tune a 3500 partidas).
- 2026-12-14: variante sin cartas (Meeting Place acumula, Side Job) y campaña multijugador (motor+tests). Falta UI de la campaña MP (opcional). Reconstruir zip.
- 2026-12-14 20:50: implementados drafts (full/quick/ten), mano viva 5/3, UI campaña MP; faltan team play y reglas de la casa. cardvals.json entrenado con tests/train_draft.js
- 2026-12-15: oracle2.js (caja negra) + 3 bugs reales corregidos (no-op, renovar 2 acciones, bonus artesanos 6p). Zip reconstruido; artefacto publicado NO actualizado (esperar 'Publica').
- Solitario: opción de elegir cartas y orden de rondas (menú > Opciones > Solitario); meta m.hp / m.ro.
- 2026-12-21/22: ambigüedades cerradas. Brook B056 = Bosque, Pozo de arcilla, Cañaveral + carta de la ronda 1 (columna de Pesca en img 110); Cards.aboveFishing actualizado. Mantelpiece y Sidekick: sin cambios (verificados con imagen/apéndice). Fallo real nuevo (oráculo 8 lo halló): Sheep Walker B104 oveja→jabalí no comprobaba cabida; ahora usa pushIntake (cocinar/soltar). Zip HQ y lite reconstruidos; artefacto NO actualizado (esperar «Publica»).
- 22-12-2026: auditoría frase a frase (tests/audit12.js, 46 filas, 0 violaciones). Motor sin cambios; artefacto NO actualizado.
- 22-12-2026: oráculo 12 (tests/oracle12.js) 0 violaciones; fix Hayward A170 sin planes; lite/zip reconstruidos; artefacto NO actualizado.
- 22-12-2026: oráculo 13 (catálogo de cartas) 0 violaciones; motor sin cambios.
- 22-12-2026: oráculo 14 (cobertura de cartas) 0 violaciones; motor sin cambios.
- 22-12-2026: oráculo 15 (IA) 0 violaciones; motor sin cambios.
- 22-12-2026: oráculo 16 (online/guardado/solitario/campañas/UI/límites) 0 violaciones; fix pureza de estado de cartas (cards.js peek); lite/HQ/zip reconstruidos; artefacto NO actualizado.
- 22-12-2026: oráculo 17 (robustez adversaria) 0 violaciones; 4 fallos corregidos (choose inválido, handPick, bonusFood, startPlayer) y guardas en app.js; lite/HQ/zip reconstruidos; artefacto NO actualizado.
- 22-12-2026: oráculo 18 (preparación/azar/equidad) 0 violaciones; motor sin cambios; artefacto NO actualizado.
- 22-12-2026: oráculo 19 (diferencial de regresión + dorado) 0 violaciones; motor sin cambios; artefacto NO actualizado.
- 22-12-2026: oráculo 20 (extremo a extremo en navegador, iPhone) 0 violaciones; motor/app sin cambios; artefacto NO actualizado.
- 22-12-2026: oráculo 21 (pares de cartas + opciones sin efecto) 0 violaciones; motor sin cambios; artefacto NO actualizado.
- Oráculo 22 (3D fidelity): extensión 3-6 jug. caras/posiciones corregidas; tests/oracle22.py
- Oráculo 23 (rendimiento/terminación/aprendizaje): cloneState sin log (~25% más rápido); tests/oracle23.js
- Oráculo 24 (portabilidad iPhone): sin defectos nuevos; tests/oracle24.py (necesita acorn en /tmp/acorn_t)
- Oráculo 25 (metamórfico): sin defectos nuevos; tests/oracle25.js
- Oráculo 26 (mutación automática): 30 mutantes, 0 huecos reales; tests/oracle26.js (+ oracle26_trace.js)
- Oráculo 27 (mutación estructural, borrado de sentencias): 30 mutantes, 0 huecos reales; MODE=del node tests/oracle26.js
- Oráculo 28 (2026-12-23): efectos de cartas vs texto (52 cartas, 1715 comprobaciones, 0 violaciones; mutación de cartas 30/30).
- Oráculo 28 ampliado (2026-12-23): 148/148 cartas con especificación de texto, 2.849 comprobaciones, cableado estático+dinámico, mutación 649/649 + 7/7 + 202/202.
- Oráculo 29: mutación de literales (119; 10 huecos cerrados) + corrección Claypipe bgain (engine.js); tests/oracle29.js
- Oráculo 30: libro de contabilidad por decisión, 521.450 comprobaciones, 27/27 mutantes, 0 defectos (tests/oracle30.js)
- Oráculo 31: matriz de trazabilidad reglamento→átomos→mutantes: 620 frases, 129 átomos, 114 vigilados, 0 sin vigilar, 15 sin mutante; sondas nuevas; línea muerta de startFood borrada
- Oráculo 32: enumeración exhaustiva de turnos (8,8 M comprobaciones, 44 reglas, 15/15 mutantes, 0 defectos); tests/oracle32.js; motor sin cambios
- Oráculo 33: verificador continuado (tests/verify_all.js): índice con huella 620 frases, autoprueba 9/9, 8 dudas con prueba y pregunta, visual iPhone; fix barra de estado en español; nada subido
