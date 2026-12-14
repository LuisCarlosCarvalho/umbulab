/**
 * Ações /api/growth-os?action=email_* (E-mail marketing). Admin humano para tudo o que altera dados;
 * a remoção (email_unsubscribe) é pública e assinada.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { decryptIntegrationSecret, encryptIntegrationSecret, maskSecretKey } from './vault.js';
import { externalSideEffectsAllowed, getServerDeployEnvironment } from '../_utils/environmentGuard.js';
import {
  buildLeadEmail,
  buildUnsubscribeUrl,
  decodeUnsubscribeEmail,
  enrichContactsFromWebsite,
  escapeHtml,
  normalizeEmail,
  renderEmail,
  sendViaResend,
  verifyUnsubscribeToken,
  type EmailSettings,
} from './emailMarketing.js';
import { classifyWebsite } from './b2bProspecting.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;
type Auth = { actorType: string; email?: string | null; userId?: string | null };

const MSG_COLS =
  'id, code, mode, opportunity_id, batch_id, to_email, to_name, company_name, sector_key, language, subject, body_format, body, generated_by_agent, generation, approval_status, send_status, approved_by, approved_at, review_note, provider, provider_message_id, sent_at, attempts, last_error, created_by, created_at, updated_at';

class EmailError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}

function publicOrigin(req: VercelRequest): string {
  if (process.env.EMAIL_PUBLIC_ORIGIN) return process.env.EMAIL_PUBLIC_ORIGIN;
  if (getServerDeployEnvironment() === 'production') return 'https://www.umbulab.com';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:5173');
  const proto = String(req.headers['x-forwarded-proto'] || (/^(localhost|127\.0\.0\.1)/.test(host) ? 'https' : 'https'));
  return `${proto}://${host}`;
}

async function loadSettings(db: Db): Promise<EmailSettings> {
  // select('*') para continuar a funcionar se a coluna postal_address_br ainda não existir.
  const { data } = await db.from('ai_email_settings').select('*').eq('id', 'global').maybeSingle();
  return {
    from_name: data?.from_name || 'UmbuLab',
    from_email: data?.from_email || null,
    reply_to: data?.reply_to || null,
    postal_address: data?.postal_address || null,
    postal_address_br: data?.postal_address_br || null,
    daily_limit: Number(data?.daily_limit || 30),
  };
}

/** Chave Resend: cofre das Integrações primeiro, depois RESEND_API_KEY do servidor. */
async function resendKey(db: Db): Promise<string | null> {
  const { data } = await db.from('ai_integration_secrets').select('encrypted_secret_payload').eq('provider_key', 'resend').maybeSingle();
  if (data?.encrypted_secret_payload) {
    try {
      const k = decryptIntegrationSecret(data.encrypted_secret_payload).trim();
      if (k) return k;
    } catch {
      /* chave mestra mudou: tenta a variável do servidor */
    }
  }
  return process.env.RESEND_API_KEY?.trim() || null;
}

/** Valida uma chave na Resend sem enviar nada: GET /domains. Uma chave só de envio responde 401 "restricted_api_key" (válida). */
async function checkResendKey(key: string): Promise<{ valid: boolean; restricted: boolean; domain_status: string | null; message: string }> {
  try {
    const resp = await fetch('https://api.resend.com/domains', { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10_000) });
    const json = (await resp.json().catch(() => ({}))) as { name?: string; message?: string; data?: Array<{ name: string; status: string }> };
    if (resp.ok) {
      const d = (json.data || []).find((x) => x.name === 'umbulab.com' || x.name.endsWith('.umbulab.com'));
      return { valid: true, restricted: false, domain_status: d?.status || null, message: d ? `Chave válida. Domínio ${d.name}: ${d.status}.` : 'Chave válida, mas o domínio umbulab.com não aparece nesta conta da Resend.' };
    }
    if (resp.status === 401 && /restricted/i.test(String(json.name || json.message || ''))) {
      return { valid: true, restricted: true, domain_status: null, message: 'Chave válida (só de envio).' };
    }
    return { valid: false, restricted: false, domain_status: null, message: `A Resend recusou a chave (HTTP ${resp.status}: ${String(json.message || json.name || 'erro').slice(0, 160)}).` };
  } catch (err) {
    return { valid: false, restricted: false, domain_status: null, message: `Sem resposta da Resend: ${err instanceof Error ? err.message : String(err)}` };
  }
}

async function sentToday(db: Db): Promise<number> {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const { count } = await db.from('ai_email_messages').select('id', { count: 'exact', head: true }).eq('send_status', 'sent').gte('sent_at', start.toISOString());
  return count || 0;
}

