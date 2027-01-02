// UmbuLab — programa da VPS: mantém os agentes a trabalhar 24 h e leva tudo ao Telegram do dono.
// Sem dependências, sem portas abertas, sem chave da IA nem do banco de dados: só fala com o site e com o Telegram.
import fs from 'node:fs';
import path from 'node:path';

const VERSION = '1.1.0';
const SITE = (process.env.SITE_URL || 'https://www.umbulab.com').replace(/\/+$/, '');
const TOKEN = process.env.WORKER_TOKEN || '';
const TG = process.env.TELEGRAM_TOKEN || '';
const LINK = process.env.LINK_CODE || '';
const TG_API = (process.env.TELEGRAM_API || 'https://api.telegram.org').replace(/\/+$/, '');
const DATA = process.env.DATA_DIR || '/data';
if (!TOKEN) { console.error('Falta a chave da VPS. Corra de novo a linha de instalação do painel.'); process.exit(1); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString(), ...a);

// ---------------------------------------------------------------- memória local
const FILE = path.join(DATA, 'state.json');
const S = { owner: null, offset: 0, notified: [], group: null, pending: {}, interview: null, version: null, mode: 'each_step', morning: '08:00', digest_day: null };
try { Object.assign(S, JSON.parse(fs.readFileSync(FILE, 'utf8'))); } catch { /* primeira vez */ }
function save() {
  S.notified = S.notified.slice(-500);
  fs.writeFileSync(`${FILE}.tmp`, JSON.stringify(S), { mode: 0o600 });
  fs.renameSync(`${FILE}.tmp`, FILE);
}
const alive = () => { try { fs.writeFileSync(path.join(DATA, 'alive'), String(Date.now())); } catch { /* disco cheio não pára o trabalho */ } };

