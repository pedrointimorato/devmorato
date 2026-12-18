import {
  BUILDING_CATEGORIES,
  BUILDING_ORDER,
  BUILDINGS,
  CATEGORY_ORDER,
  CITY_KINDS,
  CITY_RULES,
  COMMAND_RULES,
  COMMAND_TRAITS,
  COMMAND_TRAIT_ORDER,
  COUNTRIES,
  LOAN_RULES,
  COUNTRY_ORDER,
  FISCAL,
  FISCAL_ORDER,
  MAP,
  MAP_ORDER,
  MINISTER_EFFECT,
  MINISTER_TRAITS,
  MINISTRIES,
  MINISTRY_ORDER,
  POSITIONS,
  POSITION_ORDER,
  RETREAT_PCT,
  TERRAIN,
  TROOPS,
  TROOP_ORDER,
  VIEWBOX,
  capitalId,
  describeBuilding,
  describeCommandTrait,
  describeMinisterTrait,
  startBorderNames,
} from "./data.js";
import {
  absorbArmies,
  appointGeneral,
  appointMarshal,
  appointMinister,
  armiesIn,
  armyHp,
  atWar,
  breakPact,
  buildQuote,
  commanderOfArmy,
  commandersOf,
  commandUpkeep,
  commissionProvince,
  controllerId,
  demolishBuilding,
  dismissCommander,
  foundCity,
  foundQuote,
  countryStrength,
  createInitialState,
  declareWar,
  dismissNotice,
  effectTag,
  endTurn,
  isValidSave,
  loanQuote,
  marshalOf,
  maxRecruit,
  mergeArmies,
  migrateSave,
  ministerOf,
  ministerTrait,
  moveArmy,
  moveDestinations,
  offerLabel,
  officerTitle,
  officerTitleCap,
  production,
  promoteMarshal,
  provinceYield,
  playerBattles,
  propose,
  provincesOwned,
  recruitCost,
  repayLoan,
  regimentsIn,
  regimentsOfArmy,
  respondOffer,
  retreatArmy,
  retreatDestinations,
  setFiscal,
  setPosition,
  sideOf,
  splitArmy,
  startBuilding,
  statusWith,
  strikeNow,
  takeLoan,
  upcomingRound,
  assignCommander,
  recruit,
} from "./logic.js";

const SAVE_KEY = "expansao-v1";

let app = null;
let state = null;
const undoStack = [];
const ui = {
  tab: "provincia",
  provinceId: null,
  armyId: null,
  selectedIds: [],
  regimentId: null,
  paper: false,
  edition: null,
  buildCity: null,
  buildCat: "economia",
  recruitQty: 1,
  armyFilter: "",
  raiseId: null,
  adminSort: "name",
  adminDir: 1,
  adminFilter: "",
  commandTrait: "ataque",
  marshalTrait: "ataque",
  pendingMove: null,
  split: {},
  flash: "",
  hideEnd: false,
  confirmNew: false,
};

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));
}

export function mount(root) {
  app = root;
  app.addEventListener("click", onClick);
  app.addEventListener("change", onChange);
  app.addEventListener("keydown", onKey);
  app.addEventListener("pointerover", onHover);
  app.addEventListener("pointerout", onHover);
  app.addEventListener("pointerdown", onPointerDown);
  app.addEventListener("pointermove", onPointerMove);
  app.addEventListener("pointerup", onPointerUp);
  app.addEventListener("pointercancel", onPointerCancel);
  app.addEventListener("input", onInput);
  render();
}

export function debugState() {
  return state;
}

function render() {
  if (!state) {
    app.innerHTML = startScreen();
    return;
  }
  if (ui.paper) {
    app.innerHTML = gazetteScreen();
    return;
  }
  app.innerHTML = gameScreen();
}

function startScreen() {
  const save = readSave();
  const cards = COUNTRY_ORDER.map((id) => {
    const c = COUNTRIES[id];
    const borders = startBorderNames(id);
    const cap = MAP[capitalId(id)].name;
    return `<button type="button" class="country-card" data-action="pick" data-id="${id}" style="border-color:${c.dark}">
      <span class="dot" style="background:${c.color}"></span>
      <strong>${esc(c.name)}</strong>
      <span>Capital: ${esc(cap)}</span>
      <span>${esc(c.blurb)}</span>
      <span>Faz fronteira com ${esc(borders.join(", "))}.</span>
    </button>`;
  }).join("");
  return `<div class="start">
    <header class="start-head">
      <a href="../../index.html">← intimorato.dev</a>
      <h1>EXPANSÃO</h1>
      <p>Cinco coroas, cinquenta províncias, generais, marechais e um gabinete. Você governa um país, move exércitos entre províncias e decide guerra e paz.</p>
      <div class="row">
        ${save ? `<button type="button" data-action="continue">Continuar partida salva</button>` : ""}
        <a href="#como-jogar">Como jogar</a>
      </div>
    </header>
    <div class="country-grid">${cards}</div>
    <article class="start-head help" id="como-jogar" style="margin-top:0.8rem">
      ${helpHtml()}
    </article>
  </div>`;
}

function gameScreen() {
  const me = COUNTRIES[state.playerId];
  const country = state.countries[state.playerId];
  const battles = playerBattles(state);
  const offers = state.offers.filter((o) => o.to === state.playerId);
  return `<div class="shell">
    <header class="topbar">
      <div class="brand">
        <a href="../../index.html">intimorato.dev</a>
        <h1>EXPANSÃO</h1>
      </div>
      <div class="stats">
        <span class="swatch" style="background:${me.color}"></span>
        <strong>${esc(me.name)}</strong>
        <span>Turno ${state.turn}</span>
        <span>Ouro ${country.gold}</span>
        <span>Mão de obra ${country.manpower}</span>
      </div>
      <div class="top-actions">
        <button type="button" class="secondary" data-action="open-paper">A Gazeta</button>
        <button type="button" class="secondary" data-action="save">Salvar</button>
        <button type="button" class="secondary" data-action="load">Carregar</button>
        <button type="button" class="secondary" data-action="ask-new">Novo jogo</button>
        ${undoButton()}
        <button type="button" class="end-turn" data-action="end" ${state.phase === "play" ? "" : "disabled"}>Encerrar turno</button>
      </div>
    </header>
    ${ui.flash ? `<p class="flash" role="status">${esc(ui.flash)}</p>` : ""}
    ${endBanner()}
    <div class="layout">
      <section class="map-card">
        <div class="map-scroll">${mapSvg()}</div>
        <p class="map-hint">Toque longo num exército e arraste. No mapa vazio, o toque longo abre a caixa de seleção.</p>
        <div class="map-foot">
          <span id="hover-name">${esc(hoverText())}</span>
          <span class="muted">Amarelo: dá para marchar · o clique seleciona a província · arraste o exército para a ordem</span>
        </div>
        <ul class="legend">
          ${COUNTRY_ORDER.filter((id) => !state.countries[id].eliminated).map((id) => {
            const c = COUNTRIES[id];
            const n = provincesOwned(state, id).length;
            return `<li><button type="button" data-action="focus-country" data-id="${id}"><span class="dot" style="background:${c.color}"></span>${esc(c.name)} (${n})</button></li>`;
          }).join("")}
        </ul>
      </section>
      <aside class="panel">
        <div class="tabs" role="tablist">
          ${tabButton("provincia", "Província")}
          ${tabButton("exercito", "Exército", playerArmies().length)}
          ${tabButton("admin", "Administração")}
          ${tabButton("banco", "Banco")}
          ${tabButton("diplomacia", "Diplomacia", offers.length)}
          ${tabButton("relato", "Relato")}
          ${tabButton("ajuda", "Como jogar")}
        </div>
        ${ui.tab === "provincia" ? provinceTab() : ""}
        ${ui.tab === "exercito" ? armyTab() : ""}
        ${ui.tab === "admin" ? adminTab() : ""}
        ${ui.tab === "banco" ? bankTab() : ""}
        ${ui.tab === "diplomacia" ? diplomacyTab(offers) : ""}
        ${ui.tab === "relato" ? reportTab() : ""}
        ${ui.tab === "ajuda" ? `<article class="help">${helpHtml()}</article>` : ""}
        ${battles.length ? battleAlert(battles) : ""}
      </aside>
    </div>
    <section class="chronicle" aria-live="polite">
      <div class="row">
        <h2>Últimos fatos</h2>
        <button type="button" data-action="open-paper">Ler A Gazeta de Expansão</button>
      </div>
      <ol>${state.log.slice(-6).reverse().map((line) => `<li>T${line.turn}. ${esc(line.text)}</li>`).join("") || "<li>Nada ainda.</li>"}</ol>
    </section>
    <div id="drag-ghost" hidden></div>
    <div class="quickbar">
      <span>Ouro ${country.gold} · Mão ${country.manpower}</span>
      ${undoButton()}
      <button type="button" data-action="end" ${state.phase === "play" ? "" : "disabled"}>Encerrar turno</button>
    </div>
    ${modalHtml()}
  </div>`;
}

function tabButton(id, label, badge) {
  const on = ui.tab === id ? "true" : "false";
  const extra = badge ? `<span class="badge">${badge}</span>` : "";
  return `<button type="button" role="tab" aria-selected="${on}" data-action="tab" data-id="${id}">${label}${extra}</button>`;
}

function endBanner() {
  if (state.phase === "play" || !ui.hideEnd) return "";
  const bad = state.phase === "defeat";
  const title = bad ? "Derrota" : "Vitória";
  const text = bad
    ? "A sua coroa caiu. O continente segue sem você."
    : "Os outros países foram anexados. O continente é seu.";
  return `<div class="banner-end ${bad ? "bad" : ""}"><strong>${title}.</strong> ${text}</div>`;
}

function hoverText() {
  if (!ui.provinceId || !MAP[ui.provinceId]) return "Toque uma província.";
  return provinceSummary(ui.provinceId);
}

function provinceSummary(pid) {
  const map = MAP[pid];
  const p = state.provinces[pid];
  const owner = COUNTRIES[p.ownerId].name;
  let text = `${map.name} — ${owner}`;
  if (map.isCapital && map.capitalOf === p.ownerId && !state.countries[p.ownerId].eliminated) text += " · capital";
  else if (map.isCapital) text += " · antiga capital";
  if (p.occupierId) text += ` · ocupada por ${COUNTRIES[p.occupierId].name}`;
  if (state.battles[pid]) text += " · batalha";
  return text;
}

function mapSvg() {
  const moves = new Set();
  for (const army of selectedArmies()) {
    for (const id of moveDestinations(state, army)) moves.add(id);
  }
  const shapes = MAP_ORDER.map((id) => {
    const map = MAP[id];
    const p = state.provinces[id];
    const owner = COUNTRIES[p.ownerId];
    const selected = ui.provinceId === id;
    const battle = !!state.battles[id];
    const legal = moves.has(id);
    let stroke = owner.dark;
    let width = 1.6;
    if (controllerId(state, id) === state.playerId) {
      stroke = "#f7fbff";
      width = 2.4;
    }
    if (legal) {
      stroke = "#ffe14a";
      width = 4;
    }
    if (battle) {
      stroke = "#2a120c";
      width = 3.4;
    }
    if (selected) {
      stroke = "#0066cc";
      width = 4.2;
    }
    const label = provinceSummary(id);
    const occ = p.occupierId ? COUNTRIES[p.occupierId].color : "";
    return `<g data-action="province" data-id="${id}" data-label="${esc(label)}" tabindex="0" role="button" aria-label="${esc(label)}">
      <polygon points="${map.points}" fill="${owner.color}" stroke="${stroke}" stroke-width="${width}" class="${battle ? "battle-stroke" : ""}" ${legal ? 'stroke-dasharray="5 3"' : ""}/>
      ${occ ? `<polygon points="${map.points}" fill="${occ}" opacity="0.62"/>` : ""}
      ${occ ? `<polygon points="${map.points}" fill="url(#hatch)"/>` : ""}
      ${cityMarks(map, p)}
    </g>`;
  }).join("");
  const byProvince = {};
  for (const army of Object.values(state.armies)) (byProvince[army.provinceId] ||= []).push(army);
  const markers = Object.values(byProvince).map((list) => {
    list.sort((a, b) => a.name.localeCompare(b.name, "pt"));
    return list.map((army, index) => {
      const map = MAP[army.provinceId];
      if (!map) return "";
      const spot = tokenSpot(map.cx, map.cy, index, list.length);
      const color = COUNTRIES[army.owner].color;
      const mine = army.owner === state.playerId;
      const picked = mine && ui.selectedIds.includes(army.id);
      const n = regimentsOfArmy(state, army.id).length;
      const commander = commanderOfArmy(state, army.id);
      const ring = commander
        ? `<circle cx="${spot.x}" cy="${spot.y}" r="16" fill="none" stroke="${commander.rank === "marechal" ? "#6b3fa0" : "#c4920a"}" stroke-width="2"/>`
        : "";
      const who = commander ? `, comando de ${commander.name}` : "";
      return `<g class="token${picked ? " token-selected" : ""}" data-army="${army.id}" data-owner="${army.owner}" data-province="${army.provinceId}" data-cx="${spot.x}" data-cy="${spot.y}" tabindex="0" role="button" aria-label="${esc(army.name)}, ${n} tropas${esc(who)}">
        ${ring}
        <circle cx="${spot.x}" cy="${spot.y}" r="12" fill="${mine ? "#f5f5f5" : "#1d1a16"}" stroke="${color}" stroke-width="3"/>
        <text x="${spot.x}" y="${spot.y + 4}" text-anchor="middle" font-size="11" font-family="Courier New, monospace" fill="${mine ? "#1d1a16" : "#f5f5f5"}">${n}</text>
      </g>`;
    }).join("");
  }).join("");
  return `<svg class="map" viewBox="${VIEWBOX}" role="group" aria-label="Mapa de Expansão">
    <defs>
      <pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(40)">
        <line x1="0" y1="0" x2="0" y2="7" stroke="rgba(20,16,12,0.5)" stroke-width="2"/>
      </pattern>
    </defs>
    <text class="sea-label" x="18" y="22">Mar de Lume</text>
    ${shapes}
    ${markers}
    <rect id="marquee" class="marquee" x="0" y="0" width="0" height="0" visibility="hidden"></rect>
  </svg>`;
}

function tokenSpot(cx, cy, index, total) {
  if (total <= 1) return { x: cx.toFixed(1), y: (cy + 10).toFixed(1) };
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / total;
  return {
    x: (cx + Math.cos(angle) * 15).toFixed(1),
    y: (cy + 8 + Math.sin(angle) * 13).toFixed(1),
  };
}

