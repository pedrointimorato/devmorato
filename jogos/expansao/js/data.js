/** Static data for Expansão: countries, troops, and the 50-province map. */

export const COUNTRY_ORDER = ["aurelia", "bravante", "cerdanha", "douralia", "estiria"];

export const COUNTRIES = {
  aurelia: {
    id: "aurelia",
    name: "Aurélia",
    blurb: "Reino de portos no noroeste. A infantaria aguenta a linha e o ouro entra pelo mar.",
    color: "#1e5aa8",
    dark: "#0e335f",
  },
  bravante: {
    id: "bravante",
    name: "Bravante",
    blurb: "Coroa do centro-norte, entre serras e vizinhos desconfiados. Quase todo mundo faz fronteira com ela.",
    color: "#9b2c2c",
    dark: "#5c1818",
  },
  cerdanha: {
    id: "cerdanha",
    name: "Cerdanha",
    blurb: "Leste verde, de vinhedos e pinheirais. Rica em mão de obra, cercada por rivais.",
    color: "#1f7a46",
    dark: "#0e4a2a",
  },
  douralia: {
    id: "douralia",
    name: "Dourália",
    blurb: "Sul dourado de minas e planícies. O tesouro é fundo; a cavalaria gosta do terreno aberto.",
    color: "#c4920a",
    dark: "#6d5206",
  },
  estiria: {
    id: "estiria",
    name: "Estíria",
    blurb: "Sudeste de bruma, fiordes e castelos. A defesa de montanha compensa o isolamento.",
    color: "#6b3fa0",
    dark: "#3d2260",
  },
};

/** Relations at the start of a game, one entry per unordered pair. */
export const START_RELATIONS = [
  ["aurelia", "bravante", -8],
  ["aurelia", "cerdanha", 12],
  ["aurelia", "douralia", 0],
  ["aurelia", "estiria", 6],
  ["bravante", "cerdanha", -14],
  ["bravante", "douralia", 10],
  ["bravante", "estiria", -4],
  ["cerdanha", "douralia", 2],
  ["cerdanha", "estiria", -10],
  ["douralia", "estiria", 14],
];

export const TERRAIN = {
  planicie: { label: "Planície", tax: 8, mp: 5, defMod: 1, cavMod: 1, note: "Terreno aberto, sem modificador." },
  costa: { label: "Costa", tax: 10, mp: 4, defMod: 1, cavMod: 1, note: "Portos: mais ouro." },
  colina: { label: "Colina", tax: 7, mp: 5, defMod: 0.88, cavMod: 0.95, note: "Quem defende sofre 12% menos dano." },
  floresta: { label: "Floresta", tax: 6, mp: 6, defMod: 0.9, cavMod: 0.8, note: "Defesa +10% de redução de dano. Cavalaria causa 20% menos." },
  montanha: { label: "Montanha", tax: 5, mp: 6, defMod: 0.78, cavMod: 0.72, note: "Defesa dura: 22% menos dano recebido. Cavalaria causa 28% menos." },
};

export const TROOPS = {
  infantaria: {
    id: "infantaria",
    name: "Infantaria",
    atk: 8,
    def: 11,
    hp: 100,
    gold: 42,
    mp: 20,
    upkeep: 4,
    desc: "Segura a linha de frente e aguenta o choque.",
  },
  arqueiros: {
    id: "arqueiros",
    name: "Arqueiros",
    atk: 12,
    def: 5,
    hp: 72,
    gold: 58,
    mp: 18,
    upkeep: 5,
    desc: "Disparam da retaguarda. Sofrem se o inimigo alcançar a linha de trás.",
  },
  cavalaria: {
    id: "cavalaria",
    name: "Cavalaria",
    atk: 15,
    def: 7,
    hp: 90,
    gold: 92,
    mp: 28,
    upkeep: 8,
    desc: "Forte nos flancos. Perde impacto se ficar parada na linha de frente.",
  },
  artilharia: {
    id: "artilharia",
    name: "Artilharia",
    atk: 18,
    def: 3,
    hp: 58,
    gold: 130,
    mp: 30,
    upkeep: 12,
    desc: "Bombardeia da retaguarda e castiga guarnições. Frágil no corpo a corpo.",
  },
};

export const TROOP_ORDER = ["infantaria", "arqueiros", "cavalaria", "artilharia"];