// ---------------------------------------------------------------- site e Telegram
async function site(action, body = {}) {
  const r = await fetch(`${SITE}/api/growth-os?action=${action}`, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(75_000),
  });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j?.ok) throw Object.assign(new Error(j?.error || `O site respondeu ${r.status}.`), { status: r.status });
  return j;
}
async function tg(method, body = {}, wait = 20_000) {
  const form = body instanceof FormData;
  let j;
  try {
    const r = await fetch(`${TG_API}/bot${TG}/${method}`, { method: 'POST', headers: form ? {} : { 'content-type': 'application/json' }, body: form ? body : JSON.stringify(body), signal: AbortSignal.timeout(wait) });
    j = await r.json();
  } catch (e) { throw new Error(`Telegram sem resposta (${e.name}).`); } // nunca mostra o endereço: contém a chave do bot
  if (!j.ok) {
    if (j.error_code === 429 && !body.__again) { await sleep(((j.parameters?.retry_after || 3) + 1) * 1000); if (form) return tg(method, body, wait); return tg(method, { ...body, __again: true }, wait); }
    throw Object.assign(new Error(`Telegram: ${j.description}`), { code: j.error_code });
  }
  return j.result;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const html = (md) => esc(md).split('\n').map((l) => { const h = /^#{1,4}\s+(.*)/.exec(l); return h ? `<b>${h[1].replace(/\*\*/g, '')}</b>` : l.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/^(\s*)[-*]\s+/, '$1• '); }).join('\n');
function chunks(text, max = 3400) {
  const out = [];
  let cur = '';
  for (let line of String(text).split('\n')) {
    while (line.length > max) { if (cur) { out.push(cur); cur = ''; } out.push(line.slice(0, max)); line = line.slice(max); }
    if (cur.length + line.length + 1 > max) { out.push(cur); cur = line; } else cur = cur ? `${cur}\n${line}` : line;
  }
  if (cur.trim()) out.push(cur);
  return out;
}
/** Envia texto (em partes) para um destino; os botões vão só na última parte. */
async function say(to, text, buttons) {
  const parts = chunks(text);
  for (let i = 0; i < parts.length; i++) {
    const base = { chat_id: to.chat, ...(to.topic ? { message_thread_id: to.topic } : {}), link_preview_options: { is_disabled: true }, ...(buttons && i === parts.length - 1 ? { reply_markup: { inline_keyboard: buttons } } : {}) };
    try { await tg('sendMessage', { ...base, text: html(parts[i]), parse_mode: 'HTML' }); }
    catch (e) { if (e.code !== 400) throw e; await tg('sendMessage', { ...base, text: parts[i].replace(/\*\*/g, '') }); }
  }
}
/** Anexo de texto enviado pelo dono. O endereço contém a chave do bot, por isso nunca aparece em erros. */
async function readDoc(doc) {
  if (!/\.(md|txt|csv)$/i.test(doc.file_name || '')) throw new Error('só leio anexos de texto: .md, .txt ou .csv.');
  if ((doc.file_size || 0) > 32_000) throw new Error('o anexo é grande demais. Divida-o em partes de até 8.000 caracteres.');
  const f = await tg('getFile', { file_id: doc.file_id });
  const r = await fetch(`${TG_API}/file/bot${TG}/${f.file_path}`, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
  const t = r?.ok ? (await r.text()).trim() : '';
  if (!t) throw new Error('o anexo chegou vazio. Envie-o de novo.');
  if (t.length > 8000) throw new Error('o anexo passa de 8.000 caracteres. Divida-o em partes.');
  return `\n\n[Anexo: ${doc.file_name.replace(/[[\]\n]/g, ' ').slice(0, 100)}]\n${t}`;
}
async function file(to, name, content) {
  const f = new FormData();
  f.set('chat_id', String(to.chat));
  if (to.topic) f.set('message_thread_id', String(to.topic));
  f.set('document', new Blob([content], { type: 'text/markdown' }), name);
  await tg('sendDocument', f, 40_000);
}
/** Destino de um agente: o tópico dele no grupo ou a conversa privada com o dono. */
const place = (agent) => (S.group?.topics?.[agent] ? { chat: S.group.id, topic: S.group.topics[agent] } : S.owner ? { chat: S.owner } : null);

// ---------------------------------------------------------------- avisos
async function once(key, fn) {
  if (S.notified.includes(key)) return;
  await fn();
  S.notified.push(key);
  save();
}
async function notify(t) {
  if (!TG || !S.owner) return;
  for (const n of t.review || []) {
    await once(`v:${n.id}:${n.step}:${n.version}`, async () => {
      const to = place(n.place);
      const id = `${n.id}:${n.step}:${n.version}`;
      if (n.question) { await say(to, `**${n.title}**\n\n${n.needs[0] || n.summary}`, [[{ text: 'Responder', callback_data: `c:${id}` }, { text: 'Cancelar pedido', callback_data: `x:${id}` }]]); return; }
      const { order } = await site('worker_order', { id: n.id });
      const out = order.steps.find((s) => s.n === n.step)?.output || n.summary || '';
      const head = `**${n.agent_name}** · ${n.title}\n${n.final ? 'Revisão final pronta. Falta a sua decisão.' : `Entrega pronta: ${n.step_title}`}`;
      const needs = n.needs.length ? `\n\n**Para você confirmar**\n${n.needs.map((x) => `- ${x}`).join('\n')}` : '';
      const keys = [[{ text: '✅ Aprovar', callback_data: `a:${id}` }, { text: '✏️ Pedir ajuste', callback_data: `c:${id}` }], [{ text: 'Cancelar pedido', callback_data: `x:${id}` }]];
      if (out.length > 9000) { await file(to, `${n.step_title.replace(/[^\p{L}\p{N} -]/gu, '').slice(0, 60) || 'entrega'}.md`, out); await say(to, `${head}\n\n${n.summary || ''}${needs}`, keys); }
      else await say(to, `${head}\n\n${out}${needs}`, keys);
    });
  }
  for (const n of t.failed || []) await once(`f:${n.id}:${n.step}:${n.version}:${n.error}`, () => say(place(n.place), `**${n.title}**\nA etapa "${n.step_title}" parou: ${n.error || 'motivo desconhecido'}`, [[{ text: 'Tentar de novo', callback_data: `r:${n.id}:${n.step}:${n.version}` }, { text: 'Cancelar pedido', callback_data: `x:${n.id}:${n.step}:${n.version}` }]]));
  for (const n of t.finished || []) await once(`d:${n.id}`, async () => {
    const { order } = await site('worker_order', { id: n.id });
    const out = [...order.steps].reverse().find((s) => s.output && s.who !== 'ul-auditoria')?.output || '';
    const to = place(n.place);
    if (out.length > 9000) { await file(to, `${n.title.replace(/[^\p{L}\p{N} -]/gu, '').slice(0, 60) || 'entrega'}.md`, out); await say(to, `**${n.title}**\nConcluído em automático.`); } else await say(to, `**${n.title}**\nConcluído em automático.\n\n${out}`);
  });
  for (const n of t.answers || []) if (n.source !== 'panel') await once(`r:${n.id}`, () => say(place('s01'), n.reply));
}

const money = (c, cur) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: cur }).format(c / 100);
async function digest(to, title) {
  const d = await site('worker_digest');
  const list = (name, a) => (a.length ? `\n\n**${name}**\n${a.slice(0, 10).map((x) => `- ${x}`).join('\n')}` : '');
  await say(to, `**${title}**${d.paused ? '\nA IA está em pausa geral.' : ''}${list('À espera da sua decisão', d.waiting)}${list('Precisa de atenção', d.failed)}${list('Em andamento', d.working)}${list('Concluído nas últimas 24 horas', d.done)}${d.waiting.length + d.failed.length + d.working.length + d.done.length ? '' : '\n\nTudo em dia. Mande um pedido quando quiser.'}\n\nGasto de IA em 24 horas: ${money(d.spent_cents, d.currency)} de ${money(d.daily_cap_cents, d.currency)}`);
}
async function morning(timeZone) {
  if (!S.owner || !S.morning) return;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(Date.now()).map((x) => [x.type, x.value]));
  const day = `${p.year}-${p.month}-${p.day}`, m = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)), late = m(`${p.hour}:${p.minute}`) - m(S.morning);
  if (S.digest_day === day || late < 0 || late > 180) return;
  await digest(place('s01'), 'Bom dia! Resumo da equipe');
  S.digest_day = day;
  save();
}