function cityMarks(map, province) {
  const cities = province.cities || [];
  const federal = cities.some((city) => city.kind === "federal");
  const founded = cities.filter((city) => city.kind === "founded").length;
  const markX = map.cx + (federal ? 13 : 0);
  const markY = map.cy - 16;
  const bits = [];
  if (federal) bits.push(`<polygon class="cap-star" points="${star(map.cx - 8, map.cy - 16, 8)}" fill="#fff8dc" stroke="#2a3144" stroke-width="1"/>`);
  bits.push(`<rect class="city-mark" x="${(markX - 3.2).toFixed(1)}" y="${(markY - 3.2).toFixed(1)}" width="6.4" height="6.4" fill="#f5f5f5" stroke="#2a3144" stroke-width="1"/>`);
  if (founded) bits.push(`<text class="city-count" x="${(markX + 8).toFixed(1)}" y="${(markY + 3).toFixed(1)}" font-size="8" font-family="Courier New, monospace" fill="#1d1a16">+${founded}</text>`);
  return bits.join("");
}

function star(cx, cy, r) {
  const pts = [];
  for (let i = 0; i < 5; i++) {
    const outer = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    const inner = outer + Math.PI / 5;
    pts.push(`${(cx + Math.cos(outer) * r).toFixed(1)},${(cy + Math.sin(outer) * r).toFixed(1)}`);
    pts.push(`${(cx + Math.cos(inner) * r * 0.42).toFixed(1)},${(cy + Math.sin(inner) * r * 0.42).toFixed(1)}`);
  }
  return pts.join(" ");
}

function selectedArmy() {
  const army = state.armies[ui.armyId];
  if (!army || army.owner !== state.playerId) return null;
  return army;
}

function selectedArmies() {
  ui.selectedIds = ui.selectedIds.filter((id) => state.armies[id] && state.armies[id].owner === state.playerId);
  if (ui.armyId && !ui.selectedIds.includes(ui.armyId) && state.armies[ui.armyId]?.owner === state.playerId) {
    ui.selectedIds = [ui.armyId, ...ui.selectedIds];
  }
  if (!ui.selectedIds.includes(ui.armyId)) ui.armyId = ui.selectedIds[0] || null;
  return ui.selectedIds.map((id) => state.armies[id]);
}

function setSelection(ids) {
  const clean = [];
  for (const id of ids) {
    if (!clean.includes(id) && state.armies[id] && state.armies[id].owner === state.playerId) clean.push(id);
  }
  ui.selectedIds = clean;
  ui.armyId = clean[0] || null;
}

function toggleSelection(id) {
  if (!state.armies[id] || state.armies[id].owner !== state.playerId) return;
  if (ui.selectedIds.includes(id)) setSelection(ui.selectedIds.filter((item) => item !== id));
  else setSelection([...ui.selectedIds, id]);
}

function provinceHostile(pid) {
  return armiesIn(state, pid).some((army) => army.owner !== state.playerId && atWar(state, state.playerId, army.owner));
}

function citiesPanel(pid) {
  const province = state.provinces[pid];
  const cities = province.cities || [];
  const mine = province.ownerId === state.playerId && !province.occupierId;
  const founded = cities.filter((city) => city.kind === "founded").length;
  const cards = cities.map((city) => cityCard(pid, city, mine)).join("");
  const quote = foundQuote(state, state.playerId);
  const povoador = ministerTrait(state, state.playerId, "interior") === "povoador";
  const foundBtn = mine && founded < CITY_RULES.maxFounded
    ? `<button type="button" class="small" data-action="found" data-id="${pid}">Fundar cidade (${quote.gold} ouro, ${quote.mp} mão)</button>`
    : "";
  return `<section class="cities">
    <h3>Cidades</h3>
    <p class="muted">Cidades fundadas ${founded} de ${CITY_RULES.maxFounded}. Cada uma rende ${CITY_RULES.foundedGold} de ouro e ${CITY_RULES.foundedMp} de mão de obra por turno e tem ${CITY_RULES.slots.founded} terrenos.${povoador ? ` O povoamento do Interior soma mais ${MINISTER_EFFECT.foundedMp} de mão de obra em cada cidade fundada.` : ""}</p>
    ${cards}
    ${foundBtn}
    ${mine ? "" : `<p class="muted">Ocupação ou terra alheia: as obras ficam com o dono da província.</p>`}
  </section>`;
}

function cityCard(pid, city, mine) {
  const slots = city.slots.map((slot, index) => slotCell(pid, city, slot, index, mine)).join("");
  const catalog = ui.buildCity === city.id ? catalogBox(pid, city) : "";
  return `<article class="city-card">
    <div class="row">
      <strong>${esc(city.name)}</strong>
      <span class="tag">${esc(CITY_KINDS[city.kind])}</span>
      <span class="muted">${city.slots.length} terrenos</span>
    </div>
    <div class="slots">${slots}</div>
    ${catalog}
  </article>`;
}

function slotCell(pid, city, slot, index, mine) {
  if (!slot) {
    return `<div class="slot empty">
      <span>Terreno livre</span>
      ${mine ? `<button type="button" class="small secondary" data-action="open-catalog" data-id="${city.id}">Construir</button>` : ""}
    </div>`;
  }
  const building = BUILDINGS[slot.buildingId];
  const progress = slot.remaining > 0
    ? `<span class="muted">Em obra: faltam ${slot.remaining} turno${slot.remaining > 1 ? "s" : ""}.</span>`
    : `<span>${esc(describeBuilding(building))}</span>`;
  return `<div class="slot">
    <strong>${esc(building.name)}</strong>
    <span class="tag">${esc(BUILDING_CATEGORIES[building.category])}</span>
    ${progress}
    ${mine ? `<button type="button" class="small secondary" data-action="demolish" data-id="${city.id}" data-province="${pid}" data-slot="${index}">Demolir</button>` : ""}
  </div>`;
}

function catalogBox(pid, city) {
  const tabs = CATEGORY_ORDER.map((id) => `<button type="button" class="small ${ui.buildCat === id ? "" : "secondary"}" data-action="build-cat" data-id="${id}">${esc(BUILDING_CATEGORIES[id])}</button>`).join("");
  const interior = ministerTrait(state, state.playerId, "interior") === "construtor";
  const options = BUILDING_ORDER.filter((id) => BUILDINGS[id].category === ui.buildCat && BUILDINGS[id].where.includes(city.kind)).map((id) => {
    const building = BUILDINGS[id];
    const quote = buildQuote(state, state.playerId, id);
    const taken = city.slots.some((slot) => slot && slot.buildingId === id);
    return `<button type="button" class="small" data-action="build" data-id="${city.id}" data-province="${pid}" data-building="${id}" ${taken ? "disabled" : ""}>
      ${esc(building.name)} · ${quote.gold} ouro${quote.mp ? `, ${quote.mp} mão` : ""} · ${quote.turns} turno${quote.turns > 1 ? "s" : ""}
    </button><span class="muted">${esc(describeBuilding(building))}</span>`;
  }).join("");
  return `<div class="catalog">
    <div class="row">${tabs}<button type="button" class="small secondary" data-action="close-catalog">Fechar</button></div>
    ${interior ? `<p class="muted">O ministro do Interior barateia a obra e, se ela levar mais de um turno, encurta o prazo.</p>` : ""}
    <div class="stack">${options}</div>
  </div>`;
}

function playerArmies() {
  return Object.values(state.armies)
    .filter((army) => army.owner === state.playerId)
    .sort((a, b) => {
      const place = MAP[a.provinceId].name.localeCompare(MAP[b.provinceId].name, "pt");
      if (place) return place;
      if (a.role !== b.role) return a.role === "campo" ? -1 : 1;
      return a.name.localeCompare(b.name, "pt");
    });
}

function canRaise(pid) {
  const province = state.provinces[pid];
  return !!province && province.ownerId === state.playerId && !province.occupierId && !state.battles[pid];
}

function recruitReason(pid, type) {
  const province = state.provinces[pid];
  if (!province || province.ownerId !== state.playerId) return "Só é possível recrutar numa província sua.";
  if (province.occupierId) return "A província está ocupada.";
  if (state.battles[pid]) return "Não dá para recrutar no meio de uma batalha.";
  const max = maxRecruit(state, state.playerId, pid, type);
  const qty = qtyNow();
  const cost = recruitCost(state, state.playerId, pid, type);
  if (max < 1) return "Sem ouro ou mão de obra para uma unidade.";
  if (qty > max) return `O máximo agora é ${max} (cada uma custa ${cost.gold} de ouro e ${cost.mp} de mão).`;
  return "";
}

function moveBlockReason(army) {
  if (army.moved && !army.quickstep) return `${army.name} já marchou neste turno.`;
  const battle = state.battles[army.provinceId];
  if (battle && sideOf(state, army.owner, battle)) return "No meio da batalha a saída é a retirada, com baixas.";
  if (!moveDestinations(state, army).length) return "Nenhuma província adjacente aceita esta marcha.";
  return "";
}

function splitReason(army) {
  const regs = regimentsOfArmy(state, army.id);
  if (regs.length < 2) return "Precisa de pelo menos duas tropas para dividir.";
  const chosen = regs.filter((reg) => ui.split[reg.id]);
  if (!chosen.length) return "Marque as tropas que vão para o destacamento.";
  if (chosen.length >= regs.length) return "Deixe ao menos uma tropa no exército original.";
  return "";
}

function commandHeadline() {
  const people = commandersOf(state, state.playerId);
  const generals = people.filter((person) => person.rank === "general").length;
  const marshal = people.find((person) => person.rank === "marechal");
  return `Generais ${generals}. Marechal: ${marshal ? marshal.name : "nenhum"}.`;
}

function commandBlurb(army) {
  const commander = commanderOfArmy(state, army.id);
  const marshal = marshalOf(state, army.owner);
  const bits = [];
  if (commander) bits.push(`${officerTitleCap(commander)} · ${COMMAND_TRAITS[commander.trait].name}`);
  else bits.push("Sem comandante neste exército");
  if (marshal && marshal.id !== commander?.id) bits.push(`marechal do país: ${marshal.name} (${COMMAND_TRAITS[marshal.trait].name})`);
  return `${bits.join(". ")}.`;
}

function payReason(gold, mp, label) {
  const country = state.countries[state.playerId];
  if (!commissionProvince(state, state.playerId)) return "Nenhuma província sua está livre de ocupação e de batalha.";
  if (country.gold < gold) return `${label} custa ${gold} de ouro.`;
  if (country.manpower < mp) return `${label} custa ${mp} de mão de obra.`;
  return "";
}

function generalAppointReason() {
  const generals = commandersOf(state, state.playerId).filter((person) => person.rank === "general").length;
  if (generals >= COMMAND_RULES.maxGenerals) return `Já há ${COMMAND_RULES.maxGenerals} generais. Dispense um ou promova a marechal.`;
  return payReason(COMMAND_RULES.generalGold, COMMAND_RULES.generalMp, "Nomear general");
}

function marshalAppointReason() {
  if (marshalOf(state, state.playerId)) return "Já há um marechal. Só cabe um.";
  return payReason(COMMAND_RULES.marshalGold, COMMAND_RULES.marshalMp, "Nomear marechal");
}

function promoteReason() {
  const country = state.countries[state.playerId];
  if (country.gold < COMMAND_RULES.promoteGold) return `Promover custa ${COMMAND_RULES.promoteGold} de ouro.`;
  if (country.manpower < COMMAND_RULES.promoteMp) return `Promover custa ${COMMAND_RULES.promoteMp} de mão de obra.`;
  return "";
}

function traitPicks(kind) {
  const current = kind === "marshal" ? ui.marshalTrait : ui.commandTrait;
  const rank = kind === "marshal" ? "marechal" : "general";
  const buttons = COMMAND_TRAIT_ORDER.map((id) => `<button type="button" class="small ${current === id ? "" : "secondary"}" data-action="pick-trait" data-kind="${kind}" data-id="${id}">${esc(COMMAND_TRAITS[id].name)}</button>`).join("");
  return `<div class="trait-picks">${buttons}</div><p class="muted">${esc(describeCommandTrait(current, rank))}</p>`;
}

function officerCard(person) {
  const army = person.armyId ? state.armies[person.armyId] : null;
  const options = playerArmies().map((item) => {
    const taken = commanderOfArmy(state, item.id);
    const busy = taken && taken.id !== person.id;
    return `<option value="${item.id}" ${person.armyId === item.id ? "selected" : ""} ${busy ? "disabled" : ""}>${esc(item.name)} · ${esc(MAP[item.provinceId].name)}${busy ? " (já tem comando)" : ""}</option>`;
  }).join("");
  const promote = person.rank === "general"
    ? gateButton(`Promover a marechal (${COMMAND_RULES.promoteGold} ouro, ${COMMAND_RULES.promoteMp} mão)`, `data-action="promote-marshal" data-id="${person.id}"`, marshalOf(state, state.playerId) ? "Já há um marechal. Só cabe um." : promoteReason())
    : "";
  return `<article class="officer">
    <div class="row">
      <strong>${esc(officerTitleCap(person))}</strong>
      <span class="tag ${person.rank === "marechal" ? "marshal" : "general"}">${esc(COMMAND_TRAITS[person.trait].name)}</span>
    </div>
    <p class="muted">${esc(describeCommandTrait(person.trait, person.rank))}</p>
    <p>${army ? `Comanda ${esc(army.name)} em ${esc(MAP[army.provinceId].name)}.` : "Sem exército no momento."}</p>
    <label class="muted">Atribuir exército
      <select data-change="assign-commander" data-id="${person.id}" aria-label="Atribuir exército a ${esc(person.name)}">
        <option value="" ${person.armyId ? "" : "selected"}>Sem exército</option>
        ${options}
      </select>
    </label>
    <div class="army-actions">
      ${promote}
      <button type="button" class="small danger" data-action="dismiss-commander" data-id="${person.id}">Dispensar</button>
    </div>
  </article>`;
}