function nextCode(): string {
  return `EML-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
}

function withPreview(row: Record<string, any>, settings: EmailSettings, origin: string) {
  const r = renderEmail({
    subject: row.subject,
    body_format: row.body_format,
    body: row.body,
    language: row.language,
    to_email: row.to_email,
    settings,
    unsubscribe_url: buildUnsubscribeUrl(origin, row.to_email),
    mode: row.mode,
  });
  return { ...row, preview_html: r.html };
}

function leadView(row: Record<string, any>, suppressed: Set<string>, lastByOpp: Map<string, Record<string, any>>) {
  const s = (row.raw_signals || {}) as Record<string, any>;
  const email = normalizeEmail(s.email);
  const last = lastByOpp.get(row.id) || null;
  return {
    id: row.id,
    name: String(s.name || row.title),
    sector_key: s.sector_key || null,
    category: s.category || null,
    city: s.city || null,
    country: s.country || null,
    website: s.website || null,
    website_kind: s.website_kind || classifyWebsite(s.website || null),
    phone: s.phone || null,
    email,
    emails_found: Array.isArray(s.contacts?.emails) ? s.contacts.emails : email ? [email] : [],
    contact_name: s.contacts?.contact_name || null,
    contact_role: s.contacts?.contact_role || null,
    contact_source: s.contacts?.source || (email ? 'Fonte pública da pesquisa' : null),
    enrichment: s.contacts?.enrichment || null,
    score: row.potential_score,
    status: row.status,
    suppressed: email ? suppressed.has(email) : false,
    last_message: last ? { id: last.id, code: last.code, approval_status: last.approval_status, send_status: last.send_status, created_at: last.created_at } : null,
  };
}

function ids(body: Record<string, unknown>, max: number): string[] {
  const raw = Array.isArray(body.ids) ? body.ids : Array.isArray(body.opportunity_ids) ? body.opportunity_ids : [];
  const list = Array.from(new Set(raw.map((x) => String(x)).filter((x) => /^[0-9a-f-]{36}$/i.test(x))));
  if (!list.length) throw new EmailError(400, 'Escolha pelo menos um registo.');
  if (list.length > max) throw new EmailError(400, `No máximo ${max} de cada vez.`);
  return list;
}

/** Página pública de remoção: GET mostra o botão (evita remoções por pré-visualizadores de links); POST remove. */
export async function handleEmailUnsubscribe(req: VercelRequest, res: VercelResponse, db: Db | null) {
  const q = { ...(req.query as Record<string, string>), ...(typeof req.body === 'object' && req.body ? req.body : {}) };
  const email = decodeUnsubscribeEmail(String(q.e || ''));
  const page = (title: string, text: string, form = '') =>
    res
      .status(200)
      .setHeader('Content-Type', 'text/html; charset=utf-8')
      .setHeader('Cache-Control', 'no-store')
      .send(`<!DOCTYPE html><html lang="pt"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(title)}</title></head><body style="font-family:Arial,Helvetica,sans-serif;background:#f3f4f6;margin:0;padding:40px 16px;"><div style="max-width:480px;margin:0 auto;background:#fff;border-radius:12px;padding:28px;"><h1 style="font-size:20px;color:#2e7d32;margin:0 0 12px;">UmbuLab</h1><p style="font-size:15px;line-height:1.5;color:#111827;">${text}</p>${form}</div></body></html>`);
  let valid = false;
  try {
    valid = Boolean(email) && verifyUnsubscribeToken(email!, String(q.t || ''));
  } catch {
    valid = false;
  }
  if (!email || !valid) return page('Ligação inválida', 'Esta ligação de remoção não é válida. Responda ao e-mail que recebeu com a palavra "remover" e tratamos do pedido.');
  if (req.method === 'POST') {
    if (!db) return page('Indisponível', 'Serviço temporariamente indisponível. Tente de novo dentro de alguns minutos.');
    const { error } = await db.from('ai_email_suppressions').upsert({ email, reason: 'unsubscribed', source: 'link' }, { onConflict: 'email', ignoreDuplicates: true });
    if (error) return page('Indisponível', 'Não foi possível registar o pedido agora. Tente de novo dentro de alguns minutos.');
    // Mensagens ainda não enviadas para este endereço deixam de poder sair.
    await db.from('ai_email_messages').update({ send_status: 'cancelled', last_error: 'Destinatário pediu remoção.', updated_at: new Date().toISOString() }).eq('to_email', email).in('send_status', ['not_sent', 'failed']);
    return page('Removido', `O endereço <strong>${escapeHtml(email)}</strong> foi removido. Não voltará a receber e-mails da UmbuLab.`);
  }
  const action = `/api/growth-os?action=email_unsubscribe&e=${encodeURIComponent(String(q.e))}&t=${encodeURIComponent(String(q.t))}`;
  return page(
    'Remover e-mail',
    `Confirma que não quer receber mais e-mails da UmbuLab em <strong>${escapeHtml(email)}</strong>?`,
    `<form method="post" action="${escapeHtml(action)}"><button type="submit" style="background:#2e7d32;color:#fff;border:0;border-radius:8px;padding:12px 18px;font-size:15px;cursor:pointer;">Sim, remover o meu e-mail</button></form>`
  );
}

export async function handleEmailAction(action: string, req: VercelRequest, res: VercelResponse, db: Db, auth: Auth, body: Record<string, any>) {
  try {
    const actor = auth.email || auth.userId || 'admin';
    const origin = publicOrigin(req);
    const isPost = req.method === 'POST';
    if (action !== 'email_overview' && action !== 'email_leads' && auth.actorType !== 'admin') {
      throw new EmailError(403, 'Só um administrador pode alterar o e-mail marketing.');
    }

    if (action === 'email_overview') {
      const [settings, key, today, list, supp, integ] = await Promise.all([
        loadSettings(db),
        resendKey(db),
        sentToday(db),
        db.from('ai_email_messages').select(MSG_COLS).order('created_at', { ascending: false }).limit(300),
        db.from('ai_email_suppressions').select('email, reason, created_at').order('created_at', { ascending: false }).limit(200),
        db.from('ai_integrations').select('key_hint, last_test_message').eq('provider_key', 'resend').maybeSingle(),
      ]);
      if (list.error) throw new EmailError(500, `EMAIL_QUERY_FAILED: ${list.error.message}`);
      const live = externalSideEffectsAllowed('email_resend');
      return res.status(200).json({
        ok: true,
        settings,
        sending: {
          environment: getServerDeployEnvironment(),
          real_sending_enabled: live,
          resend_configured: Boolean(key),
          resend_key_hint: key ? integ.data?.key_hint || maskSecretKey(key) : null,
          resend_last_check: integ.data?.last_test_message || null,
          sender_configured: Boolean(settings.from_email),
          sent_today: today,
          daily_limit: settings.daily_limit,
          mode_note: live
            ? key && settings.from_email
              ? 'Envio real ativo: só sai o que aprovar e mandar enviar.'
              : 'Envio real bloqueado até configurar a chave da Resend e o e-mail do remetente.'
            : 'Ambiente de testes: os envios ficam "simulados" e nenhum e-mail sai daqui.',
        },
        messages: (list.data || []).map((m: Record<string, any>) => withPreview(m, settings, origin)),
        suppressions: supp.data || [],
      });
    }

    if (action === 'email_leads') {
      const [{ data: rows, error }, supp, msgs] = await Promise.all([
        db.from('ai_opportunities').select('id, title, status, potential_score, raw_signals, created_at').eq('raw_signals->>kind', 'b2b_company').neq('status', 'archived').order('potential_score', { ascending: false }).limit(500),
        db.from('ai_email_suppressions').select('email'),
        db.from('ai_email_messages').select('id, code, opportunity_id, approval_status, send_status, created_at').eq('mode', 'lead').order('created_at', { ascending: false }).limit(1000),
      ]);
      if (error) throw new EmailError(500, `LEADS_QUERY_FAILED: ${error.message}`);
      const suppressed = new Set<string>((supp.data || []).map((s: { email: string }) => s.email));
      const lastByOpp = new Map<string, Record<string, any>>();
      for (const m of msgs.data || []) if (m.opportunity_id && !lastByOpp.has(m.opportunity_id)) lastByOpp.set(m.opportunity_id, m);
      return res.status(200).json({ ok: true, leads: (rows || []).map((r: Record<string, any>) => leadView(r, suppressed, lastByOpp)) });
    }

    if (!isPost) throw new EmailError(405, 'Use POST.');

    if (action === 'email_settings_save') {
      const fromEmail = body.from_email ? normalizeEmail(body.from_email) : null;
      if (body.from_email && !fromEmail) throw new EmailError(400, 'E-mail do remetente inválido.');
      const replyTo = body.reply_to ? normalizeEmail(body.reply_to) : null;
      if (body.reply_to && !replyTo) throw new EmailError(400, 'E-mail de resposta inválido.');
      const limit = Math.round(Number(body.daily_limit || 30));
      if (!(limit >= 1 && limit <= 500)) throw new EmailError(400, 'O limite diário deve estar entre 1 e 500.');
      const patch = {
        id: 'global',
        from_name: String(body.from_name || 'UmbuLab').replace(/[<>"\r\n]/g, '').slice(0, 80) || 'UmbuLab',
        from_email: fromEmail,
        reply_to: replyTo,
        postal_address: body.postal_address ? String(body.postal_address).replace(/[\r\n]+/g, ' ').slice(0, 200) : null,
        postal_address_br: body.postal_address_br ? String(body.postal_address_br).replace(/[\r\n]+/g, ' ').slice(0, 200) : null,
        daily_limit: limit,
        updated_by: actor,
        updated_at: new Date().toISOString(),
      };
      const { error } = await db.from('ai_email_settings').upsert(patch);
      if (error && /postal_address_br/.test(error.message)) {
        throw new EmailError(412, 'Falta aplicar a migração 20261214150000_growth_os_email_settings_br_address.sql (morada do Brasil).');
      }
      if (error) throw new EmailError(500, `SETTINGS_SAVE_FAILED: ${error.message}`);
      return res.status(200).json({ ok: true, settings: await loadSettings(db) });
    }

    // Chave da Resend guardada no cofre cifrado, validada antes de gravar (sem enviar e-mails).
    if (action === 'email_resend_key_save') {
      const raw = String(body.api_key || '').trim();
      if (!/^re_[A-Za-z0-9_]{10,}$/.test(raw)) throw new EmailError(400, 'A chave da Resend começa por "re_". Copie-a completa da Resend → API Keys.');
      const check = await checkResendKey(raw);
      if (!check.valid) throw new EmailError(422, check.message);
      const now = new Date().toISOString();
      await db.from('ai_integrations').upsert(
        { provider_key: 'resend', display_name: 'Resend Transactional Email', category: 'messaging_email', status: 'not_configured', auth_mode: 'api_key', env_var_name: 'RESEND_API_KEY', currency_code: 'USD' },
        { onConflict: 'provider_key', ignoreDuplicates: true }
      );
      const { error: sErr } = await db.from('ai_integration_secrets').upsert({ provider_key: 'resend', encrypted_secret_payload: encryptIntegrationSecret(raw), updated_by: auth.userId || null, updated_at: now });
      if (sErr) throw new EmailError(500, `Não foi possível guardar a chave: ${sErr.message}`);
      await db
        .from('ai_integrations')
        .update({ has_saved_secret: true, key_hint: maskSecretKey(raw), status: 'connected', is_active: true, last_test_status: 'ok', last_test_message: check.message, last_tested_at: now, updated_at: now })
        .eq('provider_key', 'resend');
      return res.status(200).json({ ok: true, key_hint: maskSecretKey(raw), message: check.message, domain_status: check.domain_status });
    }

    // E-mail de teste para o próprio administrador (envio real só em produção; fora dela fica simulado).
    if (action === 'email_send_test') {
      const to = normalizeEmail(body.to_email);
      if (!to) throw new EmailError(400, 'Indique o seu e-mail para receber o teste.');
      const settings = await loadSettings(db);
      const live = externalSideEffectsAllowed('email_resend');
      const key = await resendKey(db);
      if (!settings.from_email) throw new EmailError(412, 'Preencha primeiro o e-mail do remetente e guarde.');
      if (live && !key) throw new EmailError(412, 'Guarde primeiro a chave da Resend.');
      const br = body.language === 'pt-BR';
      const unsubscribeUrl = buildUnsubscribeUrl(origin, to);
      const rendered = renderEmail({
        subject: 'Teste do e-mail marketing UmbuLab',
        body_format: 'text',
        body: br
          ? 'Olá,\n\nEste é um e-mail de teste do painel da UmbuLab. Se o está a ler na caixa de entrada, o envio está configurado corretamente.\n\nEquipe UmbuLab'
          : 'Olá,\n\nEste é um e-mail de teste do painel da UmbuLab. Se o está a ler na caixa de entrada, o envio está configurado corretamente.\n\nEquipa UmbuLab',
        language: br ? 'pt-BR' : 'pt-PT',
        to_email: to,
        settings,
        unsubscribe_url: unsubscribeUrl,
        mode: 'manual',
      });
      if (!live) return res.status(200).json({ ok: true, simulated: true, message: 'Ambiente de testes: o e-mail de teste não foi enviado.' });
      const sent = await sendViaResend(key!, {
        id: `test-${Date.now()}`,
        from: `${settings.from_name} <${settings.from_email}>`,
        reply_to: settings.reply_to,
        to,
        subject: 'Teste do e-mail marketing UmbuLab',
        html: rendered.html,
        text: rendered.text,
        unsubscribe_url: unsubscribeUrl,
      });
      if (!sent.ok) throw new EmailError(502, sent.error || 'A Resend recusou o envio.');
      return res.status(200).json({ ok: true, simulated: false, message: `E-mail de teste aceite pela Resend (id ${sent.provider_message_id}). Veja a caixa de entrada de ${to} (e o spam).` });
    }

    // Pré-visualização de um rascunho ainda não gravado (mesmo motor de renderização do envio).
    if (action === 'email_render_preview') {
      const settings = await loadSettings(db);
      const to = normalizeEmail(body.to_email) || 'destinatario@exemplo.pt';
      const subject = String(body.subject || '(sem assunto)').slice(0, 200);
      const content = String(body.body || '');
      const r = renderEmail({
        subject,
        body_format: body.body_format === 'html' ? 'html' : 'text',
        body: content || ' ',
        language: body.language === 'pt-BR' ? 'pt-BR' : 'pt-PT',
        to_email: to,
        settings,
        unsubscribe_url: buildUnsubscribeUrl(origin, to),
      });
      return res.status(200).json({ ok: true, html: r.html, text: r.text });
    }

    // Recolha de contactos públicos nos sites dos leads (no máximo 5 por pedido).
    if (action === 'email_enrich_leads') {
      const list = ids(body, 5);
      const { data: rows, error } = await db.from('ai_opportunities').select('id, title, raw_signals').in('id', list);
      if (error) throw new EmailError(500, `LEADS_QUERY_FAILED: ${error.message}`);
      const results = await Promise.all(
        (rows || []).map(async (row: Record<string, any>) => {
          const s = { ...(row.raw_signals || {}) } as Record<string, any>;
          if (s.kind !== 'b2b_company') return { id: row.id, status: 'skipped', note: 'Não é um lead B2B.' };
          const kind = s.website_kind || classifyWebsite(s.website || null);
          const now = new Date().toISOString();
          let enrichment: Record<string, unknown>;
          if (!s.website || kind !== 'own') {
            enrichment = { at: now, status: 'no_website', note: s.website ? 'O lead só tem redes sociais ou diretórios: nada para verificar.' : 'O lead não tem website publicado.', pages_checked: [] };
          } else {
            const r = await enrichContactsFromWebsite(String(s.website));
            enrichment = { at: now, status: r.status, note: r.note, pages_checked: r.pages_checked };
            const prevEmails: string[] = Array.isArray(s.contacts?.emails) ? s.contacts.emails : [];
            const emails = Array.from(new Set([...(normalizeEmail(s.email) ? [normalizeEmail(s.email)!] : []), ...prevEmails, ...r.emails])).slice(0, 6);
            s.contacts = {
              ...(s.contacts || {}),
              emails,
              contact_name: s.contacts?.contact_name || r.contact_name,
              contact_role: s.contacts?.contact_role || r.contact_role,
              source: r.emails.length ? `Site da empresa (${r.pages_checked[r.pages_checked.length - 1] || s.website})` : s.contacts?.source || null,
            };
            if (!normalizeEmail(s.email) && emails[0]) s.email = emails[0];
          }
          s.contacts = { ...(s.contacts || {}), enrichment };
          const { error: upErr } = await db.from('ai_opportunities').update({ raw_signals: s, updated_at: now }).eq('id', row.id);
          if (upErr) return { id: row.id, status: 'error', note: upErr.message };
          return { id: row.id, status: enrichment.status, note: enrichment.note, email: s.email || null, contact_name: s.contacts?.contact_name || null };
        })
      );
      return res.status(200).json({ ok: true, results });
    }

    // Contacto corrigido ou acrescentado à mão pelo administrador.
    if (action === 'email_update_contact') {
      const id = String(body.opportunity_id || '');
      const { data: row } = await db.from('ai_opportunities').select('id, raw_signals').eq('id', id).maybeSingle();
      if (!row || row.raw_signals?.kind !== 'b2b_company') throw new EmailError(404, 'Lead não encontrado.');
      const s = { ...row.raw_signals } as Record<string, any>;
      if (body.email !== undefined) {
        const e = body.email ? normalizeEmail(body.email) : null;
        if (body.email && !e) throw new EmailError(400, 'E-mail inválido.');
        s.email = e;
        s.contacts = { ...(s.contacts || {}), emails: e ? Array.from(new Set([e, ...((s.contacts?.emails as string[]) || [])])) : s.contacts?.emails || [], source: e ? `Indicado por ${actor}` : s.contacts?.source || null };
      }
      if (body.contact_name !== undefined) {
        s.contacts = { ...(s.contacts || {}), contact_name: body.contact_name ? String(body.contact_name).replace(/[<>\r\n]/g, '').slice(0, 80) : null, contact_role: body.contact_role ? String(body.contact_role).slice(0, 60) : s.contacts?.contact_role || null };
      }
      const { error } = await db.from('ai_opportunities').update({ raw_signals: s, updated_at: new Date().toISOString() }).eq('id', id);
      if (error) throw new EmailError(500, `LEAD_UPDATE_FAILED: ${error.message}`);
      return res.status(200).json({ ok: true });
    }

    // Geração automática por lead: modelo por ramo, fica "à espera de aprovação".
    if (action === 'email_generate_for_leads') {
      const list = ids(body, 100);
      const [{ data: rows, error }, supp, open] = await Promise.all([
        db.from('ai_opportunities').select('id, title, raw_signals').in('id', list),
        db.from('ai_email_suppressions').select('email'),
        db.from('ai_email_messages').select('opportunity_id, to_email').eq('mode', 'lead').in('send_status', ['not_sent', 'sending', 'failed']).neq('approval_status', 'rejected'),
      ]);
      if (error) throw new EmailError(500, `LEADS_QUERY_FAILED: ${error.message}`);
      const suppressed = new Set<string>((supp.data || []).map((s: { email: string }) => s.email));
      const openEmails = new Set<string>((open.data || []).map((m: { to_email: string }) => m.to_email));
      const batchId = `BATCH-${Date.now().toString(36).toUpperCase()}`;
      const created: Record<string, any>[] = [];
      const skipped: Array<{ id: string; name: string; reason: string }> = [];
      for (const row of rows || []) {
        const s = (row.raw_signals || {}) as Record<string, any>;
        const name = String(s.name || row.title);
        const to = normalizeEmail(s.email);
        if (!to) {
          skipped.push({ id: row.id, name, reason: 'sem e-mail' });
          continue;
        }
        if (suppressed.has(to)) {
          skipped.push({ id: row.id, name, reason: 'pediu para não receber e-mails' });
          continue;
        }
        if (openEmails.has(to)) {
          skipped.push({ id: row.id, name, reason: 'já tem um e-mail por enviar' });
          continue;
        }
        const language = body.language === 'pt-BR' || body.language === 'pt-PT' ? body.language : s.country === 'BR' ? 'pt-BR' : 'pt-PT';
        const report = s.diagnostic_report || {};
        const draft = buildLeadEmail({
          name,
          sector_key: s.sector_key || null,
          city: s.city || null,
          website: s.website || null,
          website_kind: s.website_kind || classifyWebsite(s.website || null),
          contact_name: s.contacts?.contact_name || null,
          service_fit: s.qualification?.service_fit || null,
          outreach_points: Array.isArray(report.outreach_points) ? report.outreach_points : [],
          language,
        });
        const { data: ins, error: insErr } = await db
          .from('ai_email_messages')
          .insert({
            code: nextCode(),
            mode: 'lead',
            opportunity_id: row.id,
            batch_id: batchId,
            to_email: to,
            to_name: s.contacts?.contact_name || null,
            company_name: name.slice(0, 140),
            sector_key: s.sector_key || null,
            language,
            subject: draft.subject,
            body_format: 'text',
            body: draft.body,
            generated_by_agent: 'marketing_seo',
            generation: 'template_sector',
            created_by: actor,
          })
          .select(MSG_COLS)
          .single();
        if (insErr) {
          skipped.push({ id: row.id, name, reason: insErr.code === '23505' ? 'já tem um e-mail por enviar' : insErr.message });
          continue;
        }
        openEmails.add(to);
        created.push(ins);
      }
      const settings = await loadSettings(db);
      return res.status(200).json({ ok: true, batch_id: batchId, created: created.map((m) => withPreview(m, settings, origin)), skipped });
    }

    // Mensagem manual: um registo por destinatário (até 50), sempre à espera de aprovação.
    if (action === 'email_save') {
      const subject = String(body.subject || '').trim();
      const content = String(body.body || '');
      const format = body.body_format === 'html' ? 'html' : 'text';
      if (!subject) throw new EmailError(400, 'Escreva o assunto.');
      if (subject.length > 200) throw new EmailError(400, 'O assunto tem no máximo 200 caracteres.');
      if (!content.trim()) throw new EmailError(400, 'Escreva o conteúdo do e-mail.');
      if (content.length > 200000) throw new EmailError(400, 'O conteúdo é demasiado grande (máx. 200 000 caracteres).');
      const language = body.language === 'pt-BR' ? 'pt-BR' : 'pt-PT';
      const settings = await loadSettings(db);
      if (body.id) {
        const { data: cur } = await db.from('ai_email_messages').select('id, send_status').eq('id', String(body.id)).maybeSingle();
        if (!cur) throw new EmailError(404, 'E-mail não encontrado.');
        if (!['not_sent', 'failed'].includes(cur.send_status)) throw new EmailError(409, 'Este e-mail já foi enviado ou cancelado e não pode ser editado.');
        const { data, error } = await db
          .from('ai_email_messages')
          .update({ subject, body: content, body_format: format, language, approval_status: 'pending_approval', approved_by: null, approved_at: null, send_status: 'not_sent', updated_at: new Date().toISOString() })
          .eq('id', cur.id)
          .select(MSG_COLS)
          .single();
        if (error) throw new EmailError(500, `EMAIL_SAVE_FAILED: ${error.message}`);
        return res.status(200).json({ ok: true, messages: [withPreview(data, settings, origin)] });
      }
      const recipients = Array.from(new Set(String(body.to || '').split(/[\s,;]+/).filter(Boolean)));
      const valid = recipients.map((r) => normalizeEmail(r));
      const invalid = recipients.filter((_r, i) => !valid[i]);
      if (!recipients.length) throw new EmailError(400, 'Indique pelo menos um destinatário.');
      if (invalid.length) throw new EmailError(400, `Endereços inválidos: ${invalid.slice(0, 5).join(', ')}`);
      if (recipients.length > 50) throw new EmailError(400, 'No máximo 50 destinatários por mensagem manual.');
      const { data: supp } = await db.from('ai_email_suppressions').select('email').in('email', valid as string[]);
      const blocked = new Set<string>((supp || []).map((s: { email: string }) => s.email));
      const batchId = `MAN-${Date.now().toString(36).toUpperCase()}`;
      const opp = body.opportunity_id && /^[0-9a-f-]{36}$/i.test(String(body.opportunity_id)) ? String(body.opportunity_id) : null;
      const rowsToInsert = (valid as string[])
        .filter((e) => !blocked.has(e))
        .map((e) => ({ code: nextCode(), mode: 'manual', opportunity_id: opp, batch_id: batchId, to_email: e, language, subject, body_format: format, body: content, generation: 'manual', created_by: actor }));
      if (!rowsToInsert.length) throw new EmailError(409, 'Todos os destinatários pediram para não receber e-mails.');
      const { data, error } = await db.from('ai_email_messages').insert(rowsToInsert).select(MSG_COLS);
      if (error) throw new EmailError(500, `EMAIL_SAVE_FAILED: ${error.message}`);
      return res.status(200).json({ ok: true, messages: (data || []).map((m: Record<string, any>) => withPreview(m, settings, origin)), excluded: Array.from(blocked) });
    }

    if (action === 'email_decide') {
      const list = ids(body, 200);
      const decision = body.decision === 'approved' ? 'approved' : body.decision === 'rejected' ? 'rejected' : null;
      if (!decision) throw new EmailError(400, 'decision deve ser approved ou rejected.');
      const now = new Date().toISOString();
      const { data, error } = await db
        .from('ai_email_messages')
        .update({ approval_status: decision, approved_by: decision === 'approved' ? actor : null, approved_at: decision === 'approved' ? now : null, review_note: body.note ? String(body.note).slice(0, 300) : null, updated_at: now })
        .in('id', list)
        .in('send_status', ['not_sent', 'failed'])
        .select('id');
      if (error) throw new EmailError(500, `EMAIL_DECIDE_FAILED: ${error.message}`);
      return res.status(200).json({ ok: true, updated: (data || []).length });
    }

    if (action === 'email_cancel') {
      const list = ids(body, 200);
      const { data, error } = await db
        .from('ai_email_messages')
        .update({ send_status: 'cancelled', updated_at: new Date().toISOString() })
        .in('id', list)
        .in('send_status', ['not_sent', 'failed'])
        .select('id');
      if (error) throw new EmailError(500, `EMAIL_CANCEL_FAILED: ${error.message}`);
      return res.status(200).json({ ok: true, cancelled: (data || []).length });
    }

    if (action === 'email_suppress') {
      const e = normalizeEmail(body.email);
      if (!e) throw new EmailError(400, 'E-mail inválido.');
      await db.from('ai_email_suppressions').upsert({ email: e, reason: 'manual', source: actor }, { onConflict: 'email' });
      await db.from('ai_email_messages').update({ send_status: 'cancelled', last_error: 'Endereço na lista de exclusão.', updated_at: new Date().toISOString() }).eq('to_email', e).in('send_status', ['not_sent', 'failed']);
      return res.status(200).json({ ok: true });
    }

    // Envio: só mensagens aprovadas; cada uma é "reservada" atomicamente antes de sair (sem duplicados).
    if (action === 'email_send') {
      const list = ids(body, 25);
      const { data: ctrl } = await db.from('ai_system_controls').select('pause_new_executions').eq('control_key', 'global').maybeSingle();
      if (ctrl?.pause_new_executions) throw new EmailError(423, 'KILL_SWITCH_ACTIVE: envios pausados pelo Controlo de Emergência Global.');
      const settings = await loadSettings(db);
      const live = externalSideEffectsAllowed('email_resend');
      const key = live ? await resendKey(db) : null;
      if (live && !key) throw new EmailError(412, 'Falta a chave da Resend (Integrações → Resend, ou RESEND_API_KEY no servidor). Nada foi enviado.');
      if (live && !settings.from_email) throw new EmailError(412, 'Defina o e-mail do remetente nas definições do e-mail marketing (domínio verificado na Resend). Nada foi enviado.');
      let budget = settings.daily_limit - (await sentToday(db));
      const { data: supp } = await db.from('ai_email_suppressions').select('email');
      const suppressed = new Set<string>((supp || []).map((s: { email: string }) => s.email));
      const results: Array<{ id: string; code?: string; to?: string; status: string; note: string }> = [];
      for (const id of list) {
        const { data: claimed } = await db
          .from('ai_email_messages')
          .update({ send_status: 'sending', updated_at: new Date().toISOString() })
          .eq('id', id)
          .eq('approval_status', 'approved')
          .in('send_status', ['not_sent', 'failed'])
          .select(MSG_COLS)
          .maybeSingle();
        if (!claimed) {
          results.push({ id, status: 'skipped', note: 'Não está aprovado, já foi enviado ou está a ser enviado.' });
          continue;
        }
        const release = async (status: string, patch: Record<string, unknown>) => {
          await db.from('ai_email_messages').update({ send_status: status, attempts: (claimed.attempts || 0) + (status === 'not_sent' ? 0 : 1), updated_at: new Date().toISOString(), ...patch }).eq('id', id);
        };
        if (suppressed.has(claimed.to_email)) {
          await release('cancelled', { last_error: 'Destinatário na lista de exclusão.' });
          results.push({ id, code: claimed.code, to: claimed.to_email, status: 'cancelled', note: 'Pediu para não receber e-mails.' });
          continue;
        }
        if (live && budget <= 0) {
          await release('not_sent', {});
          results.push({ id, code: claimed.code, to: claimed.to_email, status: 'limit', note: `Limite diário de ${settings.daily_limit} e-mails atingido. Fica para amanhã.` });
          continue;
        }
        const unsubscribeUrl = buildUnsubscribeUrl(origin, claimed.to_email);
        const rendered = renderEmail({ subject: claimed.subject, body_format: claimed.body_format, body: claimed.body, language: claimed.language, to_email: claimed.to_email, settings, unsubscribe_url: unsubscribeUrl, mode: claimed.mode });
        if (!live) {
          await release('simulated', { provider: 'simulated', last_error: null });
          results.push({ id, code: claimed.code, to: claimed.to_email, status: 'simulated', note: 'Ambiente de testes: e-mail não enviado.' });
          continue;
        }
        const sent = await sendViaResend(key!, {
          id: claimed.id,
          from: `${settings.from_name} <${settings.from_email}>`,
          reply_to: settings.reply_to,
          to: claimed.to_email,
          subject: claimed.subject,
          html: rendered.html,
          text: rendered.text,
          unsubscribe_url: unsubscribeUrl,
        });
        if (sent.ok) {
          budget--;
          await release('sent', { provider: 'resend', provider_message_id: sent.provider_message_id, sent_at: new Date().toISOString(), last_error: null });
          if (claimed.opportunity_id) {
            const { data: opp } = await db.from('ai_opportunities').select('raw_signals').eq('id', claimed.opportunity_id).maybeSingle();
            if (opp?.raw_signals) {
              const s = { ...opp.raw_signals, pipeline_stage: 'contacted', last_email: { code: claimed.code, at: new Date().toISOString(), subject: claimed.subject } };
              await db.from('ai_opportunities').update({ raw_signals: s, updated_at: new Date().toISOString() }).eq('id', claimed.opportunity_id);
            }
          }
          results.push({ id, code: claimed.code, to: claimed.to_email, status: 'sent', note: 'Aceite pela Resend.' });
        } else {
          await release('failed', { provider: 'resend', last_error: sent.error });
          results.push({ id, code: claimed.code, to: claimed.to_email, status: 'failed', note: sent.error || 'Falhou.' });
        }
      }
      return res.status(200).json({ ok: true, real_sending: live, results });
    }

    throw new EmailError(400, `Ação de e-mail desconhecida: ${action}`);
  } catch (err) {
    if (err instanceof EmailError) return res.status(err.status).json({ ok: false, error: err.message, details: err.details });
    throw err;
  }
}
