import {
  BUILDING_CATEGORIES,
  BUILDING_ORDER,
  BUILDINGS,
  CATEGORY_ORDER,
  CITY_KINDS,
  CITY_RULES,
  LOAN_RULES,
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
      <li>Na partida, um ministro do Interior pode reduzir o ouro da obra ou da fundação e encurtar a obra em um turno, se ela levar mais de um. Os números desta tabela são os custos sem esse ministro.</li>
    </ul>
    ${tables}
    <h2>Banco Mundial</h2>
    <p>No máximo ${LOAN_RULES.maxLoans} empréstimos ao mesmo tempo. O valor é a renda de ouro de um turno, já com os tributos e antes da manutenção, multiplicada pela participação (mínimo 20; a renda de referência não fica abaixo de 40). Um atraso no histórico soma ${Math.round(LOAN_RULES.badCreditRate * 100)} pontos aos juros da oferta seguinte. Cada um dos três primeiros atrasos acrescenta ${Math.round(LOAN_RULES.latePenalty * 100)}% à dívida. O segundo corta o crédito e não há oferta nova. O terceiro reduz renda e mão de obra a ${Math.round(LOAN_RULES.incomeMalusFactor * 100)}% por ${LOAN_RULES.incomeMalusTurns} turnos. O quarto penhora o ouro que houver no tesouro e segura a renda daquele turno. Vários empréstimos no mesmo turno contam como um atraso só.</p>
    <div class="scroll">
      <table>
        <thead><tr><th>Oferta</th><th>Participação da renda</th><th>Juros</th><th>Turnos</th><th>Nota</th></tr></thead>
        <tbody>${LOAN_RULES.offers.map((offer) => `<tr><td>${esc(offer.name)}</td><td>${offer.share}×</td><td>${Math.round(offer.rate * 100)}%</td><td>${offer.turns}</td><td>${esc(offer.note)}</td></tr>`).join("")}</tbody>
      </table>
    </div>
    <p>O desconto de Oficina, Quartel, Estábulos e Arsenal vale para cada unidade recrutada. A quantidade é escolhida na partida, até o ouro e a mão de obra darem.</p>
  </article>
</main>`;