function commandPanel() {
  const people = commandersOf(state, state.playerId);
  const marshal = people.find((person) => person.rank === "marechal") || null;
  const cards = people.map((person) => officerCard(person)).join("") || `<p class="muted">Nenhum comandante.</p>`;
  return `<section class="command-block">
    <h3>Comando</h3>
    <p class="muted">Até ${COMMAND_RULES.maxGenerals} generais e ${COMMAND_RULES.maxMarshals} marechal. O soldo sai na manutenção: ${COMMAND_RULES.generalUpkeep} por general e ${COMMAND_RULES.marshalUpkeep} pelo marechal. Nomear pede uma província sua sem ocupação e sem batalha.</p>
    ${marshal ? `<p>${esc(officerTitleCap(marshal))} cobre o país. ${esc(describeCommandTrait(marshal.trait, "marechal"))}</p>` : `<p class="muted">Ainda não há marechal. Promover um general custa menos do que nomear um marechal novo.</p>`}
    <div class="command-list">${cards}</div>
    <h3>Nomear general</h3>
    ${traitPicks("general")}
    ${gateButton(`Nomear general (${COMMAND_RULES.generalGold} ouro, ${COMMAND_RULES.generalMp} mão)`, `data-action="appoint-general"`, generalAppointReason())}
    <h3>Nomear marechal</h3>
    ${traitPicks("marshal")}
    ${gateButton(`Nomear marechal (${COMMAND_RULES.marshalGold} ouro, ${COMMAND_RULES.marshalMp} mão)`, `data-action="appoint-marshal"`, marshalAppointReason())}
  </section>`;
}

function armyTab() {
  const armies = playerArmies();
  const regs = armies.flatMap((army) => regimentsOfArmy(state, army.id));
  const hp = regs.reduce((sum, reg) => sum + reg.hp, 0);
  const query = ui.armyFilter.trim().toLowerCase();
  const shown = query
    ? armies.filter((army) => {
      const regsHere = regimentsOfArmy(state, army.id);
      const commander = commanderOfArmy(state, army.id);
      const text = `${army.name} ${MAP[army.provinceId].name} ${composition(regsHere)} ${army.role} ${commander ? commander.name : ""}`.toLowerCase();
      return text.includes(query);
    })
    : armies;
  const generals = commandersOf(state, state.playerId).filter((person) => person.rank === "general").length;
  const marshal = marshalOf(state, state.playerId);
  return `<section class="army-panel">
    <h2>Exército</h2>
    <p>${armies.length} exércitos · ${regs.length} tropas · vida ${hp}. Generais ${generals} de ${COMMAND_RULES.maxGenerals}. Marechal: ${marshal ? esc(marshal.name) : "nenhum"}.</p>
    ${commandPanel()}
    <p class="muted">A quantidade abaixo vale para recrutar neste painel, na província e na Administração. Máx. usa o ouro, a mão de obra e o desconto das obras da província.</p>
    ${qtyControls()}
    <label class="muted">Filtrar <input data-change="army-filter" value="${esc(ui.armyFilter)}" placeholder="nome, província, tropa ou comandante"/></label>
    <div class="army-list">
      ${shown.map((army) => armyCommand(army)).join("") || `<p class="muted">Nenhum exército com esse filtro.</p>`}
    </div>
    ${raiseBox()}
  </section>`;
}

function armyCommand(army) {
  const regs = regimentsOfArmy(state, army.id);
  const where = MAP[army.provinceId];
  const battle = state.battles[army.provinceId];
  const round = upcomingRound(battle);
  const inBattle = !!(battle && sideOf(state, army.owner, battle));
  const selected = ui.selectedIds.includes(army.id);
  const others = armiesIn(state, army.provinceId).filter((item) => item.owner === state.playerId && item.id !== army.id);
  const blockedMove = moveBlockReason(army);
  const dests = blockedMove ? [] : moveDestinations(state, army);
  const marches = dests.filter((id) => !provinceHostile(id));
  const fights = dests.filter((id) => provinceHostile(id));
  const retreats = retreatDestinations(state, army);
  const marchButtons = blockedMove
    ? gateButton("Marchar", "", blockedMove)
    : marches.length
      ? marches.map((id) => `<button type="button" class="small" data-action="army-ask-move" data-army="${army.id}" data-id="${id}">Marchar para ${esc(MAP[id].name)}</button>`).join("")
      : gateButton("Marchar", "", "Não há marcha pacífica ao alcance.");
  const fightButtons = blockedMove
    ? gateButton("Combater", "", blockedMove)
    : fights.length
      ? fights.map((id) => `<button type="button" class="small danger" data-action="army-ask-move" data-army="${army.id}" data-id="${id}">Combater em ${esc(MAP[id].name)}</button>`).join("")
      : gateButton("Combater", "", "Não há inimigo em guerra ao alcance.");
  const retreatButtons = !inBattle
    ? gateButton("Recuar", "", "Esse exército não está em batalha.")
    : retreats.length
      ? retreats.map((id) => `<button type="button" class="small danger" data-action="retreat" data-id="${army.id}" data-dest="${id}">Recuar para ${esc(MAP[id].name)}</button>`).join("")
      : gateButton("Recuar", "", "Não há recuo seguro para uma província adjacente.");
  const pending = ui.pendingMove && (ui.pendingMove.armyIds || []).includes(army.id) ? confirmMove() : "";
  return `<article class="army-card${selected ? " selected" : ""}">
    <div class="row">
      <strong>${esc(army.name)}</strong>
      <span class="tag">${esc(where.name)}</span>
      ${army.role === "guarnicao" ? `<span class="tag">guarnição</span>` : `<span class="tag">campo</span>`}
      ${army.moved && !army.quickstep ? `<span class="tag">já marchou</span>` : ""}
      ${army.quickstep && !army.moved ? `<span class="tag">marcha extra</span>` : ""}
      ${inBattle ? `<span class="tag">batalha · rodada ${round}</span>` : ""}
    </div>
    <p>${regs.length} tropas · vida ${armyHp(state, army)}. ${esc(composition(regs))}.</p>
    <p>${esc(commandBlurb(army))}</p>
    ${inBattle ? `<p class="muted">Recuar custa vida: frente ${pct(RETREAT_PCT.frente)}, flanco ${pct(RETREAT_PCT.flancoE)}, retaguarda ${pct(RETREAT_PCT.retaguarda)}, reserva ${pct(RETREAT_PCT.reserva)}. A próxima rodada sai ao encerrar o turno.</p>` : ""}
    <div class="army-actions">
      <button type="button" class="small secondary" data-action="army-focus" data-id="${army.id}">Ver no mapa</button>
      <button type="button" class="small secondary" data-action="army-select" data-id="${army.id}">${selected ? "Na seleção" : "Selecionar"}</button>
      ${marchButtons}
      ${fightButtons}
      ${retreatButtons}
      ${gateButton("Dividir seleção", `data-action="split" data-id="${army.id}"`, splitReason(army))}
      ${gateButton("Unir todos aqui", `data-action="merge" data-id="${army.id}"`, others.length ? "" : "Não há outro exército seu aqui para unir.")}
    </div>
    ${pending}
    ${armyRecruitRow(army)}
    ${formationBoard(regs, round, true, false)}
  </article>`;
}

function armyRecruitRow(army) {
  const pid = army.provinceId;
  if (!canRaise(pid)) {
    const reason = recruitReason(pid, "infantaria") || "Não dá para recrutar aqui.";
    return `<p>${gateButton("Recrutar", "", reason)}</p>`;
  }
  return `<div class="stack">
    <span>Recrutar para ${esc(army.name)}</span>
    ${troopRecruitButtons(pid, army.id)}
  </div>`;
}

function troopRecruitButtons(pid, armyId) {
  const qty = qtyNow();
  return TROOP_ORDER.map((type) => {
    const troop = TROOPS[type];
    const cost = recruitCost(state, state.playerId, pid, type);
    const max = maxRecruit(state, state.playerId, pid, type);
    const use = Math.min(qty, Math.max(max, 0));
    const armyAttr = armyId ? ` data-army="${armyId}"` : "";
    return `<div class="army-actions">${gateButton(`${use}× ${troop.name} · ${cost.gold * use} ouro, ${cost.mp * use} mão`, `data-action="army-recruit" data-province="${pid}" data-id="${type}"${armyAttr}`, recruitReason(pid, type))}
      <button type="button" class="small secondary" data-action="qty-max" data-province="${pid}" data-id="${type}">Máx. ${max}</button></div>`;
  }).join("");
}

function raiseBox() {
  const places = provincesOwned(state, state.playerId).filter((id) => canRaise(id));
  if (!places.length) return `<h3>Levantar exército novo</h3><p class="muted">Nenhuma província sua está livre para recrutar.</p>`;
  const pid = places.includes(ui.raiseId) ? ui.raiseId : (places.includes(ui.provinceId) ? ui.provinceId : places[0]);
  return `<h3>Levantar exército novo</h3>
    <p class="muted">Isto cria um exército de campo na província escolhida, em vez de reforçar um que já está lá.</p>
    <div class="raise-places">${places.map((id) => `<button type="button" class="small ${id === pid ? "" : "secondary"}" data-action="army-home" data-id="${id}">${esc(MAP[id].name)}</button>`).join("")}</div>
    <div class="stack">${troopRecruitButtons(pid, null)}</div>`;
}

function provinceTab() {
  const pid = ui.provinceId;
  if (!pid || !MAP[pid]) return overview() + armyList();
  const map = MAP[pid];
  const p = state.provinces[pid];
  const terrain = TERRAIN[map.terrain];
  const ctrl = controllerId(state, pid);
  const mine = p.ownerId === state.playerId && !p.occupierId;
  const battle = state.battles[pid];
  const round = upcomingRound(battle);
  const armies = armiesIn(state, pid).slice().sort((a, b) => {
    if (a.id === ui.armyId) return -1;
    if (b.id === ui.armyId) return 1;
    if (a.owner === state.playerId && b.owner !== state.playerId) return -1;
    if (b.owner === state.playerId && a.owner !== state.playerId) return 1;
    if (a.role === "campo" && b.role !== "campo") return -1;
    if (b.role === "campo" && a.role !== "campo") return 1;
    return a.name.localeCompare(b.name, "pt");
  });
  return `<section>
    <h2>${esc(map.name)}</h2>
    <p>${esc(provinceSummary(pid))}</p>
    <p class="muted">${esc(terrain.label)}. ${esc(terrain.note)} Renda ${map.tax} ouro e ${map.mp} mão de obra por turno se for sua.</p>
    <p>Controle: <strong>${esc(COUNTRIES[ctrl].name)}</strong>${mine ? "" : p.ownerId === state.playerId ? " · ocupada, renda reduzida para o ocupante" : ""}</p>
    ${citiesPanel(pid)}
    ${battle ? battleBox(battle, round) : ""}
    ${selectionOrders()}
    ${ui.pendingMove ? confirmMove() : ""}
    <h3>Exércitos nesta província</h3>
    ${armies.length ? armies.map((army) => armyCard(army, round)).join("") : `<p class="muted">Nenhuma tropa aqui.</p>`}
    ${mine && !battle ? recruitBox(pid) : ""}
    ${fiscalBox()}
    ${playerArmyIndex()}
  </section>`;
}

function overview() {
  const eco = production(state, state.playerId);
  const owned = provincesOwned(state, state.playerId).length;
  const occ = MAP_ORDER.filter((id) => state.provinces[id].occupierId === state.playerId).length;
  return `<section>
    <h2>${esc(COUNTRIES[state.playerId].name)}</h2>
    <p>${owned} províncias suas${occ ? `, ${occ} ocupadas` : ""}. Força das tropas: ${countryStrength(state, state.playerId)}. ${esc(commandHeadline())}</p>
    <p>Previsão do próximo turno: ${eco.gold} de ouro, manutenção ${eco.upkeep}, saldo ${eco.netGold >= 0 ? "+" : ""}${eco.netGold}. Mão de obra +${eco.mp}.</p>
    <p class="muted">Escolha uma província no mapa.</p>
  </section>`;
}

function armyCard(army, round) {
  const regs = regimentsOfArmy(state, army.id);
  const mine = army.owner === state.playerId;
  const selected = mine && ui.selectedIds.includes(army.id);
  const retreats = mine ? retreatDestinations(state, army) : [];
  return `<article class="army ${selected ? "selected" : ""}">
    <div class="row">
      <strong>${esc(army.name)}</strong>
      <span class="tag">${esc(COUNTRIES[army.owner].name)}</span>
      ${army.role === "guarnicao" ? `<span class="tag">guarnição</span>` : ""}
      ${army.moved && !army.quickstep && mine ? `<span class="tag">já marchou</span>` : ""}
      ${army.quickstep && !army.moved && mine ? `<span class="tag">marcha extra</span>` : ""}
    </div>
    <p class="muted">${composition(regs)} · vida ${armyHp(state, army)}</p>
    <p class="muted">${esc(commandBlurb(army))}</p>
    ${mine ? `<div class="row">
      <button type="button" class="small secondary" data-action="select-army" data-id="${army.id}">${selected ? "Selecionado" : "Selecionar"}</button>
      ${regs.length > 1 ? `<button type="button" class="small secondary" data-action="split" data-id="${army.id}">Dividir seleção</button>` : ""}
      ${armiesIn(state, army.provinceId).filter((a) => a.owner === state.playerId).length > 1 ? `<button type="button" class="small secondary" data-action="merge" data-id="${army.id}">Unir todos aqui</button>` : ""}
    </div>` : ""}
    ${mine ? formationBoard(regs, round, true) : formationBoard(regs, round, false)}
    ${mine && retreats.length ? `<div class="stack">
      <span>Recuar (custa vida: frente ${pct(RETREAT_PCT.frente)}, flanco ${pct(RETREAT_PCT.flancoE)}, retaguarda ${pct(RETREAT_PCT.retaguarda)}, reserva ${pct(RETREAT_PCT.reserva)}):</span>
      <div class="row">${retreats.map((id) => `<button type="button" class="small danger" data-action="retreat" data-id="${army.id}" data-dest="${id}">Recuar para ${esc(MAP[id].name)}</button>`).join("")}</div>
    </div>` : ""}
  </article>`;
}

function pct(n) {
  return `${Math.round(n * 100)}%`;
}

function composition(regs) {
  const counts = {};
  for (const r of regs) counts[r.type] = (counts[r.type] || 0) + 1;
  return Object.entries(counts).map(([type, n]) => `${n}× ${TROOPS[type].name}`).join(", ") || "sem tropas";
}

