// Benigma — banco de chaves online (nível 2), servido em intimorato.dev/data
// Guarda chaves no D1 (binding BENIGMA_DB). O servidor nunca recebe a senha de uma chave
// nem o conteúdo aberto de uma chave protegida: a chave protegida chega já selada no formato bdx1.
//
// Rotas (todas em JSON):
//   GET    /data                      -> informações do serviço
//   GET    /data/chaves?nome=NOME     -> busca pelo nome exato (se não houver, tenta sem diferenciar maiúsculas)
//   POST   /data/chaves               -> guarda uma chave nova { nome, protegida, conteudo, prova?, tokenDono? }
//                                        se o nome já existir: 409, a não ser que venha substituir:true com a autorização
//   DELETE /data/chaves               -> apaga { nome, prova?, tokenDono? }
//
// Autorização para substituir/apagar:
//   - chave guardada COM senha: exige "prova", derivada da senha no navegador (PBKDF2, nunca a senha em si)
//   - chave guardada SEM senha: exige o "tokenDono" entregue ao navegador que a criou (o servidor guarda só o hash)

const ALLOWED_ORIGINS = new Set([
  "https://basedisso.com",
  "https://www.basedisso.com",
  "https://intimorato.dev",
  "https://www.intimorato.dev",
  "https://intimorato.pages.dev",
  "null", // página aberta direto do arquivo (file://)
]);
// Limites de chaves NOVAS guardadas no servidor (substituir uma chave existente não conta).
// Sem conta do basedisso: no máximo este número de chaves por IP (contado pelo IP com hash).
const LIMITE_CHAVES_SEM_CONTA_POR_IP = 3;
// Com conta do basedisso: limite generoso por conta (só para evitar abuso).
const LIMITE_CHAVES_POR_CONTA = 1000;
const CONTA_TOKEN_AUD = "intimorato.dev/data";
const CONTA_TOKEN_ISS = "basedisso.com";
const MAX_BODY = 512 * 1024;
const MAX_CONTENT = 256 * 1024;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/; // 32 bytes em base64url
const PROVA_RE = /^[A-Za-z0-9_-]{43}$/;
const BDX1_RE = /^bdx1\.[A-Za-z0-9_-]+$/;
const enc = new TextEncoder();

