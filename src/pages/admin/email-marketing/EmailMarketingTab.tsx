import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Eye, Inbox, Loader2, Mail, PenLine, RefreshCw, Search, Send, Settings, ShieldOff, Sparkles, Users, X, XCircle } from 'lucide-react';
import { showToast } from '../../../components/ui/Toast';
import { EMAIL_TEMPLATES } from './emailTemplates';
import {
  APPROVAL_LABELS,
  SECTOR_LABELS,
  SEND_LABELS,
  cancelEmails,
  decideEmails,
  enrichLeadsInBatches,
  generateLeadEmails,
  getEmailLeads,
  getEmailOverview,
  renderEmailPreview,
  saveEmail,
  saveEmailSettings,
  saveResendKey,
  sendEmails,
  sendTestEmail,
  suppressEmail,
  updateLeadContact,
  type EmailLead,
  type EmailMessage,
  type EmailOverview,
  type EmailSettings,
} from './emailMarketingRuntime';

type View = 'leads' | 'compose' | 'outbox' | 'suppressions';
type OutboxFilter = 'pending' | 'approved' | 'sent' | 'problems' | 'all';

const inputCls = 'w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100';
const btn = 'inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed';
const btnPrimary = `${btn} bg-green-700 text-white hover:bg-green-800`;
const btnGhost = `${btn} border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800`;
const btnDanger = `${btn} border border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950`;

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