function formationBoard(regs, round, interactive, tips = true) {
  const zones = ["retaguarda", "flancoE", "frente", "flancoD", "reserva", "guarnicao"];
  const by = Object.fromEntries(zones.map((z) => [z, []]));
  for (const r of regs) (by[r.position] || by.frente).push(r);
  const zone = (pos) => {
    const chips = by[pos].map((r) => chip(r, round, interactive)).join("") || `<span class="muted">—</span>`;
    const title = `${esc(POSITIONS[pos].label)}`;
    if (!interactive) return `<div class="zone"><span class="zone-title">${title}</span><div class="chips">${chips}</div></div>`;
    return `<div class="zone" data-action="assign" data-pos="${pos}" tabindex="0" role="button" aria-label="Colocar tropa em ${title}">
      <span class="zone-title">${title}</span>
      <div class="chips">${chips}</div>
    </div>`;
  };
  return `<div class="board" style="margin-top:0.45rem">
    ${zone("retaguarda")}
    <div class="zone-row">${zone("flancoE")}${zone("frente")}${zone("flancoD")}</div>
    ${zone("reserva")}
    ${zone("guarnicao")}
    ${interactive && tips ? `<ul class="muted">
      <li>Cavalaria no flanco causa mais dano e envolve a frente se o flanco oposto estiver vazio.</li>
      <li>Arqueiros e artilharia na retaguarda atiram protegidos enquanto houver linha, flanco ou guarnição.</li>
      <li>A reserva fica de fora nas rodadas 1 e 2 e entra na 3ª.</li>
      <li>Guarnição, na defesa, reduz o dano de todo o seu lado.</li>
    </ul>` : ""}
    ${interactive ? `<div class="stack">${regs.map((r) => `<div class="reg-line">
      <label><input type="checkbox" data-action="toggle-split" data-id="${r.id}" ${ui.split[r.id] ? "checked" : ""}/> dividir</label>
      <span>${esc(TROOPS[r.type].name)} ${r.hp}/${r.maxHp}
        <select data-change="position" data-id="${r.id}" aria-label="Posição de ${esc(TROOPS[r.type].name)}">
          ${POSITION_ORDER.map((pos) => `<option value="${pos}" ${r.position === pos ? "selected" : ""}>${esc(POSITIONS[pos].label)}</option>`).join("")}
        </select>
      </span>
    </div>`).join("")}</div>` : ""}
  </div>`;
}

function chip(reg, round, interactive) {
  const troop = TROOPS[reg.type];
  const colors = { infantaria: "#1e5aa8", arqueiros: "#1f7a46", cavalaria: "#8a6a09", artilharia: "#9b2c2c" };
  const width = Math.max(0, Math.round((reg.hp / reg.maxHp) * 100));
  const picked = ui.regimentId === reg.id ? " pick" : "";
  const body = `<span>${esc(troop.name)}</span><span class="hp"><span style="width:${width}%"></span></span><small>${reg.hp}/${reg.maxHp} · ${esc(effectTag(reg, round))}</small>`;
  if (!interactive) {
    return `<span class="chip" style="background:${colors[reg.type]}">${body}</span>`;
  }
  return `<button type="button" class="chip${picked}" style="background:${colors[reg.type]}" data-action="pick-reg" data-id="${reg.id}">${body}</button>`;
}

function battleBox(battle, round) {
  const enemySide = sideOf(state, state.playerId, battle) === "atk" ? "def" : "atk";
  const enemyId = enemySide === "atk" ? battle.attackerId : battle.defenderId;
  const enemyRegs = regimentsIn(state, battle.provinceId).filter((r) => sideOf(state, state.armies[r.armyId].owner, battle) === enemySide);
  return `<article class="report">
    <h3>Batalha em curso · ${battle.round === 0 ? "nenhuma rodada travada ainda" : `rodada ${battle.round} já travada`}</h3>
    <p>A próxima é a rodada ${round}. Ela resolve quando você encerra o turno. Dá para mudar a formação ou recuar antes disso.</p>
    <p>Inimigo: ${esc(COUNTRIES[enemyId].name)}. ${esc(composition(enemyRegs))}.</p>
    ${formationBoard(enemyRegs, round, false)}
    ${(state.lastReport && state.lastReport.provinceId === battle.provinceId ? state.lastReport.lines : battle.log).slice(-2).map((line) => `<p>${esc(line)}</p>`).join("")}
  </article>`;
}

function selectionOrders() {
  const group = selectedArmies();
  if (!group.length) return "";
  const names = group.map((army) => army.name).join(", ");
  const dests = new Map();
  for (const army of group) {
    for (const id of moveDestinations(state, army)) dests.set(id, (dests.get(id) || 0) + 1);
  }
  const buttons = [...dests.entries()].map(([id, count]) => {
    const verb = provinceHostile(id) ? "Combater em" : "Marchar para";
    const extra = group.length > 1 ? ` (${count})` : "";
    return `<button type="button" class="small${provinceHostile(id) ? " danger" : ""}" data-action="ask-move" data-id="${id}">${verb} ${esc(MAP[id].name)}${extra}</button>`;
  }).join("");
  return `<article class="report">
    <p><strong>Seleção:</strong> ${esc(names)}. Arraste no mapa ou use os botões. Soltar em cima de um exército inimigo trava a rodada na hora; o botão Combater espera o fim do turno.</p>
    ${buttons ? `<div class="row">${buttons}</div>` : `<p class="muted">Nenhum destino livre neste turno.</p>`}
    <button type="button" class="small secondary" data-action="clear-selection">Limpar seleção</button>
  </article>`;
}

function confirmMove() {
  const ids = ui.pendingMove.armyIds || (ui.pendingMove.armyId ? [ui.pendingMove.armyId] : []);
  const armies = ids.map((id) => state.armies[id]).filter(Boolean);
  const dest = MAP[ui.pendingMove.destId];
  if (!armies.length || !dest) return "";
  const combat = provinceHostile(dest.id);
  const who = armies.map((army) => army.name).join(", ");
  return `<article class="report">
    <p>${combat ? "Combater" : "Marchar"} com ${esc(who)} em ${esc(dest.name)}? ${combat ? "A primeira rodada sai quando você encerrar o turno." : ""}</p>
    <div class="row">
      <button type="button" class="${combat ? "danger" : ""}" data-action="confirm-move">${combat ? "Combater" : "Confirmar marcha"}</button>
      <button type="button" class="secondary" data-action="cancel-move">Cancelar</button>
    </div>
  </article>`;
}

function qtyNow() {
  return Math.max(1, Math.floor(Number(ui.recruitQty) || 1));
}

function qtyPreviewText() {
  const province = state.provinces[ui.provinceId];
  if (!province || province.ownerId !== state.playerId) return "Selecione uma província sua para ver o custo.";
  const qty = qtyNow();
  return TROOP_ORDER.map((type) => {
    const cost = recruitCost(state, state.playerId, ui.provinceId, type);
    const max = maxRecruit(state, state.playerId, ui.provinceId, type);
    const use = Math.min(qty, Math.max(max, 0));
    return `${use}× ${TROOPS[type].name}: ${cost.gold * use} ouro, ${cost.mp * use} mão (máx. ${max})`;
  }).join(" · ");
}

function qtyControls() {
  const qty = qtyNow();
  return `<div class="qty">
    <button type="button" class="small secondary" data-action="qty" data-id="-1">−</button>
    <input data-change="recruit-qty" type="number" min="1" max="40" value="${qty}" aria-label="Quantidade"/>
    <input data-change="recruit-qty" type="range" min="1" max="40" value="${Math.min(40, qty)}"/>
    <button type="button" class="small secondary" data-action="qty" data-id="1">+</button>
    <span data-qty-count>${qty} unid.</span>
  </div>
  <p class="muted" data-qty-live>${esc(qtyPreviewText())}</p>`;
}

function refreshQtyPreview() {
  const qty = qtyNow();
  document.querySelectorAll("[data-change='recruit-qty']").forEach((el) => {
    if (el !== document.activeElement) el.value = String(Math.min(40, qty));
  });
  document.querySelectorAll("[data-qty-count]").forEach((el) => { el.textContent = `${qty} unid.`; });
  const text = qtyPreviewText();
  document.querySelectorAll("[data-qty-live]").forEach((el) => { el.textContent = text; });
}

function recruitBox(pid) {
  const qty = qtyNow();
  const buttons = TROOP_ORDER.map((type) => {
    const t = TROOPS[type];
    const cost = recruitCost(state, state.playerId, pid, type);
    const max = maxRecruit(state, state.playerId, pid, type);
    const use = Math.min(qty, Math.max(max, 0));
    const reason = max < 1 ? "Sem ouro ou mão de obra para uma unidade." : qty > max ? `O máximo agora é ${max}.` : "";
    return `${gateButton(`${use}× ${t.name} · ${cost.gold * use} ouro, ${cost.mp * use} mão`, `data-action="recruit" data-id="${type}"`, reason)}
      <button type="button" class="small secondary" data-action="qty-max" data-province="${pid}" data-id="${type}">Máx. ${max}</button>
      <span class="muted">${esc(t.desc)} Cada uma: ${cost.gold} ouro, ${cost.mp} mão. Manutenção ${t.upkeep}/turno.</span>`;
  }).join("");
  return `<h3>Recrutar</h3>
    <p class="muted">Escolha a quantidade. O teto é o ouro e a mão de obra, já com o desconto das obras desta província.</p>
    ${qtyControls()}
    <div class="stack">${buttons}</div>`;
}

function bankTab() {
  const country = state.countries[state.playerId];
  const loans = country.loans || [];
  const credit = country.credit || 0;
  const creditText = ["bom", "atrasado: juros maiores", "cortado: sem empréstimo novo", "intervenção na renda", "penhora do ouro"][Math.min(4, credit)];
  const offers = LOAN_RULES.offers.map((offer) => {
    const quote = loanQuote(state, state.playerId, offer.id);
    const blocked = credit >= 2 ? "Crédito cortado." : loans.length >= LOAN_RULES.maxLoans ? `Limite de ${LOAN_RULES.maxLoans} empréstimos.` : "";
    return `<article class="dip">
      <strong>${esc(quote.name)}</strong>
      <p>${esc(quote.note)} Juros ${Math.round(quote.rate * 100)}%. Prazo ${quote.turns} turnos.</p>
      <p>Recebe ${quote.amount} agora. Parcela ${quote.installment}. Total a devolver ${quote.total}.</p>
      ${gateButton("Tomar empréstimo", `data-action="loan" data-id="${quote.id}"`, blocked)}
    </article>`;
  }).join("");
  const open = loans.map((loan) => `<article class="dip">
      <strong>${esc(loan.name)}</strong>
      <p>Em aberto ${loan.remainingDue} de ${loan.total}. Parcela ${loan.installment}. Turnos restantes ${loan.remainingTurns}. Atrasos ${loan.strikes || 0}.</p>
      ${gateButton("Quitar agora", `data-action="repay" data-id="${loan.id}"`, country.gold < loan.remainingDue ? `Faltam ${loan.remainingDue - country.gold} de ouro.` : "")}
    </article>`).join("") || `<p class="muted">Nenhum empréstimo em aberto.</p>`;
  return `<section>
    <h2>Banco Mundial</h2>
    <p>Crédito: ${esc(creditText)}. Empréstimos ${loans.length} de ${LOAN_RULES.maxLoans}. ${country.incomeMalus ? `Renda reduzida por mais ${country.incomeMalus} turno(s).` : ""}</p>
    ${ministerTrait(state, state.playerId, "fazenda") === "tesoureiro" ? `<p>O ministro da Fazenda reduz os juros de um empréstimo novo em ${Math.round(MINISTER_EFFECT.loanRate * 100)} pontos.</p>` : ""}
    <p class="muted">Cada um dos três primeiros atrasos soma ${Math.round(LOAN_RULES.latePenalty * 100)}% à dívida. No primeiro, um empréstimo novo também paga ${Math.round(LOAN_RULES.badCreditRate * 100)} pontos a mais de juros. No segundo, o crédito é cortado. No terceiro, renda e mão de obra caem pela metade por ${LOAN_RULES.incomeMalusTurns} turnos. No quarto, o banco penhora o ouro e segura a renda daquele turno. Vários empréstimos no mesmo turno contam como um atraso só.</p>
    <h3>Ofertas</h3>
    ${offers}
    <h3>Dívida</h3>
    ${open}
  </section>`;
}

function debtTotal(country) {
  return (country?.loans || []).reduce((sum, loan) => sum + loan.remainingDue, 0);
}

function fiscalBox() {
  const current = state.countries[state.playerId].fiscal;
  const eco = production(state, state.playerId);
  return `<h3>Política fiscal</h3>
    <div class="row">
      ${FISCAL_ORDER.map((id) => `<button type="button" class="small ${current === id ? "" : "secondary"}" data-action="fiscal" data-id="${id}">${esc(FISCAL[id].label)}</button>`).join("")}
    </div>
    <p class="muted">${esc(FISCAL[current].note)} Saldo previsto: ${eco.netGold} ouro, +${eco.mp} mão de obra.</p>`;
}

function playerArmyIndex() {
  const mine = Object.values(state.armies).filter((a) => a.owner === state.playerId);
  if (!mine.length) return `<p>Você não tem exércitos.</p>`;
  return `<h3>Todos os seus exércitos</h3><div class="stack">${mine.map((army) => {
    const where = MAP[army.provinceId];
    const commander = commanderOfArmy(state, army.id);
    return `<button type="button" class="secondary" data-action="goto-army" data-id="${army.id}">${esc(army.name)} · ${esc(where ? where.name : "?")} · ${regimentsOfArmy(state, army.id).length} tropas${commander ? ` · ${esc(commander.name)}` : ""}</button>`;
  }).join("")}</div>`;
}

function battleAlert(battles) {
  return `<h3>Suas batalhas</h3><div class="row">${battles.map((b) => `<button type="button" class="small danger" data-action="province" data-id="${b.provinceId}">${esc(MAP[b.provinceId].name)} · rodada ${b.round}</button>`).join("")}</div>`;
}

function diplomacyTab(offers) {
  const incoming = offers.map((o) => `<article class="dip">
    <p><strong>${esc(COUNTRIES[o.from].name)}</strong> propõe ${esc(offerLabel(o.kind))}.</p>
    <p class="muted">Na mesa até o turno ${o.expireTurn}.</p>
    <div class="row">
      <button type="button" class="good" data-action="accept" data-id="${o.id}">Aceitar</button>
      <button type="button" class="danger" data-action="decline" data-id="${o.id}">Recusar</button>
    </div>
  </article>`).join("");
  const cards = COUNTRY_ORDER.filter((id) => id !== state.playerId && !state.countries[id].eliminated).map((id) => dipCard(id)).join("");
  const gone = COUNTRY_ORDER.filter((id) => id !== state.playerId && state.countries[id].eliminated);
  return `<section>
    <h2>Diplomacia</h2>
    <p class="muted">Guerra abre caminho para os exércitos. Aliança deixa atravessar o país aliado e chama você se o aliado for atacado. Trégua de ${MINISTER_EFFECT.truceBase} turnos depois da paz, ou ${MINISTER_EFFECT.truce} se um ministro de embaixada tratar dela.</p>
    ${incoming}
    ${cards}
    ${gone.length ? `<p class="muted">Anexados: ${gone.map((id) => esc(COUNTRIES[id].name)).join(", ")}.</p>` : ""}
  </section>`;
}