// ---------------------------------------------------------------- conversa
const HELP = ['**Como falar com a equipe**', 'Escreva o que precisa, como numa conversa. O Diretor responde ou chama os agentes.', 'Para ir direto a um setor ou agente, comece por @: "@back-end desenha a API" ou "@iris cria a cena".', 'Para ensinar: "cria uma skill para…" ou "lembra que…". Pode anexar um .md ou .txt.', '', '/empresa: apresentar a empresa, uma pergunta de cada vez', '/nova: começar uma conversa nova', '/resumo: o que está feito, em andamento e à sua espera', '/equipe: o que cada setor está fazendo', '/modo: aprovar cada etapa, só o final ou automático', '/manha 08:00: hora do resumo diário (ou /manha desligar)', '/grupo: criar um tópico para cada setor (dentro de um grupo com Tópicos)', '/esquecer: sair de uma resposta que começou', '/parar: pausar toda a IA'].join('\n');
// Um tópico por setor. Os nomes são os de src/pages/admin/growth-os/office/agentsMeta.ts.
const TOPICS = [['s01', 'Diretor'], ['s02', 'Inteligência e Comercial'], ['s03', 'Marketing e SEO'], ['s04', 'Redação multilíngue'], ['s05', 'Direção criativa'], ['sala', 'Designer de Criação'], ['s06', 'Canais B2C e B2B'], ['s07', 'Finanças e governança'], ['s08', 'Back-end'], ['s09', 'Front-end'], ['s10', 'Segurança'], ['s11', 'Aplicativos móveis'], ['s12', 'Vídeo e redes sociais'], ['s13', 'Servidores']];

