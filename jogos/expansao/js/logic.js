/**
 * Rules for Expansão. No DOM here — the UI and the node checks both call this.
 *
 * Turn order when the player ends the turn:
 * 1. AI acts (diplomacy, retreat, recruit, move). New AI battles wait until next turn.
 * 2. One combat round resolves for battles already ready (the defender already had a reaction).
 * 3. Income, healing, relation drift, turn increments.
 */

import {
  BORDER_ARMY_PROVINCE,
  BUILDINGS,
  CITY_RULES,
  COMMAND_EFFECT,
  COMMAND_RULES,
  COMMAND_TRAITS,
  COUNTRIES,
  LOAN_RULES,
  COUNTRY_ORDER,
  FEDERAL_CITY_NAME,
  FISCAL,
  FOUNDED_NAME_POOL,
  MAP,
  MAP_ORDER,
  MINISTER_EFFECT,
  MINISTER_TRAITS,
  MINISTRIES,
  MINISTRY_ORDER,
  OFFICER_NAMES,
  POSITIONS,
  RETREAT_PCT,
  STARTER_COMMAND,
  START_RELATIONS,
  TERRAIN,
  TROOPS,
  capitalId,
  describeCommandTrait,
  describeMinisterTrait,
  traitsForPost,
} from "./data.js";

export const SAVE_VERSION = 3;
const COMBAT_SCALE = 4.5;
const MANPOWER_CAP = 500;
const LOG_CAP = 140;

const ok = (msg) => ({ ok: true, msg });
const fail = (msg) => ({ ok: false, msg });

function pushLog(state, text) {
  state.log.push({ turn: state.turn, text });
  if (state.log.length > LOG_CAP) state.log.splice(0, state.log.length - LOG_CAP);
}

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

export function createInitialState(playerId) {
  if (!COUNTRIES[playerId]) throw new Error("País inválido");
  const countries = {};
  for (const id of COUNTRY_ORDER) {
    countries[id] = {
      id,
      gold: 90,
      manpower: 36,
      fiscal: "media",
      relations: {},
      wars: [],
      naps: [],
      allies: [],
      truceUntil: {},
      eliminated: false,
      armySeq: 1,
      loans: [],
      credit: 0,
      incomeMalus: 0,
    };
  }
  for (const [a, b, rel] of START_RELATIONS) {
    countries[a].relations[b] = rel;
    countries[b].relations[a] = rel;
  }
  const provinces = {};
  for (const id of MAP_ORDER) {
    provinces[id] = { ownerId: MAP[id].startOwner, occupierId: null };
  }
  const state = {
    version: SAVE_VERSION,
    turn: 1,
    playerId,
    phase: "play",
    countries,
    provinces,
    armies: {},
    regiments: {},
    battles: {},
    offers: [],
    rebuffs: {},
    warSince: {},
    log: [],
    notices: [],
    lastReport: null,
    commanders: {},
    ministers: {},
    seq: { army: 1, regiment: 1, offer: 1, city: 1, officer: 1 },
  };
  for (const id of MAP_ORDER) ensureProvinceCities(state, id);
  for (const cid of COUNTRY_ORDER) setupCountryForces(state, cid);
  ensureCommand(state);
  const eco = applyEconomy(state);
  const me = COUNTRIES[playerId].name;
  const general = commandersOf(state, playerId).find((person) => person.rank === "general");
  const army = general ? state.armies[general.armyId] : null;
  if (general) {
    pushLog(state, `${me} abre com ${officerTitle(general)} no comando de ${army ? army.name : "um exército"}.`);
  }
  const cabinetBits = MINISTRY_ORDER.map((post) => {
    const minister = ministerOf(state, playerId, post);
    const trait = minister ? MINISTER_TRAITS[minister.trait] : null;
    return minister ? `${MINISTRIES[post].name}: ${minister.name} (${trait ? trait.name : "sem traço"})` : MINISTRIES[post].name;
  }).join("; ");
  pushLog(state, `O gabinete de ${me} toma posse. ${cabinetBits}.`);
  pushLog(
    state,
    `${me} abre o turno 1. Renda ${eco[playerId].gold} de ouro, manutenção ${eco[playerId].upkeep}, mão de obra ${eco[playerId].mp}.`,
  );
  return state;
}

function setupCountryForces(state, cid) {
  const cap = capitalId(cid);
  const border = BORDER_ARMY_PROVINCE[cid];
  const gar = createArmy(state, cid, cap, "guarnicao", `Guarnição de ${MAP[cap].name}`);
  addRegiment(state, gar, "infantaria", "guarnicao");
  addRegiment(state, gar, "infantaria", "guarnicao");
  const field = createArmy(state, cid, cap, "campo", null);
  addRegiment(state, field, "infantaria", "frente");
  addRegiment(state, field, "infantaria", "frente");
  addRegiment(state, field, "cavalaria", "flancoE");
  addRegiment(state, field, "arqueiros", "retaguarda");
  const second = createArmy(state, cid, border, "campo", null);
  addRegiment(state, second, "infantaria", "frente");
  addRegiment(state, second, "infantaria", "frente");
  addRegiment(state, second, "arqueiros", "retaguarda");
}

function createArmy(state, owner, provinceId, role, name) {
  const country = state.countries[owner];
  const id = `e${state.seq.army++}`;
  const label = name || `${country.armySeq}º Exército`;
  if (!name) country.armySeq += 1;
  state.armies[id] = { id, name: label, owner, provinceId, role, moved: false, quickstep: false };
  return state.armies[id];
}

function addRegiment(state, army, type, position) {
  const t = TROOPS[type];
  const id = `r${state.seq.regiment++}`;
  state.regiments[id] = {
    id,
    type,
    armyId: army.id,
    atk: t.atk,
    def: t.def,
    maxHp: t.hp,
    hp: t.hp,
    position,
  };
  return state.regiments[id];
}

export function isValidSave(data) {
  if (!data || (data.version !== 1 && data.version !== 2 && data.version !== SAVE_VERSION)) return false;
  if (!data.playerId || !COUNTRIES[data.playerId]) return false;
  if (!data.provinces || !data.countries || !data.armies || !data.regiments) return false;
  if (Object.keys(data.provinces).length !== MAP_ORDER.length) return false;
  for (const id of MAP_ORDER) {
    if (!data.provinces[id] || !COUNTRIES[data.provinces[id].ownerId]) return false;
  }
  return true;
}

function blankSlots(kind) {
  return Array.from({ length: CITY_RULES.slots[kind] }, () => null);
}

function makeCity(state, name, kind) {
  const id = `c${state.seq.city++}`;
  return { id, name, kind, slots: blankSlots(kind) };
}

function ensureProvinceCities(state, pid) {
  const province = state.provinces[pid];
  if (!Array.isArray(province.cities)) province.cities = [];
  const map = MAP[pid];
  if (map.capitalOf && !province.cities.some((city) => city.kind === "federal")) {
    province.cities.unshift(makeCity(state, FEDERAL_CITY_NAME[map.capitalOf], "federal"));
  }
  if (!province.cities.some((city) => city.kind === "provincial")) {
    const federal = province.cities.findIndex((city) => city.kind === "federal");
    const city = makeCity(state, map.name, "provincial");
    if (federal >= 0) province.cities.splice(federal + 1, 0, city);
    else province.cities.unshift(city);
  }
  for (const city of province.cities) {
    const need = CITY_RULES.slots[city.kind] || 0;
    if (!Array.isArray(city.slots)) city.slots = blankSlots(city.kind);
    while (city.slots.length < need) city.slots.push(null);
    if (city.slots.length > need) city.slots.length = need;
  }
}

/** Old saves gain cities, loans, and — from version 3 — generais, marechais and ministros. */
export function migrateSave(data) {
  if (!isValidSave(data)) return data;
  if (!data.seq) data.seq = { army: 1, regiment: 1, offer: 1, city: 1, officer: 1 };
  if (!data.seq.city) data.seq.city = 1;
  if (!data.seq.officer) data.seq.officer = 1;
  for (const id of MAP_ORDER) ensureProvinceCities(data, id);
  let maxCity = data.seq.city;
  for (const id of MAP_ORDER) {
    for (const city of data.provinces[id].cities) {
      const n = Number(String(city.id).replace(/\D/g, "")) || 0;
      if (n >= maxCity) maxCity = n + 1;
    }
  }
  data.seq.city = maxCity;
  for (const country of Object.values(data.countries)) {
    if (!Array.isArray(country.loans)) country.loans = [];
    if (typeof country.credit !== "number") country.credit = 0;
    if (typeof country.incomeMalus !== "number") country.incomeMalus = 0;
  }
  for (const army of Object.values(data.armies || {})) {
    if (typeof army.quickstep !== "boolean") army.quickstep = false;
  }
  const hadCommand = Object.keys(data.commanders || {}).length > 0 || Object.keys(data.ministers || {}).length > 0;
  ensureCommand(data);
  if (!hadCommand) {
    pushLog(data, "As coroas passam a nomear generais e marechais.");
    pushLog(data, "Os ministérios da Fazenda, da Guerra, das Relações Exteriores e do Interior tomam posse.");
  }
  data.version = SAVE_VERSION;
  for (const cid of COUNTRY_ORDER) {
    if (data.countries[cid]?.eliminated) severCountry(data, cid);
  }
  settleProvinces(data, { log: false });
  return data;
}

function blankCabinet() {
  return { fazenda: null, guerra: null, exterior: null, interior: null };
}

function blankBench() {
  return { fazenda: [], guerra: [], exterior: [], interior: [] };
}

export function officerTitle(person) {
  if (!person) return "";
  const female = person.g === "f";
  if (person.rank === "marechal") return female ? `a marechal ${person.name}` : `o marechal ${person.name}`;
  if (person.rank === "general") return female ? `a general ${person.name}` : `o general ${person.name}`;
  return female ? `a ministra ${person.name}` : `o ministro ${person.name}`;
}

export function officerTitleCap(person) {
  const title = officerTitle(person);
  return title ? title.charAt(0).toUpperCase() + title.slice(1) : "";
}

function usedNames(state, owner) {
  const used = new Set();
  for (const person of Object.values(state.commanders || {})) {
    if (person.owner === owner) used.add(person.name);
  }
  for (const person of Object.values(state.ministers || {})) {
    if (person.owner === owner) used.add(person.name);
  }
  const bench = state.countries[owner]?.bench || {};
  for (const list of Object.values(bench)) {
    for (const person of list || []) used.add(person.name);
  }
  return used;
}

function claimName(state, owner, avoid) {
  const used = usedNames(state, owner);
  if (avoid) used.add(avoid);
  const start = Math.max(0, COUNTRY_ORDER.indexOf(owner)) * 4;
  for (let i = 0; i < OFFICER_NAMES.length; i += 1) {
    const entry = OFFICER_NAMES[(start + i) % OFFICER_NAMES.length];
    if (!used.has(entry.name)) return entry;
  }
  return { name: `Pessoa ${state.seq.officer || 1}`, g: "m" };
}

function makeCommander(state, owner, rank, trait, entry) {
  const id = `g${state.seq.officer++}`;
  const person = {
    id,
    name: entry.name,
    g: entry.g,
    owner,
    rank,
    trait,
    armyId: null,
  };
  state.commanders[id] = person;
  return person;
}

function makeMinister(state, owner, post, entry) {
  const id = `m${state.seq.officer++}`;
  const person = {
    id,
    name: entry.name,
    g: entry.g,
    owner,
    post,
    trait: entry.trait,
  };
  state.ministers[id] = person;
  return person;
}

export function commandersOf(state, countryId) {
  return Object.values(state.commanders || {})
    .filter((person) => person.owner === countryId)
    .sort((a, b) => {
      if (a.rank !== b.rank) return a.rank === "marechal" ? -1 : 1;
      return a.name.localeCompare(b.name, "pt");
    });
}

export function commanderOfArmy(state, armyId) {
  if (!armyId) return null;
  return Object.values(state.commanders || {}).find((person) => person.armyId === armyId) || null;
}

export function marshalOf(state, countryId) {
  return commandersOf(state, countryId).find((person) => person.rank === "marechal") || null;
}

export function ministerOf(state, countryId, post) {
  const id = state.countries[countryId]?.cabinet?.[post];
  return (id && state.ministers?.[id]) || null;
}

export function ministerTrait(state, countryId, post) {
  return ministerOf(state, countryId, post)?.trait || null;
}

export function commandUpkeep(state, countryId) {
  let pay = 0;
  for (const person of commandersOf(state, countryId)) {
    pay += person.rank === "marechal" ? COMMAND_RULES.marshalUpkeep : COMMAND_RULES.generalUpkeep;
  }
  for (const post of MINISTRY_ORDER) {
    if (ministerOf(state, countryId, post)) pay += COMMAND_RULES.ministerUpkeep;
  }
  return pay;
}

export function commissionProvince(state, countryId) {
  const cap = capitalId(countryId);
  const open = (pid) => {
    const province = state.provinces[pid];
    return province && province.ownerId === countryId && !province.occupierId && !state.battles[pid];
  };
  if (open(cap)) return cap;
  return provincesOwned(state, countryId).find(open) || null;
}

export function armyProfile(state, army) {
  let deal = 1;
  let take = 1;
  let retreat = 1;
  let wounded = 1;
  let spare = false;
  if (!army) return { deal, take, retreat, wounded, spare };
  const marshal = marshalOf(state, army.owner);
  const commander = commanderOfArmy(state, army.id);
  if (marshal) {
    if (marshal.trait === "ataque") deal *= COMMAND_EFFECT.marshalDeal;
    if (marshal.trait === "defesa") take *= COMMAND_EFFECT.marshalTake;
    if (marshal.trait === "moral") retreat *= COMMAND_EFFECT.marshalRetreat;
    if (marshal.armyId === army.id) {
      if (marshal.trait === "ataque") deal *= COMMAND_EFFECT.marshalPersonalDeal;
      if (marshal.trait === "defesa") take *= COMMAND_EFFECT.marshalPersonalTake;
      if (marshal.trait === "moral") {
        retreat = COMMAND_EFFECT.marshalArmyRetreat;
        wounded = COMMAND_EFFECT.woundedDeal;
      }
      if (marshal.trait === "marcha") spare = true;
    }
  }
  if (commander && commander.rank === "general") {
    if (commander.trait === "ataque") deal *= COMMAND_EFFECT.generalDeal;
    if (commander.trait === "defesa") take *= COMMAND_EFFECT.generalTake;
    if (commander.trait === "moral") {
      retreat *= COMMAND_EFFECT.generalRetreat;
      wounded = COMMAND_EFFECT.woundedDeal;
    }
    if (commander.trait === "marcha") spare = true;
  }
  retreat = Math.max(COMMAND_EFFECT.retreatFloor, retreat);
  return { deal, take, retreat, wounded, spare };
}