function dipCard(id) {
  const st = statusWith(state, id);
  const rel = st.relation;
  const width = (rel + 100) / 2;
  const color = rel >= 20 ? "#1f7a46" : rel <= -10 ? "#9b2c2c" : "#0066cc";
  const tags = [
    st.war ? `<span class="tag war">guerra</span>` : "",
    st.ally ? `<span class="tag ally">aliança</span>` : "",
    st.nap ? `<span class="tag nap">não agressão</span>` : "",
    st.truceUntil >= state.turn ? `<span class="tag">trégua até o turno ${st.truceUntil}</span>` : "",
    st.adjacent ? `<span class="tag">fronteira</span>` : `<span class="tag">sem fronteira</span>`,
  ].join("");
  const their = countryStrength(state, id);
  const mine = countryStrength(state, state.playerId);
  let actions = "";
  if (st.war) {
    actions = `<button type="button" class="small" data-action="peace" data-id="${id}" data-kind="peace-branca">Paz branca</button>
      <button type="button" class="small" data-action="peace" data-id="${id}" data-kind="peace-cessoes">Paz com cessões</button>`;
  } else if (st.truceUntil >= state.turn) {
    actions = `<p class="muted">Trégua: não dá para declarar guerra agora.</p>`;
  } else {
    actions = `<button type="button" class="small danger" data-action="war" data-id="${id}">Declarar guerra</button>`;
    if (!st.ally) actions += `<button type="button" class="small secondary" data-action="pact" data-id="${id}" data-kind="alliance">Propor aliança</button>`;
    if (!st.nap && !st.ally) actions += `<button type="button" class="small secondary" data-action="pact" data-id="${id}" data-kind="nap">Propor não agressão</button>`;
  }
  if (st.ally) actions += `<button type="button" class="small secondary" data-action="break" data-id="${id}" data-kind="alliance">Romper aliança</button>`;
  if (st.nap) actions += `<button type="button" class="small secondary" data-action="break" data-id="${id}" data-kind="nap">Romper pacto</button>`;
  return `<article class="dip">
    <div class="row"><span class="dot" style="background:${COUNTRIES[id].color}"></span><strong>${esc(COUNTRIES[id].name)}</strong>${tags}</div>
    <p>Relação ${rel}. Força deles ${their}, a sua ${mine}. Províncias ${provincesOwned(state, id).length}.</p>
    ${foreignMinisterLine(id)}
    <div class="meter" aria-hidden="true"><span style="width:${width}%;background:${color}"></span></div>
    ${st.war ? `<p>Placar da guerra: ${st.score > 0 ? "+" : ""}${st.score}. Acima de zero, a vantagem é sua. Paz branca devolve ocupações. Paz com cessões entrega a terra ocupada a quem está em cima dela.</p>` : ""}
    <div class="row">${actions}</div>
  </article>`;
}

function reportTab() {
  const lines = state.log.slice().reverse().map((line) => `<li>T${line.turn}. ${esc(line.text)}</li>`).join("");
  const report = state.lastReport
    ? `<article class="report"><h3>Último combate em ${esc(state.lastReport.province)}</h3>${state.lastReport.lines.map((l) => `<p>${esc(l)}</p>`).join("")}</article>`
    : "";
  return `<section><h2>Relato</h2>${report}<ol class="log-list">${lines}</ol></section>`;
}

function slotBook(province) {
  let used = 0;
  let total = 0;
  let constructing = 0;
  const built = [];
  for (const city of province.cities || []) {
    city.slots.forEach((slot, index) => {
      total += 1;
      if (!slot) return;
      used += 1;
      if (slot.remaining > 0) constructing += 1;
      built.push({ city, index, slot });
    });
  }
  return { used, total, constructing, built };
}

function firstOpenCity(province) {
  return (province.cities || []).find((city) => city.slots.some((slot) => !slot)) || null;
}

function blockedReason(pid, kind) {
  const province = state.provinces[pid];
  const country = state.countries[state.playerId];
  if (province.ownerId !== state.playerId) return "Não é uma província sua.";
  if (province.occupierId) return "A província está ocupada. Liberte-a antes.";
  if (kind === "found" || kind === "recruit") {
    if (state.battles[pid]) return "Há uma batalha nesta província.";
  }
  if (kind === "found") {
    const founded = (province.cities || []).filter((city) => city.kind === "founded").length;
    const quote = foundQuote(state, state.playerId);
    if (founded >= CITY_RULES.maxFounded) return `Já há ${CITY_RULES.maxFounded} cidades fundadas.`;
    if (country.gold < quote.gold) return `Fundar custa ${quote.gold} de ouro.`;
    if (country.manpower < quote.mp) return `Fundar custa ${quote.mp} de mão de obra.`;
  }
  if (kind === "build" && !firstOpenCity(province)) return "Nenhum terreno livre.";
  if (kind === "recruit") {
    const cost = recruitCost(state, state.playerId, pid, "infantaria");
    const max = maxRecruit(state, state.playerId, pid, "infantaria");
    const qty = qtyNow();
    if (max < 1) return "Sem ouro ou mão de obra para uma infantaria.";
    if (qty > max) return `O máximo agora é ${max} (cada uma custa ${cost.gold} de ouro e ${cost.mp} de mão).`;
  }
  return "";
}

function cabinetPanel() {
  const cid = state.playerId;
  const cards = MINISTRY_ORDER.map((post) => {
    const minister = ministerOf(state, cid, post);
    const trait = minister ? MINISTER_TRAITS[minister.trait] : null;
    const bench = state.countries[cid].bench?.[post] || [];
    const broke = state.countries[cid].gold < COMMAND_RULES.ministerGold ? `Trocar custa ${COMMAND_RULES.ministerGold} de ouro.` : "";
    const buttons = bench.map((person, index) => {
      const label = `Trocar por ${person.name} · ${MINISTER_TRAITS[person.trait].name} (${COMMAND_RULES.ministerGold} ouro)`;
      return gateButton(label, `data-action="appoint-minister" data-post="${post}" data-id="${index}"`, broke);
    }).join("") || `<p class="muted">Nenhum nome disponível.</p>`;
    return `<article class="ministry">
      <div class="row"><strong>${esc(MINISTRIES[post].name)}</strong>${trait ? `<span class="tag minister">${esc(trait.name)}</span>` : ""}</div>
      <p>${minister ? esc(officerTitleCap(minister)) : "Pasta vaga."}</p>
      <p class="muted">${esc(minister ? describeMinisterTrait(minister.trait) : "Escolha um nome para empossar.")}</p>
      <div class="army-actions">${buttons}</div>
    </article>`;
  }).join("");
  const lines = commandersOf(state, cid).map((person) => {
    const army = person.armyId ? state.armies[person.armyId] : null;
    return `<li>${esc(officerTitleCap(person))} · ${esc(COMMAND_TRAITS[person.trait].name)}${army ? ` · ${esc(army.name)}` : " · sem exército"}</li>`;
  }).join("");
  return `<h3>Gabinete</h3>
    <p class="muted">Quatro pastas: Fazenda, Guerra, Relações Exteriores e Interior. Trocar custa ${COMMAND_RULES.ministerGold} de ouro. O anterior deixa o cargo. Soldo de ${COMMAND_RULES.ministerUpkeep} por ministro, por turno.</p>
    <div class="cabinet">${cards}</div>
    <h3>Comando militar</h3>
    <ul>${lines || "<li>Nenhum comandante.</li>"}</ul>
    <p><button type="button" class="small secondary" data-action="tab" data-id="exercito">Nomear e atribuir no Exército</button></p>`;
}

function foreignMinisterLine(countryId) {
  const minister = ministerOf(state, countryId, "exterior");
  if (!minister) return "";
  const trait = MINISTER_TRAITS[minister.trait];
  return `<p class="muted">Relações Exteriores: ${esc(officerTitle(minister))} · ${esc(trait ? trait.name : "")}.</p>`;
}

function gateButton(label, attrs, reason) {
  if (reason) return `<span class="tip" title="${esc(reason)}"><button type="button" class="small" disabled>${esc(label)}</button></span>`;
  return `<button type="button" class="small" ${attrs}>${esc(label)}</button>`;
}

function adminTab() {
  const eco = production(state, state.playerId);
  const rows = adminRows();
  const heads = [
    ["name", "Província"],
    ["capital", "Capital"],
    ["cities", "Cidades"],
    ["slots", "Terrenos"],
    ["constructing", "Obras"],
    ["gold", "Ouro"],
    ["mp", "Mão"],
    ["armies", "Exércitos"],
    ["status", "Situação"],
  ];
  const pay = commandUpkeep(state, state.playerId);
  return `<section class="admin">
    <h2>Administração</h2>
    <p>Renda ${eco.gold} de ouro, manutenção ${eco.upkeep}, saldo ${eco.netGold >= 0 ? "+" : ""}${eco.netGold}. Mão de obra +${eco.mp}. Dívida no Banco Mundial: ${debtTotal(state.countries[state.playerId])}. Soldo do comando: ${pay}, já incluído na manutenção.</p>
    <p><button type="button" class="small secondary" data-action="tab" data-id="banco">Abrir Banco Mundial</button> O clique numa linha seleciona a província no mapa.</p>
    ${cabinetPanel()}
    ${fiscalBox()}
    <h3>Recrutar</h3>
    <p class="muted">A quantidade vale em cada linha e na aba Província. Máx. usa o desconto das obras daquela província.</p>
    ${qtyControls()}
    <label class="muted">Filtrar <input data-change="admin-filter" value="${esc(ui.adminFilter)}" placeholder="nome ou situação"/></label>
    <div class="admin-scroll">
      <table class="admin-table">
        <thead><tr>${heads.map(([key, label]) => `<th><button type="button" class="small secondary" data-action="admin-sort" data-id="${key}">${label}${ui.adminSort === key ? (ui.adminDir > 0 ? " ↑" : " ↓") : ""}</button></th>`).join("")}<th>Ações</th></tr></thead>
        <tbody>${rows.map((row) => adminRow(row)).join("") || `<tr><td colspan="10">Nenhuma província com esse filtro.</td></tr>`}</tbody>
      </table>
    </div>
  </section>`;
}

function adminRows() {
  const query = ui.adminFilter.trim().toLowerCase();
  const rows = provincesOwned(state, state.playerId).map((id) => {
    const map = MAP[id];
    const province = state.provinces[id];
    const cities = province.cities || [];
    const book = slotBook(province);
    const yieldNow = provinceYield(state, state.playerId, id);
    const armies = armiesIn(state, id);
    const warBorder = map.neighbors.some((nid) => state.provinces[nid].ownerId !== state.playerId && atWar(state, state.playerId, state.provinces[nid].ownerId));
    const border = map.neighbors.some((nid) => state.provinces[nid].ownerId !== state.playerId);
    let status = "Interior";
    if (province.occupierId) status = `Ocupada por ${COUNTRIES[province.occupierId].name}`;
    else if (state.battles[id]) status = "Batalha";
    else if (warBorder) status = "Fronteira em guerra";
    else if (border) status = "Fronteira";
    return {
      id,
      name: map.name,
      capital: cities.some((city) => city.kind === "federal") ? "Federal" : "Provincial",
      cities: cities.length,
      founded: cities.filter((city) => city.kind === "founded").length,
      used: book.used,
      total: book.total,
      slots: book.used,
      constructing: book.constructing,
      gold: Math.round(yieldNow.gold),
      mp: Math.round(yieldNow.mp),
      armies: armies.length,
      status,
      book,
    };
  });
  const filtered = query
    ? rows.filter((row) => `${row.name} ${row.status} ${row.capital}`.toLowerCase().includes(query))
    : rows;
  const dir = ui.adminDir;
  const key = ui.adminSort;
  filtered.sort((a, b) => {
    const va = a[key];
    const vb = b[key];
    if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
    return String(va).localeCompare(String(vb), "pt") * dir;
  });
  return filtered;
}

function adminRow(row) {
  const province = state.provinces[row.id];
  const open = firstOpenCity(province);
  const catalog = (province.cities || []).filter((city) => city.id === ui.buildCity).map((city) => `<p>Construir em ${esc(city.name)}</p>${catalogBox(row.id, city)}`).join("");
  const demolish = row.book.built.map(({ city, index, slot }) => {
    const name = BUILDINGS[slot.buildingId]?.name || "obra";
    return gateButton(`Demolir ${name}`, `data-action="demolish" data-id="${city.id}" data-province="${row.id}" data-slot="${index}"`, blockedReason(row.id, "demolish"));
  }).join("");
  const cost = recruitCost(state, state.playerId, row.id, "infantaria");
  const max = maxRecruit(state, state.playerId, row.id, "infantaria");
  return `<tr class="${row.id === ui.provinceId ? "current" : ""}" data-action="admin-select" data-id="${row.id}">
    <td>${esc(row.name)}</td>
    <td>${esc(row.capital)}</td>
    <td>${row.cities} · fundadas ${row.founded} de ${CITY_RULES.maxFounded}</td>
    <td>${row.used}/${row.total}</td>
    <td>${row.constructing}</td>
    <td>${row.gold}</td>
    <td>${row.mp}</td>
    <td>${row.armies}</td>
    <td>${esc(row.status)}</td>
    <td class="admin-actions">
      ${gateButton("Construir", `data-action="open-catalog" data-id="${open ? open.id : ""}"`, blockedReason(row.id, "build"))}
      ${demolish}
      ${gateButton(`Fundar (${foundQuote(state, state.playerId).gold} ouro)`, `data-action="found" data-id="${row.id}"`, blockedReason(row.id, "found"))}
      ${gateButton(`Recrutar ${qtyNow()} infantaria (${cost.gold * qtyNow()})`, `data-action="admin-recruit" data-province="${row.id}" data-id="infantaria"`, blockedReason(row.id, "recruit"))}
      <button type="button" class="small secondary" data-action="qty-max" data-province="${row.id}" data-id="infantaria">Máx. ${max}</button>
      ${catalog}
    </td>
  </tr>`;
}