let schemaReady = false;
async function ensureSchema(db) {
  if (schemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS chaves (
      nome TEXT PRIMARY KEY,
      nome_busca TEXT NOT NULL,
      protegida INTEGER NOT NULL DEFAULT 0,
      conteudo TEXT NOT NULL,
      autorizacao_hash TEXT NOT NULL,
      criada_em TEXT NOT NULL,
      atualizada_em TEXT NOT NULL,
      revisao INTEGER NOT NULL DEFAULT 1
    )`),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_chaves_busca ON chaves (nome_busca)"),
    db.prepare(`CREATE TABLE IF NOT EXISTS tentativas (
      ip TEXT NOT NULL,
      nome TEXT NOT NULL,
      em INTEGER NOT NULL
    )`),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_tentativas ON tentativas (ip, nome, em)"),
    db.prepare(`CREATE TABLE IF NOT EXISTS envios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      ip_hash TEXT,
      conta_hash TEXT,
      criado_em TEXT NOT NULL
    )`),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_envios_ip ON envios (ip_hash)"),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_envios_conta ON envios (conta_hash)"),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_envios_nome ON envios (nome)"),
  ]);
  schemaReady = true;
}

function originAllowed(origin) {
  if (!origin) return true;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  try {
    const u = new URL(origin);
    if ((u.hostname === "localhost" || u.hostname === "127.0.0.1") && (u.protocol === "http:" || u.protocol === "https:")) return true;
    if (u.protocol === "https:" && u.hostname.endsWith(".intimorato.pages.dev")) return true;
  } catch (e) {}
  return false;
}

function corsHeaders(request) {
  const origin = request.headers.get("Origin");
  const h = new Headers();
  h.set("Vary", "Origin");
  if (origin && originAllowed(origin)) {
    h.set("Access-Control-Allow-Origin", origin);
    h.set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    h.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
    h.set("Access-Control-Max-Age", "86400");
  }
  return h;
}

function json(request, data, status = 200, extra = {}) {
  const h = corsHeaders(request);
  h.set("Content-Type", "application/json; charset=utf-8");
  h.set("Cache-Control", "no-store");
  h.set("X-Content-Type-Options", "nosniff");
  for (const [k, v] of Object.entries(extra)) h.set(k, v);
  return new Response(JSON.stringify(data), { status, headers: h });
}
function fail(request, status, erro, mensagem, extra = {}) {
  return json(request, Object.assign({ ok: false, erro, mensagem }, extra), status);
}

function b64url(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function randomToken() {
  const a = new Uint8Array(32);
  crypto.getRandomValues(a);
  return b64url(a);
}
async function sha256b64(text) {
  return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text))));
}
function sameSecret(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const segmenter = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter("pt-BR", { granularity: "grapheme" }) : null;
function graphemes(text) {
  const nfc = text.normalize("NFC");
  if (segmenter) return Array.from(segmenter.segment(nfc), (p) => p.segment);
  return Array.from(nfc);
}
// Mesmas regras de nome da página (2 a 15 caracteres).
function normName(raw) { return String(raw || "").normalize("NFC").trim(); }
function foldName(raw) { return normName(raw).toLocaleLowerCase("pt-BR"); }
function nameProblem(raw) {
  if (typeof raw !== "string") return "O nome da chave precisa ser um texto.";
  const nfc = raw.normalize("NFC");
  if (/[\p{Cc}]/u.test(nfc)) return "O nome não pode ter quebra de linha nem caractere de controle.";
  const parts = graphemes(nfc.trim());
  if (parts.some((g) => !/^\s+$/u.test(g) && Array.from(g).every((c) => /[\p{Cc}\p{Cf}]/u.test(c)))) return "O nome não pode ter caractere invisível.";
  if (parts.length < 2 || parts.length > 15) return "O nome da chave precisa ter de 2 a 15 caracteres (agora: " + parts.length + ").";
  return "";
}

function validateContent(body, nome) {
  const protegida = body.protegida === true;
  if (protegida) {
    if (typeof body.conteudo !== "string" || !BDX1_RE.test(body.conteudo)) return { erro: "A chave protegida precisa chegar selada no formato bdx1." };
    if (body.conteudo.length > MAX_CONTENT) return { erro: "A chave é grande demais." };
    if (typeof body.prova !== "string" || !PROVA_RE.test(body.prova)) return { erro: "Falta a prova da senha da chave protegida." };
    return { protegida, conteudo: body.conteudo };
  }
  const c = body.conteudo;
  if (!c || typeof c !== "object" || Array.isArray(c)) return { erro: "O conteúdo da chave precisa ser o JSON da chave." };
  if (c.format !== "bdx-homo-key" || !Array.isArray(c.entries) || !Array.isArray(c.pairChars)) return { erro: "O conteúdo não é uma chave Benigma (bdx-homo-key)." };
  if (normName(c.name) !== nome) return { erro: "O nome dentro da chave não é igual ao nome informado." };
  const text = JSON.stringify(c);
  if (text.length > MAX_CONTENT) return { erro: "A chave é grande demais." };
  return { protegida, conteudo: text };
}

async function readJson(request) {
  const len = Number(request.headers.get("Content-Length") || 0);
  if (len > MAX_BODY) return { erro: "grande" };
  const text = await request.text();
  if (text.length > MAX_BODY) return { erro: "grande" };
  try {
    const v = JSON.parse(text);
    if (!v || typeof v !== "object" || Array.isArray(v)) return { erro: "formato" };
    return { body: v };
  } catch (e) { return { erro: "formato" }; }
}

async function findByName(db, nome) {
  let row = await db.prepare("SELECT * FROM chaves WHERE nome = ?").bind(nome).first();
  if (row) return { row, exato: true };
  const folded = await db.prepare("SELECT * FROM chaves WHERE nome_busca = ? LIMIT 2").bind(foldName(nome)).all();
  const rows = (folded && folded.results) || [];
  if (rows.length === 1) return { row: rows[0], exato: false };
  return { row: null };
}

function publicRow(row) {
  const out = {
    nome: row.nome,
    protegida: !!row.protegida,
    criadaEm: row.criada_em,
    atualizadaEm: row.atualizada_em,
    revisao: row.revisao,
  };
  out.conteudo = row.protegida ? row.conteudo : JSON.parse(row.conteudo);
  return out;
}

// Limite de tentativas erradas de autorização: 10 em 15 minutos por IP e nome.
const MAX_FAILS = 10;
const FAIL_WINDOW_MS = 15 * 60 * 1000;
async function tooManyFails(db, ip, nome) {
  const since = Date.now() - FAIL_WINDOW_MS;
  await db.prepare("DELETE FROM tentativas WHERE em < ?").bind(since).run();
  const r = await db.prepare("SELECT COUNT(*) AS n FROM tentativas WHERE ip = ? AND nome = ? AND em >= ?").bind(ip, nome, since).first();
  return r && r.n >= MAX_FAILS;
}
async function noteFail(db, ip, nome) {
  await db.prepare("INSERT INTO tentativas (ip, nome, em) VALUES (?, ?, ?)").bind(ip, nome, Date.now()).run();
}

// Confere se o pedido pode substituir/apagar a linha existente.
async function authorized(row, body) {
  if (row.protegida) {
    const prova = typeof body.provaAtual === "string" ? body.provaAtual : body.prova;
    if (typeof prova !== "string" || !PROVA_RE.test(prova)) return false;
    return sameSecret(await sha256b64("prova:" + prova), row.autorizacao_hash);
  }
  if (typeof body.tokenDono !== "string" || !TOKEN_RE.test(body.tokenDono)) return false;
  return sameSecret(await sha256b64("dono:" + body.tokenDono), row.autorizacao_hash);
}

async function hmacKey(secret) {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
function unb64url(text) {
  let t = String(text).replace(/-/g, "+").replace(/_/g, "/");
  while (t.length % 4) t += "=";
  const s = atob(t);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
async function sha256hex(text) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text)));
  return Array.from(d, (b) => b.toString(16).padStart(2, "0")).join("");
}
// Mesmo esquema do basedisso (functions/_lib/shared.js hashIp): SHA-256 de "sal|ip".
async function hashIp(request, env) {
  const ip = request.headers.get("CF-Connecting-IP") || request.headers.get("X-Real-IP") || "127.0.0.1";
  const salt = env.IP_HASH_SALT || "benigma-local-dev-salt";
  return sha256hex(salt + "|" + ip);
}

// Token de conta emitido pelo basedisso: bdc1.<payload base64url>.<assinatura HMAC-SHA-256 base64url>
// payload: { iss: "basedisso.com", aud: "intimorato.dev/data", sub: <id interno da conta>, iat, exp }
async function readAccount(request, env) {
  const h = request.headers.get("Authorization") || "";
  if (!h) return { estado: "nenhuma" };
  const m = h.match(/^Bearer\s+(\S+)$/i);
  if (!m) return { estado: "invalida" };
  const secret = env.BENIGMA_CONTA_SEGREDO;
  if (!secret) return { estado: "invalida" };
  const parts = m[1].split(".");
  if (parts.length !== 3 || parts[0] !== "bdc1") return { estado: "invalida" };
  let ok = false;
  try {
    ok = await crypto.subtle.verify("HMAC", await hmacKey(secret), unb64url(parts[2]), enc.encode(parts[0] + "." + parts[1]));
  } catch (e) { ok = false; }
  if (!ok) return { estado: "invalida" };
  let payload;
  try { payload = JSON.parse(new TextDecoder().decode(unb64url(parts[1]))); } catch (e) { return { estado: "invalida" }; }
  const now = Math.floor(Date.now() / 1000);
  if (!payload || payload.iss !== CONTA_TOKEN_ISS || payload.aud !== CONTA_TOKEN_AUD) return { estado: "invalida" };
  if (typeof payload.exp !== "number" || payload.exp < now) return { estado: "invalida" };
  if (payload.sub === undefined || payload.sub === null || String(payload.sub).length > 64) return { estado: "invalida" };
  // guarda só um hash do id da conta
  const contaHash = await sha256hex("conta|" + (env.IP_HASH_SALT || "benigma-local-dev-salt") + "|" + String(payload.sub));
  return { estado: "ok", contaHash };
}

async function countIp(db, ipHash) {
  const r = await db.prepare("SELECT COUNT(*) AS n FROM envios WHERE ip_hash = ? AND conta_hash IS NULL").bind(ipHash).first();
  return (r && r.n) || 0;
}
async function countAccount(db, contaHash) {
  const r = await db.prepare("SELECT COUNT(*) AS n FROM envios WHERE conta_hash = ?").bind(contaHash).first();
  return (r && r.n) || 0;
}

async function handle(request, env) {
  const url = new URL(request.url);
  const method = request.method.toUpperCase();
  const origin = request.headers.get("Origin");

  if (method === "OPTIONS") {
    const h = corsHeaders(request);
    if (origin && !originAllowed(origin)) return new Response(null, { status: 403, headers: h });
    return new Response(null, { status: 204, headers: h });
  }
  if (origin && !originAllowed(origin)) return fail(request, 403, "origem", "Origem não permitida.");

  let path = url.pathname.replace(/\/+$/, "") || "/";
  if (path === "/data/conta") {
    if (method !== "GET" && method !== "HEAD") return fail(request, 405, "metodo", "Método não permitido.");
    const db0 = env.BENIGMA_DB;
    if (!db0) return fail(request, 500, "configuracao", "O banco de dados do servidor não está configurado.");
    await ensureSchema(db0);
    const conta = await readAccount(request, env);
    if (conta.estado === "invalida") return fail(request, 401, "conta-invalida", "A confirmação da conta do basedisso venceu ou não é válida.");
    if (conta.estado === "ok") {
      const usadas = await countAccount(db0, conta.contaHash);
      return json(request, { ok: true, conta: true, limite: LIMITE_CHAVES_POR_CONTA, enviadas: usadas });
    }
    const iph = await hashIp(request, env);
    const usadas = await countIp(db0, iph);
    return json(request, { ok: true, conta: false, limite: LIMITE_CHAVES_SEM_CONTA_POR_IP, enviadas: usadas, restantes: Math.max(0, LIMITE_CHAVES_SEM_CONTA_POR_IP - usadas) });
  }
  if (path === "/data") {
    if (method !== "GET" && method !== "HEAD") return fail(request, 405, "metodo", "Método não permitido.", {});
    return json(request, { ok: true, servico: "benigma-banco-de-chaves", versao: 1 });
  }
  if (path !== "/data/chaves") return fail(request, 404, "rota", "Rota não encontrada.");
  const db = env.BENIGMA_DB;
  if (!db) return fail(request, 500, "configuracao", "O banco de dados do servidor não está configurado.");
  await ensureSchema(db);
  const ip = await hashIp(request, env);

  if (method === "GET" || method === "HEAD") {
    const raw = url.searchParams.get("nome") || "";
    const problem = nameProblem(raw);
    if (problem) return fail(request, 400, "nome", problem);
    const nome = normName(raw);
    const found = await findByName(db, nome);
    if (!found.row) return fail(request, 404, "nao-encontrada", "Não há chave com esse nome no servidor.");
    return json(request, { ok: true, chave: publicRow(found.row) });
  }

  if (method === "POST") {
    const parsed = await readJson(request);
    if (parsed.erro) return fail(request, parsed.erro === "grande" ? 413 : 400, "corpo", "Pedido inválido.");
    const body = parsed.body;
    const problem = nameProblem(body.nome);
    if (problem) return fail(request, 400, "nome", problem);
    const nome = normName(body.nome);
    const content = validateContent(body, nome);
    if (content.erro) return fail(request, 400, "conteudo", content.erro);

    let tokenNovo = null;
    let authHash;
    if (content.protegida) {
      authHash = await sha256b64("prova:" + body.prova);
    } else {
      tokenNovo = randomToken();
      authHash = await sha256b64("dono:" + tokenNovo);
    }
    const now = new Date().toISOString();
    const existing = await db.prepare("SELECT * FROM chaves WHERE nome = ?").bind(nome).first();

    if (!existing) {
      // limite de chaves novas
      const conta = await readAccount(request, env);
      if (conta.estado === "invalida") return fail(request, 401, "conta-invalida", "A confirmação da sua conta do basedisso venceu ou não é válida. Entre de novo no basedisso e tente outra vez. Nada foi guardado no servidor; a chave pode ser gerada localmente.");
      const ipHash = await hashIp(request, env);
      if (conta.estado === "ok") {
        if ((await countAccount(db, conta.contaHash)) >= LIMITE_CHAVES_POR_CONTA) {
          return fail(request, 429, "limite-conta", "Sua conta do basedisso já guardou " + LIMITE_CHAVES_POR_CONTA + " chaves no servidor, o limite por conta. Apague alguma chave sua do servidor para guardar outra. As chaves locais continuam funcionando.");
        }
      } else if ((await countIp(db, ipHash)) >= LIMITE_CHAVES_SEM_CONTA_POR_IP) {
        return fail(request, 429, "limite-sem-conta", "Sem conta do basedisso, cada conexão pode guardar no máximo " + LIMITE_CHAVES_SEM_CONTA_POR_IP + " chaves no servidor, e esse limite já foi atingido. Entre na sua conta do basedisso para guardar mais chaves no servidor. As chaves locais continuam funcionando normalmente.", { limite: LIMITE_CHAVES_SEM_CONTA_POR_IP });
      }
      try {
        await db.prepare("INSERT INTO chaves (nome, nome_busca, protegida, conteudo, autorizacao_hash, criada_em, atualizada_em, revisao) VALUES (?, ?, ?, ?, ?, ?, ?, 1)")
          .bind(nome, foldName(nome), content.protegida ? 1 : 0, content.conteudo, authHash, now, now).run();
      } catch (e) {
        // corrida: outra pessoa guardou o mesmo nome ao mesmo tempo
        const again = await db.prepare("SELECT protegida FROM chaves WHERE nome = ?").bind(nome).first();
        return fail(request, 409, "nome-em-uso", "Já existe uma chave com esse nome no servidor.", { protegida: !!(again && again.protegida) });
      }
      await db.prepare("INSERT INTO envios (nome, ip_hash, conta_hash, criado_em) VALUES (?, ?, ?, ?)")
        .bind(nome, conta.estado === "ok" ? null : ipHash, conta.estado === "ok" ? conta.contaHash : null, now).run();
      const out = { ok: true, criada: true, substituida: false, nome, protegida: content.protegida, criadaEm: now, conta: conta.estado === "ok" };
      if (conta.estado !== "ok") {
        const usadas = await countIp(db, ipHash);
        out.limiteSemConta = { limite: LIMITE_CHAVES_SEM_CONTA_POR_IP, enviadas: usadas, restantes: Math.max(0, LIMITE_CHAVES_SEM_CONTA_POR_IP - usadas) };
      }
      if (tokenNovo) out.tokenDono = tokenNovo;
      return json(request, out, 201);
    }

    if (body.substituir !== true) {
      return fail(request, 409, "nome-em-uso", "Já existe uma chave com esse nome no servidor.", { protegida: !!existing.protegida, atualizadaEm: existing.atualizada_em });
    }
    if (await tooManyFails(db, ip, nome)) return fail(request, 429, "muitas-tentativas", "Muitas tentativas erradas. Espere alguns minutos e tente de novo.");
    if (!(await authorized(existing, body))) {
      await noteFail(db, ip, nome);
      return fail(request, 403, "sem-autorizacao", existing.protegida
        ? "A senha da chave que já está no servidor não confere."
        : "Só o navegador que guardou esta chave no servidor pode substituí-la.", { protegida: !!existing.protegida });
    }
    const res = await db.prepare("UPDATE chaves SET protegida = ?, conteudo = ?, autorizacao_hash = ?, atualizada_em = ?, revisao = revisao + 1 WHERE nome = ? AND autorizacao_hash = ?")
      .bind(content.protegida ? 1 : 0, content.conteudo, authHash, now, nome, existing.autorizacao_hash).run();
    if (res && res.meta && res.meta.changes === 0) return fail(request, 409, "mudou", "A chave foi alterada por outro pedido ao mesmo tempo. Tente de novo.");
    const out = { ok: true, criada: false, substituida: true, nome, protegida: content.protegida, atualizadaEm: now };
    if (tokenNovo) out.tokenDono = tokenNovo;
    return json(request, out, 200);
  }

  if (method === "DELETE") {
    const parsed = await readJson(request);
    if (parsed.erro) return fail(request, parsed.erro === "grande" ? 413 : 400, "corpo", "Pedido inválido.");
    const body = parsed.body;
    const problem = nameProblem(body.nome);
    if (problem) return fail(request, 400, "nome", problem);
    const nome = normName(body.nome);
    const existing = await db.prepare("SELECT * FROM chaves WHERE nome = ?").bind(nome).first();
    if (!existing) return fail(request, 404, "nao-encontrada", "Não há chave com esse nome no servidor.");
    if (await tooManyFails(db, ip, nome)) return fail(request, 429, "muitas-tentativas", "Muitas tentativas erradas. Espere alguns minutos e tente de novo.");
    if (!(await authorized(existing, body))) {
      await noteFail(db, ip, nome);
      return fail(request, 403, "sem-autorizacao", existing.protegida
        ? "A senha da chave não confere."
        : "Só o navegador que guardou esta chave no servidor pode apagá-la.", { protegida: !!existing.protegida });
    }
    await db.prepare("DELETE FROM chaves WHERE nome = ? AND autorizacao_hash = ?").bind(nome, existing.autorizacao_hash).run();
    return json(request, { ok: true, apagada: true, nome });
  }

  return fail(request, 405, "metodo", "Método não permitido.");
}

export async function onRequest({ request, env }) {
  try {
    return await handle(request, env);
  } catch (err) {
    console.error("benigma /data erro", err && err.stack || err);
    return fail(request, 500, "interno", "Erro interno no servidor.");
  }
}