function dealFactor(state, reg) {
  const army = state.armies[reg.armyId];
  if (!army) return 1;
  const profile = armyProfile(state, army);
  if (profile.wounded > 1 && reg.hp > 0 && reg.hp < reg.maxHp * COMMAND_EFFECT.woundedLine) {
    return profile.deal * profile.wounded;
  }
  return profile.deal;
}

function takeFactor(state, reg) {
  const army = state.armies[reg.armyId];
  return army ? armyProfile(state, army).take : 1;
}

function commandChronicle(state, regs) {
  const parts = [];
  const seen = new Set();
  const countries = new Set();
  for (const reg of regs) {
    const army = state.armies[reg.armyId];
    if (!army) continue;
    countries.add(army.owner);
    const commander = commanderOfArmy(state, army.id);
    if (!commander || seen.has(commander.id)) continue;
    seen.add(commander.id);
    parts.push(`${officerTitleCap(commander)}, de ${COUNTRIES[army.owner].name}, comanda ${army.name}`);
  }
  for (const cid of countries) {
    const marshal = marshalOf(state, cid);
    if (!marshal || seen.has(marshal.id)) continue;
    seen.add(marshal.id);
    parts.push(`${officerTitleCap(marshal)} pesa sobre os exércitos de ${COUNTRIES[cid].name}`);
  }
  return parts.length ? `No comando: ${parts.join("; ")}.` : "";
}

function fieldArmyAtCapital(state, countryId) {
  const cap = capitalId(countryId);
  return Object.values(state.armies).find((army) => army.owner === countryId && army.provinceId === cap && army.role === "campo") || null;
}

function refillBench(state, countryId, post, avoid) {
  const country = state.countries[countryId];
  const seated = ministerOf(state, countryId, post);
  country.bench[post] = [];
  const options = traitsForPost(post).filter((trait) => trait.id !== seated?.trait);
  for (const trait of options) {
    const entry = claimName(state, countryId, avoid);
    country.bench[post].push({ name: entry.name, g: entry.g, trait: trait.id });
  }
}

function installCabinet(state, countryId) {
  const country = state.countries[countryId];
  const starter = STARTER_COMMAND[countryId];
  country.cabinet = blankCabinet();
  country.bench = blankBench();
  for (const post of MINISTRY_ORDER) {
    const entry = { ...claimName(state, countryId), trait: starter.cabinet[post] };
    const person = makeMinister(state, countryId, post, entry);
    country.cabinet[post] = person.id;
  }
  for (const post of MINISTRY_ORDER) refillBench(state, countryId, post);
}

function installGeneral(state, countryId) {
  const starter = STARTER_COMMAND[countryId];
  const person = makeCommander(state, countryId, "general", starter.trait, claimName(state, countryId));
  const army = fieldArmyAtCapital(state, countryId)
    || Object.values(state.armies).find((item) => item.owner === countryId && item.role === "campo")
    || Object.values(state.armies).find((item) => item.owner === countryId);
  if (army && !commanderOfArmy(state, army.id)) person.armyId = army.id;
  return person;
}

function ensureCommand(state) {
  if (!state.commanders) state.commanders = {};
  if (!state.ministers) state.ministers = {};
  if (!state.seq) state.seq = { army: 1, regiment: 1, offer: 1, city: 1, officer: 1 };
  if (!state.seq.officer) state.seq.officer = 1;
  for (const cid of COUNTRY_ORDER) {
    const country = state.countries[cid];
    if (!country || country.eliminated) continue;
    if (!country.cabinet) country.cabinet = blankCabinet();
    if (!country.bench) country.bench = blankBench();
    for (const post of MINISTRY_ORDER) {
      if (!Array.isArray(country.bench[post])) country.bench[post] = [];
      if (country.cabinet[post] === undefined) country.cabinet[post] = null;
    }
    const hasMinister = Object.values(state.ministers).some((person) => person.owner === cid);
    if (!hasMinister) installCabinet(state, cid);
    else {
      for (const post of MINISTRY_ORDER) {
        if (country.cabinet[post] && !state.ministers[country.cabinet[post]]) country.cabinet[post] = null;
        if (!country.bench[post].length && country.cabinet[post]) refillBench(state, cid, post);
      }
    }
    const hasCommander = Object.values(state.commanders).some((person) => person.owner === cid);
    if (!hasCommander) installGeneral(state, cid);
  }
  for (const person of Object.values(state.commanders)) {
    if (person.armyId && !state.armies[person.armyId]) person.armyId = null;
  }
}

function spendCommand(country, gold, mp) {
  if (country.gold < gold) return fail(`Faltam ${gold - country.gold} de ouro.`);
  if (country.manpower < mp) return fail(`Faltam ${mp - country.manpower} de mão de obra.`);
  country.gold -= gold;
  country.manpower -= mp;
  return null;
}

export function appointGeneral(state, countryId, trait) {
  if (state.phase !== "play") return fail("A partida já acabou.");
  if (!COMMAND_TRAITS[trait]) return fail("Pendor desconhecido.");
  const country = state.countries[countryId];
  if (!country || country.eliminated) return fail("Esse país não existe mais.");
  const generals = commandersOf(state, countryId).filter((person) => person.rank === "general");
  if (generals.length >= COMMAND_RULES.maxGenerals) {
    return fail(`Já há ${COMMAND_RULES.maxGenerals} generais. Dispense um ou promova a marechal.`);
  }
  const provinceId = commissionProvince(state, countryId);
  if (!provinceId) return fail("Nenhuma província sua está livre de ocupação e de batalha.");
  const broke = spendCommand(country, COMMAND_RULES.generalGold, COMMAND_RULES.generalMp);
  if (broke) return broke;
  const person = makeCommander(state, countryId, "general", trait, claimName(state, countryId));
  const msg = `${COUNTRIES[countryId].name} nomeou ${officerTitle(person)} em ${MAP[provinceId].name}, com pendor de ${COMMAND_TRAITS[trait].name.toLowerCase()}. ${describeCommandTrait(trait, "general")}`;
  pushLog(state, msg);
  return ok(msg);
}

export function appointMarshal(state, countryId, trait) {
  if (state.phase !== "play") return fail("A partida já acabou.");
  if (!COMMAND_TRAITS[trait]) return fail("Pendor desconhecido.");
  const country = state.countries[countryId];
  if (!country || country.eliminated) return fail("Esse país não existe mais.");
  if (marshalOf(state, countryId)) return fail("Já há um marechal. Só cabe um.");
  const provinceId = commissionProvince(state, countryId);
  if (!provinceId) return fail("Nenhuma província sua está livre de ocupação e de batalha.");
  const broke = spendCommand(country, COMMAND_RULES.marshalGold, COMMAND_RULES.marshalMp);
  if (broke) return broke;
  const person = makeCommander(state, countryId, "marechal", trait, claimName(state, countryId));
  const msg = `${COUNTRIES[countryId].name} nomeou ${officerTitle(person)} em ${MAP[provinceId].name}. ${describeCommandTrait(trait, "marechal")}`;
  pushLog(state, msg);
  return ok(msg);
}

export function promoteMarshal(state, countryId, commanderId) {
  if (state.phase !== "play") return fail("A partida já acabou.");
  const country = state.countries[countryId];
  const person = state.commanders?.[commanderId];
  if (!person || person.owner !== countryId) return fail("General não encontrado.");
  if (person.rank !== "general") return fail("Só um general pode ser promovido.");
  if (marshalOf(state, countryId)) return fail("Já há um marechal. Só cabe um.");
  const broke = spendCommand(country, COMMAND_RULES.promoteGold, COMMAND_RULES.promoteMp);
  if (broke) return broke;
  const before = officerTitle(person);
  person.rank = "marechal";
  const verb = person.g === "f" ? "foi promovida" : "foi promovido";
  const msg = `${before.charAt(0).toUpperCase()}${before.slice(1)} ${verb} a marechal. ${describeCommandTrait(person.trait, "marechal")}`;
  pushLog(state, msg);
  return ok(msg);
}

export function assignCommander(state, countryId, commanderId, armyId) {
  if (state.phase !== "play") return fail("A partida já acabou.");
  const person = state.commanders?.[commanderId];
  if (!person || person.owner !== countryId) return fail("Comandante não encontrado.");
  if (!armyId) {
    if (!person.armyId) return fail(`${officerTitleCap(person)} já está sem exército.`);
    const previous = state.armies[person.armyId];
    person.armyId = null;
    const msg = `${officerTitleCap(person)} deixou ${previous ? previous.name : "o exército"} e aguarda outro comando.`;
    pushLog(state, msg);
    return ok(msg);
  }
  const army = state.armies[armyId];
  if (!army || army.owner !== countryId) return fail("Esse exército não é seu.");
  if (person.armyId === armyId) return fail(`${officerTitleCap(person)} já comanda ${army.name}.`);
  const other = commanderOfArmy(state, armyId);
  if (other) return fail(`${army.name} já está com ${officerTitle(other)}. Destitua esse comando antes.`);
  const left = person.armyId ? state.armies[person.armyId] : null;
  person.armyId = armyId;
  const from = left ? ` Saiu de ${left.name}.` : "";
  const msg = `${officerTitleCap(person)} assumiu ${army.name}.${from} ${describeCommandTrait(person.trait, person.rank)}`;
  pushLog(state, msg);
  return ok(msg);
}

export function dismissCommander(state, countryId, commanderId) {
  if (state.phase !== "play") return fail("A partida já acabou.");
  const person = state.commanders?.[commanderId];
  if (!person || person.owner !== countryId) return fail("Comandante não encontrado.");
  delete state.commanders[commanderId];
  const msg = `${officerTitleCap(person)} foi ${person.g === "f" ? "dispensada" : "dispensado"} do serviço de ${COUNTRIES[countryId].name}.`;
  pushLog(state, msg);
  return ok(msg);
}

export function appointMinister(state, countryId, post, benchIndex) {
  if (state.phase !== "play") return fail("A partida já acabou.");
  if (!MINISTRIES[post]) return fail("Pasta desconhecida.");
  const country = state.countries[countryId];
  if (!country || country.eliminated) return fail("Esse país não existe mais.");
  const pick = country.bench?.[post]?.[benchIndex];
  if (!pick || !MINISTER_TRAITS[pick.trait]) return fail("Não há esse nome para a pasta.");
  if (country.gold < COMMAND_RULES.ministerGold) return fail(`Trocar o ministro custa ${COMMAND_RULES.ministerGold} de ouro.`);
  const previous = ministerOf(state, countryId, post);
  country.gold -= COMMAND_RULES.ministerGold;
  if (previous) delete state.ministers[previous.id];
  const person = makeMinister(state, countryId, post, pick);
  country.cabinet[post] = person.id;
  refillBench(state, countryId, post, previous?.name);
  const verb = previous
    ? `${COUNTRIES[countryId].name} substituiu ${officerTitle(previous)} por ${officerTitle(person)} na pasta ${MINISTRIES[post].pasta}.`
    : `${COUNTRIES[countryId].name} empossou ${officerTitle(person)} na pasta ${MINISTRIES[post].pasta}.`;
  const msg = `${verb} ${describeMinisterTrait(person.trait)}`;
  pushLog(state, msg);
  return ok(msg);
}

function unassignCommander(state, armyId, message) {
  for (const person of Object.values(state.commanders || {})) {
    if (person.armyId !== armyId) continue;
    person.armyId = null;
    if (message) pushLog(state, typeof message === "function" ? message(person) : message);
  }
}

export function loanCapacity(state, countryId) {
  const gross = production(state, countryId).gold;
  return Math.max(40, gross);
}

export function loanQuote(state, countryId, offerId) {
  const offer = LOAN_RULES.offers.find((item) => item.id === offerId);
  if (!offer) return null;
  const credit = state.countries[countryId]?.credit || 0;
  let rate = offer.rate + (credit >= 1 ? LOAN_RULES.badCreditRate : 0);
  if (ministerTrait(state, countryId, "fazenda") === "tesoureiro") rate = Math.max(0.01, rate - MINISTER_EFFECT.loanRate);
  const amount = Math.max(20, Math.round(loanCapacity(state, countryId) * offer.share));
  const interest = Math.round(amount * rate);
  const total = amount + interest;
  const installment = Math.ceil(total / offer.turns);
  return { ...offer, rate, amount, interest, total, installment };
}

export function takeLoan(state, countryId, offerId) {
  if (state.phase !== "play") return fail("A partida já acabou.");
  const country = state.countries[countryId];
  if (!country || country.eliminated) return fail("Esse país não existe mais.");
  if ((country.credit || 0) >= 2) return fail("O Banco Mundial recusou: o crédito está cortado.");
  if ((country.loans || []).length >= LOAN_RULES.maxLoans) return fail(`Já há ${LOAN_RULES.maxLoans} empréstimos em aberto.`);
  const quote = loanQuote(state, countryId, offerId);
  if (!quote) return fail("Oferta desconhecida.");
  country.gold += quote.amount;
  country.loans.push({
    id: `l${state.seq.offer++}`,
    offerId,
    name: quote.name,
    amount: quote.amount,
    total: quote.total,
    installment: quote.installment,
    remainingDue: quote.total,
    remainingTurns: quote.turns,
    strikes: 0,
  });
  const msg = `${COUNTRIES[countryId].name} tomou o empréstimo ${quote.name} de ${quote.amount} no Banco Mundial. Parcela de ${quote.installment} por ${quote.turns} turnos, total ${quote.total}.`;
  pushLog(state, msg);
  return ok(msg);
}

export function repayLoan(state, countryId, loanId) {
  const country = state.countries[countryId];
  const loan = country?.loans?.find((item) => item.id === loanId);
  if (!loan) return fail("Empréstimo não encontrado.");
  if (country.gold < loan.remainingDue) return fail(`Faltam ${loan.remainingDue - country.gold} de ouro para quitar.`);
  country.gold -= loan.remainingDue;
  country.loans = country.loans.filter((item) => item.id !== loanId);
  if (!country.loans.length) country.credit = Math.max(0, (country.credit || 0) - 1);
  const msg = `${COUNTRIES[countryId].name} quitou o empréstimo ${loan.name} antes do prazo.`;
  pushLog(state, msg);
  return ok(msg);
}