function helpHtml() {
  return `<h2>Como jogar</h2>
    <h3>Objetivo</h3>
    <p>Você governa um dos cinco países. Vence quem anexar os outros. A derrota chega se a capital cair ou se você ficar sem províncias.</p>
    <h3>Mapa</h3>
    <p>Cada país tem dez províncias. A estrela marca a capital federal. O quadradinho branco é a capital da província. Um +N ao lado conta as cidades fundadas. A cor é o dono; as listras mostram ocupação. O contorno amarelo só avisa que a seleção pode marchar até ali. Um clique ou toque em qualquer parte da província a seleciona, com ou sem esse contorno, com cidades ou com exércitos em cima. A marcha fica nos botões e no arraste.</p>
    <h3>Administração</h3>
    <p>A aba Administração lista as suas províncias, a renda, os terrenos e as obras. A linha seleciona a província e a centraliza no mapa. Dali dá para construir, demolir, fundar, recrutar e mudar os tributos. O gabinete também fica aí. Se a ação não cabe, o botão fica inativo e o motivo aparece ao pousar o ponteiro.</p>
    <h3>Ministros</h3>
    <p>São quatro pastas: Fazenda, Guerra, Relações Exteriores e Interior. Cada ministro tem um traço, sobre ouro, juros, manutenção, recrutamento, recuperação das tropas, relação, propostas, trégua, obras, fundação ou mão de obra. Trocar custa ${COMMAND_RULES.ministerGold} de ouro: o nome escolhido assume a pasta e o anterior sai. O soldo é ${COMMAND_RULES.ministerUpkeep} por ministro, por turno.</p>
    <h3>Cidades e construções</h3>
    <p>Toda província começa com a sua capital, que tem ${CITY_RULES.slots.provincial} terrenos. A província da capital federal tem, além disso, a cidade do trono, com ${CITY_RULES.slots.federal} terrenos. Dá para fundar mais ${CITY_RULES.maxFounded} cidades em cada província, por ${CITY_RULES.foundGold} de ouro e ${CITY_RULES.foundMp} de mão de obra. Cidade fundada rende ${CITY_RULES.foundedGold} de ouro e ${CITY_RULES.foundedMp} de mão de obra por turno e tem ${CITY_RULES.slots.founded} terrenos.</p>
    <p>As obras são de duas categorias, Economia básica e Militar, nas capitais e nas cidades comuns. Custam ouro (algumas também mão de obra), levam turnos e não se repetem na mesma cidade. Demolir libera o terreno. Os efeitos entram na renda, no recrutamento da província e na batalha local. A lista com os números de cada obra está na <a href="../expansao-construcoes/">tabela de construções</a>.</p>
    <h3>Turnos e economia</h3>
    <p>No seu turno você recruta, marcha, ajusta a formação e trata da diplomacia. Encerrar turno passa a vez: a IA age, uma rodada de cada batalha pronta é resolvida, e a renda entra. Cada província gera ouro e mão de obra. Província ocupada rende menos e o ouro vai para quem ocupa. A manutenção das tropas sai do ouro. Tributos baixos, moderados ou altos trocam ouro por mão de obra.</p>
    <p>O recrutamento pede uma quantidade. Menos, mais, o número ou a barra, e o botão Máx. enche até o que o ouro e a mão de obra permitem, já com o desconto de Oficina, Quartel, Estábulos e Arsenal. O total aparece no botão.</p>
    <p>Desfazer fica no topo, e também na barra de baixo no celular, enquanto houver ação sua neste turno. Cada toque volta uma ação inteira: marcha, combate imediato, retirada, recrutamento, formação, dividir, unir, construir, demolir, fundar, tributos, guerra, paz, pacto, empréstimo, quitação, nomear, promover, atribuir e dispensar comando, e trocar ministro. Selecionar um exército ou centralizar o mapa não entra nessa lista. A Gazeta, o ouro, a mão de obra e o resto da partida voltam juntos. Encerrar turno apaga essa lista. O que a IA faz não entra nela.</p>
    <h3>Banco Mundial</h3>
    <p>As ofertas são ${LOAN_RULES.offers.map((offer) => `${offer.name.toLowerCase()} (${offer.share}× a renda de ouro do turno, já com os tributos e antes da manutenção, ${Math.round(offer.rate * 100)}%, ${offer.turns} turnos)`).join("; ")}. O valor entra na hora. A parcela sai do tesouro no fim do turno, antes da renda nova. Dá para quitar antes. No máximo ${LOAN_RULES.maxLoans} empréstimos ao mesmo tempo. Cada um dos três primeiros atrasos soma ${Math.round(LOAN_RULES.latePenalty * 100)}% à dívida. O primeiro também encarece o próximo empréstimo em ${Math.round(LOAN_RULES.badCreditRate * 100)} pontos de juros. O segundo corta o crédito. O terceiro reduz renda e mão de obra pela metade por ${LOAN_RULES.incomeMalusTurns} turnos. O quarto penhora o ouro e segura a renda daquele turno. Vários empréstimos atrasados no mesmo turno contam como um atraso só. Quitar todos os empréstimos melhora o crédito um degrau.</p>
    <h3>Exércitos</h3>
    <p>Infantaria, arqueiros, cavalaria e artilharia formam exércitos que andam para uma província adjacente por turno. Dá para dividir e para unir exércitos na mesma província. Sem guerra, o exército não entra em terra inimiga. Aliança deixa atravessar o aliado.</p>
    <h3>Generais e marechais</h3>
    <p>Cada país começa com um general no exército de campo da capital. Dá para nomear até ${COMMAND_RULES.maxGenerals} generais, por ${COMMAND_RULES.generalGold} de ouro e ${COMMAND_RULES.generalMp} de mão de obra, numa província sua sem ocupação e sem batalha. O general assume um exército. O pendor é ataque, defesa, moral ou marcha.</p>
    <p>O marechal é um só. Promover um general custa ${COMMAND_RULES.promoteGold} de ouro e ${COMMAND_RULES.promoteMp} de mão de obra. Nomear um marechal novo custa ${COMMAND_RULES.marshalGold} de ouro e ${COMMAND_RULES.marshalMp} de mão de obra. O pendor do marechal vale para todos os exércitos do país e fica mais forte no exército que ele comanda. Soldo: ${COMMAND_RULES.generalUpkeep} por general e ${COMMAND_RULES.marshalUpkeep} pelo marechal, por turno. Dispensar libera a vaga e não devolve o ouro.</p>
    <p>Ataque aumenta o dano. Defesa reduz o dano recebido. Moral barateia a retirada e faz a tropa abaixo da metade da vida bater mais forte. Marcha deixa uma segunda marcha no turno quando a primeira não começa batalha nem ocupa terra inimiga. No marechal de marcha, a manutenção das tropas também cai. Os bônus se somam, e a retirada nunca fica abaixo de metade do custo normal.</p>
    <p>A aba Exército reúne os seus exércitos. Cada cartão mostra o lugar, o tamanho, a composição e a formação. Dali dá para recrutar com a quantidade, marchar, combater, recuar, dividir e unir. Se a ação não cabe, o botão fica inativo e o motivo aparece ao pousar o ponteiro. O combate por esse botão espera o fim do turno, como o da província. O mapa segue igual: o clique seleciona a província, e a marcha continua nos botões ou no arraste.</p>
    <p>Arraste no mapa vazio para desenhar uma caixa e selecionar vários exércitos seus. Shift ou Ctrl e um clique acrescentam ou tiram um da seleção. As ordens valem para todos. Arraste um exército (ou o grupo) até a província: o contorno verde aceita, o vermelho recusa. O botão Combater continua aí e espera o fim do turno. Soltar exatamente em cima de um exército inimigo, em guerra, trava a primeira rodada na hora. Em cima de um exército seu, as tropas se unem. Em cima de um exército que não é inimigo, nada acontece. No celular, segure o exército um instante e então arraste.</p>
    <h3>Formação</h3>
    <ul>
      <li><strong>Linha de frente:</strong> infantaria rende aqui. Cavalaria na frente perde força.</li>
      <li><strong>Flancos:</strong> cavalaria ganha cerca de 50% e, se o flanco inimigo estiver vazio, envolve a linha.</li>
      <li><strong>Retaguarda:</strong> arqueiros e artilharia disparam protegidos enquanto houver frente, flanco ou guarnição. Artilharia castiga guarnição.</li>
      <li><strong>Reserva:</strong> não luta nas rodadas 1 e 2. Na 3ª entra na linha.</li>
      <li><strong>Guarnição:</strong> na defesa, reduz o dano de todo o seu lado.</li>
    </ul>
    <p>O terreno também pesa: colina, floresta e montanha protegem quem defende e atrapalham a cavalaria.</p>
    <h3>Batalha e retirada</h3>
    <p>A batalha dura várias rodadas, uma por turno. Quem entra no território inimigo deixa o defensor reagir antes da primeira rodada. Antes de encerrar o turno dá para reposicionar ou recuar para uma província amiga adjacente. Recuar custa vida: mais na linha de frente, menos na reserva. Se não sobrar defensor, a província fica ocupada.</p>
    <h3>Conquista</h3>
    <p>Ocupar não anexa na hora. Na paz com cessões, quem ocupa fica com a terra. Na paz branca, a ocupação acaba. Se a capital cair, o país capitula. Quem tomou a capital anexa as províncias livres e as que ele mesmo ocupava. Província ocupada por outro país vivo passa a esse ocupante. O que o país caído ocupava em terra alheia volta ao dono. Cidades e obras ficam na terra.</p>
    <h3>Diplomacia</h3>
    <p>Declare guerra, proponha paz, pacto de não agressão ou aliança. A IA aceita ou recusa conforme relação, força e placar. A aliança é defensiva. Depois da paz há trégua de cinco turnos, ou seis se um ministro de embaixada tratar dela.</p>
    <h3>Salvar</h3>
    <p>Há um salvamento neste navegador. Salvar e Carregar usam esse espaço. A partida também é salva ao encerrar o turno.</p>
    <h3>A Gazeta</h3>
    <p>Últimos fatos abre A Gazeta de Expansão, uma folha por turno com as guerras, batalhas, conquistas, pazes, pactos, nomeações de generais e marechais, trocas de ministro e o que o Banco Mundial anuncia: empréstimo tomado, quitação e calote. Voltar ao mapa fecha o jornal.</p>`;
}

const GAZETTE_MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function editionDate(turn) {
  const day = new Date(Date.UTC(1482, 2, turn));
  return `${day.getUTCDate()} de ${GAZETTE_MONTHS[day.getUTCMonth()]} de ${day.getUTCFullYear()}`;
}

function classifyFact(text) {
  const line = text.toLowerCase();
  if (line.includes("capitul")) return { kicker: "Capitulação", rank: 1 };
  if (line.includes("anex")) return { kicker: "Conquista", rank: 1 };
  if (line.includes("declarou guerra") || line.includes("entrou na guerra")) return { kicker: "Guerra", rank: 2 };
  if (line.includes("batalha") || line.includes("rodada") || line.includes("combate")) return { kicker: "Batalha", rank: 3 };
  if (line.includes("ministr") || line.includes("gabinete") || line.includes("emposs")) return { kicker: "Governo", rank: 3 };
  if (line.includes("marechal") || line.includes("general")) return { kicker: "Comando", rank: 3 };
  if (line.includes("paz")) return { kicker: "Paz", rank: 2 };
  if (line.includes("aliança") || line.includes("pacto")) return { kicker: "Diplomacia", rank: 3 };
  if (line.includes("tomou as cidades") || line.includes("fundou")) return { kicker: "Cidade", rank: 3 };
  if (line.includes("ficou pronta")) return { kicker: "Construção", rank: 3 };
  if (line.includes("banco mundial") || line.includes("empréstimo") || line.includes("penhor")) return { kicker: "Finanças", rank: 2 };
  if (line.includes("ocup") || line.includes("libert")) return { kicker: "Ocupação", rank: 4 };
  if (line.includes("recu") || line.includes("retirada") || line.includes("desengaj")) return { kicker: "Retirada", rank: 4 };
  return null;
}

function gazetteScreen() {
  const turns = [...new Set(state.log.map((line) => line.turn))].sort((a, b) => a - b);
  const edition = turns.includes(ui.edition) ? ui.edition : turns[turns.length - 1] || state.turn;
  const items = state.log.filter((line) => line.turn === edition);
  const stories = items.map((line) => ({ ...line, ...(classifyFact(line.text) || { kicker: null, rank: 9 }) }));
  const lead = stories.filter((item) => item.kicker).sort((a, b) => a.rank - b.rank);
  const notes = stories.filter((item) => !item.kicker);
  const storyHtml = lead.map((item, index) => `<article class="story${index === 0 ? " lead" : ""}">
      <p class="kicker">${esc(item.kicker)}</p>
      <h2>${esc(item.text)}</h2>
      <p>Correspondência do turno ${item.turn}, registrada pelos escrivães de ${esc(COUNTRIES[state.playerId].name)}.</p>
    </article>`).join("") || `<p class="story">Neste turno a gazeta não registrou guerra, batalha nem pacto.</p>`;
  const noteHtml = notes.map((item) => `<li>${esc(item.text)}</li>`).join("");
  return `<div class="gazette">
    <button type="button" class="secondary gazette-back" data-action="close-paper">← Voltar ao mapa</button>
    <article class="gazette-sheet">
      <p class="gazette-place">Mar de Lume · Folha do continente</p>
      <h1 class="masthead">A Gazeta de Expansão</h1>
      <p class="gazette-motto">Tudo o que os exércitos fizeram, e o que as coroas ainda negam</p>
      <div class="gazette-rule"></div>
      <p class="gazette-dateline">Edição do turno ${edition} · ${esc(editionDate(edition))} · Um tostão</p>
      <div class="gazette-rule thin"></div>
      <nav class="editions" aria-label="Edições">${turns.map((turn) => `<button type="button" class="small ${turn === edition ? "" : "secondary"}" data-action="edition" data-id="${turn}">Turno ${turn}</button>`).join("")}</nav>
      <div class="gazette-cols">${storyHtml}</div>
      ${noteHtml ? `<h2 class="notes-title">Notas miúdas</h2><ul class="notes">${noteHtml}</ul>` : ""}
      <p class="colophon">Os generais, os marechais e os ministros também saem nesta folha. Os fatos saem do relato da partida, turno por turno.</p>
    </article>
  </div>`;
}

function modalHtml() {
  if (ui.confirmNew) {
    return `<div class="modal-back"><div class="modal" role="dialog" aria-modal="true">
      <h2>Nova partida</h2>
      <p>Escolher outro país substitui o salvamento quando a nova partida começa. O jogo atual permanece se você ficar.</p>
      <div class="row">
        <button type="button" data-action="abandon">Escolher país</button>
        <button type="button" class="secondary" data-action="close-modal">Ficar</button>
      </div>
    </div></div>`;
  }
  if (state.phase !== "play" && !ui.hideEnd) {
    const victory = state.phase === "victory";
    return `<div class="modal-back"><div class="modal" role="dialog" aria-modal="true">
      <h2>${victory ? "Vitória" : "Derrota"}</h2>
      <p>${victory ? "Os outros países foram anexados. O continente responde a você." : "A sua capital caiu ou o país ficou sem terra."}</p>
      <div class="row">
        <button type="button" data-action="abandon">Nova partida</button>
        <button type="button" class="secondary" data-action="close-end">Olhar o mapa</button>
      </div>
    </div></div>`;
  }
  const notice = state.notices[0];
  if (notice) {
    return `<div class="modal-back"><div class="modal" role="dialog" aria-modal="true">
      <h2>${esc(notice.title)}</h2>
      <p>${esc(notice.text)}</p>
      <button type="button" data-action="dismiss">Continuar</button>
    </div></div>`;
  }
  return "";
}