// As mesmas perguntas estão em src/pages/admin/growth-os/office/officeApi.ts.
const QUESTIONS = [['company', 'Como se chama a empresa e o que ela é, numa frase?'], ['offer', 'O que vende, e a partir de que preço?'], ['audience', 'Quem são os clientes que quer atrair? Ramo, tamanho e cidades.'], ['tone', 'Como a marca deve falar com o cliente?'], ['avoid', 'Que palavras ou promessas a equipe nunca deve usar?'], ['rules', 'Que regras valem sempre? Descontos, prazos, o que precisa passar por você.']];
const MODES = { each_step: 'A partir de agora, mostro cada etapa para aprovar.', final_only: 'A partir de agora, a equipe trabalha sozinha e mostro só o final.', auto: 'A partir de agora, pesquisas e análises terminam sozinhas. Textos, artes e campanhas esperam a sua revisão. Nada é publicado nem enviado a clientes.' };
const ask = (to, i) => say(to, `**${i + 1} de ${QUESTIONS.length}.** ${QUESTIONS[i][1]}`, [[{ text: 'Pular', callback_data: `q:${i}` }, { text: 'Parar', callback_data: 'q:fim' }]]);
async function nextQuestion(to, i) {
  S.interview = i < QUESTIONS.length ? { key: `${to.chat}:${to.topic || 0}`, i } : null;
  save();
  return S.interview ? ask(to, i) : say(to, 'Obrigado. A equipe já trabalha com estes dados. Pode mudá-los em Empresa, no painel.');
}

async function makeGroup(msg, here) {
  if (!msg.chat.is_forum) return say(here, 'Envie /grupo dentro de um grupo com os Tópicos ativados (Editar grupo > Tópicos).');
  const me = await tg('getMe');
  const m = await tg('getChatMember', { chat_id: msg.chat.id, user_id: me.id });
  if (!m.can_manage_topics) return say(here, 'Preciso de ser administrador com a permissão "Gerenciar tópicos". Ajuste e envie /grupo de novo.');
  if (S.group?.id !== msg.chat.id) S.group = { id: msg.chat.id, topics: {} };
  for (const [key, name] of TOPICS) {
    if (S.group.topics[key]) continue;
    S.group.topics[key] = (await tg('createForumTopic', { chat_id: msg.chat.id, name })).message_thread_id;
    save();
    await say(place(key), key === 's01' ? 'Aqui fala com o Diretor. Peça qualquer coisa e ele divide o trabalho pelos setores.' : 'Neste tópico fala direto com este setor: os agentes dele dividem o trabalho. Nada sai sem a sua aprovação.');
  }
  return say(here, 'Pronto. Cada setor tem o seu tópico.');
}

