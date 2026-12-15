"use strict";
const KEY = "engenheiro_acc_v1";
const PADRAO = { sessoes: [], atual: null, alvo: { min: 27.0, max: 27.5 } };

/* ---------- armazenamento ---------- */
function carregar() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    return d ? Object.assign({}, PADRAO, d) : structuredClone(PADRAO);
  } catch (e) { return structuredClone(PADRAO); }
}
function salvar() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* sem armazenamento */ }
}
let db = carregar();

/* ---------- utilitários ---------- */
const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function paraMs(txt) {
  if (!txt) return null;
  const m = String(txt).trim().replace(",", ".").match(/^(?:(\d+):)?(\d{1,2})(?:\.(\d{1,3}))?$/);
  if (!m) return NaN;
  const min = Number(m[1] || 0), seg = Number(m[2]), ms = Number((m[3] || "0").padEnd(3, "0"));
  return (min * 60 + seg) * 1000 + ms;
}
function fmt(ms) {
  if (ms == null || isNaN(ms)) return "--:--.---";
  const neg = ms < 0; ms = Math.abs(Math.round(ms));
  const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000), r = ms % 1000;
  return (neg ? "-" : "") + m + ":" + String(s).padStart(2, "0") + "." + String(r).padStart(3, "0");
}
const fmtS = (ms) => (ms / 1000).toFixed(3) + " s";
const media = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const desvio = (a) => { const m = media(a); return Math.sqrt(media(a.map((x) => (x - m) ** 2))); };
const sessaoAtual = () => db.sessoes.find((s) => s.id === db.atual) || null;

/* ---------- abas ---------- */
function irPara(nome) {
  document.querySelectorAll(".aba").forEach((a) => a.classList.toggle("ativa", a.id === "tab-" + nome));
  document.querySelectorAll(".abas button").forEach((b) => b.classList.toggle("ativa", b.dataset.aba === nome));
  if (nome === "analise") renderAnalise();
  window.scrollTo(0, 0);
}
document.querySelectorAll(".abas button").forEach((b) => b.addEventListener("click", () => irPara(b.dataset.aba)));
$("#btnNova").addEventListener("click", () => { irPara("sessao"); document.querySelector("#formSessao input").focus(); });

/* ---------- sessões ---------- */
$("#formSessao").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const s = {
    id: Date.now(), data: new Date().toISOString(),
    pista: f.get("pista").trim(), carro: f.get("carro").trim(),
    clima: f.get("clima"), tpista: f.get("tpista"), tipo: f.get("tipo"), voltas: []
  };
  db.sessoes.unshift(s); db.atual = s.id; salvar();
  e.target.reset(); renderTudo(); irPara("voltas");
});

function renderSessoes() {
  const ul = $("#listaSessoes"); ul.innerHTML = "";
  $("#vazioSessoes").style.display = db.sessoes.length ? "none" : "block";
  db.sessoes.forEach((s) => {
    const li = document.createElement("li");
    const validas = s.voltas.filter((v) => v.valida).map((v) => v.ms);
    const melhor = validas.length ? Math.min(...validas) : null;
    li.innerHTML = `<div class="info"><div class="t ${s.id === db.atual ? "best" : ""}">${esc(s.pista)}</div>
      <div class="m">${esc(s.carro)} - ${esc(s.tipo)} - ${esc(s.clima)} - ${new Date(s.data).toLocaleDateString("pt-BR")}</div>
      <div class="m">${s.voltas.length} voltas${melhor ? " - melhor " + fmt(melhor) : ""}</div></div>
      <button class="mini" data-abrir="${s.id}">Abrir</button><button class="mini" data-del="${s.id}">Excluir</button>`;
    ul.appendChild(li);
  });
}
$("#listaSessoes").addEventListener("click", (e) => {
  const a = e.target.dataset.abrir, d = e.target.dataset.del;
  if (a) { db.atual = Number(a); salvar(); renderTudo(); irPara("analise"); }
  if (d && confirm("Excluir esta sessão e todas as voltas dela?")) {
    db.sessoes = db.sessoes.filter((s) => s.id !== Number(d));
    if (db.atual === Number(d)) db.atual = db.sessoes[0]?.id ?? null;
    salvar(); renderTudo();
  }
});