/** City and building rules. The page jogos/expansao-construcoes/ reads these same values. */
export const CITY_RULES = {
  slots: { federal: 7, provincial: 3, founded: 2 },
  maxFounded: 5,
  foundGold: 90,
  foundMp: 12,
  foundedGold: 3,
  foundedMp: 1,
};

export const FEDERAL_CITY_NAME = {
  aurelia: "Trono de Aurélia",
  bravante: "Trono de Bravante",
  cerdanha: "Trono de Cerdanha",
  douralia: "Trono de Dourália",
  estiria: "Trono de Estíria",
};

export const FOUNDED_NAME_POOL = [
  "Vila Nova",
  "São Bento",
  "Aldeia Rica",
  "Porto Seco",
  "Campo Belo",
  "Santa Luz",
  "Ribeirão",
  "Olival",
];

export const CITY_KINDS = {
  federal: "Capital federal",
  provincial: "Capital de província",
  founded: "Cidade comum",
};

export const BUILDING_CATEGORIES = {
  economia: "Economia básica",
  militar: "Militar",
};

export const CATEGORY_ORDER = ["economia", "militar"];

/** Banco Mundial. Amount is this share of one turn of gross gold (after tax policy, before upkeep). */
export const LOAN_RULES = {
  maxLoans: 2,
  latePenalty: 0.15,
  badCreditRate: 0.05,
  incomeMalusTurns: 4,
  incomeMalusFactor: 0.5,
  offers: [
    { id: "curto", name: "Curto", turns: 4, rate: 0.08, share: 1, note: "Pequeno, barato e breve." },
    { id: "medio", name: "Médio", turns: 8, rate: 0.15, share: 2, note: "O dobro da renda de um turno, prazo médio." },
    { id: "longo", name: "Longo", turns: 12, rate: 0.25, share: 3, note: "Grande, caro e longo." },
  ],
};

const EVERY_CITY = ["federal", "provincial", "founded"];

export const BUILDINGS = {
  mercado: {
    id: "mercado",
    name: "Mercado",
    category: "economia",
    where: EVERY_CITY,
    gold: 70,
    mp: 0,
    turns: 2,
    upkeep: 1,
    goldPerTurn: 8,
    mpPerTurn: 0,
    recruitGold: 1,
    recruitMp: 1,
    recruitTypes: null,
    defTaken: 1,
    cavDamage: 1,
    artDamage: 1,
  },
  feira: {
    id: "feira",
    name: "Feira",
    category: "economia",
    where: EVERY_CITY,
    gold: 45,
    mp: 0,
    turns: 1,
    upkeep: 0,
    goldPerTurn: 4,
    mpPerTurn: 0,
    recruitGold: 1,
    recruitMp: 1,
    recruitTypes: null,
    defTaken: 1,
    cavDamage: 1,
    artDamage: 1,
  },
  celeiro: {
    id: "celeiro",
    name: "Celeiro",
    category: "economia",
    where: EVERY_CITY,
    gold: 55,
    mp: 0,
    turns: 2,
    upkeep: 0,
    goldPerTurn: 0,
    mpPerTurn: 4,
    recruitGold: 1,
    recruitMp: 1,
    recruitTypes: null,
    defTaken: 1,
    cavDamage: 1,
    artDamage: 1,
  },
  oficina: {
    id: "oficina",
    name: "Oficina",
    category: "economia",
    where: EVERY_CITY,
    gold: 85,
    mp: 0,
    turns: 2,
    upkeep: 2,
    goldPerTurn: 5,
    mpPerTurn: 0,
    recruitGold: 0.85,
    recruitMp: 1,
    recruitTypes: null,
    defTaken: 1,
    cavDamage: 1,
    artDamage: 1,
  },
  quartel: {
    id: "quartel",
    name: "Quartel",
    category: "militar",
    where: EVERY_CITY,
    gold: 70,
    mp: 8,
    turns: 2,
    upkeep: 1,
    goldPerTurn: 0,
    mpPerTurn: 3,
    recruitGold: 0.8,
    recruitMp: 0.8,
    recruitTypes: ["infantaria"],
    defTaken: 1,
    cavDamage: 1,
    artDamage: 1,
  },
  muralhas: {
    id: "muralhas",
    name: "Muralhas",
    category: "militar",
    where: EVERY_CITY,
    gold: 95,
    mp: 0,
    turns: 3,
    upkeep: 1,
    goldPerTurn: 0,
    mpPerTurn: 0,
    recruitGold: 1,
    recruitMp: 1,
    recruitTypes: null,
    defTaken: 0.82,
    cavDamage: 1,
    artDamage: 1,
  },
  estabulos: {
    id: "estabulos",
    name: "Estábulos",
    category: "militar",
    where: EVERY_CITY,
    gold: 80,
    mp: 6,
    turns: 2,
    upkeep: 2,
    goldPerTurn: 0,
    mpPerTurn: 0,
    recruitGold: 0.85,
    recruitMp: 1,
    recruitTypes: ["cavalaria"],
    defTaken: 1,
    cavDamage: 1.2,
    artDamage: 1,
  },
  arsenal: {
    id: "arsenal",
    name: "Arsenal",
    category: "militar",
    where: EVERY_CITY,
    gold: 110,
    mp: 10,
    turns: 3,
    upkeep: 2,
    goldPerTurn: 0,
    mpPerTurn: 0,
    recruitGold: 0.85,
    recruitMp: 1,
    recruitTypes: ["artilharia"],
    defTaken: 1,
    cavDamage: 1,
    artDamage: 1.25,
  },
};