let gesture = null;
let swallowUntil = 0;

function onPointerDown(event) {
  if (!state || ui.paper || event.button > 0) return;
  const svg = event.target.closest?.("svg.map");
  if (!svg || event.target.closest("button, a, input, select, label")) return;
  const token = event.target.closest?.("[data-army]");
  gesture = {
    pointerId: event.pointerId,
    svg,
    sx: event.clientX,
    sy: event.clientY,
    lx: event.clientX,
    ly: event.clientY,
    armyId: token?.dataset.army || null,
    provinceId: event.target.closest?.("[data-action='province']")?.dataset.id || null,
    mode: null,
    touch: event.pointerType === "touch",
    toggle: event.shiftKey || event.ctrlKey || event.metaKey,
    shift: event.shiftKey,
    long: false,
    timer: null,
  };
  if (gesture.touch) gesture.timer = setTimeout(armLongPress, 340);
}

function armLongPress() {
  if (!gesture) return;
  gesture.long = true;
  gesture.mode = gesture.armyId ? "drag" : "marquee";
  try { gesture.svg.setPointerCapture(gesture.pointerId); } catch { /* already released */ }
  if (gesture.mode === "drag") showDrag(gesture.lx, gesture.ly);
  else updateMarquee(gesture.lx, gesture.ly);
}

function onPointerMove(event) {
  if (!gesture || event.pointerId !== gesture.pointerId) return;
  gesture.lx = event.clientX;
  gesture.ly = event.clientY;
  const dist = Math.hypot(event.clientX - gesture.sx, event.clientY - gesture.sy);
    if (gesture.touch && !gesture.long) {
    if (dist > 28) {
      clearTimeout(gesture.timer);
      gesture.mode = "scroll";
    }
    return;
  }
  if (!gesture.mode && dist > 10) {
    gesture.mode = gesture.armyId ? "drag" : "marquee";
    try { gesture.svg.setPointerCapture(event.pointerId); } catch { /* ignore */ }
  }
  if (gesture.mode === "drag") showDrag(event.clientX, event.clientY);
  if (gesture.mode === "marquee") updateMarquee(event.clientX, event.clientY);
}

function onPointerUp(event) {
  if (!gesture || event.pointerId !== gesture.pointerId) return;
  clearTimeout(gesture.timer);
  const current = gesture;
  gesture = null;
  swallowUntil = performance.now() + 400;
  hideDragChrome();
  const travel = Math.hypot(event.clientX - current.sx, event.clientY - current.sy);
  if (current.mode === "scroll") {
    if (travel < 28) selectProvince(current.provinceId || provinceAt(event.clientX, event.clientY), "provincia");
    return;
  }
  if (current.mode === "marquee") {
    if (travel < 16) {
      selectProvince(current.provinceId || provinceAt(event.clientX, event.clientY), "provincia");
      return;
    }
    const start = svgPoint(current.svg, current.sx, current.sy);
    const end = svgPoint(current.svg, event.clientX, event.clientY);
    applyMarquee(start, end, current.shift || current.toggle);
    return;
  }
  if (current.mode === "drag") {
    finishDrop(classifyDrop(event.clientX, event.clientY, dragIds(current.armyId)), dragIds(current.armyId));
    return;
  }
  if (current.armyId) {
    const army = state.armies[current.armyId];
    if (!army) return;
    ui.provinceId = army.provinceId;
    ui.tab = "provincia";
    ui.pendingMove = null;
    if (army.owner === state.playerId) {
      if (current.toggle) toggleSelection(army.id);
      else setSelection([army.id]);
    } else {
      ui.flash = `${army.name} de ${COUNTRIES[army.owner].name} está em ${MAP[army.provinceId].name}.`;
    }
    render();
    return;
  }
  selectProvince(current.provinceId || provinceAt(event.clientX, event.clientY), "provincia");
}

function provinceAt(clientX, clientY) {
  return hitAt(clientX, clientY).provinceId;
}

function onPointerCancel(event) {
  if (!gesture || event.pointerId !== gesture.pointerId) return;
  clearTimeout(gesture.timer);
  gesture = null;
  hideDragChrome();
}

function dragIds(originId) {
  if (ui.selectedIds.includes(originId)) return selectedArmies().map((army) => army.id);
  return state.armies[originId] ? [originId] : [];
}

function svgPoint(svg, clientX, clientY) {
  const point = svg.createSVGPoint();
  point.x = clientX;
  point.y = clientY;
  const matrix = svg.getScreenCTM();
  if (!matrix) return { x: 0, y: 0 };
  const local = point.matrixTransform(matrix.inverse());
  return { x: local.x, y: local.y };
}

function updateMarquee(clientX, clientY) {
  const rect = document.getElementById("marquee");
  if (!rect || !gesture) return;
  const start = svgPoint(gesture.svg, gesture.sx, gesture.sy);
  const end = svgPoint(gesture.svg, clientX, clientY);
  const x = Math.min(start.x, end.x);
  const y = Math.min(start.y, end.y);
  rect.setAttribute("x", x.toFixed(1));
  rect.setAttribute("y", y.toFixed(1));
  rect.setAttribute("width", Math.abs(end.x - start.x).toFixed(1));
  rect.setAttribute("height", Math.abs(end.y - start.y).toFixed(1));
  rect.setAttribute("visibility", "visible");
}

function applyMarquee(start, end, additive) {
  const minX = Math.min(start.x, end.x);
  const maxX = Math.max(start.x, end.x);
  const minY = Math.min(start.y, end.y);
  const maxY = Math.max(start.y, end.y);
  const hits = [];
  document.querySelectorAll(".map [data-army]").forEach((node) => {
    if (node.dataset.owner !== state.playerId) return;
    const cx = Number(node.dataset.cx);
    const cy = Number(node.dataset.cy);
    if (cx >= minX && cx <= maxX && cy >= minY && cy <= maxY) hits.push(node.dataset.army);
  });
  if (additive) setSelection([...ui.selectedIds, ...hits]);
  else setSelection(hits);
  ui.flash = hits.length
    ? `${ui.selectedIds.length} exército${ui.selectedIds.length > 1 ? "s" : ""} na seleção.`
    : "Nenhum exército seu nessa área.";
  ui.tab = "provincia";
  render();
}

function showDrag(clientX, clientY) {
  const ids = dragIds(gesture.armyId);
  const ghost = document.getElementById("drag-ghost");
  if (ghost) {
    const label = ids.length > 1 ? `${ids.length} exércitos` : (state.armies[ids[0]]?.name || "Exército");
    ghost.hidden = false;
    ghost.textContent = label;
    ghost.style.left = `${clientX + 14}px`;
    ghost.style.top = `${clientY + 14}px`;
  }
  paintDrop(classifyDrop(clientX, clientY, ids));
}

function hideDragChrome() {
  const ghost = document.getElementById("drag-ghost");
  if (ghost) ghost.hidden = true;
  const rect = document.getElementById("marquee");
  if (rect) rect.setAttribute("visibility", "hidden");
  document.querySelectorAll(".drop-paint").forEach((node) => node.classList.remove("drop-paint", "drop-ok", "drop-bad"));
  document.querySelectorAll(".drop-token").forEach((node) => node.classList.remove("drop-token", "drop-combat", "drop-merge"));
}

function classifyDrop(clientX, clientY, draggingIds) {
  const hit = hitAt(clientX, clientY);
  const ids = draggingIds.filter((id) => state.armies[id]);
  if (hit.armyId && ids.includes(hit.armyId) && ids.length > 1) {
    const target = state.armies[hit.armyId];
    return {
      ok: true,
      kind: "merge",
      armyId: target.id,
      provinceId: target.provinceId,
      hint: `Unir a seleção em ${target.name}`,
    };
  }
  if (hit.armyId && !ids.includes(hit.armyId)) {
    const target = state.armies[hit.armyId];
    if (!target) return { ok: false, hint: "Alvo inválido." };
    if (target.owner === state.playerId) {
      const can = ids.some((id) => state.armies[id].provinceId === target.provinceId || moveDestinations(state, state.armies[id]).includes(target.provinceId));
      return {
        ok: can,
        kind: "merge",
        armyId: target.id,
        provinceId: target.provinceId,
        hint: can ? `Unir em ${target.name}` : "Não dá para unir: esse exército está longe demais.",
      };
    }
    if (atWar(state, state.playerId, target.owner)) {
      const can = ids.some((id) => moveDestinations(state, state.armies[id]).includes(target.provinceId));
      return {
        ok: can,
        kind: "combat",
        armyId: target.id,
        provinceId: target.provinceId,
        hint: can ? `Combate imediato em ${MAP[target.provinceId].name}` : "Combate inválido: o exército não alcança esse inimigo.",
      };
    }
    return {
      ok: false,
      kind: "peace",
      armyId: target.id,
      provinceId: target.provinceId,
      hint: `${target.name} de ${COUNTRIES[target.owner].name} não é inimigo. Sem guerra, soltar em cima dele não inicia combate.`,
    };
  }
  if (hit.provinceId) {
    const can = ids.some((id) => moveDestinations(state, state.armies[id]).includes(hit.provinceId));
    const hostile = provinceHostile(hit.provinceId);
    return {
      ok: can,
      kind: "march",
      provinceId: hit.provinceId,
      hint: can
        ? (hostile ? `Combater em ${MAP[hit.provinceId].name} ao encerrar o turno` : `Marchar para ${MAP[hit.provinceId].name}`)
        : "Marcha inválida: só vale província adjacente, em terra sua, aliada ou inimiga em guerra.",
    };
  }
  return { ok: false, kind: "none", hint: "Solte sobre uma província ou um exército." };
}

function hitAt(clientX, clientY) {
  const stack = document.elementsFromPoint(clientX, clientY);
  let armyId = null;
  let provinceId = null;
  for (const el of stack) {
    const army = el.closest?.("[data-army]");
    const province = el.closest?.("[data-action='province']");
    if (!armyId && army) armyId = army.dataset.army;
    if (!provinceId && province) provinceId = province.dataset.id;
  }
  return { armyId, provinceId };
}

function paintDrop(target) {
  document.querySelectorAll(".drop-paint").forEach((node) => node.classList.remove("drop-paint", "drop-ok", "drop-bad"));
  document.querySelectorAll(".drop-token").forEach((node) => node.classList.remove("drop-token", "drop-combat", "drop-merge"));
  const label = document.getElementById("hover-name");
  if (label && target?.hint) label.textContent = target.hint;
  if (!target?.provinceId) return;
  const shape = document.querySelector(`.map [data-action="province"][data-id="${target.provinceId}"] polygon`);
  if (shape) shape.classList.add("drop-paint", target.ok ? "drop-ok" : "drop-bad");
  if (target.armyId) {
    const token = document.querySelector(`.map [data-army="${target.armyId}"]`);
    if (token) token.classList.add("drop-token", target.kind === "combat" ? "drop-combat" : "drop-merge");
  }
}

function orderMove(armyIds, destId, instant) {
  const notes = [];
  let moved = 0;
  for (const id of armyIds) {
    if (!state.armies[id]) continue;
    const res = moveArmy(state, state.playerId, id, destId);
    notes.push(res.msg);
    if (res.ok) moved += 1;
  }
  if (instant && moved && state.battles[destId]) notes.push(strikeNow(state, destId).msg);
  const alive = armyIds.filter((id) => state.armies[id]);
  if (alive.length) setSelection(alive);
  if (moved) ui.provinceId = destId;
  return { ok: moved > 0, msg: notes.filter(Boolean).join(" ") };
}

function orderMerge(fromIds, intoId) {
  const into = state.armies[intoId];
  if (!into || into.owner !== state.playerId) return { ok: false, msg: "Não dá para unir com esse exército." };
  const notes = [];
  const arrived = [];
  for (const id of fromIds) {
    if (id === intoId || !state.armies[id]) continue;
    if (state.armies[id].provinceId === into.provinceId) {
      arrived.push(id);
      continue;
    }
    const res = moveArmy(state, state.playerId, id, into.provinceId);
    notes.push(res.msg);
    if (res.ok && state.armies[id]) arrived.push(id);
  }
  if (!arrived.length) {
    return { ok: false, msg: notes.join(" ") || "Para unir, os exércitos precisam estar juntos ou em províncias vizinhas." };
  }
  const merged = absorbArmies(state, state.playerId, intoId, arrived);
  notes.push(merged.msg);
  if (state.armies[intoId]) {
    setSelection([intoId]);
    ui.provinceId = state.armies[intoId].provinceId;
  }
  return { ok: merged.ok, msg: notes.filter(Boolean).join(" ") };
}

function finishDrop(drop, draggingIds) {
  if (!drop.ok) {
    ui.flash = drop.hint || "Movimento inválido.";
    render();
    return;
  }
  ui.tab = "provincia";
  ui.pendingMove = null;
  play(() => (drop.kind === "merge" ? orderMerge(draggingIds, drop.armyId) : orderMove(draggingIds, drop.provinceId, drop.kind === "combat")), true);
}