/* ---------- pressão alvo ---------- */
function ligarAlvo() {
  $("#pmin").value = db.alvo.min; $("#pmax").value = db.alvo.max;
  ["#pmin", "#pmax"].forEach((id) => $(id).addEventListener("change", () => {
    const a = parseFloat($("#pmin").value), b = parseFloat($("#pmax").value);
    if (!isNaN(a) && !isNaN(b) && a < b) { db.alvo = { min: a, max: b }; salvar(); }
  }));
}

/* ---------- voltas ---------- */
$("#formVolta").addEventListener("submit", (e) => {
  e.preventDefault();
  const s = sessaoAtual();
  if (!s) { alert("Inicie uma sessão antes de registrar voltas."); irPara("sessao"); return; }
  const f = new FormData(e.target);
  const ms = paraMs(f.get("tempo"));
  if (!ms || isNaN(ms)) { alert("Tempo inválido. Use o formato 1:45.321"); return; }
  const setor = (n) => { const v = paraMs(f.get(n)); return v && !isNaN(v) ? v : null; };
  const num = (n) => { const v = parseFloat(f.get(n)); return isNaN(v) ? null : v; };
  s.voltas.push({
    n: s.voltas.length + 1, ms, s: [setor("s1"), setor("s2"), setor("s3")],
    p: { fl: num("fl"), fr: num("fr"), rl: num("rl"), rr: num("rr") },
    fuel: num("fuel"), valida: f.get("valida") === "on", nota: (f.get("nota") || "").trim()
  });
  salvar(); e.target.reset(); e.target.valida.checked = true;
  renderTudo();
});

function renderVoltas() {
  const s = sessaoAtual(), ul = $("#listaVoltas"); ul.innerHTML = "";
  $("#vazioVoltas").style.display = s && s.voltas.length ? "none" : "block";
  if (!s) return;
  const validas = s.voltas.filter((v) => v.valida).map((v) => v.ms);
  const melhor = validas.length ? Math.min(...validas) : null;
  let pb = Infinity;
  const marca = s.voltas.map((v) => { // melhor pessoal progressivo
    const eh = v.valida && v.ms < pb; if (eh) pb = v.ms; return eh;
  });
  [...s.voltas].reverse().forEach((v) => {
    const i = v.n - 1;
    let cls = !v.valida ? "inv" : v.ms === melhor ? "best" : marca[i] ? "pb" : v.ms > melhor * 1.03 ? "slow" : "";
    const li = document.createElement("li");
    li.innerHTML = `<div class="info"><div class="t ${cls}">V${v.n}  ${fmt(v.ms)}</div>
      <div class="m">${v.s.every((x) => x) ? v.s.map(fmt).join(" | ") : ""}${v.nota ? " - " + esc(v.nota) : ""}</div></div>
      <button class="mini" data-vdel="${v.n}">Excluir</button>`;
    ul.appendChild(li);
  });
}
$("#listaVoltas").addEventListener("click", (e) => {
  const n = e.target.dataset.vdel, s = sessaoAtual();
  if (n && s && confirm("Excluir esta volta?")) {
    s.voltas = s.voltas.filter((v) => v.n !== Number(n)).map((v, i) => ({ ...v, n: i + 1 }));
    salvar(); renderTudo();
  }
});