function serviceLoans(state) {
  for (const cid of COUNTRY_ORDER) {
    const country = state.countries[cid];
    if (!country || country.eliminated || !country.loans?.length) continue;
    const missed = [];
    for (const loan of [...country.loans]) {
      const due = Math.min(loan.installment, loan.remainingDue);
      if (due <= 0) continue;
      if (country.gold >= due) {
        country.gold -= due;
        loan.remainingDue -= due;
        loan.remainingTurns -= 1;
        if (loan.remainingDue <= 0 || loan.remainingTurns <= 0) {
          if (loan.remainingDue > 0 && country.gold >= loan.remainingDue) {
            country.gold -= loan.remainingDue;
            loan.remainingDue = 0;
          }
          if (loan.remainingDue <= 0) {
            country.loans = country.loans.filter((item) => item.id !== loan.id);
            pushLog(state, `${COUNTRIES[cid].name} pagou a última parcela e encerrou o empréstimo ${loan.name}.`);
            if (!country.loans.length) country.credit = Math.max(0, (country.credit || 0) - 1);
          }
        }
      } else missed.push(loan);
    }
    if (missed.length) missLoans(state, cid, missed);
  }
}

function missLoans(state, cid, missed) {
  const country = state.countries[cid];
  const name = COUNTRIES[cid].name;
  country.credit = Math.min(4, (country.credit || 0) + 1);
  let penalty = 0;
  for (const loan of missed) {
    loan.strikes = (loan.strikes || 0) + 1;
    if (country.credit <= 3) {
      const extra = Math.max(1, Math.round(loan.remainingDue * LOAN_RULES.latePenalty));
      loan.remainingDue += extra;
      penalty += extra;
    }
  }
  if (country.credit === 1) {
    pushLog(state, `${name} não pagou a parcela do Banco Mundial. A dívida ganhou ${penalty} de acréscimo.`);
  } else if (country.credit === 2) {
    pushLog(state, `${name} perdeu o crédito no Banco Mundial e não pode tomar outro empréstimo.`);
  } else if (country.credit === 3) {
    country.incomeMalus = Math.max(country.incomeMalus || 0, LOAN_RULES.incomeMalusTurns);
    pushLog(state, `${name} sofre intervenção do Banco Mundial: renda e mão de obra caem pela metade por ${LOAN_RULES.incomeMalusTurns} turnos.`);
  } else {
    const seized = country.gold;
    let pot = seized;
    country.gold = 0;
    country.seizeGold = true;
    for (const loan of missed) {
      const share = Math.min(loan.remainingDue, pot);
      pot -= share;
      loan.remainingDue -= share;
      if (loan.remainingDue <= 0) {
        country.loans = country.loans.filter((item) => item.id !== loan.id);
        pushLog(state, `${name} quitou o empréstimo ${loan.name} com a penhora.`);
      }
    }
    pushLog(state, `O Banco Mundial penhorou ${seized} de ouro de ${name} e segurou a renda deste turno.`);
  }
}

function cityById(state, pid, cityId) {
  return (state.provinces[pid]?.cities || []).find((city) => city.id === cityId) || null;
}

function findCity(state, cityId) {
  for (const pid of MAP_ORDER) {
    const city = cityById(state, pid, cityId);
    if (city) return { pid, city };
  }
  return null;
}

function provinceBuildingMods(state, pid) {
  const controller = controllerId(state, pid);
  let defTaken = 1;
  let cav = 1;
  let art = 1;
  for (const building of finishedBuildings(state, pid)) {
    defTaken *= building.defTaken;
    cav *= building.cavDamage;
    art *= building.artDamage;
  }
  return { controller, defTaken, cav, art };
}

export function finishedBuildings(state, pid) {
  const out = [];
  for (const city of state.provinces[pid]?.cities || []) {
    for (const slot of city.slots) {
      if (slot && slot.remaining === 0 && BUILDINGS[slot.buildingId]) out.push(BUILDINGS[slot.buildingId]);
    }
  }
  return out;
}

function canDevelop(state, countryId, pid) {
  const province = state.provinces[pid];
  return province && province.ownerId === countryId && !province.occupierId && !state.countries[countryId]?.eliminated;
}

export function recruitCost(state, countryId, provinceId, type) {
  const troop = TROOPS[type];
  if (!troop) return { gold: 0, mp: 0 };
  let gold = troop.gold;
  let mp = troop.mp;
  if (canDevelop(state, countryId, provinceId)) {
    for (const building of finishedBuildings(state, provinceId)) {
      const types = building.recruitTypes;
      if (types && !types.includes(type)) continue;
      gold *= building.recruitGold;
      mp *= building.recruitMp;
    }
  }
  const guerra = ministerTrait(state, countryId, "guerra");
  if (guerra === "intendente") mp *= MINISTER_EFFECT.recruitMp;
  if (guerra === "armeiro") gold *= MINISTER_EFFECT.recruitGold;
  return { gold: Math.max(1, Math.round(gold)), mp: Math.max(0, Math.round(mp)) };
}

export function foundQuote(state, countryId) {
  let gold = CITY_RULES.foundGold;
  if (ministerTrait(state, countryId, "interior") === "povoador") gold = Math.max(0, gold - MINISTER_EFFECT.foundDiscount);
  return { gold, mp: CITY_RULES.foundMp };
}

export function buildQuote(state, countryId, buildingId) {
  const building = BUILDINGS[buildingId];
  if (!building) return { gold: 0, mp: 0, turns: 0 };
  let gold = building.gold;
  let turns = building.turns;
  if (ministerTrait(state, countryId, "interior") === "construtor") {
    gold = Math.round(gold * MINISTER_EFFECT.buildGold);
    if (turns > 1) turns -= 1;
  }
  return { gold, mp: building.mp, turns };
}

export function foundCity(state, countryId, pid) {
  if (state.phase !== "play") return fail("A partida já acabou.");
  if (!canDevelop(state, countryId, pid)) return fail("Só dá para fundar cidade numa província sua, sem ocupação.");
  if (state.battles[pid]) return fail("Não dá para fundar cidade no meio de uma batalha.");
  const province = state.provinces[pid];
  const founded = province.cities.filter((city) => city.kind === "founded");
  if (founded.length >= CITY_RULES.maxFounded) return fail(`Esta província já tem ${CITY_RULES.maxFounded} cidades fundadas.`);
  const country = state.countries[countryId];
  const quote = foundQuote(state, countryId);
  if (country.gold < quote.gold) return fail(`Fundar custa ${quote.gold} de ouro.`);
  if (country.manpower < quote.mp) return fail(`Fundar custa ${quote.mp} de mão de obra.`);
  const used = new Set(province.cities.map((city) => city.name));
  let name = FOUNDED_NAME_POOL.find((candidate) => !used.has(candidate));
  if (!name) name = `Povoado ${founded.length + 1}`;
  country.gold -= quote.gold;
  country.manpower -= quote.mp;
  const city = makeCity(state, name, "founded");
  province.cities.push(city);
  const msg = `${COUNTRIES[countryId].name} fundou ${name} em ${MAP[pid].name}.`;
  pushLog(state, msg);
  return ok(msg);
}

export function startBuilding(state, countryId, pid, cityId, buildingId) {
  if (state.phase !== "play") return fail("A partida já acabou.");
  const building = BUILDINGS[buildingId];
  if (!building) return fail("Construção desconhecida.");
  if (!canDevelop(state, countryId, pid)) return fail("Só dá para construir numa província sua, sem ocupação.");
  const city = cityById(state, pid, cityId);
  if (!city) return fail("Cidade não encontrada.");
  if (!building.where.includes(city.kind)) return fail(`${building.name} não cabe neste tipo de cidade.`);
  if (city.slots.some((slot) => slot && slot.buildingId === buildingId)) {
    return fail(`${city.name} já tem ${building.name}.`);
  }
  const index = city.slots.findIndex((slot) => !slot);
  if (index < 0) return fail(`${city.name} não tem terreno livre.`);
  const country = state.countries[countryId];
  const quote = buildQuote(state, countryId, buildingId);
  if (country.gold < quote.gold) return fail(`Ouro insuficiente para ${building.name} (custa ${quote.gold}).`);
  if (country.manpower < quote.mp) return fail(`Mão de obra insuficiente para ${building.name} (custa ${quote.mp}).`);
  country.gold -= quote.gold;
  country.manpower -= quote.mp;
  city.slots[index] = { buildingId, remaining: quote.turns };
  const msg = quote.turns <= 0
    ? `${building.name} ficou pronta em ${city.name}.`
    : `Começou a obra de ${building.name} em ${city.name}. Fica pronta em ${quote.turns} turno${quote.turns > 1 ? "s" : ""}.`;
  if (quote.turns <= 0) pushLog(state, msg);
  else if (countryId === state.playerId) pushLog(state, msg);
  return ok(msg);
}

export function demolishBuilding(state, countryId, pid, cityId, slotIndex) {
  if (state.phase !== "play") return fail("A partida já acabou.");
  if (!canDevelop(state, countryId, pid)) return fail("Só dá para demolir numa província sua, sem ocupação.");
  const city = cityById(state, pid, cityId);
  const slot = city?.slots?.[slotIndex];
  if (!slot) return fail("Não há construção nesse terreno.");
  const name = BUILDINGS[slot.buildingId]?.name || "A construção";
  city.slots[slotIndex] = null;
  const msg = `${name} foi demolida em ${city.name}. O terreno ficou livre.`;
  pushLog(state, msg);
  return ok(msg);
}

function tickConstruction(state) {
  for (const pid of MAP_ORDER) {
    const owner = state.provinces[pid].ownerId;
    if (state.countries[owner]?.eliminated) continue;
    for (const city of state.provinces[pid].cities || []) {
      for (const slot of city.slots) {
        if (!slot || slot.remaining <= 0) continue;
        slot.remaining -= 1;
        if (slot.remaining > 0) continue;
        const building = BUILDINGS[slot.buildingId];
        const where = city.kind === "federal" ? `, capital federal` : city.kind === "provincial" ? `, capital de província` : "";
        pushLog(state, `A construção ${building.name} ficou pronta em ${city.name}${where}.`);
      }
    }
  }
}

export function controllerId(state, pid) {
  const p = state.provinces[pid];
  return p.occupierId || p.ownerId;
}

export function atWar(state, a, b) {
  return !!a && !!b && a !== b && state.countries[a].wars.includes(b);
}

export function allied(state, a, b) {
  return !!a && !!b && a !== b && state.countries[a].allies.includes(b);
}

function linkAdd(state, key, a, b) {
  const A = state.countries[a][key];
  const B = state.countries[b][key];
  if (!A.includes(b)) A.push(b);
  if (!B.includes(a)) B.push(a);
}

function linkRemove(state, key, a, b) {
  if (!state.countries[a] || !state.countries[b]) return;
  if (!Array.isArray(state.countries[a][key]) || !Array.isArray(state.countries[b][key])) return;
  state.countries[a][key] = state.countries[a][key].filter((x) => x !== b);
  state.countries[b][key] = state.countries[b][key].filter((x) => x !== a);
}

function countryLives(state, id) {
  return !!(id && state.countries[id] && !state.countries[id].eliminated);
}

/** Drop armies, battles and treaties of a country that no longer exists. */
function severCountry(state, cid) {
  if (!state.countries[cid]) return;
  for (const id of Object.keys(state.armies || {})) {
    if (state.armies[id].owner === cid) removeArmy(state, id, true);
  }
  for (const pid of Object.keys(state.battles || {})) {
    const battle = state.battles[pid];
    if (battle.attackerId === cid || battle.defenderId === cid) delete state.battles[pid];
  }
  for (const other of COUNTRY_ORDER) {
    if (other === cid) continue;
    linkRemove(state, "wars", cid, other);
    linkRemove(state, "naps", cid, other);
    linkRemove(state, "allies", cid, other);
    delete state.countries[other].truceUntil?.[cid];
    delete state.countries[other].relations?.[cid];
    delete state.countries[cid].relations?.[other];
    delete state.countries[cid].truceUntil?.[other];
  }
  state.countries[cid].wars = [];
  state.countries[cid].naps = [];
  state.countries[cid].allies = [];
  if (Array.isArray(state.offers))   state.offers = state.offers.filter((offer) => offer.from !== cid && offer.to !== cid);
  for (const id of Object.keys(state.commanders || {})) {
    if (state.commanders[id].owner === cid) delete state.commanders[id];
  }
  for (const id of Object.keys(state.ministers || {})) {
    if (state.ministers[id].owner === cid) delete state.ministers[id];
  }
  state.countries[cid].cabinet = blankCabinet();
  state.countries[cid].bench = blankBench();
  if (state.warSince) {
    for (const key of Object.keys(state.warSince)) {
      if (key.split("|").includes(cid)) delete state.warSince[key];
    }
  }
}

function heirForProvince(state, pid) {
  const present = [];
  for (const army of armiesIn(state, pid)) {
    if (countryLives(state, army.owner) && !present.includes(army.owner)) present.push(army.owner);
  }
  present.sort((a, b) => countryStrength(state, b) - countryStrength(state, a) || COUNTRY_ORDER.indexOf(a) - COUNTRY_ORDER.indexOf(b));
  if (present.length) return present[0];
  const tally = new Map();
  for (const nid of MAP[pid].neighbors) {
    const owner = state.provinces[nid]?.ownerId;
    if (!countryLives(state, owner)) continue;
    tally.set(owner, (tally.get(owner) || 0) + 1);
  }
  const ranked = [...tally.entries()].sort((a, b) => b[1] - a[1] || COUNTRY_ORDER.indexOf(a[0]) - COUNTRY_ORDER.indexOf(b[0]));
  if (ranked.length) return ranked[0][0];
  if (countryLives(state, state.playerId)) return state.playerId;
  return COUNTRY_ORDER.find((id) => countryLives(state, id)) || COUNTRY_ORDER[0];
}

/**
 * A province needs a living owner. Occupation by a country that no longer exists
 * ends, and the land stays with its owner. If the owner is gone too, a living
 * occupier inherits it; otherwise a living army there, then the neighbor with
 * the most shared borders.
 */