async function onMessage(msg) {
  const text = (msg.text || msg.caption || '').trim();
  const from = msg.from?.id;
  const priv = msg.chat.type === 'private';
  const here = { chat: msg.chat.id, topic: msg.is_topic_message ? msg.message_thread_id : undefined };
  // Só o dono manda. A ligação é feita uma vez, com o código mostrado no terminal da VPS.
  if (!S.owner) {
    if (priv && LINK && text === `/start ${LINK}`) { S.owner = from; save(); log('dono ligado'); await say(here, 'Ligado! Sou o Diretor da sua equipe de agentes UmbuLab, a trabalhar 24 horas na sua VPS.\n\nPara começar bem, envie /empresa: faço seis perguntas curtas sobre o seu negócio. Ou diga já o que precisa.\n\nEnvie /ajuda para ver os comandos.'); }
    return;
  }
  if (from !== S.owner) return;
  const [cmd, ...args] = text.split(/\s+/);
  const c = cmd.startsWith('/') ? cmd.toLowerCase().replace(/@.*$/, '') : '';
  // Num grupo que não é o da equipe, só responde a /grupo.
  if (!priv && S.group?.id !== msg.chat.id && c !== '/grupo') return;
  if (msg.voice || msg.audio) return say(here, 'Ainda não ouço áudios. Use o microfone do teclado para ditar o texto.');
  if (!text && !msg.document) return;
  const key = `${here.chat}:${here.topic || 0}`;
  const sectorHere = () => { const a = S.group?.id === here.chat ? Object.entries(S.group.topics).find(([, t]) => t === here.topic)?.[0] : null; return a && a !== 's01' ? a : undefined; };
  if (c === '/start' || c === '/ajuda' || c === '/help') return say(here, HELP);
  if (c === '/grupo') return makeGroup(msg, here);
  if (c === '/resumo') return digest(here, 'Resumo da equipe');
  if (c === '/equipe') { const d = await site('worker_digest'); return say(here, `**Equipe**\n${d.sectors.map((x) => `- **${x.name}**: ${x.busy.length ? x.busy.join('; ') : x.paused ? 'em pausa' : `${x.agents} ${x.agents === 1 ? 'disponível' : 'disponíveis'}`}`).join('\n')}`); }
  if (c === '/empresa') return nextQuestion(here, 0);
  if (c === '/nova') { await site('worker_new_chat', { agent: sectorHere() }); return say(here, 'Conversa nova. O que a equipe aprendeu continua guardado.'); }
  if (c === '/modo') { const names = Object.keys(MODES); S.mode = names[(names.indexOf(S.mode) + 1) % names.length]; save(); return say(here, MODES[S.mode]); }
  if (c === '/manha') {
    if (/^([01]\d|2[0-3]):[0-5]\d$/.test(args[0] || '')) S.morning = args[0]; else if (/^(desligar|off)$/i.test(args[0] || '')) S.morning = null; else return say(here, 'Escreva, por exemplo, /manha 08:00 ou /manha desligar.');
    save();
    return say(here, S.morning ? `Resumo diário às ${S.morning}.` : 'Resumo diário desligado.');
  }
  if (c === '/esquecer') { delete S.pending[key]; save(); return say(here, 'Certo, esquecido.'); }
  if (c === '/parar') return say(here, 'Parar toda a IA agora? Para voltar a ligar, use o painel da UmbuLab.', [[{ text: 'Sim, parar', callback_data: 'p' }]]);
  if (c) return say(here, 'Não conheço esse comando. Envie /ajuda.');

  const p = S.pending[key];
  if (!p && S.interview?.key === key && !msg.document) {
    const { i } = S.interview;
    await site('worker_brief', { field: QUESTIONS[i][0], value: text });
    return nextQuestion(here, i + 1);
  }
  if (p) {
    await site('worker_decide', { ...p, decision: 'changes', feedback: text });
    delete S.pending[key];
    save();
    wake();
    return say(here, 'Recebido. Já estou a tratar disso.');
  }
  const body = msg.document ? `${text || 'Leia o anexo e diga-me o que fazer com ele.'}${await readDoc(msg.document)}` : text;
  await site('worker_message', { text: body, mode: S.mode, target: sectorHere(), dedupe: `${here.chat}:${msg.message_id}` });
  wake();
  return say(here, S.mode === 'auto' ? 'Pedido recebido. Volto quando estiver pronto.' : 'Pedido recebido. Volto com o resultado para você aprovar.');
}

async function onButton(q) {
  const answer = (text) => tg('answerCallbackQuery', { callback_query_id: q.id, text }).catch(() => {});
  if (!S.owner || q.from.id !== S.owner || !q.message) return answer();
  const here = { chat: q.message.chat.id, topic: q.message.is_topic_message ? q.message.message_thread_id : undefined };
  const clear = () => tg('editMessageReplyMarkup', { chat_id: here.chat, message_id: q.message.message_id, reply_markup: { inline_keyboard: [] } }).catch(() => {});
  if (q.data === 'p') { await site('worker_pause'); await answer('IA parada'); await clear(); return say(here, 'Toda a IA está parada. Volte a ligar no painel quando quiser.'); }
  if (q.data.startsWith('q:')) {
    await answer();
    await clear();
    const i = Number(q.data.slice(2));
    if (Number.isInteger(i) && S.interview?.i === i) return nextQuestion(here, i + 1);
    if (q.data === 'q:fim') { S.interview = null; save(); return say(here, 'Certo. Para continuar depois, envie /empresa.'); }
    return undefined;
  }
  const [op, id, step, version] = String(q.data).split(':');
  const ref = { id, step: Number(step), version: Number(version) };
  if (op === 'c') { S.pending[`${here.chat}:${here.topic || 0}`] = ref; save(); await answer(); return say(here, 'Escreva a sua resposta ou o que quer mudar. Para desistir, envie /esquecer.'); }
  const decision = { a: 'approve', x: 'cancel', r: 'retry' }[op];
  if (!decision) return answer();
  try {
    const { order } = await site('worker_decide', { ...ref, decision });
    await answer(decision === 'approve' ? 'Aprovado' : decision === 'cancel' ? 'Cancelado' : 'A tentar de novo');
    await clear();
    wake();
    if (order.status === 'completed') await say(here, `**${order.title}** está concluído. Tudo fica guardado na planta dos agentes.`);
  } catch (e) {
    if (e.status === 409) await clear();
    await answer(e.message.slice(0, 190));
  }
}