/* ---------- análise ---------- */
function analisar(s) {
  const validas = s.voltas.filter((v) => v.valida);
  if (!validas.length) return null;
  const melhor = Math.min(...validas.map((v) => v.ms));
  const limpas = validas.filter((v) => v.ms <= melhor * 1.07);
  const tempos = limpas.map((v) => v.ms);
  const comSetores = validas.filter((v) => v.s.every((x) => x));
  let teorica = null, setorFraco = null;
  if (comSetores.length) {
    const melhores = [0, 1, 2].map((i) => Math.min(...comSetores.map((v) => v.s[i])));
    teorica = melhores.reduce((a, b) => a + b, 0);
    if (comSetores.length >= 3) {
      const dv = [0, 1, 2].map((i) => desvio(comSetores.map((v) => v.s[i])));
      setorFraco = dv.indexOf(Math.max(...dv)) + 1;
    }
  }
  const consumos = validas.map((v) => v.fuel).filter((x) => x != null);
  const pneus = {};
  ["fl", "fr", "rl", "rr"].forEach((k) => {
    const a = validas.map((v) => v.p[k]).filter((x) => x != null);
    pneus[k] = a.length ? media(a) : null;
  });
  return { melhor, tempos, media: media(tempos), desvio: tempos.length > 1 ? desvio(tempos) : null,
    teorica, setorFraco, consumo: consumos.length ? media(consumos) : null, pneus, nValidas: validas.length };
}

function renderAnalise() {
  const s = sessaoAtual();
  $("#subtitulo").textContent = s ? `${s.pista} - ${s.carro}` : "Nenhuma sessão ativa";
  const a = s ? analisar(s) : null;
  const vazio = () => ["#melhor", "#media", "#consist", "#nvalidas", "#consumo"].forEach((i) => ($(i).textContent = i === "#melhor" ? "--:--.---" : "--"));
  if (!a) { vazio(); $("#teorica").textContent = ""; $("#pneus").innerHTML = ""; $("#dicas").innerHTML = '<li>Registre ao menos uma volta válida para receber recados.</li>'; desenharGrafico(s, null); return; }

  $("#melhor").textContent = fmt(a.melhor);
  $("#teorica").textContent = a.teorica ? `Volta ideal pelos melhores setores: ${fmt(a.teorica)} (${fmtS(a.melhor - a.teorica)} a ganhar)` : "Informe os 3 setores para ver a volta ideal.";
  $("#media").textContent = fmt(a.media);
  $("#consist").textContent = a.desvio != null ? "+/- " + fmtS(a.desvio) : "--";
  $("#nvalidas").textContent = `${a.nValidas} de ${s.voltas.length}`;
  $("#consumo").textContent = a.consumo != null ? a.consumo.toFixed(2) + " L" : "--";

  const nomes = { fl: "Diant. esq.", fr: "Diant. dir.", rl: "Tras. esq.", rr: "Tras. dir." };
  const { min, max } = db.alvo; const dicas = [];
  $("#pneus").innerHTML = Object.keys(nomes).map((k) => {
    const v = a.pneus[k]; if (v == null) return `<div class="pneu"><span class="m">${nomes[k]}</span><b>--</b></div>`;
    const cls = v > max ? "alto" : v < min ? "baixo" : "ok";
    if (cls === "alto") dicas.push(`Pneu ${nomes[k]} em média ${v.toFixed(1)} psi, acima do alvo (${min}-${max}). Reduza a pressão a frio desse pneu em cerca de ${(v - max).toFixed(1)} psi.`);
    if (cls === "baixo") dicas.push(`Pneu ${nomes[k]} em média ${v.toFixed(1)} psi, abaixo do alvo (${min}-${max}). Aumente a pressão a frio em cerca de ${(min - v).toFixed(1)} psi.`);
    return `<div class="pneu ${cls}"><span class="m">${nomes[k]}</span><b>${v.toFixed(1)} psi</b></div>`;
  }).join("");

  if (a.desvio != null) {
    if (a.desvio > 700) dicas.unshift(`Suas voltas variam ${fmtS(a.desvio)} em média. Antes de buscar tempo, busque repetir: escolha pontos de frenagem fixos e respeite-os por 5 voltas seguidas.`);
    else if (a.desvio < 350 && a.nValidas >= 5) dicas.unshift("Ritmo bem consistente. Agora é hora de atacar tempo: avance um pouco o ponto de frenagem na curva em que você mais perde.");
  }
  if (a.setorFraco) dicas.push(`O setor ${a.setorFraco} é o que mais varia entre as voltas. Foque seu treino nele.`);
  if (a.teorica && a.melhor - a.teorica > 300) dicas.push(`Sua volta ideal está ${fmtS(a.melhor - a.teorica)} abaixo da sua melhor. Você já fez setores mais rápidos, falta juntá-los numa volta só.`);
  const invalidas = s.voltas.length - a.nValidas;
  if (invalidas / s.voltas.length > 0.25) dicas.push(`${invalidas} de ${s.voltas.length} voltas inválidas. Limites de pista estão custando tempo: reduza a agressividade nas zebras.`);
  const notas = s.voltas.filter((v) => v.nota).slice(-3).map((v) => `V${v.n}: ${esc(v.nota)}`);
  if (notas.length) dicas.push("Suas últimas anotações: " + notas.join(" | "));
  $("#dicas").innerHTML = (dicas.length ? dicas : ["Sem alertas por enquanto. Continue registrando voltas."]).map((d) => `<li>${d}</li>`).join("");
  desenharGrafico(s, a);
}