function settleProvinces(state, { log = false } = {}) {
  const freed = [];
  for (const pid of MAP_ORDER) {
    const province = state.provinces[pid];
    if (!province) continue;
    const ownerDead = !countryLives(state, province.ownerId);
    const occupierDead = province.occupierId && !countryLives(state, province.occupierId);
    if (occupierDead && !ownerDead) {
      freed.push({ pid, from: province.occupierId, owner: province.ownerId });
      province.occupierId = null;
    }
    if (!ownerDead) continue;
    const heir = countryLives(state, province.occupierId) ? province.occupierId : heirForProvince(state, pid);
    const previous = province.ownerId;
    province.ownerId = heir;
    province.occupierId = null;
    if (log) {
      const past = COUNTRIES[previous]?.name || "o antigo dono";
      pushLog(state, `${MAP[pid].name} ficou com ${COUNTRIES[heir].name}, porque ${past} não existe mais.`);
    }
  }
  if (log && freed.length) {
    const groups = new Map();
    for (const item of freed) {
      const key = `${item.from}|${item.owner}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(MAP[item.pid].name);
    }
    for (const [key, names] of groups) {
      const [from, owner] = key.split("|");
      pushLog(state, `${COUNTRIES[from].name} deixou de ocupar ${names.join(", ")}. A terra segue com ${COUNTRIES[owner].name}.`);
    }
  }
}

function setRelation(state, a, b, value) {
  const v = clamp(Math.round(value), -100, 100);
  state.countries[a].relations[b] = v;
  state.countries[b].relations[a] = v;
}

function addRelation(state, a, b, delta) {
  const cur = state.countries[a].relations[b] ?? 0;
  setRelation(state, a, b, cur + delta);
}

export function relation(state, a, b) {
  return state.countries[a].relations[b] ?? 0;
}

function warKey(a, b) {
  return [a, b].sort().join("|");
}

export function armiesIn(state, pid) {
  return Object.values(state.armies).filter((a) => a.provinceId === pid);
}

export function regimentsOfArmy(state, armyId) {
  return Object.values(state.regiments).filter((r) => r.armyId === armyId);
}

export function regimentsIn(state, pid) {
  const ids = new Set(armiesIn(state, pid).map((a) => a.id));
  return Object.values(state.regiments).filter((r) => ids.has(r.armyId));
}

export function armyHp(state, army) {
  return regimentsOfArmy(state, army.id).reduce((s, r) => s + r.hp, 0);
}

export function countryStrength(state, cid) {
  let hp = 0;
  for (const r of Object.values(state.regiments)) {
    const army = state.armies[r.armyId];
    if (army && army.owner === cid) hp += r.hp;
  }
  return hp;
}

export function provincesOwned(state, cid) {
  return MAP_ORDER.filter((id) => state.provinces[id].ownerId === cid);
}

export function provinceYield(state, countryId, pid) {
  if (controllerId(state, pid) !== countryId) return { gold: 0, mp: 0, upkeep: 0 };
  const owned = state.provinces[pid].ownerId === countryId && !state.provinces[pid].occupierId;
  let gold = MAP[pid].tax * (owned ? 1 : 0.7);
  let mp = MAP[pid].mp * (owned ? 1 : 0.45);
  let upkeep = 0;
  for (const city of state.provinces[pid].cities || []) {
    if (city.kind === "founded") {
      gold += CITY_RULES.foundedGold;
      mp += CITY_RULES.foundedMp;
      if (ministerTrait(state, countryId, "interior") === "povoador") mp += MINISTER_EFFECT.foundedMp;
    }
    for (const slot of city.slots || []) {
      if (!slot || slot.remaining > 0) continue;
      const building = BUILDINGS[slot.buildingId];
      if (!building) continue;
      gold += building.goldPerTurn;
      mp += building.mpPerTurn;
      upkeep += building.upkeep;
    }
  }
  return { gold, mp, upkeep };
}

export function production(state, countryId) {
  const c = state.countries[countryId];
  const fiscal = FISCAL[c.fiscal] || FISCAL.media;
  let gold = 0;
  let mp = 0;
  let upkeep = 0;
  for (const id of MAP_ORDER) {
    if (controllerId(state, id) !== countryId) continue;
    const part = provinceYield(state, countryId, id);
    gold += part.gold;
    mp += part.mp;
    upkeep += part.upkeep;
  }
  gold *= fiscal.gold;
  mp *= fiscal.mp;
  if ((c.incomeMalus || 0) > 0) {
    gold = Math.round(gold * LOAN_RULES.incomeMalusFactor);
    mp = Math.round(mp * LOAN_RULES.incomeMalusFactor);
  }
  if (ministerTrait(state, countryId, "fazenda") === "arrecadador") gold *= MINISTER_EFFECT.goldIncome;
  if (ministerTrait(state, countryId, "interior") === "administrador") mp *= MINISTER_EFFECT.mpIncome;
  let troopUpkeep = 0;
  for (const r of Object.values(state.regiments)) {
    const army = state.armies[r.armyId];
    if (army && army.owner === countryId) troopUpkeep += TROOPS[r.type].upkeep;
  }
  if (marshalOf(state, countryId)?.trait === "marcha") troopUpkeep = Math.round(troopUpkeep * COMMAND_EFFECT.marshalUpkeep);
  if (ministerTrait(state, countryId, "fazenda") === "poupador") troopUpkeep = Math.round(troopUpkeep * MINISTER_EFFECT.upkeep);
  upkeep += troopUpkeep + commandUpkeep(state, countryId);
  return { gold: Math.round(gold), mp: Math.round(mp), upkeep, netGold: Math.round(gold) - upkeep };
}

function applyEconomy(state) {
  const report = {};
  for (const cid of COUNTRY_ORDER) {
    const c = state.countries[cid];
    if (c.eliminated) continue;
    const eco = production(state, cid);
    if (c.seizeGold) {
      c.seizeGold = false;
      c.gold = 0;
      report[cid] = { ...eco, gold: 0, netGold: 0, seized: true };
    } else {
      report[cid] = eco;
      c.gold = Math.max(0, c.gold + eco.netGold);
    }
    c.manpower = clamp(c.manpower + eco.mp, 0, MANPOWER_CAP);
  }
  return report;
}

function healArmies(state) {
  for (const r of Object.values(state.regiments)) {
    const army = state.armies[r.armyId];
    if (!army || state.battles[army.provinceId]) continue;
    const ctrl = controllerId(state, army.provinceId);
    if (ctrl !== army.owner && !allied(state, army.owner, ctrl)) continue;
    const bonus = ministerTrait(state, army.owner, "guerra") === "logistico" ? MINISTER_EFFECT.healBonus : 0;
    r.hp = Math.min(r.maxHp, r.hp + 8 + bonus);
  }
}

function driftRelations(state) {
  const living = COUNTRY_ORDER.filter((id) => !state.countries[id].eliminated);
  for (let i = 0; i < living.length; i++) {
    for (let j = i + 1; j < living.length; j++) {
      const a = living[i];
      const b = living[j];
      let delta = 0;
      if (atWar(state, a, b)) delta = -3;
      else if (allied(state, a, b)) delta = 2;
      else if (state.countries[a].naps.includes(b)) delta = 1;
      else if (countriesAdjacent(state, a, b)) delta = -1;
      else delta = 1;
      if (!atWar(state, a, b)) {
        const close = allied(state, a, b) || state.countries[a].naps.includes(b) || countriesAdjacent(state, a, b);
        const conciliator = ministerTrait(state, a, "exterior") === "conciliador" || ministerTrait(state, b, "exterior") === "conciliador";
        if (close && conciliator) delta += MINISTER_EFFECT.relation;
      }
      if (delta) addRelation(state, a, b, delta);
    }
  }
}

export function countriesAdjacent(state, a, b) {
  for (const id of MAP_ORDER) {
    if (state.provinces[id].ownerId !== a) continue;
    for (const n of MAP[id].neighbors) {
      if (state.provinces[n].ownerId === b) return true;
    }
  }
  return false;
}

export function canEnter(state, countryId, pid) {
  const ctrl = controllerId(state, pid);
  if (!ctrl || state.countries[ctrl]?.eliminated) return false;
  if (ctrl === countryId) return true;
  if (allied(state, countryId, ctrl)) return true;
  if (atWar(state, countryId, ctrl)) return true;
  return false;
}

export function sideOf(state, countryId, battle) {
  if (!battle || !countryId) return null;
  if (countryId === battle.attackerId) return "atk";
  if (countryId === battle.defenderId) return "def";
  if (allied(state, countryId, battle.attackerId) && atWar(state, countryId, battle.defenderId)) return "atk";
  if (allied(state, countryId, battle.defenderId) && atWar(state, countryId, battle.attackerId)) return "def";
  return null;
}

function regsForSide(state, pid, battle, which) {
  return regimentsIn(state, pid).filter((r) => sideOf(state, state.armies[r.armyId].owner, battle) === which);
}

function enemyHpIn(state, pid, countryId) {
  return regimentsIn(state, pid).reduce((sum, r) => {
    const owner = state.armies[r.armyId].owner;
    if (owner !== countryId && atWar(state, countryId, owner)) return sum + r.hp;
    return sum;
  }, 0);
}

export function moveDestinations(state, army) {
  if (!army || (army.moved && !army.quickstep)) return [];
  if (state.battles[army.provinceId] && sideOf(state, army.owner, state.battles[army.provinceId])) return [];
  return MAP[army.provinceId].neighbors.filter((id) => {
    if (!canEnter(state, army.owner, id)) return false;
    const battle = state.battles[id];
    if (battle && !sideOf(state, army.owner, battle)) return false;
    return true;
  });
}

export function retreatDestinations(state, army) {
  const battle = state.battles[army?.provinceId];
  if (!army || !battle || !sideOf(state, army.owner, battle)) return [];
  return MAP[army.provinceId].neighbors.filter((id) => {
    if (!canEnter(state, army.owner, id)) return false;
    if (state.battles[id]) return false;
    return true;
  });
}

export function upcomingRound(battle) {
  return battle ? battle.round + 1 : 1;
}

export function effectTag(reg, round) {
  const pos = reg.position === "reserva" && round >= 3 ? "frente" : reg.position;
  if (reg.position === "reserva" && round < 3) return "fora até a 3ª rodada";
  if (reg.type === "cavalaria" && (pos === "flancoE" || pos === "flancoD")) return "flanco +50%";
  if (reg.type === "cavalaria" && pos === "frente") return "frente −30%";
  if ((reg.type === "arqueiros" || reg.type === "artilharia") && pos === "retaguarda") return "tiro protegido";
  if (reg.type === "arqueiros" || reg.type === "artilharia") return "tiro reduzido fora da retaguarda";
  if (reg.type === "infantaria" && pos === "frente") return "linha firme";
  if (pos === "guarnicao") return "muralha defensiva";
  if (reg.position === "reserva") return "reforça a linha nesta rodada";
  return "posição neutra";
}

function defaultPosition(state, type, army) {
  if (army.role === "guarnicao" && type === "infantaria") return "guarnicao";
  if (type === "artilharia" || type === "arqueiros") return "retaguarda";
  if (type === "cavalaria") {
    const regs = regimentsIn(state, army.provinceId).filter((r) => state.armies[r.armyId].owner === army.owner);
    const e = regs.filter((r) => r.position === "flancoE").length;
    const d = regs.filter((r) => r.position === "flancoD").length;
    return e <= d ? "flancoE" : "flancoD";
  }
  return "frente";
}

export function setFiscal(state, countryId, level) {
  if (!FISCAL[level]) return fail("Política fiscal inválida.");
  if (state.phase !== "play") return fail("A partida já acabou.");
  state.countries[countryId].fiscal = level;
  return ok(`Política fiscal: ${FISCAL[level].label}.`);
}

export function maxRecruit(state, countryId, provinceId, type) {
  const country = state.countries[countryId];
  const cost = recruitCost(state, countryId, provinceId, type);
  if (!country || !TROOPS[type]) return 0;
  const byGold = cost.gold > 0 ? Math.floor(country.gold / cost.gold) : 99;
  const byMp = cost.mp > 0 ? Math.floor(country.manpower / cost.mp) : 99;
  return Math.max(0, Math.min(byGold, byMp, 40));
}

export function recruit(state, countryId, provinceId, type, armyId, count = 1) {
  if (state.phase !== "play") return fail("A partida já acabou.");
  const troop = TROOPS[type];
  if (!troop) return fail("Tipo de tropa desconhecido.");
  const country = state.countries[countryId];
  if (country.eliminated) return fail("Esse país não existe mais.");
  const qty = Math.max(1, Math.floor(Number(count) || 1));
  const cap = maxRecruit(state, countryId, provinceId, type);
  if (qty > cap) return fail(`Dá para recrutar no máximo ${cap} ${troop.name}.`);
  const cost = recruitCost(state, countryId, provinceId, type);
  const totalGold = cost.gold * qty;
  const totalMp = cost.mp * qty;
  if (country.gold < totalGold) return fail(`Ouro insuficiente para ${qty} ${troop.name} (custa ${totalGold}).`);
  if (country.manpower < totalMp) return fail(`Mão de obra insuficiente para ${qty} ${troop.name} (custa ${totalMp}).`);
  const p = state.provinces[provinceId];
  if (!p || p.ownerId !== countryId || p.occupierId) {
    return fail("Só é possível recrutar numa província sua, sem ocupação inimiga.");
  }
  if (state.battles[provinceId]) return fail("Não dá para recrutar no meio de uma batalha.");
  let army = armyId ? state.armies[armyId] : null;
  if (army && (army.owner !== countryId || army.provinceId !== provinceId)) return fail("Escolha um exército desta província.");
  if (!army) army = createArmy(state, countryId, provinceId, "campo", null);
  country.gold -= totalGold;
  country.manpower -= totalMp;
  const pos = defaultPosition(state, type, army);
  for (let i = 0; i < qty; i += 1) addRegiment(state, army, type, pos);
  const msg = `${qty}× ${troop.name} entrou para ${army.name} em ${MAP[provinceId].name} (${POSITIONS[pos].label}).`;
  if (countryId === state.playerId) pushLog(state, msg);
  return ok(msg);
}

export function setPosition(state, countryId, regimentId, position) {
  if (!POSITIONS[position]) return fail("Posição inválida.");
  const reg = state.regiments[regimentId];
  if (!reg) return fail("Tropa não encontrada.");
  const army = state.armies[reg.armyId];
  if (!army || army.owner !== countryId) return fail("Essa tropa não é sua.");
  reg.position = position;
  return ok(`${TROOPS[reg.type].name} foi para ${POSITIONS[position].label}.`);
}

export function splitArmy(state, countryId, armyId, regimentIds) {
  const army = state.armies[armyId];
  if (!army || army.owner !== countryId) return fail("Exército inválido.");
  const all = regimentsOfArmy(state, armyId);
  const chosen = all.filter((r) => regimentIds.includes(r.id));
  if (!chosen.length) return fail("Selecione as tropas do novo exército.");
  if (chosen.length >= all.length) return fail("Deixe ao menos uma tropa no exército original.");
  const fresh = createArmy(state, countryId, army.provinceId, "campo", null);
  fresh.name = `Destacamento ${state.countries[countryId].armySeq - 1}`;
  fresh.moved = army.moved || !!army.quickstep;
  fresh.quickstep = false;
  for (const r of chosen) r.armyId = fresh.id;
  const msg = `${fresh.name} separado de ${army.name} em ${MAP[army.provinceId].name}.`;
  pushLog(state, msg);
  return ok(msg);
}

export function mergeArmies(state, countryId, intoArmyId) {
  const into = state.armies[intoArmyId];
  if (!into || into.owner !== countryId) return fail("Exército inválido.");
  const others = armiesIn(state, into.provinceId).filter((a) => a.owner === countryId && a.id !== into.id);
  if (!others.length) return fail("Não há outro exército seu aqui para unir.");
  for (const other of others) {
    for (const r of regimentsOfArmy(state, other.id)) r.armyId = into.id;
    foldMarch(into, other);
    unassignCommander(state, other.id, (person) => `${officerTitleCap(person)} deixou ${other.name} quando os exércitos se uniram e aguarda outro comando.`);
    delete state.armies[other.id];
  }
  const msg = `Exércitos unidos em ${into.name}.`;
  pushLog(state, msg);
  return ok(msg);
}

/** Merge only the listed armies that already stand in the same province. */
export function absorbArmies(state, countryId, intoId, fromIds) {
  const into = state.armies[intoId];
  if (!into || into.owner !== countryId) return fail("Exército inválido.");
  let n = 0;
  for (const id of fromIds) {
    if (id === intoId) continue;
    const army = state.armies[id];
    if (!army || army.owner !== countryId || army.provinceId !== into.provinceId) continue;
    for (const regiment of regimentsOfArmy(state, id)) regiment.armyId = into.id;
    foldMarch(into, army);
    unassignCommander(state, id, (person) => `${officerTitleCap(person)} deixou ${army.name} quando os exércitos se uniram e aguarda outro comando.`);
    delete state.armies[id];
    n += 1;
  }
  if (!n) return fail("Não há tropas suas nessa província para unir.");
  const msg = `Tropas reunidas em ${into.name}.`;
  pushLog(state, msg);
  return ok(msg);
}

function foldMarch(into, other) {
  if (!other) return;
  if ((other.moved && !other.quickstep) || ((other.moved || other.quickstep) && !into.quickstep)) {
    into.moved = true;
    into.quickstep = false;
  }
}

function removeArmy(state, armyId, silent = false) {
  if (silent) {
    for (const person of Object.values(state.commanders || {})) {
      if (person.armyId === armyId) person.armyId = null;
    }
  } else {
    unassignCommander(state, armyId, (person) => `${officerTitleCap(person)} perdeu ${state.armies[armyId]?.name || "o exército"} e ficou sem comando.`);
  }
  for (const [rid, r] of Object.entries(state.regiments)) {
    if (r.armyId === armyId) delete state.regiments[rid];
  }
  delete state.armies[armyId];
}

function reap(state) {
  for (const [rid, r] of Object.entries(state.regiments)) {
    if (r.hp <= 0) delete state.regiments[rid];
  }
  const used = new Set(Object.values(state.regiments).map((r) => r.armyId));
  for (const id of Object.keys(state.armies)) {
    if (used.has(id)) continue;
    const army = state.armies[id];
    unassignCommander(state, id, (person) => `${officerTitleCap(person)} sobreviveu à destruição de ${army?.name || "um exército"} e ficou sem exército.`);
    delete state.armies[id];
  }
}

export function moveArmy(state, countryId, armyId, destId, opts = {}) {
  if (state.phase !== "play") return fail("A partida já acabou.");
  const army = state.armies[armyId];
  if (!army || army.owner !== countryId) return fail("Exército inválido.");
  const secondMarch = !!(army.quickstep && !army.moved);
  if (army.moved && !army.quickstep) return fail(`${army.name} já marchou neste turno.`);
  const origin = army.provinceId;
  if (state.battles[origin] && sideOf(state, countryId, state.battles[origin])) {
    return fail("No meio da batalha a saída é a retirada, com baixas.");
  }
  if (!MAP[origin].neighbors.includes(destId)) return fail("Só dá para marchar até uma província adjacente.");
  if (!canEnter(state, countryId, destId)) {
    return fail("Sem guerra ou aliança, o exército não entra nesse território.");
  }
  const destBattle = state.battles[destId];
  if (destBattle && !sideOf(state, countryId, destBattle)) {
    return fail("Há uma batalha de outros países nessa província.");
  }
  army.provinceId = destId;
  const readyTurn = opts.readyTurn ?? state.turn;
  const contact = syncContact(state, destId, readyTurn, countryId);
  const peaceful = !contact.started && !contact.taken && !state.battles[destId];
  const profile = armyProfile(state, army);
  const commander = commanderOfArmy(state, army.id);
  if (!secondMarch && peaceful && profile.spare) {
    army.moved = false;
    army.quickstep = true;
  } else {
    army.moved = true;
    army.quickstep = false;
  }
  if (!opts.quiet || contact.started || contact.taken) {
    const verb = contact.started ? "iniciou batalha em" : contact.taken ? "ocupou" : `marchou de ${MAP[origin].name} para`;
    const com = commander ? `, com ${officerTitle(commander)},` : "";
    pushLog(state, `${army.name} de ${COUNTRIES[countryId].name}${com} ${verb} ${MAP[destId].name}.`);
  }
  if (!opts.quiet && army.quickstep && !army.moved && commander) {
    pushLog(state, `${officerTitleCap(commander)} abre uma segunda marcha para ${army.name} neste turno.`);
  }
  return ok(army.quickstep && !army.moved ? `${army.name} foi para ${MAP[destId].name} e ainda pode marchar.` : `${army.name} foi para ${MAP[destId].name}.`);
}

function syncContact(state, pid, readyTurn, preferredAttacker) {
  if (state.battles[pid]) return { battle: true, started: false, taken: false };
  const ctrl = controllerId(state, pid);
  const owners = [...new Set(armiesIn(state, pid).map((a) => a.owner))];
  const intruders = owners.filter((o) => o !== ctrl && !allied(state, o, ctrl) && atWar(state, o, ctrl));
  if (!intruders.length) return { battle: false, started: false, taken: false };
  const attackerId = intruders.includes(preferredAttacker)
    ? preferredAttacker
    : intruders.slice().sort((a, b) => countryStrength(state, b) - countryStrength(state, a))[0];
  const dummy = { attackerId, defenderId: ctrl, round: 0 };
  const defRegs = regsForSide(state, pid, dummy, "def");
  if (defRegs.length) {
    state.battles[pid] = {
      provinceId: pid,
      attackerId,
      defenderId: ctrl,
      round: 0,
      readyTurn,
      log: [],
    };
    pushLog(state, `Batalha em ${MAP[pid].name}: ${COUNTRIES[attackerId].name} contra ${COUNTRIES[ctrl].name}.`);
    return { battle: true, started: true, taken: false };
  }
  takeControl(state, pid, attackerId);
  return { battle: false, started: false, taken: true };
}

function takeControl(state, pid, countryId) {
  const p = state.provinces[pid];
  const map = MAP[pid];
  if (state.countries[countryId]?.eliminated) return;
  if (p.ownerId === countryId) {
    if (p.occupierId) {
      p.occupierId = null;
      pushLog(state, `${map.name} foi libertada por ${COUNTRIES[countryId].name}.`);
    }
    return;
  }
  if (allied(state, countryId, p.ownerId)) {
    if (p.occupierId && p.occupierId !== countryId) {
      p.occupierId = null;
      pushLog(state, `${map.name} voltou ao controle de ${COUNTRIES[p.ownerId].name}.`);
    }
    return;
  }
  if (!atWar(state, countryId, p.ownerId)) {
    if (p.occupierId && atWar(state, countryId, p.occupierId)) {
      p.occupierId = null;
      pushLog(state, `${COUNTRIES[countryId].name} expulsou o ocupante de ${map.name}.`);
    }
    return;
  }
  const capitalFall = map.isCapital && map.capitalOf === p.ownerId && !state.countries[p.ownerId].eliminated;
  p.occupierId = countryId;
  if (capitalFall) capitulate(state, p.ownerId, countryId, map.name);
  else pushLog(state, `${map.name} foi ocupada por ${COUNTRIES[countryId].name}.`);
  noteCapturedCities(state, pid, countryId);
}

function noteCapturedCities(state, pid, takerId) {
  const bits = [];
  for (const city of state.provinces[pid].cities || []) {
    const done = (city.slots || [])
      .filter((slot) => slot && slot.remaining === 0 && BUILDINGS[slot.buildingId])
      .map((slot) => BUILDINGS[slot.buildingId].name);
    if (city.kind === "federal") bits.push(`a capital federal ${city.name}${done.length ? ` (${done.join(", ")})` : ""}`);
    else if (done.length || city.kind === "founded") bits.push(`${city.name}${done.length ? ` (${done.join(", ")})` : ""}`);
  }
  if (!bits.length) return;
  pushLog(state, `${COUNTRIES[takerId].name} tomou as cidades de ${MAP[pid].name}: ${bits.join("; ")}.`);
}

function capitulate(state, loserId, winnerId, capitalName) {
  const loser = state.countries[loserId];
  const winner = state.countries[winnerId];
  if (!loser || loser.eliminated || !winner || winner.eliminated) return;
  const playerInvolved = loserId === state.playerId || winnerId === state.playerId || state.countries[state.playerId].wars.includes(loserId);
  loser.eliminated = true;
  const loot = Math.floor(loser.gold * 0.5);
  winner.gold += loot;
  loser.gold = 0;
  const third = new Set();
  for (const pid of MAP_ORDER) {
    const p = state.provinces[pid];
    if (p.ownerId !== loserId) continue;
    if (p.occupierId && p.occupierId !== loserId && p.occupierId !== winnerId && !state.countries[p.occupierId].eliminated) {
      third.add(p.occupierId);
      p.ownerId = p.occupierId;
      p.occupierId = null;
    } else {
      p.ownerId = winnerId;
      p.occupierId = null;
    }
  }
  severCountry(state, loserId);
  settleProvinces(state, { log: true });
  bounceIllegal(state);
  const where = capitalName ? ` A capital ${capitalName} caiu.` : "";
  const text = `${loserName(loserId)} capitulou.${where} ${COUNTRIES[winnerId].name} anexou o país${loot ? ` e recolheu ${loot} de ouro` : ""}.`;
  pushLog(state, text);
  if (third.size) {
    const names = [...third].map((id) => COUNTRIES[id].name).join(", ");
    pushLog(state, `${names} incorporou as províncias que já ocupava.`);
  }
  if (playerInvolved) {
    state.notices.push({ title: "Capitulação", text });
  }
  checkEnd(state);
}

function loserName(id) {
  return COUNTRIES[id].name;
}

function checkEnd(state) {
  const player = state.countries[state.playerId];
  const owned = provincesOwned(state, state.playerId).length;
  if (player.eliminated || owned === 0) {
    state.phase = "defeat";
    return;
  }
  const rivals = COUNTRY_ORDER.filter((id) => id !== state.playerId && !state.countries[id].eliminated);
  if (!rivals.length) state.phase = "victory";
}

function eliminateLandless(state) {
  for (const cid of COUNTRY_ORDER) {
    const c = state.countries[cid];
    if (c.eliminated) continue;
    if (provincesOwned(state, cid).length === 0) {
      c.eliminated = true;
      severCountry(state, cid);
      settleProvinces(state, { log: true });
      bounceIllegal(state);
      pushLog(state, `${COUNTRIES[cid].name} ficou sem território e deixou de existir.`);
      if (cid === state.playerId) state.phase = "defeat";
    }
  }
  checkEnd(state);
}

export function retreatArmy(state, countryId, armyId, destId) {
  if (state.phase !== "play") return fail("A partida já acabou.");
  const army = state.armies[armyId];
  if (!army || army.owner !== countryId) return fail("Exército inválido.");
  const origin = army.provinceId;
  const battle = state.battles[origin];
  if (!battle || !sideOf(state, countryId, battle)) return fail("Esse exército não está em batalha.");
  if (!MAP[origin].neighbors.includes(destId)) return fail("A retirada tem de ser para uma província adjacente.");
  if (!canEnter(state, countryId, destId) || state.battles[destId]) {
    return fail("Não há recuo seguro para essa província.");
  }
  let lost = 0;
  let destroyed = 0;
  const retreatProfile = armyProfile(state, army);
  for (const r of regimentsOfArmy(state, armyId)) {
    const pct = (RETREAT_PCT[r.position] ?? 0.15) * retreatProfile.retreat;
    const dmg = Math.max(1, Math.round(r.hp * pct));
    lost += Math.min(r.hp, dmg);
    r.hp -= dmg;
    if (r.hp <= 0) destroyed += 1;
  }
  reap(state);
  const survived = state.armies[armyId];
  if (!survived) {
    afterRetreat(state, origin);
    const msg = `A retirada de ${army.name} falhou: a tropa foi destruída no desengajamento.`;
    pushLog(state, msg);
    return ok(msg);
  }
  survived.provinceId = destId;
  survived.moved = true;
  survived.quickstep = false;
  afterRetreat(state, origin);
  const moral = retreatProfile.retreat < 0.999 ? " A moral do comando segurou parte da tropa." : "";
  const com = commanderOfArmy(state, survived.id) ? `, com ${officerTitle(commanderOfArmy(state, survived.id))},` : "";
  const msg = `${survived.name}${com} recuou para ${MAP[destId].name} e perdeu ${lost} de vida no desengajamento${destroyed ? ` (${destroyed} tropa${destroyed > 1 ? "s" : ""} destruída${destroyed > 1 ? "s" : ""})` : ""}.${moral}`;
  pushLog(state, msg);
  return ok(msg);
}

function afterRetreat(state, pid) {
  const battle = state.battles[pid];
  if (!battle) return;
  const atk = regsForSide(state, pid, battle, "atk");
  const def = regsForSide(state, pid, battle, "def");
  if (atk.length && def.length) return;
  const winner = !def.length && atk.length ? battle.attackerId : null;
  delete state.battles[pid];
  if (winner) takeControl(state, pid, winner);
  else if (!atk.length && def.length) pushLog(state, `Os atacantes deixaram ${MAP[pid].name}.`);
}

function groupRegs(regs, round) {
  const g = { frente: [], flancoE: [], flancoD: [], reserva: [], guarnicao: [], retaguarda: [] };
  for (const r of regs) {
    if (r.hp <= 0) continue;
    const pos = r.position === "reserva" && round >= 3 ? "frente" : r.position;
    (g[pos] || g.frente).push(r);
  }
  return g;
}

function protectedLine(g) {
  return g.frente.length + g.flancoE.length + g.flancoD.length + g.guarnicao.length > 0;
}

function strike(regs, bucket, targets, ctx) {
  const livingFrom = regs.filter((r) => r.hp > 0);
  const livingTo = targets.filter((t) => t.hp > 0);
  if (!livingFrom.length || !livingTo.length) return 0;
  let power = 0;
  for (const r of livingFrom) {
    let mult = bucketMult(r, bucket, ctx.envelop);
    if (r.type === "cavalaria") mult *= ctx.terrain.cavMod;
    if (ctx.unitMult) mult *= ctx.unitMult(r);
    if (ctx.state) mult *= dealFactor(ctx.state, r);
    const hpF = Math.max(0.35, r.hp / r.maxHp);
    power += r.atk * COMBAT_SCALE * hpF * mult;
  }
  power *= ctx.bonus || 1;
  if (power <= 0) return 0;
  const shield = ctx.againstDefender && ctx.garrisonShield ? 0.8 : 1;
    const terr = (ctx.againstDefender ? ctx.terrain.defMod : 1) * (ctx.againstDefender ? (ctx.wall || 1) : 1);
  const share = power / livingTo.length;
  let dealt = 0;
  for (const t of livingTo) {
    const mit = 14 / (14 + t.def);
    let dmg = share * mit * shield * terr;
    if (t.position === "guarnicao" && ctx.againstDefender) dmg *= 0.85;
    if (ctx.state) dmg *= takeFactor(ctx.state, t);
    dmg = Math.round(dmg);
    if (dmg <= 0) continue;
    const applied = Math.min(t.hp, dmg);
    t.hp -= applied;
    dealt += applied;
  }
  return dealt;
}

function bucketMult(reg, bucket, envelop) {
  if (bucket === "frente") {
    if (reg.type === "infantaria") return 1;
    if (reg.type === "cavalaria") return 0.7;
    return 0.45;
  }
  if (bucket === "flancoE" || bucket === "flancoD") {
    if (reg.type === "cavalaria") return envelop ? 1.85 : 1.5;
    if (reg.type === "infantaria") return envelop ? 1 : 0.8;
    return 0.4;
  }
  if (bucket === "guarnicao") return 0.55;
  return 0;
}

function rangedVolley(state, regs, enemyGroups, terrain, unitMult = () => 1) {
  const shooters = regs.filter((r) => r.hp > 0 && (r.type === "arqueiros" || r.type === "artilharia"));
  if (!shooters.length) return 0;
  const open = !protectedLine(enemyGroups);
  let dealt = 0;
  const preferArt = enemyGroups.guarnicao.length
    ? enemyGroups.guarnicao
    : enemyGroups.frente.length
      ? enemyGroups.frente
      : enemyGroups.flancoE.concat(enemyGroups.flancoD);
  const preferArc = enemyGroups.frente.length
    ? enemyGroups.frente
    : enemyGroups.flancoE.concat(enemyGroups.flancoD);
  const back = open ? enemyGroups.retaguarda : [];
  for (const r of shooters) {
    const backRank = r.position === "retaguarda";
    let mult = r.type === "artilharia" ? (backRank ? 1.6 : 0.5) : (backRank ? 1.35 : 0.55);
    if (r.type === "cavalaria") mult *= terrain.cavMod;
    const hpF = Math.max(0.35, r.hp / r.maxHp);
    let power = r.atk * COMBAT_SCALE * hpF * mult * unitMult(r) * dealFactor(state, r);
    let targets = r.type === "artilharia" ? preferArt : preferArc;
    if (!targets.length) targets = back;
    if (!targets.length) targets = enemyGroups.guarnicao;
    const livingTargets = targets.filter((t) => t.hp > 0);
    if (!livingTargets.length) continue;
    if (r.type === "artilharia" && targets === enemyGroups.guarnicao) power *= 1.35;
    const share = power / livingTargets.length;
    for (const t of livingTargets) {
      const mit = 14 / (14 + t.def);
      const dmg = Math.round(share * mit * takeFactor(state, t));
      if (dmg <= 0) continue;
      const applied = Math.min(t.hp, dmg);
      t.hp -= applied;
      dealt += applied;
    }
  }
  return dealt;
}

function countLivingTypes(regs) {
  const dead = {};
  for (const r of regs) {
    if (r.hp <= 0) dead[r.type] = (dead[r.type] || 0) + 1;
  }
  return dead;
}

export function resolveBattleRound(state, pid) {
  const battle = state.battles[pid];
  if (!battle) return;
  if (state.countries[battle.attackerId]?.eliminated || state.countries[battle.defenderId]?.eliminated) {
    delete state.battles[pid];
    return;
  }
  battle.round += 1;
  const round = battle.round;
  const terrain = TERRAIN[MAP[pid].terrain];
  const atkRegs = regsForSide(state, pid, battle, "atk");
  const defRegs = regsForSide(state, pid, battle, "def");
  if (!atkRegs.length || !defRegs.length) {
    const winner = atkRegs.length ? battle.attackerId : null;
    delete state.battles[pid];
    if (winner) takeControl(state, pid, winner);
    return;
  }
  const lines = [];
  if (round === 3) lines.push("A reserva entra na linha.");
  const ag = groupRegs(atkRegs, round);
  const dg = groupRegs(defRegs, round);
  const defShield = dg.guarnicao.some((r) => r.hp > 0);
  const atkShield = ag.guarnicao.some((r) => r.hp > 0);
  if (defShield) lines.push("A guarnição defensiva reduz o dano recebido.");

  const cityMods = provinceBuildingMods(state, pid);
  const unitMult = (reg) => {
    const army = state.armies[reg.armyId];
    if (!army || army.owner !== cityMods.controller) return 1;
    if (reg.type === "cavalaria") return cityMods.cav;
    if (reg.type === "artilharia") return cityMods.art;
    return 1;
  };
  const rangedAtk = rangedVolley(state, atkRegs, dg, terrain, unitMult);
  const rangedDef = rangedVolley(state, defRegs, ag, terrain, unitMult);
  if (rangedAtk) lines.push(`Bombardeio atacante: ${rangedAtk} de dano.`);
  if (rangedDef) lines.push(`Bombardeio defensor: ${rangedDef} de dano.`);
  if (cityMods.defTaken < 1 && cityMods.controller === battle.defenderId) lines.push("As muralhas da cidade reduziram o dano de quem defende.");
  if (cityMods.cav > 1) lines.push("Os estábulos impulsionaram a cavalaria de quem controla a província.");
  if (cityMods.art > 1) lines.push("O arsenal impulsionou a artilharia de quem controla a província.");

  const ctxAtk = { state, terrain, envelop: false, againstDefender: true, garrisonShield: defShield, bonus: 1, unitMult, wall: cityMods.controller === battle.defenderId ? cityMods.defTaken : 1 };
  const ctxDef = { state, terrain, envelop: false, againstDefender: false, garrisonShield: atkShield, bonus: 1, unitMult, wall: 1 };

  let flankDmg = 0;
  const flankPairs = [
    [ag.flancoE, dg.flancoD, ag, dg, true],
    [ag.flancoD, dg.flancoE, ag, dg, true],
    [dg.flancoE, ag.flancoD, dg, ag, false],
    [dg.flancoD, ag.flancoE, dg, ag, false],
  ];
  for (const [from, facing, fromG, toG, isAtk] of flankPairs) {
    if (!from.some((r) => r.hp > 0)) continue;
    const facingLiving = facing.filter((r) => r.hp > 0);
    const envelop = facingLiving.length === 0;
    const targets = facingLiving.length
      ? facingLiving
      : toG.frente.filter((r) => r.hp > 0).length
        ? toG.frente
        : !protectedLine(toG)
          ? toG.retaguarda
          : toG.guarnicao;
    const ctx = { ...(isAtk ? ctxAtk : ctxDef), envelop };
    const dmg = strike(from, from[0] ? (from === fromG.flancoE ? "flancoE" : "flancoD") : "flancoE", targets, ctx);
    flankDmg += dmg;
    if (dmg && envelop && from.some((r) => r.type === "cavalaria" && r.hp > 0)) {
      lines.push(isAtk ? "A cavalaria atacante envolveu a linha." : "A cavalaria defensora envolveu a linha.");
    }
  }

  const frontAtk = strike(
    ag.frente,
    "frente",
    targetFront(dg),
    ctxAtk,
  );
  const frontDef = strike(
    dg.frente,
    "frente",
    targetFront(ag),
    ctxDef,
  );
  const garAtk = strike(ag.guarnicao, "guarnicao", targetFront(dg), ctxAtk);
  const garDef = strike(dg.guarnicao, "guarnicao", targetFront(ag), ctxDef);

  if (flankDmg) lines.push(`Combate de flancos: ${flankDmg} de dano.`);
  const frontSum = frontAtk + frontDef;
  if (frontSum) lines.push(`Linha de frente: ${frontSum} de dano.`);
  if (garAtk + garDef) lines.push(`Guarnição no combate: ${garAtk + garDef} de dano.`);

  const deadBefore = countLivingTypes([...atkRegs, ...defRegs].filter((r) => r.hp <= 0));
  const command = commandChronicle(state, [...atkRegs, ...defRegs]);
  reap(state);
  const fallen = Object.entries(deadBefore)
    .map(([type, n]) => `${n} ${TROOPS[type].name.toLowerCase()}`)
    .join(", ");
  if (fallen) lines.push(`Tropas destruídas: ${fallen}.`);

  const atkLeft = regsForSide(state, pid, battle, "atk");
  const defLeft = regsForSide(state, pid, battle, "def");

  if (!lines.length) lines.push("As linhas se observam e trocam pouco dano.");
  if (command) lines.push(command);
  const summary = `Rodada ${round} em ${MAP[pid].name}: ${lines.join(" ")}`;
  battle.log.push(summary);
  state.lastReport = { provinceId: pid, province: MAP[pid].name, lines: battle.log.slice(-4) };
  pushLog(state, summary);

  if (!atkLeft.length && !defLeft.length) {
    delete state.battles[pid];
    pushLog(state, `As duas forças se desfizeram em ${MAP[pid].name}.`);
    return "empate";
  }
  if (!defLeft.length) {
    delete state.battles[pid];
    pushLog(state, `${COUNTRIES[battle.attackerId].name} venceu a batalha em ${MAP[pid].name}.`);
    takeControl(state, pid, battle.attackerId);
    return "atacante";
  }
  if (!atkLeft.length) {
    delete state.battles[pid];
    pushLog(state, `${COUNTRIES[battle.defenderId].name} segurou ${MAP[pid].name}.`);
    return "defensor";
  }
  return "segue";
}

/** Resolve one round immediately and hold the next round for a later turn. */
export function strikeNow(state, provinceId) {
  const battle = state.battles[provinceId];
  if (!battle) return fail("Não há quem combater.");
  resolveBattleRound(state, provinceId);
  if (state.battles[provinceId]) state.battles[provinceId].readyTurn = state.turn + 1;
  return ok(`Combate imediato em ${MAP[provinceId].name}.`);
}

function targetFront(g) {
  if (g.frente.some((r) => r.hp > 0)) return g.frente;
  const flanks = g.flancoE.concat(g.flancoD).filter((r) => r.hp > 0);
  if (flanks.length) return flanks;
  if (!protectedLine(g) && g.retaguarda.some((r) => r.hp > 0)) return g.retaguarda;
  return g.guarnicao;
}

export function declareWar(state, fromId, toId, opts = {}) {
  if (state.phase !== "play") return fail("A partida já acabou.");
  if (!state.countries[fromId] || !state.countries[toId]) return fail("País inválido.");
  if (fromId === toId) return fail("Não dá para declarar guerra a si mesmo.");
  if (state.countries[fromId].eliminated || state.countries[toId].eliminated) return fail("Esse país não existe mais.");
  if (atWar(state, fromId, toId)) return fail("Vocês já estão em guerra.");
  const until = state.countries[fromId].truceUntil[toId] || 0;
  if (until >= state.turn) return fail(`Trégua em vigor até o turno ${until}.`);
  const wasAlly = allied(state, fromId, toId);
  const wasNap = state.countries[fromId].naps.includes(toId);
  linkRemove(state, "allies", fromId, toId);
  linkRemove(state, "naps", fromId, toId);
  linkAdd(state, "wars", fromId, toId);
  addRelation(state, fromId, toId, wasNap || wasAlly ? -70 : -55);
  state.warSince[warKey(fromId, toId)] = state.turn;
  pushLog(state, `${COUNTRIES[fromId].name} declarou guerra a ${COUNTRIES[toId].name}.`);
  if (wasAlly) pushLog(state, "A aliança foi rompida.");
  if (wasNap) pushLog(state, "O pacto de não agressão foi rompido.");
  for (const other of COUNTRY_ORDER) {
    if (other === fromId || other === toId) continue;
    if (state.countries[other].eliminated) continue;
    if (atWar(state, other, toId)) addRelation(state, fromId, other, 12);
  }
  const allies = [...state.countries[toId].allies];
  for (const ally of allies) {
    if (ally === fromId || state.countries[ally].eliminated) continue;
    if (atWar(state, ally, fromId)) continue;
    const truce = state.countries[ally].truceUntil[fromId] || 0;
    if (truce >= state.turn) {
      pushLog(state, `${COUNTRIES[ally].name} está em trégua e não entra na guerra.`);
      continue;
    }
    linkRemove(state, "allies", ally, fromId);
    linkRemove(state, "naps", ally, fromId);
    linkAdd(state, "wars", ally, fromId);
    addRelation(state, ally, fromId, -40);
    state.warSince[warKey(ally, fromId)] = state.turn;
    pushLog(state, `${COUNTRIES[ally].name} honra a aliança com ${COUNTRIES[toId].name} e entra na guerra.`);
  }
  const belligerents = [toId, ...allies.filter((id) => atWar(state, id, fromId))];
  const readyTurn = opts.readyTurn ?? state.turn;
  for (const enemy of belligerents) clash(state, fromId, enemy, readyTurn);
  return ok(`Guerra declarada contra ${COUNTRIES[toId].name}.`);
}

function clash(state, a, b, readyTurn) {
  const ids = new Set();
  for (const army of Object.values(state.armies)) {
    if (army.owner === a || army.owner === b) ids.add(army.provinceId);
  }
  for (const pid of ids) syncContact(state, pid, readyTurn, a);
}

export function warScore(state, a, b) {
  let score = 0;
  for (const id of MAP_ORDER) {
    const p = state.provinces[id];
    const weight = MAP[id].isCapital ? 35 : 12;
    if (p.ownerId === b && p.occupierId === a) score += weight;
    if (p.ownerId === a && p.occupierId === b) score -= weight;
  }
  score += Math.round((countryStrength(state, a) - countryStrength(state, b)) / 40);
  return score;
}

function aiAccepts(state, aiId, otherId, kind) {
  const rel = relation(state, aiId, otherId);
  const aiStr = countryStrength(state, aiId);
  const otherStr = countryStrength(state, otherId);
  const score = warScore(state, otherId, aiId);
  const ease = ministerTrait(state, otherId, "exterior") === "emissario";
  const napMin = ease ? MINISTER_EFFECT.napRelation : 8;
  const allyMin = ease ? MINISTER_EFFECT.allianceRelation : 38;
  if (kind === "peace-branca" || kind === "peace-cessoes") {
    if (!atWar(state, aiId, otherId)) return { yes: false, reason: "Não há guerra para encerrar." };
    if (kind === "peace-branca") {
      if (score < -18) return { yes: false, reason: `${COUNTRIES[aiId].name} recusou a paz branca: está vencendo e quer continuar.` };
      return { yes: true, reason: `${COUNTRIES[aiId].name} aceitou a paz branca.` };
    }
    const takes = MAP_ORDER.filter((id) => state.provinces[id].ownerId === aiId && state.provinces[id].occupierId === otherId).length;
    const gives = MAP_ORDER.filter((id) => state.provinces[id].ownerId === otherId && state.provinces[id].occupierId === aiId).length;
    if (takes === 0 && gives === 0) return { yes: true, reason: `${COUNTRIES[aiId].name} aceitou: ninguém ocupa terra do outro.` };
    if (score > 18 || aiStr < otherStr * 0.85 || provincesOwned(state, aiId).length <= 6) {
      return { yes: true, reason: `${COUNTRIES[aiId].name} aceitou a paz com cessões.` };
    }
    return { yes: false, reason: `${COUNTRIES[aiId].name} recusou ceder o que ainda consegue defender.` };
  }
  if (atWar(state, aiId, otherId)) return { yes: false, reason: "Enquanto houver guerra, primeiro é preciso a paz." };
  if (kind === "nap") {
    if (allied(state, aiId, otherId)) return { yes: false, reason: "Uma aliança já cobre isso." };
    if (state.countries[aiId].naps.includes(otherId)) return { yes: false, reason: "O pacto já existe." };
    if (rel >= napMin || otherStr > aiStr * 1.35) return { yes: true, reason: `${COUNTRIES[aiId].name} aceitou o pacto de não agressão.` };
    return { yes: false, reason: `${COUNTRIES[aiId].name} recusou o pacto. Relação ${rel}, ainda fria.` };
  }
  if (kind === "alliance") {
    if (allied(state, aiId, otherId)) return { yes: false, reason: "Vocês já são aliados." };
    if (rel < allyMin) return { yes: false, reason: `${COUNTRIES[aiId].name} recusou a aliança. Relação ${rel}; precisa de pelo menos ${allyMin}.` };
    if (otherStr < aiStr * 0.35) return { yes: false, reason: `${COUNTRIES[aiId].name} não se alia a um país tão fraco.` };
    return { yes: true, reason: `${COUNTRIES[aiId].name} aceitou a aliança.` };
  }
  return { yes: false, reason: "Proposta desconhecida." };
}

function makePeace(state, a, b, kind) {
  if (kind === "peace-cessoes") {
    for (const id of MAP_ORDER) {
      const p = state.provinces[id];
      if (p.ownerId === a && p.occupierId === b) {
        p.ownerId = b;
        p.occupierId = null;
      } else if (p.ownerId === b && p.occupierId === a) {
        p.ownerId = a;
        p.occupierId = null;
      }
    }
  } else {
    for (const id of MAP_ORDER) {
      const p = state.provinces[id];
      if ((p.ownerId === a && p.occupierId === b) || (p.ownerId === b && p.occupierId === a)) p.occupierId = null;
    }
  }
  linkRemove(state, "wars", a, b);
  const eased = ministerTrait(state, a, "exterior") === "emissario" || ministerTrait(state, b, "exterior") === "emissario";
  const until = state.turn + (eased ? MINISTER_EFFECT.truce : MINISTER_EFFECT.truceBase);
  state.countries[a].truceUntil[b] = until;
  state.countries[b].truceUntil[a] = until;
  delete state.warSince[warKey(a, b)];
  setRelation(state, a, b, Math.min(relation(state, a, b), -15));
  for (const pid of Object.keys(state.battles)) {
    const battle = state.battles[pid];
    const sides = [battle.attackerId, battle.defenderId];
    if (sides.includes(a) && sides.includes(b)) delete state.battles[pid];
  }
  bounceIllegal(state);
  for (const pid of MAP_ORDER) {
    if (armiesIn(state, pid).length) syncContact(state, pid, state.turn + 1, null);
  }
  eliminateLandless(state);
  const label = kind === "peace-cessoes" ? "Paz com cessões" : "Paz branca";
  pushLog(state, `${label} entre ${COUNTRIES[a].name} e ${COUNTRIES[b].name}. Trégua até o turno ${until}.`);
}

function applyNap(state, a, b) {
  linkRemove(state, "naps", a, b);
  linkAdd(state, "naps", a, b);
  addRelation(state, a, b, 6);
  pushLog(state, `${COUNTRIES[a].name} e ${COUNTRIES[b].name} firmaram um pacto de não agressão.`);
}

function applyAlliance(state, a, b) {
  linkRemove(state, "naps", a, b);
  linkAdd(state, "allies", a, b);
  addRelation(state, a, b, 10);
  pushLog(state, `${COUNTRIES[a].name} e ${COUNTRIES[b].name} são aliados. Tropas podem cruzar o território uma da outra, e a aliança é defensiva.`);
}

function bounceIllegal(state) {
  for (const army of [...Object.values(state.armies)]) {
    if (!state.armies[army.id]) continue;
    if (canEnter(state, army.owner, army.provinceId)) continue;
    const dest = nearestHome(state, army.owner, army.provinceId);
    const origin = army.provinceId;
    if (!dest) {
      removeArmy(state, army.id);
      continue;
    }
    army.provinceId = dest;
    if (state.battles[origin]) afterRetreat(state, origin);
    if (army.owner === state.playerId) {
      pushLog(state, `${army.name} deixou ${MAP[origin].name} e foi para ${MAP[dest].name} depois do acordo.`);
    }
  }
}

function nearestHome(state, countryId, fromId) {
  const q = [fromId];
  const seen = new Set([fromId]);
  while (q.length) {
    const cur = q.shift();
    for (const n of MAP[cur].neighbors) {
      if (seen.has(n)) continue;
      seen.add(n);
      if (controllerId(state, n) === countryId && !state.battles[n]) return n;
      q.push(n);
    }
  }
  const owned = provincesOwned(state, countryId).find((id) => !state.provinces[id].occupierId);
  return owned || null;
}

export function breakPact(state, fromId, toId, kind) {
  if (kind === "alliance") {
    if (!allied(state, fromId, toId)) return fail("Não há aliança para romper.");
    linkRemove(state, "allies", fromId, toId);
    addRelation(state, fromId, toId, -20);
    bounceIllegal(state);
    pushLog(state, `${COUNTRIES[fromId].name} rompeu a aliança com ${COUNTRIES[toId].name}.`);
    return ok("Aliança rompida.");
  }
  if (!state.countries[fromId].naps.includes(toId)) return fail("Não há pacto para romper.");
  linkRemove(state, "naps", fromId, toId);
  addRelation(state, fromId, toId, -15);
  pushLog(state, `${COUNTRIES[fromId].name} rompeu o pacto de não agressão com ${COUNTRIES[toId].name}.`);
  return ok("Pacto rompido.");
}

export function propose(state, fromId, toId, kind) {
  if (state.phase !== "play") return fail("A partida já acabou.");
  if (!state.countries[toId] || state.countries[toId].eliminated) return fail("Esse país não existe mais.");
  if (fromId === toId) return fail("Proposta inválida.");
  if (toId === state.playerId) return queueOffer(state, fromId, toId, kind);
  const answer = aiAccepts(state, toId, fromId, kind);
  pushLog(state, answer.reason);
  if (!answer.yes) return fail(answer.reason);
  if (kind === "peace-branca" || kind === "peace-cessoes") makePeace(state, fromId, toId, kind);
  else if (kind === "nap") applyNap(state, fromId, toId);
  else if (kind === "alliance") applyAlliance(state, fromId, toId);
  else return fail("Proposta desconhecida.");
  return ok(answer.reason);
}

function queueOffer(state, fromId, toId, kind) {
  if (state.offers.some((o) => o.from === fromId && o.to === toId && o.kind === kind)) {
    return fail("Essa proposta já está na mesa.");
  }
  const extra = ministerTrait(state, toId, "exterior") === "protocolista" ? MINISTER_EFFECT.offerExtra : 0;
  state.offers.push({
    id: `o${state.seq.offer++}`,
    from: fromId,
    to: toId,
    kind,
    expireTurn: state.turn + 2 + extra,
  });
  const label = offerLabel(kind);
  pushLog(state, `${COUNTRIES[fromId].name} propõe: ${label}.`);
  return ok("Proposta enviada.");
}

export function offerLabel(kind) {
  if (kind === "peace-branca") return "paz branca";
  if (kind === "peace-cessoes") return "paz com cessões";
  if (kind === "nap") return "pacto de não agressão";
  if (kind === "alliance") return "aliança";
  return kind;
}

export function respondOffer(state, offerId, accept) {
  const index = state.offers.findIndex((o) => o.id === offerId);
  if (index < 0) return fail("Essa proposta expirou.");
  const offer = state.offers[index];
  if (offer.to !== state.playerId) return fail("Essa proposta não é para você.");
  state.offers.splice(index, 1);
  if (!accept) {
    addRelation(state, offer.from, offer.to, -6);
    state.rebuffs[`${offer.from}|${offer.kind}`] = state.turn;
    const msg = `Você recusou ${offerLabel(offer.kind)} de ${COUNTRIES[offer.from].name}.`;
    pushLog(state, msg);
    return ok(msg);
  }
  if (state.countries[offer.from].eliminated) return fail("O proponente não existe mais.");
  if (offer.kind === "peace-branca" || offer.kind === "peace-cessoes") {
    if (!atWar(state, offer.from, offer.to)) return fail("A guerra já acabou.");
    makePeace(state, offer.from, offer.to, offer.kind);
  } else if (offer.kind === "nap") {
    if (atWar(state, offer.from, offer.to)) return fail("Ainda há guerra.");
    applyNap(state, offer.from, offer.to);
  } else if (offer.kind === "alliance") {
    if (atWar(state, offer.from, offer.to)) return fail("Ainda há guerra.");
    if (relation(state, offer.from, offer.to) < 20 && !allied(state, offer.from, offer.to)) {
      applyAlliance(state, offer.from, offer.to);
    } else applyAlliance(state, offer.from, offer.to);
  }
  return ok(`Você aceitou ${offerLabel(offer.kind)}.`);
}

function passable(state, cid, pid) {
  if (!canEnter(state, cid, pid)) return false;
  const battle = state.battles[pid];
  if (battle && !sideOf(state, cid, battle)) return false;
  const ctrl = controllerId(state, pid);
  if (atWar(state, cid, ctrl) && enemyHpIn(state, pid, cid) > 0) return false;
  return true;
}

function bfsStep(state, start, cid, army, predicate) {
  const q = [start];
  const prev = new Map([[start, null]]);
  while (q.length) {
    const cur = q.shift();
    for (const n of MAP[cur].neighbors) {
      if (prev.has(n)) continue;
      const goal = predicate(n);
      if (goal) {
        if (!canEnter(state, cid, n)) continue;
        const battle = state.battles[n];
        if (battle && !sideOf(state, cid, battle)) continue;
        prev.set(n, cur);
        let step = n;
        while (prev.get(step) && prev.get(step) !== start) step = prev.get(step);
        return step === start ? null : step;
      }
      if (!passable(state, cid, n)) continue;
      prev.set(n, cur);
      q.push(n);
    }
  }
  return null;
}

function aiFormation(state, cid) {
  const regs = Object.values(state.regiments).filter((r) => state.armies[r.armyId]?.owner === cid);
  const infantry = regs.filter((r) => r.type === "infantaria" && state.armies[r.armyId].role !== "guarnicao");
  let reserveSet = false;
  let flank = 0;
  for (const r of regs) {
    const army = state.armies[r.armyId];
    if (r.type === "arqueiros" || r.type === "artilharia") r.position = "retaguarda";
    else if (r.type === "cavalaria") {
      r.position = flank % 2 === 0 ? "flancoE" : "flancoD";
      flank += 1;
    } else if (army.role === "guarnicao") r.position = "guarnicao";
    else if (!reserveSet && infantry.length >= 4) {
      r.position = "reserva";
      reserveSet = true;
    } else r.position = "frente";
  }
}

function aiRetreat(state, cid) {
  for (const army of [...Object.values(state.armies)]) {
    if (!state.armies[army.id] || army.owner !== cid || army.role === "guarnicao") continue;
    const battle = state.battles[army.provinceId];
    if (!battle || !sideOf(state, cid, battle)) continue;
    const mine = sideOf(state, cid, battle);
    const myHp = regsForSide(state, army.provinceId, battle, mine).reduce((s, r) => s + Math.max(0, r.hp), 0);
    const enHp = regsForSide(state, army.provinceId, battle, mine === "atk" ? "def" : "atk").reduce((s, r) => s + Math.max(0, r.hp), 0);
    if (enHp <= 0 || myHp >= enHp * 0.65) continue;
    const dests = retreatDestinations(state, army);
    const home = dests.find((id) => controllerId(state, id) === cid) || dests[0];
    if (home) retreatArmy(state, cid, army.id, home);
  }
}

function aiDevelop(state, cid) {
  const country = state.countries[cid];
  const owned = provincesOwned(state, cid).filter((id) => canDevelop(state, cid, id) && !state.battles[id]);
  if (country.gold > CITY_RULES.foundGold + 140 && country.manpower > CITY_RULES.foundMp + 24 && !country.wars.length) {
    const room = owned.find((id) => state.provinces[id].cities.filter((city) => city.kind === "founded").length < 1);
    if (room) foundCity(state, cid, room);
  }
  const preference = ["mercado", "quartel", "muralhas", "celeiro", "estabulos", "arsenal", "oficina", "feira"];
  const cities = [];
  for (const pid of owned) {
    for (const city of state.provinces[pid].cities) {
      const rank = city.kind === "federal" ? 0 : city.kind === "provincial" ? 1 : 2;
      cities.push({ pid, city, rank });
    }
  }
  cities.sort((a, b) => a.rank - b.rank);
  for (const spot of cities) {
    if (spot.city.slots.every((slot) => slot)) continue;
    const present = new Set(spot.city.slots.filter(Boolean).map((slot) => slot.buildingId));
    const choice = preference.find((id) => {
      const building = BUILDINGS[id];
      return !present.has(id) && building.where.includes(spot.city.kind) && country.gold >= building.gold + 40 && country.manpower >= building.mp;
    });
    if (!choice) continue;
    if (startBuilding(state, cid, spot.pid, spot.city.id, choice).ok) return;
  }
}

function aiBorrow(state, cid) {
  const country = state.countries[cid];
  if ((country.credit || 0) >= 2 || (country.loans || []).length >= 1) return;
  if (country.gold >= 80 && !country.wars.length) return;
  const offer = country.wars.length && country.gold < 50 ? "medio" : "curto";
  if (country.gold < 70) takeLoan(state, cid, offer);
}

function aiRecruit(state, cid) {
  const c = state.countries[cid];
  let made = 0;
  while (made < 2) {
    const regs = Object.values(state.regiments).filter((r) => state.armies[r.armyId]?.owner === cid);
    const count = (type) => regs.filter((r) => r.type === type).length;
    let type = "infantaria";
    if (count("infantaria") >= 2 && count("cavalaria") < 1 && c.gold >= TROOPS.cavalaria.gold) type = "cavalaria";
    else if (count("arqueiros") < 1 && c.gold >= TROOPS.arqueiros.gold) type = "arqueiros";
    else if (count("infantaria") >= 3 && count("artilharia") < 1 && c.gold >= TROOPS.artilharia.gold && c.manpower >= TROOPS.artilharia.mp) type = "artilharia";
    else if (count("arqueiros") <= count("infantaria") / 3 && c.gold >= TROOPS.arqueiros.gold) type = "arqueiros";
    const troop = TROOPS[type];
    if (c.gold < troop.gold || c.manpower < troop.mp) break;
    const provinceId = recruitProvince(state, cid);
    if (!provinceId) break;
    const field = armiesIn(state, provinceId).find((a) => a.owner === cid && a.role === "campo");
    const res = recruit(state, cid, provinceId, type, field ? field.id : null);
    if (!res.ok) break;
    made += 1;
  }
}

function recruitProvince(state, cid) {
  const cap = capitalId(cid);
  const candidates = provincesOwned(state, cid).filter((id) => !state.provinces[id].occupierId && !state.battles[id]);
  if (candidates.includes(cap)) return cap;
  candidates.sort((a, b) => MAP[b].tax - MAP[a].tax);
  return candidates[0] || null;
}

function aiMerge(state, cid) {
  const groups = {};
  for (const army of Object.values(state.armies)) {
    if (army.owner !== cid || army.role === "guarnicao") continue;
    (groups[army.provinceId] ||= []).push(army);
  }
  for (const list of Object.values(groups)) {
    if (list.length < 2) continue;
    const into = list[0];
    for (const other of list.slice(1)) {
      if (!state.armies[other.id]) continue;
      for (const r of regimentsOfArmy(state, other.id)) r.armyId = into.id;
      foldMarch(into, other);
      unassignCommander(state, other.id, (person) => `${officerTitleCap(person)} deixou ${other.name} quando os exércitos se uniram e aguarda outro comando.`);
      delete state.armies[other.id];
    }
  }
}

function aiMoves(state, cid) {
  const step = () => {
    const list = Object.values(state.armies).filter((a) => a.owner === cid && a.role !== "guarnicao" && (!a.moved || a.quickstep) && state.armies[a.id]);
    for (const army of list) {
      if (!state.armies[army.id] || (army.moved && !army.quickstep)) continue;
      if (state.battles[army.provinceId] && sideOf(state, cid, state.battles[army.provinceId])) continue;
      const dest = chooseDest(state, army);
      if (dest) moveArmy(state, cid, army.id, dest, { readyTurn: state.turn + 1, quiet: true });
    }
  };
  step();
  step();
}

function aiCommand(state, cid) {
  const country = state.countries[cid];
  const idle = commandersOf(state, cid).filter((person) => !person.armyId);
  const open = Object.values(state.armies)
    .filter((army) => army.owner === cid && army.role === "campo" && !commanderOfArmy(state, army.id))
    .sort((a, b) => armyHp(state, b) - armyHp(state, a));
  for (const person of idle) {
    const army = open.shift();
    if (!army) break;
    person.armyId = army.id;
  }
  const generals = () => commandersOf(state, cid).filter((person) => person.rank === "general");
  if (country.wars.length && generals().length < COMMAND_RULES.maxGenerals && country.gold >= COMMAND_RULES.generalGold + 50 && country.manpower >= COMMAND_RULES.generalMp + 8) {
    const losing = countryStrength(state, cid) < 500;
    appointGeneral(state, cid, losing ? "defesa" : "ataque");
  }
  if (state.turn >= 3 && country.wars.length && !marshalOf(state, cid) && generals().length && country.gold >= COMMAND_RULES.promoteGold + 80 && country.manpower >= COMMAND_RULES.promoteMp) {
    promoteMarshal(state, cid, generals()[0].id);
  }
}

function chooseDest(state, army) {
  const cid = army.owner;
  const neigh = MAP[army.provinceId].neighbors.filter((id) => moveDestinations(state, { ...army, moved: false }).includes(id));
  const wars = state.countries[cid].wars;
  if (wars.length) {
    let best = null;
    let bestScore = -Infinity;
    const mine = armyHp(state, army);
    for (const n of neigh) {
      const ctrl = controllerId(state, n);
      if (!atWar(state, cid, ctrl)) {
        const battle = state.battles[n];
        if (battle && sideOf(state, cid, battle) === "def") {
          const score = 70;
          if (score > bestScore) {
            best = n;
            bestScore = score;
          }
        }
        continue;
      }
      const ehp = enemyHpIn(state, n, cid);
      if (ehp === 0) {
        const score = 100 + (MAP[n].isCapital ? 40 : 0) + MAP[n].tax;
        if (score > bestScore) {
          best = n;
          bestScore = score;
        }
      } else if (mine >= ehp * 0.85) {
        const score = 50 + (mine - ehp) / 8 + (MAP[n].isCapital ? 20 : 0);
        if (score > bestScore) {
          best = n;
          bestScore = score;
        }
      }
    }
    if (best) return best;
    return bfsStep(state, army.provinceId, cid, army, (pid) => {
      const ctrl = controllerId(state, pid);
      if (!atWar(state, cid, ctrl)) return false;
      const ehp = enemyHpIn(state, pid, cid);
      return ehp === 0 || mine >= ehp * 0.85;
    });
  }
  const here = armiesIn(state, army.provinceId).filter((a) => a.owner === cid && a.role !== "guarnicao");
  const onBorder = MAP[army.provinceId].neighbors.some((n) => state.provinces[n].ownerId !== cid);
  if (here.length < 2 && onBorder) return null;
  return bfsStep(state, army.provinceId, cid, army, (pid) => {
    if (state.provinces[pid].ownerId !== cid || state.provinces[pid].occupierId) return false;
    if (pid === army.provinceId) return false;
    const border = MAP[pid].neighbors.some((n) => state.provinces[n].ownerId !== cid);
    const busy = armiesIn(state, pid).some((a) => a.owner === cid);
    return border && !busy;
  });
}

function aiDiplomacy(state, cid) {
  const c = state.countries[cid];
  if (c.wars.length) {
    for (const enemy of [...c.wars]) {
      if (state.countries[enemy].eliminated) continue;
      const since = state.warSince[warKey(cid, enemy)] || state.turn;
      const scoreAgainst = warScore(state, enemy, cid);
      const losing = countryStrength(state, cid) < countryStrength(state, enemy) * 0.72 || provincesOwned(state, cid).length <= 6;
      const long = state.turn - since >= 8;
      if (enemy === state.playerId) {
        if (losing || long) {
          const kind = losing && scoreAgainst > 0 ? "peace-cessoes" : "peace-branca";
          maybeOffer(state, cid, enemy, kind);
        } else if (scoreAgainst < -20) maybeOffer(state, cid, enemy, "peace-cessoes");
      } else if (losing && state.turn - since >= 4) {
        makePeace(state, cid, enemy, "peace-branca");
      } else if (long && Math.abs(warScore(state, cid, enemy)) < 24) {
        makePeace(state, cid, enemy, provincesOccupiedBetween(state, cid, enemy) ? "peace-cessoes" : "peace-branca");
      }
    }
    return;
  }
  if (state.turn >= 6) {
    let target = null;
    let coldest = 0;
    for (const other of COUNTRY_ORDER) {
      if (other === cid || state.countries[other].eliminated) continue;
      if (!countriesAdjacent(state, cid, other)) continue;
      const rel = relation(state, cid, other);
      const truce = c.truceUntil[other] || 0;
      if (truce >= state.turn || allied(state, cid, other)) continue;
      const piled = state.countries[other].wars.length > 0 && countryStrength(state, cid) < countryStrength(state, other) * 1.3;
      if (piled) continue;
      if (rel <= -10 && countryStrength(state, cid) >= countryStrength(state, other) * 0.92 && rel < coldest) {
        coldest = rel;
        target = other;
      }
    }
    if (target) {
      declareWar(state, cid, target, { readyTurn: state.turn + 1 });
      return;
    }
  }
  for (const other of COUNTRY_ORDER) {
    if (other === cid || state.countries[other].eliminated || atWar(state, cid, other)) continue;
    const rel = relation(state, cid, other);
    if (other === state.playerId) {
      if (!allied(state, cid, other) && rel >= 40) maybeOffer(state, cid, other, "alliance");
      else if (!allied(state, cid, other) && !c.naps.includes(other) && rel >= 14) maybeOffer(state, cid, other, "nap");
    } else if (!allied(state, cid, other) && rel >= 48 && countriesAdjacent(state, cid, other)) {
      applyAlliance(state, cid, other);
    } else if (!allied(state, cid, other) && !c.naps.includes(other) && rel >= 18 && countriesAdjacent(state, cid, other)) {
      applyNap(state, cid, other);
    }
  }
}

function provincesOccupiedBetween(state, a, b) {
  return MAP_ORDER.some((id) => {
    const p = state.provinces[id];
    return (p.ownerId === a && p.occupierId === b) || (p.ownerId === b && p.occupierId === a);
  });
}

function maybeOffer(state, fromId, toId, kind) {
  const key = `${fromId}|${kind}`;
  const last = state.rebuffs[key] || 0;
  if (last && state.turn < last + 6) return;
  if (state.offers.some((o) => o.from === fromId && o.to === toId && o.kind === kind)) return;
  queueOffer(state, fromId, toId, kind);
}

function aiAct(state, cid) {
  const c = state.countries[cid];
  if (c.eliminated || state.phase !== "play") return;
  if (c.wars.length && c.gold < 70) c.fiscal = "alta";
  else if (c.manpower < 28) c.fiscal = "baixa";
  else c.fiscal = "media";
  aiCommand(state, cid);
  aiFormation(state, cid);
  aiDevelop(state, cid);
  aiDiplomacy(state, cid);
  if (state.phase !== "play" || c.eliminated) return;
  aiRetreat(state, cid);
  aiMerge(state, cid);
  aiRecruit(state, cid);
  aiBorrow(state, cid);
  aiMoves(state, cid);
}

export function endTurn(state) {
  if (state.phase !== "play") return fail("A partida já acabou.");
  for (const cid of COUNTRY_ORDER) {
    if (cid === state.playerId) continue;
    aiAct(state, cid);
    if (state.phase !== "play") return ok(state.phase === "victory" ? "Vitória." : "Derrota.");
  }
  for (const pid of [...Object.keys(state.battles)]) {
    const battle = state.battles[pid];
    if (!battle || battle.readyTurn > state.turn) continue;
    resolveBattleRound(state, pid);
    if (state.phase !== "play") return ok(state.phase === "victory" ? "Vitória." : "Derrota.");
  }
  state.turn += 1;
  for (const army of Object.values(state.armies)) {
    army.moved = false;
    army.quickstep = false;
  }
  tickConstruction(state);
  for (const cid of COUNTRY_ORDER) {
    const country = state.countries[cid];
    if (country && country.incomeMalus > 0) country.incomeMalus -= 1;
  }
  serviceLoans(state);
  const eco = applyEconomy(state);
  healArmies(state);
  driftRelations(state);
  state.offers = state.offers.filter((o) => o.expireTurn >= state.turn && !state.countries[o.from].eliminated && !state.countries[o.to].eliminated);
  eliminateLandless(state);
  const mine = eco[state.playerId];
  const player = state.countries[state.playerId];
  const due = (player?.loans || []).reduce((sum, loan) => sum + Math.min(loan.installment, loan.remainingDue), 0);
  const malus = player?.incomeMalus > 0 ? " Renda reduzida pelo Banco Mundial." : "";
  const parcela = due ? ` Próxima parcela do Banco Mundial: ${due}.` : "";
  const msg = mine
    ? `Turno ${state.turn}. Renda ${mine.gold} de ouro, manutenção ${mine.upkeep}, mão de obra +${mine.mp}.${parcela}${malus}`
    : `Turno ${state.turn}.`;
  if (state.phase === "play") pushLog(state, msg);
  return ok(msg);
}

export function dismissNotice(state) {
  state.notices.shift();
}

export function playerBattles(state) {
  const out = [];
  for (const battle of Object.values(state.battles)) {
    if (sideOf(state, state.playerId, battle)) out.push(battle);
  }
  return out;
}

export function statusWith(state, otherId) {
  const me = state.playerId;
  const c = state.countries[me];
  return {
    relation: relation(state, me, otherId),
    war: c.wars.includes(otherId),
    nap: c.naps.includes(otherId),
    ally: c.allies.includes(otherId),
    truceUntil: c.truceUntil[otherId] || 0,
    adjacent: countriesAdjacent(state, me, otherId),
    score: c.wars.includes(otherId) ? warScore(state, me, otherId) : 0,
  };
}