export const BUILDING_ORDER = ["mercado", "feira", "celeiro", "oficina", "quartel", "muralhas", "estabulos", "arsenal"];

export function describeBuilding(building) {
  const parts = [];
  if (building.goldPerTurn) parts.push(`+${building.goldPerTurn} de ouro por turno`);
  if (building.mpPerTurn) parts.push(`+${building.mpPerTurn} de mão de obra por turno`);
  if (building.recruitGold < 1 || building.recruitMp < 1) {
    const who = building.recruitTypes
      ? building.recruitTypes.map((id) => TROOPS[id].name.toLowerCase()).join(" e ")
      : "qualquer tropa";
    const bits = [];
    if (building.recruitGold < 1) bits.push(`${Math.round((1 - building.recruitGold) * 100)}% menos ouro`);
    if (building.recruitMp < 1) bits.push(`${Math.round((1 - building.recruitMp) * 100)}% menos mão de obra`);
    parts.push(`recrutar ${who} nesta província custa ${bits.join(" e ")}`);
  }
  if (building.defTaken < 1) {
    parts.push(`quem defende esta província sofre ${Math.round((1 - building.defTaken) * 100)}% menos dano`);
  }
  if (building.cavDamage > 1) {
    parts.push(`a cavalaria de quem controla a província causa ${Math.round((building.cavDamage - 1) * 100)}% mais dano em batalhas aqui`);
  }
  if (building.artDamage > 1) {
    parts.push(`a artilharia de quem controla a província causa ${Math.round((building.artDamage - 1) * 100)}% mais dano em batalhas aqui`);
  }
  if (building.upkeep) parts.push(`manutenção de ${building.upkeep} de ouro por turno`);
  return `${parts.join("; ")}.`;
}

export function whereLabel(kinds) {
  return kinds.map((kind) => CITY_KINDS[kind]).join(", ");
}

export const POSITIONS = {
  retaguarda: { label: "Retaguarda", hint: "Artilharia e arqueiros disparam daqui, protegidos pela linha." },
  flancoE: { label: "Flanco esquerdo", hint: "Cavalaria ataca o flanco direito inimigo ou envolve a frente." },
  frente: { label: "Linha de frente", hint: "Aguenta o choque. Infantaria rende melhor aqui." },
  flancoD: { label: "Flanco direito", hint: "Cavalaria ataca o flanco esquerdo inimigo ou envolve a frente." },
  reserva: { label: "Reserva", hint: "Não luta nas duas primeiras rodadas. Entra na linha a partir da 3ª." },
  guarnicao: { label: "Guarnição", hint: "Na defesa, reduz o dano de todo o seu lado e protege a cidade." },
};

export const POSITION_ORDER = ["retaguarda", "flancoE", "frente", "flancoD", "reserva", "guarnicao"];

/** Fraction of current HP lost when leaving a battle, by position. */
export const RETREAT_PCT = {
  frente: 0.22,
  flancoE: 0.18,
  flancoD: 0.18,
  retaguarda: 0.08,
  reserva: 0.05,
  guarnicao: 0.16,
};