function onClick(event) {
  const el = event.target.closest("[data-action]");
  if (!el || !app.contains(el)) return;
  const action = el.dataset.action;
  const id = el.dataset.id;
  if ((action === "province" || action === "army") && performance.now() < swallowUntil) return;
  if (action === "toggle-split") {
    ui.split[id] = !ui.split[id];
    render();
    return;
  }
  if (action === "pick") return startGame(id);
  if (action === "continue") return loadGame(true);
  if (action === "tab") {
    ui.tab = id;
    if (id === "diplomacia" && ui.focusCountry) ui.provinceId = ui.provinceId;
    render();
    return;
  }
  if (!state && action !== "pick" && action !== "continue") return;
  if (action === "province") return clickProvince(id);
  if (action === "army") return clickArmy(id);
  if (action === "select-army" || action === "goto-army") {
    const army = state.armies[id];
    if (!army) return;
    ui.provinceId = army.provinceId;
    ui.tab = "provincia";
    ui.pendingMove = null;
    if (army.owner === state.playerId) {
      if (event.shiftKey || event.ctrlKey || event.metaKey) toggleSelection(id);
      else setSelection([id]);
    }
    render();
    return;
  }
  if (action === "ask-move") {
    const group = selectedArmies().filter((army) => moveDestinations(state, army).includes(id));
    if (!group.length) {
      ui.flash = "Nenhum exército da seleção alcança esse destino.";
      render();
      return;
    }
    ui.pendingMove = { armyIds: group.map((army) => army.id), destId: id };
    render();
    return;
  }
  if (action === "admin-select") return selectProvince(id, "admin");
  if (action === "admin-sort") {
    if (ui.adminSort === id) ui.adminDir *= -1;
    else {
      ui.adminSort = id;
      ui.adminDir = 1;
    }
    render();
    return;
  }
  if (action === "admin-recruit") {
    ui.provinceId = el.dataset.province;
    const field = armiesIn(state, ui.provinceId).find((army) => army.owner === state.playerId && army.role === "campo");
    return play(() => recruit(state, state.playerId, ui.provinceId, id, field ? field.id : null, qtyNow()));
  }
  if (action === "found") return play(() => foundCity(state, state.playerId, id));
  if (action === "open-catalog") {
    ui.buildCity = id;
    ui.buildCat = "economia";
    render();
    return;
  }
  if (action === "close-catalog") {
    ui.buildCity = null;
    render();
    return;
  }
  if (action === "build-cat") {
    ui.buildCat = id;
    render();
    return;
  }
  if (action === "build") return play(() => startBuilding(state, state.playerId, el.dataset.province, id, el.dataset.building));
  if (action === "demolish") return play(() => demolishBuilding(state, state.playerId, el.dataset.province, id, Number(el.dataset.slot)));
  if (action === "clear-selection") {
    setSelection([]);
    ui.pendingMove = null;
    render();
    return;
  }
  if (action === "open-paper") {
    ui.paper = true;
    ui.edition = null;
    render();
    return;
  }
  if (action === "close-paper") {
    ui.paper = false;
    render();
    return;
  }
  if (action === "edition") {
    ui.edition = Number(id);
    render();
    return;
  }
  if (action === "confirm-move") return confirmMoveAction();
  if (action === "cancel-move") {
    ui.pendingMove = null;
    render();
    return;
  }
  if (action === "recruit") return play(() => recruit(state, state.playerId, ui.provinceId, id, selectedArmyInProvince(), qtyNow()));
  if (action === "qty") {
    ui.recruitQty = Math.max(1, qtyNow() + Number(id));
    render();
    return;
  }
  if (action === "qty-max") {
    ui.recruitQty = Math.max(1, maxRecruit(state, state.playerId, el.dataset.province, id));
    render();
    return;
  }
  if (action === "loan") return play(() => takeLoan(state, state.playerId, id), true);
  if (action === "repay") return play(() => repayLoan(state, state.playerId, id), true);
  if (action === "fiscal") return play(() => setFiscal(state, state.playerId, id));
  if (action === "split") return doSplit(id);
  if (action === "merge") return play(() => mergeArmies(state, state.playerId, id));
  if (action === "retreat") return play(() => retreatArmy(state, state.playerId, id, el.dataset.dest));
  if (action === "undo") return undoLast();
  if (action === "army-select") {
    const army = state.armies[id];
    if (!army || army.owner !== state.playerId) return;
    if (event.shiftKey || event.ctrlKey || event.metaKey) toggleSelection(id);
    else setSelection([id]);
    ui.provinceId = army.provinceId;
    render();
    centerProvince(army.provinceId);
    return;
  }
  if (action === "army-focus") {
    const army = state.armies[id];
    if (!army) return;
    ui.provinceId = army.provinceId;
    render();
    centerProvince(army.provinceId);
    return;
  }
  if (action === "army-ask-move") {
    const army = state.armies[el.dataset.army];
    if (!army || !moveDestinations(state, army).includes(id)) {
      ui.flash = "Esse exército não alcança esse destino.";
      render();
      return;
    }
    setSelection([army.id]);
    ui.provinceId = army.provinceId;
    ui.pendingMove = { armyIds: [army.id], destId: id };
    render();
    return;
  }
  if (action === "army-recruit") {
    const armyId = el.dataset.army || null;
    return play(() => recruit(state, state.playerId, el.dataset.province, id, armyId, qtyNow()));
  }
  if (action === "army-home") {
    ui.raiseId = id;
    ui.provinceId = id;
    render();
    centerProvince(id);
    return;
  }
  if (action === "pick-trait") {
    if (el.dataset.kind === "marshal") ui.marshalTrait = id;
    else ui.commandTrait = id;
    render();
    return;
  }
  if (action === "appoint-general") return play(() => appointGeneral(state, state.playerId, ui.commandTrait));
  if (action === "appoint-marshal") return play(() => appointMarshal(state, state.playerId, ui.marshalTrait));
  if (action === "promote-marshal") return play(() => promoteMarshal(state, state.playerId, id));
  if (action === "dismiss-commander") return play(() => dismissCommander(state, state.playerId, id));
  if (action === "appoint-minister") return play(() => appointMinister(state, state.playerId, el.dataset.post, Number(id)));
  if (action === "assign") return assign(el.dataset.pos);
  if (action === "pick-reg") {
    ui.regimentId = id;
    ui.flash = "Tropa selecionada. Toque uma posição da formação para movê-la.";
    render();
    return;
  }
  if (action === "war") return play(() => declareWar(state, state.playerId, id), true);
  if (action === "peace") return play(() => propose(state, state.playerId, id, el.dataset.kind), true);
  if (action === "pact") return play(() => propose(state, state.playerId, id, el.dataset.kind));
  if (action === "break") return play(() => breakPact(state, state.playerId, id, el.dataset.kind));
  if (action === "accept") return play(() => respondOffer(state, id, true), true);
  if (action === "decline") return play(() => respondOffer(state, id, false));
  if (action === "end") return finishTurn();
  if (action === "save") return saveGame(true);
  if (action === "load") return loadGame(false);
  if (action === "ask-new") {
    ui.confirmNew = true;
    render();
    return;
  }
  if (action === "abandon") {
    undoStack.length = 0;
    state = null;
    ui.confirmNew = false;
    ui.hideEnd = false;
    ui.flash = "";
    render();
    return;
  }
  if (action === "close-modal") {
    ui.confirmNew = false;
    render();
    return;
  }
  if (action === "close-end") {
    ui.hideEnd = true;
    render();
    return;
  }
  if (action === "dismiss") return play(() => { dismissNotice(state); return okNotice(); });
  if (action === "focus-country") {
    ui.tab = "diplomacia";
    render();
  }
}

function onInput(event) {
  if (!state) return;
  if (event.target.dataset.change === "recruit-qty") {
    ui.recruitQty = Math.max(1, Math.min(40, Math.floor(Number(event.target.value) || 1)));
    if (event.target.type === "range") {
      refreshQtyPreview();
      return;
    }
    render();
    const input = document.querySelector(".qty input[type='number']");
    if (input) input.focus();
    return;
  }
  if (event.target.dataset.change === "army-filter") {
    ui.armyFilter = event.target.value;
    const pos = event.target.selectionStart;
    render();
    const input = document.querySelector("[data-change='army-filter']");
    if (input) {
      input.focus();
      input.setSelectionRange(pos, pos);
    }
    return;
  }
  if (event.target.dataset.change !== "admin-filter") return;
  ui.adminFilter = event.target.value;
  const pos = event.target.selectionStart;
  render();
  const input = document.querySelector("[data-change='admin-filter']");
  if (input) {
    input.focus();
    input.setSelectionRange(pos, pos);
  }
}

function onChange(event) {
  const el = event.target.closest("[data-change]");
  if (!el || !state) return;
  if (el.dataset.change === "recruit-qty") {
    ui.recruitQty = Math.max(1, Math.min(40, Math.floor(Number(el.value) || 1)));
    render();
    return;
  }
  if (el.dataset.change === "position") {
    play(() => setPosition(state, state.playerId, el.dataset.id, el.value));
    return;
  }
  if (el.dataset.change === "assign-commander") {
    play(() => assignCommander(state, state.playerId, el.dataset.id, el.value || null));
  }
}

function onKey(event) {
  if (event.key === "Escape" && state) {
    if (ui.paper) ui.paper = false;
    else setSelection([]);
    ui.pendingMove = null;
    render();
    return;
  }
  if (event.key !== "Enter" && event.key !== " ") return;
  if (event.target.closest("select, input, textarea, a")) return;
  const el = event.target.closest("[data-action]");
  if (!el) return;
  event.preventDefault();
  el.click();
}

function onHover(event) {
  const label = document.getElementById("hover-name");
  if (!label || !state) return;
  const node = event.target.closest?.("[data-label]");
  if (event.type === "pointerout" || !node) label.textContent = hoverText();
  else label.textContent = node.dataset.label || hoverText();
}

function selectProvince(id, tab) {
  if (!id || !MAP[id] || !state) return;
  ui.provinceId = id;
  ui.pendingMove = null;
  if (tab) ui.tab = tab;
  const mine = armiesIn(state, id).filter((army) => army.owner === state.playerId);
  if (mine.length && !mine.some((army) => ui.selectedIds.includes(army.id))) setSelection(mine.map((army) => army.id));
  render();
  centerProvince(id);
}

function clickProvince(id) {
  selectProvince(id, "provincia");
}

function centerProvince(id) {
  requestAnimationFrame(() => {
    const el = document.querySelector(`.map [data-action="province"][data-id="${id}"]`);
    const scroller = document.querySelector(".map-scroll");
    if (!el || !scroller) return;
    const er = el.getBoundingClientRect();
    const sr = scroller.getBoundingClientRect();
    scroller.scrollLeft += er.left + er.width / 2 - (sr.left + sr.width / 2);
    scroller.scrollTop += er.top + er.height / 2 - (sr.top + sr.height / 2);
  });
}

function clickArmy(id) {
  const army = state.armies[id];
  if (!army) return;
  ui.armyId = army.owner === state.playerId ? army.id : ui.armyId;
  ui.provinceId = army.provinceId;
  ui.pendingMove = null;
  ui.tab = "provincia";
  if (army.owner !== state.playerId) ui.flash = `${army.name} de ${COUNTRIES[army.owner].name} está em ${MAP[army.provinceId].name}.`;
  render();
}

function selectedArmyInProvince() {
  const army = selectedArmy();
  if (army && army.provinceId === ui.provinceId) return army.id;
  return null;
}

function confirmMoveAction() {
  if (!ui.pendingMove) return;
  const { armyIds, destId } = ui.pendingMove;
  ui.pendingMove = null;
  play(() => orderMove(armyIds || [], destId, false), true);
}

function doSplit(armyId) {
  const ids = regimentsOfArmy(state, armyId).filter((r) => ui.split[r.id]).map((r) => r.id);
  play(() => {
    const res = splitArmy(state, state.playerId, armyId, ids);
    if (res.ok) ui.split = {};
    return res;
  });
}

function assign(pos) {
  if (!ui.regimentId) {
    ui.flash = "Selecione uma tropa e depois toque a posição.";
    render();
    return;
  }
  play(() => setPosition(state, state.playerId, ui.regimentId, pos));
}

function finishTurn() {
  if (state?.phase === "play") undoStack.length = 0;
  const res = endTurn(state);
  ui.pendingMove = null;
  ui.hideEnd = false;
  if (res.ok) saveGame(false);
  act(res);
}

function undoButton() {
  if (!undoStack.length) return "";
  const label = undoStack.length > 1 ? `Desfazer (${undoStack.length})` : "Desfazer";
  return `<button type="button" class="secondary" data-action="undo" title="Volta a última ação deste turno">${label}</button>`;
}

function play(fn, important) {
  if (!state) return;
  const snap = JSON.parse(JSON.stringify(state));
  let res;
  try {
    res = fn();
  } catch {
    state = snap;
    return act({ ok: false, msg: "A ação não pôde ser feita." });
  }
  if (!res || !res.ok) {
    state = snap;
    return act(res || { ok: false, msg: "" });
  }
  undoStack.push(snap);
  if (undoStack.length > 40) undoStack.shift();
  return act(res, important);
}

function undoLast() {
  const snap = undoStack.pop();
  if (!snap) return;
  state = snap;
  ui.pendingMove = null;
  ui.split = {};
  ui.selectedIds = ui.selectedIds.filter((id) => state.armies[id]?.owner === state.playerId);
  if (!state.armies[ui.armyId] || state.armies[ui.armyId].owner !== state.playerId) ui.armyId = ui.selectedIds[0] || null;
  if (ui.regimentId && !state.regiments[ui.regimentId]) ui.regimentId = null;
  ui.flash = undoStack.length ? `Ação desfeita. Ainda dá para desfazer ${undoStack.length}.` : "Ação desfeita.";
  saveGame(false);
  render();
}

function okNotice() {
  return { ok: true, msg: "" };
}

function act(res, important) {
  if (!res) return;
  ui.flash = res.msg || "";
  if (res.ok && important) saveGame(false);
  render();
}

function startGame(countryId) {
  undoStack.length = 0;
  state = createInitialState(countryId);
  ui.tab = "provincia";
  ui.provinceId = capitalId(countryId);
  const field = armiesIn(state, ui.provinceId).find((a) => a.owner === countryId && a.role === "campo");
  ui.armyId = field ? field.id : null;
  ui.selectedIds = field ? [field.id] : [];
  ui.paper = false;
  ui.edition = null;
  ui.regimentId = null;
  ui.pendingMove = null;
  ui.split = {};
  ui.hideEnd = false;
  ui.confirmNew = false;
  ui.flash = `Você governa ${COUNTRIES[countryId].name}. Recrute, posicione as tropas e escolha com quem falar.`;
  saveGame(false);
  render();
}

function saveGame(manual) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    if (manual) {
      ui.flash = "Partida salva neste navegador.";
      render();
    }
    return true;
  } catch {
    ui.flash = "Não foi possível salvar neste navegador.";
    if (manual) render();
    return false;
  }
}

function readSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return isValidSave(data) ? data : null;
  } catch {
    return null;
  }
}

function loadGame(silentMissing) {
  const data = readSave();
  undoStack.length = 0;
  if (!data) {
    ui.flash = silentMissing ? "Não há partida salva." : "Não há partida salva neste navegador.";
    render();
    return;
  }
  state = migrateSave(data);
  saveGame(false);
  ui.tab = "provincia";
  ui.provinceId = provincesOwned(state, state.playerId)[0] || MAP_ORDER[0];
  ui.armyId = null;
  ui.selectedIds = [];
  ui.paper = false;
  ui.edition = null;
  ui.pendingMove = null;
  ui.split = {};
  ui.hideEnd = false;
  ui.confirmNew = false;
  ui.flash = `Partida de ${COUNTRIES[state.playerId].name} carregada. Turno ${state.turn}.`;
  render();
}