// ---------------------------------------------------------------- ciclos
let wakeUp = () => {};
const wake = () => wakeUp();
async function workLoop() {
  let errors = 0, warned = false;
  for (;;) {
    let wait = 12_000;
    try {
      const t = await site('worker_tick', { version: VERSION, telegram: Boolean(TG && S.owner) });
      if (errors) log('ligação ao site recuperada');
      errors = 0; warned = false; wait = t.next_ms;
      if (S.version !== VERSION) { const old = S.version; S.version = VERSION; save(); if (old && S.owner) await say(place('s01'), `Atualizei-me para a versão ${VERSION}. Está tudo como deixou.`).catch(() => {}); }
      if (t.did === 'step') log('etapa concluída por', t.agent);
      if (t.did === 'failed') log('etapa falhou:', t.message);
      if (t.did === 'daily_cap') await once(`cap:${new Date().toISOString().slice(0, 10)}`, async () => { if (S.owner) await say(place('s01'), t.message); });
      await notify(t);
      await morning(t.timezone);
      alive();
    } catch (e) {
      errors++;
      wait = e.status === 401 ? 300_000 : Math.min(120_000, 5_000 * 2 ** Math.min(errors, 5));
      if (errors === 1 || errors % 20 === 0) log('sem trabalho agora:', e.message);
      if (e.status === 401) { alive(); if (!warned && S.owner) { warned = true; await say({ chat: S.owner }, 'A ligação desta VPS foi desligada no painel. Para voltar a ligar, crie uma nova linha de instalação em Planta dos agentes > VPS.').catch(() => {}); } }
    }
    await Promise.race([sleep(wait), new Promise((r) => { wakeUp = r; })]);
  }
}
async function chatLoop() {
  if (!TG) return log('Telegram por ligar: escreva "umbulab telegram" no terminal.');
  tg('setMyCommands', { commands: [['resumo', 'O que está feito e à sua espera'], ['equipe', 'O que cada setor está fazendo'], ['empresa', 'Apresentar a empresa'], ['nova', 'Começar uma conversa nova'], ['modo', 'Etapa a etapa, só o final ou automático'], ['grupo', 'Um tópico para cada agente'], ['ajuda', 'Como funciona'], ['parar', 'Pausar toda a IA']].map(([command, description]) => ({ command, description })) }).catch(() => {});
  let errors = 0;
  for (;;) {
    try {
      const ups = await tg('getUpdates', { offset: S.offset, timeout: 25, allowed_updates: ['message', 'callback_query'] }, 40_000);
      errors = 0;
      for (const u of ups) {
        try { if (u.message) await onMessage(u.message); else if (u.callback_query) await onButton(u.callback_query); }
        catch (e) { log('mensagem com erro:', e.message); const m = u.message || u.callback_query?.message; if (S.owner && (u.message || u.callback_query).from?.id === S.owner && m) await say({ chat: m.chat.id, topic: m.is_topic_message ? m.message_thread_id : undefined }, `Não consegui: ${e.message}`).catch(() => {}); }
        S.offset = u.update_id + 1;
        save();
      }
    } catch (e) {
      errors++;
      if (errors === 1 || errors % 20 === 0) log(e.code === 409 ? 'Outro programa está a usar este bot. Use um bot só para a UmbuLab.' : e.message);
      await sleep(Math.min(60_000, 3_000 * 2 ** Math.min(errors, 5)));
    }
  }
}
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => process.exit(0));
process.on('unhandledRejection', (e) => log('erro:', e?.message));
log(`UmbuLab agentes ${VERSION} ligado a ${SITE}`);
void chatLoop();
void workLoop();