export const FISCAL = {
  baixa: { label: "Tributos baixos", gold: 0.75, mp: 1.25, note: "Menos ouro, mais mão de obra." },
  media: { label: "Tributos moderados", gold: 1, mp: 1, note: "Equilíbrio entre tesouro e recrutas." },
  alta: { label: "Tributos altos", gold: 1.3, mp: 0.75, note: "Mais ouro, menos mão de obra." },
};

export const FISCAL_ORDER = ["baixa", "media", "alta"];

/** Where each country starts a second army, on a real border. */
export const BORDER_ARMY_PROVINCE = {
  aurelia: "p0_3",
  bravante: "p0_4",
  cerdanha: "p0_7",
  douralia: "p3_4",
  estiria: "p4_4",
};

const CELLS = [
  [0, 0, "aurelia", "Costa Branca", false, "costa"],
  [0, 1, "aurelia", "Valverde", false, "planicie"],
  [0, 2, "aurelia", "Monteclaro", false, "colina"],
  [0, 3, "aurelia", "Ribeira Alta", false, "planicie"],
  [1, 0, "aurelia", "Porto Sul", false, "costa"],
  [1, 1, "aurelia", "Aurélis", true, "planicie"],
  [1, 2, "aurelia", "Campo Largo", false, "planicie"],
  [2, 0, "aurelia", "Serra Nova", false, "montanha"],
  [2, 1, "aurelia", "Vila Real", false, "colina"],
  [3, 0, "aurelia", "Lago Azul", false, "planicie"],

  [0, 4, "bravante", "Alto Bravio", false, "montanha"],
  [0, 5, "bravante", "Pedraforte", false, "colina"],
  [0, 6, "bravante", "Várzea", false, "planicie"],
  [1, 3, "bravante", "Rio Escuro", false, "planicie"],
  [1, 4, "bravante", "Brava", true, "planicie"],
  [1, 5, "bravante", "Solar", false, "planicie"],
  [2, 4, "bravante", "Encosta", false, "colina"],
  [2, 5, "bravante", "Mata Densa", false, "floresta"],
  [3, 5, "bravante", "Ponte Velha", false, "planicie"],
  [3, 6, "bravante", "Colina", false, "colina"],

  [0, 7, "cerdanha", "Maré Alta", false, "costa"],
  [0, 8, "cerdanha", "Pinhal", false, "floresta"],
  [0, 9, "cerdanha", "Torre Leste", false, "colina"],
  [1, 6, "cerdanha", "Vinhedo", false, "planicie"],
  [1, 7, "cerdanha", "Cerdã", true, "planicie"],
  [1, 8, "cerdanha", "Vale Verde", false, "planicie"],
  [1, 9, "cerdanha", "Areias", false, "costa"],
  [2, 6, "cerdanha", "Bosque", false, "floresta"],
  [2, 7, "cerdanha", "Farol", false, "costa"],
  [2, 8, "cerdanha", "Trigo Bom", false, "planicie"],

  [2, 2, "douralia", "Planície", false, "planicie"],
  [2, 3, "douralia", "Mina Rica", false, "montanha"],
  [3, 1, "douralia", "Oásis", false, "planicie"],
  [3, 2, "douralia", "Doura", true, "planicie"],
  [3, 3, "douralia", "Mercado", false, "planicie"],
  [3, 4, "douralia", "Fornalha", false, "colina"],
  [4, 0, "douralia", "Duna", false, "costa"],
  [4, 1, "douralia", "Palmeiral", false, "planicie"],
  [4, 2, "douralia", "Sertão", false, "planicie"],
  [4, 3, "douralia", "Ouro Fino", false, "montanha"],

  [2, 9, "estiria", "Vigia", false, "costa"],
  [3, 7, "estiria", "Neve Alta", false, "montanha"],
  [3, 8, "estiria", "Estir", true, "planicie"],
  [3, 9, "estiria", "Fiorde", false, "costa"],
  [4, 4, "estiria", "Pinho Negro", false, "floresta"],
  [4, 5, "estiria", "Castelo", false, "colina"],
  [4, 6, "estiria", "Bruma", false, "planicie"],
  [4, 7, "estiria", "Geleira", false, "montanha"],
  [4, 8, "estiria", "Porto Cinza", false, "costa"],
  [4, 9, "estiria", "Ravina", false, "colina"],
];

const HEX = 46;