function StatusPill({ m }: { m: Pick<EmailMessage, 'approval_status' | 'send_status'> }) {
  const s = m.send_status;
  const label = s === 'not_sent' ? APPROVAL_LABELS[m.approval_status] : SEND_LABELS[s];
  const cls =
    s === 'sent'
      ? 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300'
      : s === 'simulated'
        ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
        : s === 'failed' || m.approval_status === 'rejected'
          ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
          : s === 'cancelled'
            ? 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
            : m.approval_status === 'approved'
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
              : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300';
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${cls}`}>{label}</span>;
}

/** Pré-visualização isolada: sem scripts, sem acesso à página do painel. */
function EmailPreviewFrame({ html, title }: { html: string; title: string }) {
  return <iframe title={title} sandbox="" srcDoc={html} className="h-[520px] w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white" />;
}

export function EmailMarketingTab() {
  const [view, setView] = useState<View>('leads');
  const [overview, setOverview] = useState<EmailOverview | null>(null);
  const [leads, setLeads] = useState<EmailLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editing, setEditing] = useState<EmailMessage | null>(null);
  const [composePrefill, setComposePrefill] = useState<{ to: string; opportunity_id: string | null } | null>(null);
  const [outboxFilter, setOutboxFilter] = useState<OutboxFilter>('pending');

  const reload = useCallback(async () => {
    setLoadError(null);
    try {
      const [o, l] = await Promise.all([getEmailOverview(), getEmailLeads()]);
      setOverview(o);
      setLeads(l);
    } catch (e) {
      setLoadError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const counts = useMemo(() => {
    const m = overview?.messages || [];
    return {
      pending: m.filter((x) => x.approval_status === 'pending_approval' && ['not_sent', 'failed'].includes(x.send_status)).length,
      approved: m.filter((x) => x.approval_status === 'approved' && ['not_sent', 'failed'].includes(x.send_status)).length,
    };
  }, [overview]);

  const tabs: Array<{ key: View; label: string; icon: typeof Mail; badge?: number }> = [
    { key: 'leads', label: 'Leads das oportunidades', icon: Users },
    { key: 'compose', label: editing ? 'Editar e-mail' : 'Escrever e-mail', icon: PenLine },
    { key: 'outbox', label: 'Caixa de saída', icon: Inbox, badge: counts.pending + counts.approved },
    { key: 'suppressions', label: 'Lista de exclusão', icon: ShieldOff },
  ];

  return (
    <div className="space-y-4 text-zinc-900 dark:text-zinc-100">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-black">
            <Mail className="text-green-700" /> E-mail marketing
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-zinc-600 dark:text-zinc-400">
            Escreva e-mails à mão (texto ou HTML) ou gere-os automaticamente para os leads encontrados em Oportunidades, com o texto adaptado ao ramo de cada empresa. Cada e-mail tem pré-visualização e só sai depois de o aprovar e mandar enviar.
          </p>
        </div>
        <div className="flex gap-2">
          <button className={btnGhost} onClick={() => void reload()}>
            <RefreshCw size={14} /> Atualizar
          </button>
          <button className={btnGhost} onClick={() => setSettingsOpen(true)}>
            <Settings size={14} /> Remetente e limites
          </button>
        </div>
      </div>

      {overview && (
        <div
          className={`rounded-xl border p-3 text-sm ${
            overview.sending.real_sending_enabled && overview.sending.resend_configured && overview.sending.sender_configured
              ? 'border-green-200 bg-green-50 text-green-900 dark:border-green-900 dark:bg-green-950 dark:text-green-200'
              : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200'
          }`}
          data-testid="email-sending-status"
        >
          <strong>{overview.sending.real_sending_enabled ? 'Envio real' : 'Modo de testes'}:</strong> {overview.sending.mode_note}{' '}
          <span className="whitespace-nowrap">
            Hoje: {overview.sending.sent_today}/{overview.sending.daily_limit} enviados.
          </span>
          {overview.sending.real_sending_enabled && (!overview.sending.resend_configured || !overview.sending.sender_configured) && (
            <span className="block text-xs mt-1">
              {!overview.sending.resend_configured && 'Falta a chave da Resend (em "Remetente e limites"). '}
              {!overview.sending.sender_configured && 'Falta o e-mail do remetente em "Remetente e limites".'}
            </span>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setView(t.key)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold ${
              view === t.key ? 'bg-green-700 text-white' : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
            }`}
          >
            <t.icon size={16} /> {t.label}
            {t.badge ? <span className="ml-1 rounded-full bg-amber-400 px-1.5 text-[11px] text-black">{t.badge}</span> : null}
          </button>
        ))}
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-sm text-zinc-500">
          <Loader2 className="animate-spin" size={16} /> A carregar…
        </div>
      )}
      {loadError && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">Não foi possível carregar o e-mail marketing: {loadError}</div>}

      {!loading && !loadError && overview && (
        <>
          {view === 'leads' && (
            <LeadsView
              leads={leads}
              onReload={reload}
              onGenerated={() => {
                setOutboxFilter('pending');
                setView('outbox');
              }}
              onWriteTo={(lead) => {
                setEditing(null);
                setComposePrefill({ to: lead.email || '', opportunity_id: lead.id });
                setView('compose');
              }}
            />
          )}
          {view === 'compose' && (
            <ComposeView
              key={editing?.id || composePrefill?.opportunity_id || 'new'}
              editing={editing}
              prefill={composePrefill}
              leads={leads}
              onCancelEdit={() => {
                setEditing(null);
                setComposePrefill(null);
              }}
              onSaved={async () => {
                setEditing(null);
                setComposePrefill(null);
                await reload();
                setOutboxFilter('pending');
                setView('outbox');
              }}
            />
          )}
          {view === 'outbox' && (
            <OutboxView
              overview={overview}
              filter={outboxFilter}
              setFilter={setOutboxFilter}
              onReload={reload}
              onEdit={(m) => {
                setEditing(m);
                setComposePrefill(null);
                setView('compose');
              }}
            />
          )}
          {view === 'suppressions' && <SuppressionsView overview={overview} onReload={reload} />}
        </>
      )}

      {settingsOpen && overview && (
        <SettingsModal
          settings={overview.settings}
          sending={overview.sending}
          onClose={() => setSettingsOpen(false)}
          onSaved={async () => {
            setSettingsOpen(false);
            await reload();
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Leads (automático)
// ---------------------------------------------------------------------------

function LeadsView({ leads, onReload, onGenerated, onWriteTo }: { leads: EmailLead[]; onReload: () => Promise<void>; onGenerated: () => void; onWriteTo: (l: EmailLead) => void }) {
  const [q, setQ] = useState('');
  const [sector, setSector] = useState('');
  const [contact, setContact] = useState<'all' | 'with' | 'without'>('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [editEmail, setEditEmail] = useState('');
  const [editName, setEditName] = useState('');

  const filtered = leads.filter((l) => {
    if (sector && l.sector_key !== sector) return false;
    if (contact === 'with' && !l.email) return false;
    if (contact === 'without' && l.email) return false;
    if (q) {
      const t = `${l.name} ${l.city || ''} ${l.email || ''} ${l.category || ''}`.toLowerCase();
      if (!t.includes(q.toLowerCase())) return false;
    }
    return true;
  });
  const selectable = (l: EmailLead) => Boolean(l.email) && !l.suppressed;
  const selectableFiltered = filtered.filter(selectable);
  const allSelected = selectableFiltered.length > 0 && selectableFiltered.every((l) => selected.has(l.id));
  const toEnrich = leads.filter((l) => !l.email && l.website && l.website_kind === 'own' && !l.enrichment);
  const sectors = Array.from(new Set(leads.map((l) => l.sector_key).filter(Boolean))) as string[];

  const toggle = (id: string) => setSelected((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });

  const enrich = async (list: EmailLead[]) => {
    if (!list.length) return;
    setBusy('enrich');
    try {
      const r = await enrichLeadsInBatches(list.map((l) => l.id), (d, t) => setProgress(`A procurar e-mails nos sites… ${d}/${t}`));
      const found = r.filter((x) => x.status === 'found').length;
      showToast(`${found} de ${r.length} empresas com e-mail publicado no site.`, found ? 'success' : 'info');
      await onReload();
    } catch (e) {
      showToast(errMsg(e), 'error');
    } finally {
      setBusy(null);
      setProgress(null);
    }
  };

  const generate = async () => {
    const list = Array.from(selected);
    if (!list.length) return;
    setBusy('generate');
    try {
      const r = await generateLeadEmails(list);
      const skipped = r.skipped.length ? ` ${r.skipped.length} ignorado(s): ${r.skipped.slice(0, 3).map((s) => `${s.name} (${s.reason})`).join('; ')}${r.skipped.length > 3 ? '…' : ''}` : '';
      showToast(`${r.created.length} e-mail(s) gerado(s) e à espera da sua aprovação.${skipped}`, r.created.length ? 'success' : 'info');
      setSelected(new Set());
      await onReload();
      if (r.created.length) onGenerated();
    } catch (e) {
      showToast(errMsg(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  const saveContact = async (l: EmailLead) => {
    setBusy(`contact-${l.id}`);
    try {
      await updateLeadContact({ opportunity_id: l.id, email: editEmail.trim() || null, contact_name: editName.trim() || null });
      setEditId(null);
      await onReload();
      showToast('Contacto guardado.', 'success');
    } catch (e) {
      showToast(errMsg(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  if (!leads.length) {
    return (
      <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 p-6 text-sm text-zinc-600 dark:text-zinc-400">
        Ainda não há leads. Vá a <strong>AI Growth OS → Oportunidades</strong>, faça uma pesquisa de empresas e volte aqui: os contactos encontrados aparecem nesta lista.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex-1 min-w-[180px]">
          <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Procurar</span>
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-3 text-zinc-400" />
            <input className={`${inputCls} pl-8`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome, cidade ou e-mail" />
          </div>
        </label>
        <label>
          <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Ramo</span>
          <select className={inputCls} value={sector} onChange={(e) => setSector(e.target.value)}>
            <option value="">Todos</option>
            {sectors.map((s) => (
              <option key={s} value={s}>
                {SECTOR_LABELS[s] || s}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Contacto</span>
          <select className={inputCls} value={contact} onChange={(e) => setContact(e.target.value as typeof contact)}>
            <option value="all">Todos</option>
            <option value="with">Com e-mail</option>
            <option value="without">Sem e-mail</option>
          </select>
        </label>
        <button className={btnGhost} disabled={!toEnrich.length || busy !== null} onClick={() => void enrich(toEnrich)} title="Visita o site de cada empresa e recolhe os e-mails que ela própria publica">
          {busy === 'enrich' ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} Procurar e-mails nos sites ({toEnrich.length})
        </button>
        <button className={btnPrimary} disabled={!selected.size || busy !== null} onClick={() => void generate()} data-testid="email-generate">
          {busy === 'generate' ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} Gerar e-mails para {selected.size} selecionado(s)
        </button>
      </div>
      {progress && <div className="text-xs text-zinc-500">{progress}</div>}
      <p className="text-xs text-zinc-500">
        {leads.filter((l) => l.email).length} de {leads.length} leads têm e-mail. Os e-mails gerados usam o ramo, a cidade, o site e o diagnóstico de cada empresa (Marketing &amp; SEO), sem IA paga, e ficam à espera da sua aprovação.
      </p>

      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 dark:bg-zinc-900 text-left text-xs uppercase text-zinc-500">
            <tr>
              <th className="p-2 w-8">
                <input
                  type="checkbox"
                  aria-label="Selecionar todos com e-mail"
                  checked={allSelected}
                  onChange={() =>
                    setSelected((s) => {
                      const n = new Set(s);
                      if (allSelected) selectableFiltered.forEach((l) => n.delete(l.id));
                      else selectableFiltered.forEach((l) => n.add(l.id));
                      return n;
                    })
                  }
                />
              </th>
              <th className="p-2">Empresa</th>
              <th className="p-2">Ramo</th>
              <th className="p-2">E-mail</th>
              <th className="p-2">Responsável</th>
              <th className="p-2">Último e-mail</th>
              <th className="p-2"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((l) => (
              <tr key={l.id} className="border-t border-zinc-100 dark:border-zinc-800 align-top">
                <td className="p-2">
                  <input type="checkbox" aria-label={`Selecionar ${l.name}`} disabled={!selectable(l)} checked={selected.has(l.id)} onChange={() => toggle(l.id)} />
                </td>
                <td className="p-2">
                  <div className="font-bold">{l.name}</div>
                  <div className="text-xs text-zinc-500">
                    {[l.city, l.website ? (l.website_kind === 'own' ? 'site próprio' : 'só redes/diretórios') : 'sem site'].filter(Boolean).join(' · ')}
                  </div>
                </td>
                <td className="p-2 text-xs">{SECTOR_LABELS[l.sector_key || ''] || l.category || '—'}</td>
                <td className="p-2 text-xs">
                  {editId === l.id ? (
                    <input className={inputCls} value={editEmail} onChange={(e) => setEditEmail(e.target.value)} placeholder="email@empresa.pt" />
                  ) : l.email ? (
                    <>
                      <span className={l.suppressed ? 'line-through text-zinc-400' : ''}>{l.email}</span>
                      {l.suppressed && <span className="block text-red-600">pediu para não receber</span>}
                      {l.contact_source && <span className="block text-zinc-400">{l.contact_source}</span>}
                    </>
                  ) : (
                    <span className="text-zinc-400">{l.enrichment ? l.enrichment.note : l.website_kind === 'own' ? 'por verificar no site' : 'não publicado'}</span>
                  )}
                </td>
                <td className="p-2 text-xs">
                  {editId === l.id ? (
                    <input className={inputCls} value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="Nome (opcional)" />
                  ) : (
                    l.contact_name ? `${l.contact_name}${l.contact_role ? ` (${l.contact_role})` : ''}` : <span className="text-zinc-400">não publicado</span>
                  )}
                </td>
                <td className="p-2">{l.last_message ? <StatusPill m={l.last_message} /> : <span className="text-xs text-zinc-400">—</span>}</td>
                <td className="p-2 whitespace-nowrap text-right">
                  {editId === l.id ? (
                    <>
                      <button className={btnPrimary} disabled={busy !== null} onClick={() => void saveContact(l)}>
                        Guardar
                      </button>{' '}
                      <button className={btnGhost} onClick={() => setEditId(null)}>
                        <X size={14} />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        className={btnGhost}
                        onClick={() => {
                          setEditId(l.id);
                          setEditEmail(l.email || '');
                          setEditName(l.contact_name || '');
                        }}
                        title="Corrigir ou acrescentar o contacto"
                      >
                        <PenLine size={14} />
                      </button>{' '}
                      {!l.email && l.website_kind === 'own' && (
                        <button className={btnGhost} disabled={busy !== null} onClick={() => void enrich([l])} title="Procurar e-mail no site">
                          <Search size={14} />
                        </button>
                      )}{' '}
                      <button className={btnGhost} disabled={!selectable(l)} onClick={() => onWriteTo(l)} title="Escrever um e-mail à mão para esta empresa">
                        <Mail size={14} />
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Escrever (manual) — texto ou HTML, com pré-visualização igual ao e-mail enviado
// ---------------------------------------------------------------------------

function ComposeView({
  editing,
  prefill,
  leads,
  onSaved,
  onCancelEdit,
}: {
  editing: EmailMessage | null;
  prefill: { to: string; opportunity_id: string | null } | null;
  leads: EmailLead[];
  onSaved: () => Promise<void>;
  onCancelEdit: () => void;
}) {
  const [to, setTo] = useState(editing?.to_email || prefill?.to || '');
  const [subject, setSubject] = useState(editing?.subject || '');
  const [format, setFormat] = useState<'text' | 'html'>(editing?.body_format || 'text');
  const [body, setBody] = useState(editing?.body || '');
  const [language, setLanguage] = useState<'pt-PT' | 'pt-BR'>(editing?.language || 'pt-PT');
  const [templateKey, setTemplateKey] = useState('');
  const applyTemplate = (key: string, lang: 'pt-PT' | 'pt-BR') => {
    const t = EMAIL_TEMPLATES.find((x) => x.key === key);
    if (!t) return;
    if (body.trim() && !EMAIL_TEMPLATES.some((x) => Object.values(x.content).some((c) => c.body === body)) && !window.confirm('Substituir o texto que já escreveu pelo modelo?')) return;
    setTemplateKey(key);
    setFormat(t.format);
    setSubject(t.content[lang].subject);
    setBody(t.content[lang].body);
  };
  const changeLanguage = (lang: 'pt-PT' | 'pt-BR') => {
    setLanguage(lang);
    // Se o texto ainda é o do modelo, troca para a versão do outro país.
    const t = EMAIL_TEMPLATES.find((x) => x.key === templateKey);
    if (t && Object.values(t.content).some((c) => c.body === body)) {
      setSubject(t.content[lang].subject);
      setBody(t.content[lang].body);
    }
  };
  const [preview, setPreview] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const opportunityId = editing?.opportunity_id || prefill?.opportunity_id || null;
  const timer = useRef<number | null>(null);
  const leadsWithEmail = leads.filter((l) => l.email && !l.suppressed);

  useEffect(() => {
    if (timer.current) window.clearTimeout(timer.current);
    if (!body.trim()) {
      setPreview(null);
      return;
    }
    timer.current = window.setTimeout(async () => {
      try {
        const r = await renderEmailPreview({ subject: subject || '(sem assunto)', body, body_format: format, language, to_email: to.split(/[\s,;]+/)[0] || undefined });
        setPreview(r.html);
        setPreviewError(null);
      } catch (e) {
        setPreviewError(errMsg(e));
      }
    }, 600);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [subject, body, format, language, to]);

  const save = async () => {
    setSaving(true);
    try {
      const r = await saveEmail({ id: editing?.id, to: editing ? undefined : to, subject, body, body_format: format, language, opportunity_id: opportunityId });
      showToast(
        `${r.messages.length} e-mail(s) guardado(s) e à espera de aprovação.${r.excluded?.length ? ` ${r.excluded.length} destinatário(s) excluído(s) por pedido de remoção.` : ''}`,
        'success'
      );
      await onSaved();
    } catch (e) {
      showToast(errMsg(e), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        {editing && (
          <div className="flex items-center justify-between rounded-lg bg-amber-50 dark:bg-amber-950 p-2 text-xs text-amber-900 dark:text-amber-200">
            A editar {editing.code} para {editing.to_email}. Ao guardar, volta a precisar de aprovação.
            <button className={btnGhost} onClick={onCancelEdit}>
              Cancelar edição
            </button>
          </div>
        )}
        {!editing && (
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 space-y-2">
            <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Modelos prontos (pode editar depois)</span>
            <div className="grid gap-2 sm:grid-cols-2">
              {EMAIL_TEMPLATES.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => applyTemplate(t.key, language)}
                  className={`text-left rounded-lg border p-2 text-xs transition ${templateKey === t.key ? 'border-green-700 bg-green-50 dark:bg-green-950' : 'border-zinc-200 dark:border-zinc-700 hover:border-green-600'}`}
                  data-testid={`template-${t.key}`}
                >
                  <strong className="block text-zinc-900 dark:text-zinc-100">{t.label}</strong>
                  <span className="text-zinc-500">{t.description}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <label className="block">
          <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Para {editing ? '' : '(um ou vários e-mails, separados por vírgula)'}</span>
          <input className={inputCls} value={to} disabled={Boolean(editing)} onChange={(e) => setTo(e.target.value)} placeholder="contacto@empresa.pt, outro@empresa.com" data-testid="compose-to" />
        </label>
        {!editing && leadsWithEmail.length > 0 && (
          <label className="block">
            <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Ou acrescentar um lead</span>
            <select
              className={inputCls}
              value=""
              onChange={(e) => {
                const l = leadsWithEmail.find((x) => x.id === e.target.value);
                if (l?.email) setTo((cur) => Array.from(new Set([...cur.split(/[\s,;]+/).filter(Boolean), l.email!])).join(', '));
              }}
            >
              <option value="">Escolher empresa…</option>
              {leadsWithEmail.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} — {l.email}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="flex gap-2">
          <label className="flex-1">
            <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Assunto</span>
            <input className={inputCls} value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} data-testid="compose-subject" />
          </label>
          <label>
            <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">País (texto e rodapé)</span>
            <select className={inputCls} value={language} onChange={(e) => changeLanguage(e.target.value as 'pt-PT' | 'pt-BR')} data-testid="compose-language">
              <option value="pt-PT">Português (PT)</option>
              <option value="pt-BR">Português (BR)</option>
            </select>
          </label>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Formato:</span>
          {(['text', 'html'] as const).map((f) => (
            <button key={f} className={format === f ? btnPrimary : btnGhost} onClick={() => setFormat(f)} data-testid={`compose-format-${f}`}>
              {f === 'text' ? 'Texto (modelo UmbuLab)' : 'HTML próprio'}
            </button>
          ))}
        </div>
        <label className="block">
          <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">{format === 'text' ? 'Mensagem (parágrafos separados por uma linha em branco)' : 'Código HTML (scripts e formulários são removidos)'}</span>
          <textarea
            className={`${inputCls} min-h-[320px] ${format === 'html' ? 'font-mono text-xs' : ''}`}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={format === 'text' ? 'Olá,\n\nEscreva aqui a sua mensagem…' : '<h1>Título</h1>\n<p>Conteúdo…</p>'}
            data-testid="compose-body"
          />
        </label>
        <p className="text-xs text-zinc-500">O rodapé com a identificação da UmbuLab e a ligação "Não quero receber mais e-mails" é acrescentado automaticamente (obrigatório por lei).</p>
        <button className={btnPrimary} disabled={saving || !subject.trim() || !body.trim() || (!editing && !to.trim())} onClick={() => void save()} data-testid="compose-save">
          {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} {editing ? 'Guardar alterações' : 'Guardar para aprovação'}
        </button>
      </div>
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold text-zinc-600 dark:text-zinc-400">
          <Eye size={14} /> Pré-visualização (é exatamente o que o destinatário recebe)
        </div>
        {previewError && <div className="text-xs text-red-600">{previewError}</div>}
        {preview ? <EmailPreviewFrame html={preview} title="Pré-visualização do e-mail" /> : <div className="flex h-[520px] items-center justify-center rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 text-sm text-zinc-400">Escreva a mensagem para ver a pré-visualização.</div>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Caixa de saída: aprovar, rejeitar, editar, enviar (um a um ou em lote)
// ---------------------------------------------------------------------------

function OutboxView({
  overview,
  filter,
  setFilter,
  onReload,
  onEdit,
}: {
  overview: EmailOverview;
  filter: OutboxFilter;
  setFilter: (f: OutboxFilter) => void;
  onReload: () => Promise<void>;
  onEdit: (m: EmailMessage) => void;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const open = ['not_sent', 'failed'];
  const matchKey = (key: OutboxFilter, m: EmailMessage) =>
    key === 'all'
      ? true
      : key === 'pending'
        ? m.approval_status === 'pending_approval' && open.includes(m.send_status)
        : key === 'approved'
          ? m.approval_status === 'approved' && open.includes(m.send_status)
          : key === 'sent'
            ? m.send_status === 'sent' || m.send_status === 'simulated'
            : m.send_status === 'failed' || m.send_status === 'cancelled' || m.approval_status === 'rejected';
  const list = overview.messages.filter((m) => matchKey(filter, m));
  const current = overview.messages.find((m) => m.id === openId) || null;
  const chosen = list.filter((m) => selected.has(m.id));
  const allSelected = list.length > 0 && list.every((m) => selected.has(m.id));
  const real = overview.sending.real_sending_enabled;

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    try {
      const msg = await fn();
      showToast(msg, 'success');
      setSelected(new Set());
      await onReload();
    } catch (e) {
      showToast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const approve = (ids: string[]) => run(async () => `${(await decideEmails(ids, 'approved')).updated} e-mail(s) aprovado(s).`);
  const reject = (ids: string[]) => run(async () => `${(await decideEmails(ids, 'rejected')).updated} e-mail(s) rejeitado(s).`);
  const cancel = (ids: string[]) => run(async () => `${(await cancelEmails(ids)).cancelled} e-mail(s) cancelado(s).`);
  const send = (ids: string[]) => {
    const approved = overview.messages.filter((m) => ids.includes(m.id) && m.approval_status === 'approved' && open.includes(m.send_status));
    if (!approved.length) return showToast('Escolha e-mails aprovados para enviar.', 'info');
    const warn = real
      ? `Enviar ${approved.length} e-mail(s) REAIS agora para:\n${approved.slice(0, 8).map((m) => `• ${m.to_email}`).join('\n')}${approved.length > 8 ? '\n…' : ''}\n\nNão é possível anular depois de enviados.`
      : `Ambiente de testes: os ${approved.length} e-mail(s) ficam como "simulados" e nada é enviado. Continuar?`;
    if (!window.confirm(warn)) return;
    void run(async () => {
      const out: Array<{ status: string }> = [];
      for (let i = 0; i < approved.length; i += 25) out.push(...(await sendEmails(approved.slice(i, i + 25).map((m) => m.id))).results);
      const by = (s: string) => out.filter((r) => r.status === s).length;
      return `Enviados: ${by('sent')} · Simulados: ${by('simulated')} · Falhados: ${by('failed')} · Limite diário: ${by('limit')} · Ignorados: ${by('skipped') + by('cancelled')}`;
    });
  };

  const filters: Array<{ key: OutboxFilter; label: string }> = [
    { key: 'pending', label: 'À espera de aprovação' },
    { key: 'approved', label: 'Aprovados por enviar' },
    { key: 'sent', label: 'Enviados / simulados' },
    { key: 'problems', label: 'Falhados, rejeitados, cancelados' },
    { key: 'all', label: 'Todos' },
  ];

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-3 min-w-0">
        <div className="flex flex-wrap gap-2">
          {filters.map((f) => (
            <button key={f.key} className={filter === f.key ? btnPrimary : btnGhost} onClick={() => { setFilter(f.key); setSelected(new Set()); }}>
              {f.label} ({overview.messages.filter((m) => matchKey(f.key, m)).length})
            </button>
          ))}
        </div>
        {list.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 p-2">
            <label className="flex items-center gap-1.5 text-xs font-bold">
              <input type="checkbox" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(list.map((m) => m.id)))} /> Selecionar todos ({chosen.length})
            </label>
            <button className={btnGhost} disabled={busy || !chosen.some((m) => m.approval_status !== 'approved' && open.includes(m.send_status))} onClick={() => void approve(chosen.map((m) => m.id))} data-testid="outbox-approve">
              <CheckCircle2 size={14} /> Aprovar
            </button>
            <button className={btnGhost} disabled={busy || !chosen.some((m) => open.includes(m.send_status))} onClick={() => void reject(chosen.map((m) => m.id))}>
              <XCircle size={14} /> Rejeitar
            </button>
            <button className={btnPrimary} disabled={busy || !chosen.some((m) => m.approval_status === 'approved' && open.includes(m.send_status))} onClick={() => send(chosen.map((m) => m.id))} data-testid="outbox-send">
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} {real ? 'Enviar aprovados' : 'Enviar aprovados (simulado)'}
            </button>
            <button className={btnDanger} disabled={busy || !chosen.some((m) => open.includes(m.send_status))} onClick={() => void cancel(chosen.map((m) => m.id))}>
              Cancelar
            </button>
          </div>
        )}
        {!list.length && <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 p-6 text-sm text-zinc-500">Nenhum e-mail nesta lista.</div>}
        <ul className="divide-y divide-zinc-100 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800">
          {list.map((m) => (
            <li key={m.id} className={`flex items-start gap-2 p-3 ${openId === m.id ? 'bg-green-50 dark:bg-green-950/40' : ''}`}>
              <input type="checkbox" className="mt-1" aria-label={`Selecionar ${m.code}`} checked={selected.has(m.id)} onChange={() => setSelected((s) => { const n = new Set(s); if (n.has(m.id)) n.delete(m.id); else n.add(m.id); return n; })} />
              <button className="min-w-0 flex-1 text-left" onClick={() => setOpenId(m.id)}>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill m={m} />
                  <span className="text-xs text-zinc-500">{m.code} · {m.mode === 'lead' ? `automático${m.sector_key ? ` · ${SECTOR_LABELS[m.sector_key] || m.sector_key}` : ''}` : 'manual'}</span>
                </div>
                <div className="mt-1 truncate font-bold">{m.subject}</div>
                <div className="truncate text-xs text-zinc-500">
                  Para {m.company_name ? `${m.company_name} · ` : ''}{m.to_email}
                </div>
                {m.last_error && <div className="text-xs text-red-600">{m.last_error}</div>}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="min-w-0">
        {current ? (
          <div className="space-y-2 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-bold">{current.subject}</div>
                <div className="text-xs text-zinc-500">
                  Para {current.to_email} · {current.code}
                  {current.approved_by ? ` · aprovado por ${current.approved_by}` : ''}
                  {current.sent_at ? ` · enviado ${new Date(current.sent_at).toLocaleString('pt-PT')}` : ''}
                </div>
              </div>
              <StatusPill m={current} />
            </div>
            <div className="flex flex-wrap gap-2">
              {open.includes(current.send_status) && current.approval_status !== 'approved' && (
                <button className={btnPrimary} disabled={busy} onClick={() => void approve([current.id])} data-testid="detail-approve">
                  <CheckCircle2 size={14} /> Aprovar
                </button>
              )}
              {open.includes(current.send_status) && current.approval_status === 'approved' && (
                <button className={btnPrimary} disabled={busy} onClick={() => send([current.id])} data-testid="detail-send">
                  <Send size={14} /> {real ? 'Enviar agora' : 'Enviar (simulado)'}
                </button>
              )}
              {open.includes(current.send_status) && (
                <>
                  <button className={btnGhost} disabled={busy} onClick={() => onEdit(current)}>
                    <PenLine size={14} /> Editar
                  </button>
                  {current.approval_status !== 'rejected' && (
                    <button className={btnGhost} disabled={busy} onClick={() => void reject([current.id])}>
                      <XCircle size={14} /> Rejeitar
                    </button>
                  )}
                  <button className={btnDanger} disabled={busy} onClick={() => void cancel([current.id])}>
                    Cancelar
                  </button>
                </>
              )}
            </div>
            <EmailPreviewFrame html={current.preview_html} title={`Pré-visualização ${current.code}`} />
          </div>
        ) : (
          <div className="flex h-full min-h-[200px] items-center justify-center rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 p-6 text-sm text-zinc-400">
            Clique num e-mail para ver a pré-visualização e aprovar.
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Lista de exclusão e definições
// ---------------------------------------------------------------------------

function SuppressionsView({ overview, onReload }: { overview: EmailOverview; onReload: () => Promise<void> }) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const reasons: Record<string, string> = { unsubscribed: 'Pediu remoção pela ligação', bounced: 'E-mail devolvido', complaint: 'Marcou como spam', manual: 'Adicionado à mão' };
  return (
    <div className="space-y-3 max-w-2xl">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">Estes endereços nunca recebem e-mails, mesmo que estejam selecionados. Quem carrega em "Não quero receber mais e-mails" entra aqui automaticamente.</p>
      <div className="flex gap-2">
        <input className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@empresa.pt" />
        <button
          className={btnGhost}
          disabled={busy || !email.trim()}
          onClick={async () => {
            setBusy(true);
            try {
              await suppressEmail(email.trim());
              setEmail('');
              await onReload();
              showToast('Endereço adicionado à lista de exclusão.', 'success');
            } catch (e) {
              showToast(errMsg(e), 'error');
            } finally {
              setBusy(false);
            }
          }}
        >
          <ShieldOff size={14} /> Excluir
        </button>
      </div>
      <ul className="divide-y divide-zinc-100 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800 text-sm">
        {overview.suppressions.map((s) => (
          <li key={s.email} className="flex justify-between gap-2 p-2">
            <span>{s.email}</span>
            <span className="text-xs text-zinc-500">{reasons[s.reason] || s.reason} · {new Date(s.created_at).toLocaleDateString('pt-PT')}</span>
          </li>
        ))}
        {!overview.suppressions.length && <li className="p-3 text-zinc-400">Lista vazia.</li>}
      </ul>
    </div>
  );
}

function SettingsModal({ settings, sending, onClose, onSaved }: { settings: EmailSettings; sending: EmailOverview['sending']; onClose: () => void; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState<EmailSettings>(settings);
  const [busy, setBusy] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [keyHint, setKeyHint] = useState<string | null>(sending.resend_key_hint);
  const [keyMsg, setKeyMsg] = useState<string | null>(sending.resend_last_check);
  const [testTo, setTestTo] = useState(settings.reply_to || settings.from_email || '');
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const [keyBusy, setKeyBusy] = useState<'key' | 'test' | null>(null);
  const set = (k: keyof EmailSettings, v: string) => setForm((f) => ({ ...f, [k]: k === 'daily_limit' ? Number(v) : v || null }));
  return (
    <div className="fixed inset-0 z-[10000] flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" onKeyDown={(e) => e.key === 'Escape' && onClose()} role="dialog" aria-modal="true">
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white dark:bg-zinc-900 p-5 space-y-3 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-black">Remetente e limites</h3>
          <button className={btnGhost} onClick={onClose} aria-label="Fechar">
            <X size={14} />
          </button>
        </div>
        <label className="block">
          <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Nome do remetente</span>
          <input className={inputCls} value={form.from_name} onChange={(e) => setForm((f) => ({ ...f, from_name: e.target.value }))} />
        </label>
        <label className="block">
          <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">E-mail do remetente (domínio verificado na Resend, ex.: contato@umbulab.com)</span>
          <input className={inputCls} value={form.from_email || ''} onChange={(e) => set('from_email', e.target.value)} />
        </label>
        <label className="block">
          <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Responder para (opcional)</span>
          <input className={inputCls} value={form.reply_to || ''} onChange={(e) => set('reply_to', e.target.value)} />
        </label>
        <label className="block">
          <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Morada em Portugal (rodapé dos e-mails em português de Portugal)</span>
          <input className={inputCls} value={form.postal_address || ''} onChange={(e) => set('postal_address', e.target.value)} data-testid="address-pt" />
        </label>
        <label className="block">
          <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Endereço no Brasil (rodapé dos e-mails em português do Brasil)</span>
          <input className={inputCls} value={form.postal_address_br || ''} onChange={(e) => set('postal_address_br', e.target.value)} data-testid="address-br" />
        </label>
        <p className="text-[11px] text-zinc-500">Cada e-mail mostra só o endereço do país do lead. Se um dos campos ficar vazio, usa o outro.</p>
        <label className="block">
          <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Limite de envios por dia (protege a reputação do domínio)</span>
          <input type="number" min={1} max={500} className={inputCls} value={form.daily_limit} onChange={(e) => set('daily_limit', e.target.value)} />
        </label>
        <button
          className={btnPrimary}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await saveEmailSettings(form);
              showToast('Definições guardadas.', 'success');
              await onSaved();
            } catch (e) {
              showToast(errMsg(e), 'error');
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Guardar
        </button>

        <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3 space-y-2">
          <h4 className="text-sm font-black">Chave da Resend</h4>
          <p className="text-xs text-zinc-500">
            {keyHint ? <>Chave guardada: <strong>{keyHint}</strong>. Para trocar, cole uma nova.</> : 'Cole a chave criada em resend.com → API Keys (começa por re_). Fica cifrada no servidor; ninguém a consegue ler depois.'}
          </p>
          <div className="flex gap-2">
            <input type="password" autoComplete="off" className={inputCls} value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="re_…" data-testid="resend-key" />
            <button
              className={btnPrimary}
              disabled={keyBusy !== null || !apiKey.trim()}
              onClick={async () => {
                setKeyBusy('key');
                try {
                  const r = await saveResendKey(apiKey.trim());
                  setKeyHint(r.key_hint);
                  setKeyMsg(r.message);
                  setApiKey('');
                  showToast('Chave da Resend validada e guardada.', 'success');
                } catch (e) {
                  setKeyMsg(errMsg(e));
                  showToast(errMsg(e), 'error');
                } finally {
                  setKeyBusy(null);
                }
              }}
            >
              {keyBusy === 'key' ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Validar e guardar
            </button>
          </div>
          {keyMsg && <p className="text-xs text-zinc-600 dark:text-zinc-400">{keyMsg}</p>}
        </div>

        <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3 space-y-2">
          <h4 className="text-sm font-black">E-mail de teste</h4>
          <p className="text-xs text-zinc-500">Guarde primeiro as definições acima. O teste vai só para o endereço que indicar.</p>
          <div className="flex gap-2">
            <input className={inputCls} value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="o-seu-email@…" />
            <button
              className={btnGhost}
              disabled={keyBusy !== null || !testTo.trim()}
              onClick={async () => {
                setKeyBusy('test');
                try {
                  const r = await sendTestEmail(testTo.trim());
                  setTestMsg(r.message);
                } catch (e) {
                  setTestMsg(errMsg(e));
                } finally {
                  setKeyBusy(null);
                }
              }}
            >
              {keyBusy === 'test' ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Enviar teste
            </button>
          </div>
          {testMsg && <p className="text-xs text-zinc-600 dark:text-zinc-400">{testMsg}</p>}
        </div>
      </div>
    </div>
  );
}
