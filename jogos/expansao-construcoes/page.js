import {
  BUILDING_CATEGORIES,
  BUILDING_ORDER,
  BUILDINGS,
  CATEGORY_ORDER,
  CITY_KINDS,
  CITY_RULES,
  describeBuilding,
  whereLabel,
} from "../expansao/js/data.js";

const app = document.getElementById("app");

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));
}

function rows(category) {
  return BUILDING_ORDER.filter((id) => BUILDINGS[id].category === category).map((id) => {
    const building = BUILDINGS[id];
    return `<tr>
      <td>${esc(building.name)}</td>
      <td>${esc(BUILDING_CATEGORIES[building.category])}</td>
      <td>${esc(whereLabel(building.where))}</td>
      <td>${building.gold}</td>
      <td>${building.mp}</td>
      <td>${building.turns}</td>
      <td>${building.upkeep}</td>
      <td>${esc(describeBuilding(building))}</td>
    </tr>`;
  }).join("");
}

const tables = CATEGORY_ORDER.map((category) => `<h2>${esc(BUILDING_CATEGORIES[category])}</h2>
  <div class="scroll">
    <table>
      <thead>
        <tr>
          <th>Nome</th>
          <th>Categoria</th>
          <th>Onde pode ser construída</th>
          <th>Ouro</th>
          <th>Mão de obra</th>
          <th>Turnos</th>
          <th>Manutenção</th>
          <th>Efeito</th>
        </tr>
      </thead>
      <tbody>${rows(category)}</tbody>
    </table>
  </div>`).join("");

app.innerHTML = `<main class="wrap">
  <article class="sheet">
    <p><a href="../expansao/">← Voltar a Expansão</a></p>
    <h1>CONSTRUÇÕES</h1>
    <p>Números de cada obra do jogo. A tabela lê o mesmo arquivo de dados da partida, então o custo e o efeito daqui são os da partida.</p>
    <h2>Terrenos e cidades</h2>
    <ul class="rules">
      <li>Capital federal: ${CITY_RULES.slots.federal} terrenos.</li>
      <li>Capital de província: ${CITY_RULES.slots.provincial} terrenos.</li>
      <li>Outras cidades, inclusive as fundadas: ${CITY_RULES.slots.founded} terrenos.</li>
      <li>Dá para fundar até ${CITY_RULES.maxFounded} cidades a mais em cada província.</li>
      <li>Fundar custa ${CITY_RULES.foundGold} de ouro e ${CITY_RULES.foundMp} de mão de obra, na hora.</li>
      <li>Cada cidade fundada rende ${CITY_RULES.foundedGold} de ouro e ${CITY_RULES.foundedMp} de mão de obra por turno, além do que as obras dela produzirem.</li>
      <li>Os tipos de cidade são: ${esc(Object.values(CITY_KINDS).join(", "))}.</li>
    </ul>
    ${tables}
  </article>
</main>`;