function neighborDeltas(row) {
  if (row % 2 === 0) {
    return [
      [0, -1], [0, 1],
      [-1, -1], [-1, 0],
      [1, -1], [1, 0],
    ];
  }
  return [
    [0, -1], [0, 1],
    [-1, 0], [-1, 1],
    [1, 0], [1, 1],
  ];
}

function hexPoints(cx, cy, size) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    pts.push(`${(cx + size * Math.cos(angle)).toFixed(1)},${(cy + size * Math.sin(angle)).toFixed(1)}`);
  }
  return pts.join(" ");
}

function centerOf(row, col) {
  const x = HEX * Math.sqrt(3) * (col + (row % 2) * 0.5) + HEX + 28;
  const y = HEX * 1.5 * row + HEX + 24;
  return { x, y };
}

function buildMap() {
  const byCoord = new Map();
  for (const cell of CELLS) byCoord.set(`${cell[0]}_${cell[1]}`, cell);

  const map = {};
  const order = [];
  let maxX = 0;
  let maxY = 0;

  for (const [row, col, owner, name, capital, terrain] of CELLS) {
    const id = `p${row}_${col}`;
    const { x, y } = centerOf(row, col);
    const t = TERRAIN[terrain];
    const neighbors = [];
    for (const [dr, dc] of neighborDeltas(row)) {
      const key = `${row + dr}_${col + dc}`;
      if (byCoord.has(key)) neighbors.push(`p${row + dr}_${col + dc}`);
    }
    map[id] = {
      id,
      row,
      col,
      name,
      startOwner: owner,
      isCapital: capital,
      capitalOf: capital ? owner : null,
      terrain,
      tax: t.tax + (capital ? 6 : 0),
      mp: t.mp + (capital ? 3 : 0),
      neighbors,
      cx: Math.round(x * 10) / 10,
      cy: Math.round(y * 10) / 10,
      points: hexPoints(x, y, HEX - 1.6),
    };
    order.push(id);
    maxX = Math.max(maxX, x + HEX + 36);
    maxY = Math.max(maxY, y + HEX + 28);
  }

  const problems = [];
  const perCountry = {};
  for (const id of COUNTRY_ORDER) perCountry[id] = [];
  for (const id of order) {
    const p = map[id];
    perCountry[p.startOwner].push(id);
    for (const n of p.neighbors) {
      if (!map[n]) problems.push(`vizinho inexistente ${id}->${n}`);
      else if (!map[n].neighbors.includes(id)) problems.push(`adjacência assimétrica ${id}<->${n}`);
    }
  }
  for (const cid of COUNTRY_ORDER) {
    const ids = perCountry[cid];
    if (ids.length !== 10) problems.push(`${cid} tem ${ids.length} províncias`);
    const caps = ids.filter((id) => map[id].isCapital);
    if (caps.length !== 1) problems.push(`${cid} tem ${caps.length} capitais`);
    const seen = new Set([ids[0]]);
    const stack = [ids[0]];
    const set = new Set(ids);
    while (stack.length) {
      const cur = stack.pop();
      for (const n of map[cur].neighbors) {
        if (set.has(n) && !seen.has(n)) {
          seen.add(n);
          stack.push(n);
        }
      }
    }
    if (seen.size !== ids.length) problems.push(`${cid} não é contígua`);
    const foreign = ids.some((id) => map[id].neighbors.some((n) => map[n].startOwner !== cid));
    if (!foreign) problems.push(`${cid} não tem fronteira`);
  }
  if (order.length !== 50) problems.push(`mapa tem ${order.length} províncias`);
  if (problems.length) throw new Error(`Mapa inválido: ${problems.join("; ")}`);

  return { map, order, viewBox: `0 0 ${Math.ceil(maxX)} ${Math.ceil(maxY)}` };
}

const built = buildMap();

export const MAP = built.map;
export const MAP_ORDER = built.order;
export const VIEWBOX = built.viewBox;

export function capitalId(countryId) {
  return MAP_ORDER.find((id) => MAP[id].capitalOf === countryId);
}

export function startBorderNames(countryId) {
  const names = new Set();
  for (const id of MAP_ORDER) {
    if (MAP[id].startOwner !== countryId) continue;
    for (const n of MAP[id].neighbors) {
      const other = MAP[n].startOwner;
      if (other !== countryId) names.add(COUNTRIES[other].name);
    }
  }
  return [...names];
}