function desenharGrafico(s, a) {
  const c = $("#grafico"), g = c.getContext("2d"), W = c.width, H = c.height;
  g.clearRect(0, 0, W, H);
  if (!s || !a || s.voltas.length < 1) { g.fillStyle = "#9db0bf"; g.font = "16px sans-serif"; g.fillText("O gráfico aparece quando houver voltas.", 20, H / 2); return; }
  const pts = s.voltas.filter((v) => v.valida && v.ms <= a.melhor * 1.07);
  if (!pts.length) return;
  const min = a.melhor, max = Math.max(...pts.map((v) => v.ms));
  const L = 56, R = 16, T = 16, B = 28, w = W - L - R, h = H - T - B;
  const y = (ms) => T + (max === min ? h / 2 : ((ms - min) / (max - min)) * h);
  const x = (i) => L + (pts.length === 1 ? w / 2 : (i / (pts.length - 1)) * w);
  g.strokeStyle = "#2f475c"; g.lineWidth = 1; g.fillStyle = "#9db0bf"; g.font = "13px sans-serif";
  for (let i = 0; i <= 3; i++) {
    const v = min + ((max - min) * i) / 3, yy = y(v);
    g.beginPath(); g.moveTo(L, yy); g.lineTo(W - R, yy); g.stroke(); g.fillText(fmt(v), 4, yy + 4);
  }
  g.strokeStyle = "#b15cff"; g.setLineDash([6, 4]); g.beginPath(); g.moveTo(L, y(min)); g.lineTo(W - R, y(min)); g.stroke(); g.setLineDash([]);
  g.strokeStyle = "#e8eef3"; g.lineWidth = 2; g.beginPath();
  pts.forEach((v, i) => (i ? g.lineTo(x(i), y(v.ms)) : g.moveTo(x(i), y(v.ms)))); g.stroke();
  pts.forEach((v, i) => { g.fillStyle = v.ms === min ? "#b15cff" : "#3ddc84"; g.beginPath(); g.arc(x(i), y(v.ms), 5, 0, 7); g.fill();
    g.fillStyle = "#9db0bf"; g.fillText("V" + v.n, x(i) - 8, H - 8); });
}

/* ---------- CSV ---------- */
$("#btnCsv").addEventListener("click", () => {
  const s = sessaoAtual(); if (!s || !s.voltas.length) { alert("Sem voltas para exportar."); return; }
  const linhas = [["volta", "tempo", "s1", "s2", "s3", "valida", "pDE", "pDD", "pTE", "pTD", "consumo", "nota"].join(";")];
  s.voltas.forEach((v) => linhas.push([v.n, fmt(v.ms), ...v.s.map((x) => (x ? fmt(x) : "")), v.valida ? "sim" : "nao",
    v.p.fl ?? "", v.p.fr ?? "", v.p.rl ?? "", v.p.rr ?? "", v.fuel ?? "", '"' + v.nota.replace(/"/g, '""') + '"'].join(";")));
  const blob = new Blob(["\ufeff" + linhas.join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
  a.download = `${s.pista}-${s.carro}.csv`.replace(/\s+/g, "_"); a.click();
});

/* ---------- início ---------- */
function renderTudo() { renderSessoes(); renderVoltas(); renderAnalise(); }
ligarAlvo(); renderTudo();
if (db.atual) irPara("voltas");