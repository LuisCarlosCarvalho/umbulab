import { useEffect, useState } from 'react';
import { Copy, Download, Loader2, Plus, Send, Trash2, X } from 'lucide-react';
import { showToast } from '../../../../components/ui/Toast';
import { DIRECTOR, SECTOR_KEYS, SECTOR_META } from './agentsMeta';
import { Field } from './Field';
import { MiniMarkdown } from './MiniMarkdown';
import { saveText, type OfficeCall, type OfficeKnowledge, type OfficeNote, type OfficeSkill, type OfficeState, type OfficeTeam } from './officeApi';
import { ghost, input, primary } from './officeUi';

type Tab = 'skills' | 'agents' | 'notes' | 'templates';
type Edit = { kind: 'skill'; v: OfficeSkill } | { kind: 'note'; v: OfficeNote };

/** O que a equipe sabe: skills, jeito de cada setor ou agente, notas e os modelos de gestão. */
export function KnowledgePanel({ office, team, call, agent, onUse }: { office: OfficeState; team: OfficeTeam | null; call: OfficeCall; agent: string | null; onUse: (text: string) => void }) {
  const label = (k: string) => { const a = office.agents.find((x) => x.key === k); return a ? office.config.names[k] || a.name : SECTOR_META[k]?.name || k; };
  const who = (a: string[]) => (a.length ? a.map(label).join(', ') : 'Toda a equipe');
  const agentOptions = (withSector: boolean) => SECTOR_KEYS.map((s) => <optgroup key={s} label={SECTOR_META[s].name}>{withSector && s !== 's01' && <option value={s}>Setor inteiro: {SECTOR_META[s].name}</option>}{office.agents.filter((a) => a.sector === s).map((a) => <option key={a.key} value={a.key}>{label(a.key)}</option>)}</optgroup>);
  const [model, setModel] = useState<string | null>(null);
  const [data, setData] = useState<{ knowledge: OfficeKnowledge; version: string | null } | null>(null);
  const [tab, setTab] = useState<Tab>(agent ? 'agents' : 'skills');
  const [edit, setEdit] = useState<Edit | null>(null);
  const [who1, setWho1] = useState(agent || DIRECTOR);
  const [style, setStyle] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [drop, setDrop] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let gone = false;
    call<{ knowledge: OfficeKnowledge; version: string | null }>('office_knowledge').then((r) => { if (!gone) setData(r); }).catch((e: Error) => { if (!gone) setError(e.message); });
    return () => { gone = true; };
  }, [call]);
  const save = async (patch: Partial<OfficeKnowledge>) => {
    setBusy(true);
    try { setData(await call('office_knowledge', { patch, version: data?.version || '' })); showToast('Guardado.', 'success'); return true; } catch (e) { showToast((e as Error).message, 'error'); return false; } finally { setBusy(false); }
  };
  if (error) return <p className="p-2 pr-10 text-sm text-amber-200">{error}</p>;
  if (!data) return <div className="flex justify-center p-8"><Loader2 className="animate-spin text-slate-400" /></div>;
  const k = data.knowledge;

  if (edit) {
    const skill = edit.kind === 'skill' ? edit.v : null;
    const set = (p: Partial<OfficeSkill & OfficeNote>) => setEdit({ ...edit, v: { ...edit.v, ...p } } as Edit);
    return (
      <form className="space-y-4" onSubmit={async (e) => {
        e.preventDefault();
        const put = <T extends { id: string }>(l: T[], v: T) => (v.id ? l.map((x) => (x.id === v.id ? v : x)) : [v, ...l]);
        if (await save(edit.kind === 'skill' ? { skills: put(k.skills, edit.v) } : { notes: put(k.notes, edit.v) })) setEdit(null);
      }}>
        <h3 className="pr-10 text-xl font-extrabold !text-white">{edit.v.id ? 'Editar' : 'Criar'} {skill ? 'skill' : 'nota'}</h3>
        <Field label="Nome" tip={skill ? 'Como a equipe reconhece esta tarefa.' : 'Use palavras que aparecem nos seus pedidos: é por elas que a equipe encontra a nota.'}><input required maxLength={80} value={edit.v.title} onChange={(e) => set({ title: e.target.value })} className={input} placeholder={skill ? 'Proposta comercial UmbuLab' : 'Preços dos sites'} /></Field>
        <Field label={skill ? 'Passo a passo' : 'Texto'} tip={skill ? 'Escreva como explicaria a uma pessoa nova: o que fazer, em que ordem e como fica o resultado.' : 'Factos que a equipe deve lembrar. Não guarde senhas nem dados pessoais de clientes.'}><textarea required minLength={5} maxLength={skill ? 8000 : 4000} rows={10} value={edit.v.text} onChange={(e) => set({ text: e.target.value })} className={input} /></Field>
        {skill && <fieldset><legend className="mb-2 text-xs font-semibold text-slate-300">Quem usa (nenhum escolhido = toda a equipe)</legend><div className="flex flex-wrap gap-1.5">{SECTOR_KEYS.map((a) => { const on = skill.agents.includes(a); return <button key={a} type="button" aria-pressed={on} onClick={() => set({ agents: on ? skill.agents.filter((x) => x !== a) : [...skill.agents, a] })} className={`rounded-full px-3 py-1.5 text-xs font-bold ${on ? 'bg-umbu-neon text-zinc-950' : 'bg-white/10 text-slate-300'}`}>{SECTOR_META[a].short}</button>; })}
          {skill.agents.filter((a) => !SECTOR_META[a]).map((a) => <button key={a} type="button" aria-label={`Tirar ${label(a)}`} onClick={() => set({ agents: skill.agents.filter((x) => x !== a) })} className="flex items-center gap-1 rounded-full bg-umbu-neon px-3 py-1.5 text-xs font-bold text-zinc-950">{label(a)} <X size={12} /></button>)}</div>
          <select aria-label="Juntar um agente" value="" onChange={(e) => { if (e.target.value && !skill.agents.includes(e.target.value)) set({ agents: [...skill.agents, e.target.value] }); }} className={`${input} mt-2 [&_*]:text-zinc-900`}><option value="">Juntar só um agente…</option>{agentOptions(false)}</select></fieldset>}
        <div className="flex gap-2"><button type="button" onClick={() => setEdit(null)} className={`${ghost} flex-1`}>Voltar</button><button type="submit" disabled={busy} className={`${primary} flex-1`}>Guardar</button></div>
      </form>
    );
  }

  const row = (id: string, title: string, sub: string, open: () => void, del: () => void, extra?: React.ReactNode) => (
    <li key={id} className="rounded-2xl bg-white/[0.05] p-3 ring-1 ring-white/10">
      <div className="flex items-start gap-2"><button type="button" onClick={open} className="min-w-0 flex-1 text-left"><span className="block text-sm font-bold text-white">{title}</span><span className="block truncate text-xs text-slate-400">{sub}</span></button>{extra}</div>
      <div className="mt-2 flex gap-4 text-xs font-bold text-slate-400"><button type="button" onClick={open} className="hover:text-white">Editar</button>
        {drop === id ? <><button type="button" disabled={busy} onClick={() => { setDrop(null); del(); }} className="text-amber-300">Sim, apagar</button><button type="button" onClick={() => setDrop(null)}>Manter</button></> : <button type="button" onClick={() => setDrop(id)} className="flex items-center gap-1 hover:text-white"><Trash2 size={12} /> Apagar</button>}</div>
    </li>
  );
  const setup = k.agents[who1] || { style: '', brain: 'fast' as const, chat_since: null };
  return (
    <div className="space-y-4">
      <div className="pr-10"><h3 className="text-xl font-extrabold !text-white">Conhecimento</h3><p className="mt-1 text-sm text-slate-400">Também pode ensinar por conversa: "crie uma skill para…", "lembre que…". Só fica guardado com o seu sim.</p></div>
      <div role="tablist" className="grid grid-cols-4 gap-1 rounded-xl bg-white/[0.06] p-1">{([['skills', 'Skills'], ['agents', 'Agentes'], ['notes', 'Notas'], ['templates', 'Modelos']] as Array<[Tab, string]>).map(([t, l]) => <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-lg py-2 text-sm font-bold ${tab === t ? 'bg-umbu-neon text-zinc-950' : 'text-slate-300 hover:text-white'}`}>{l}</button>)}</div>
      {tab === 'skills' && <>
        <ul className="space-y-2">{k.skills.map((s) => row(s.id, s.title, who(s.agents), () => setEdit({ kind: 'skill', v: s }), () => void save({ skills: k.skills.filter((x) => x.id !== s.id) }),
          <button type="button" role="switch" aria-checked={s.enabled} aria-label={`${s.title}: ${s.enabled ? 'ligada' : 'desligada'}`} disabled={busy} onClick={() => void save({ skills: k.skills.map((x) => (x.id === s.id ? { ...x, enabled: !x.enabled } : x)) })} className={`h-6 w-11 shrink-0 rounded-full p-0.5 ${s.enabled ? 'bg-umbu-neon' : 'bg-white/20'}`}><span className={`block h-5 w-5 rounded-full bg-white transition ${s.enabled ? 'translate-x-5' : ''}`} /></button>))}</ul>
        {!k.skills.length && <p className="rounded-2xl bg-white/[0.04] p-4 text-sm text-slate-400">Uma skill é um passo a passo que o agente segue sempre que faz aquela tarefa. Comece pela tarefa que mais repete.</p>}
        {k.skills.length < 30 && <button type="button" onClick={() => setEdit({ kind: 'skill', v: { id: '', title: '', text: '', agents: [], enabled: true } })} className={`${primary} w-full`}><Plus size={16} /> Nova skill</button>}
      </>}
      {tab === 'notes' && <>
        <ul className="space-y-2">{k.notes.map((n) => row(n.id, n.title, n.text, () => setEdit({ kind: 'note', v: n }), () => void save({ notes: k.notes.filter((x) => x.id !== n.id) })))}</ul>
        {!k.notes.length && <p className="rounded-2xl bg-white/[0.04] p-4 text-sm text-slate-400">A memória da equipe: preços, decisões, preferências de clientes. Os agentes consultam as notas ligadas a cada pedido.</p>}
        {k.notes.length < 100 && <button type="button" onClick={() => setEdit({ kind: 'note', v: { id: '', title: '', text: '', created_at: '' } })} className={`${primary} w-full`}><Plus size={16} /> Nova nota</button>}
      </>}
      {tab === 'templates' && <>
        <p className="text-sm text-slate-400">Os modelos de gestão do seu plano de operações. Preencha um e entregue-o à equipe.</p>
        <ul className="space-y-2">{(team?.templates || []).map((t) => <li key={t.key} className="rounded-2xl bg-white/[0.05] ring-1 ring-white/10"><button type="button" aria-expanded={model === t.key} onClick={() => setModel(model === t.key ? null : t.key)} className="w-full p-3 text-left text-sm font-bold text-white">{t.title}</button>
          {model === t.key && <div className="space-y-3 border-t border-white/10 p-3"><MiniMarkdown text={t.text} /><div className="flex flex-wrap gap-2"><button type="button" onClick={() => onUse(t.text)} className={primary}><Send size={15} /> Usar num pedido</button><button type="button" onClick={() => { navigator.clipboard.writeText(t.text).then(() => showToast('Copiado.', 'success'), () => showToast('Não foi possível copiar.', 'error')); }} className={ghost}><Copy size={15} /> Copiar</button><button type="button" onClick={() => saveText(t.title, t.text)} className={ghost}><Download size={15} /> Baixar</button></div></div>}</li>)}</ul>
      </>}
      {tab === 'agents' && (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save({ agents: { ...k.agents, [who1]: { ...setup, style: style ?? setup.style } } }).then((ok) => { if (ok) setStyle(null); }); }}>
          <Field label="Setor ou agente" tip="O que define num setor vale para todos os agentes dele. Num agente, vale só para ele."><select value={who1} onChange={(e) => { setWho1(e.target.value); setStyle(null); }} className={`${input} [&_*]:text-zinc-900`}>{agentOptions(true)}</select></Field>
          <Field label="Jeito de trabalhar" tip="Tom, formato e manias deste agente. Não muda as regras de segurança nem os limites de gasto."><textarea rows={5} maxLength={1500} value={style ?? setup.style} onChange={(e) => setStyle(e.target.value)} className={input} placeholder="Respostas curtas, com exemplos. Comece sempre pelo resultado." /></Field>
          <div className="grid gap-2" role="radiogroup" aria-label="Modelo de IA">{([['fast', 'Rápido', 'Gemini 3.5 Flash-Lite. Mais barato, bom para quase tudo.'], ['strong', 'Mais capaz', 'Gemini 3.6 Flash. Raciocina melhor e custa cerca de 3 a 5 vezes mais por pedido.']] as const).map(([b, t, d]) => <button key={b} type="button" role="radio" aria-checked={setup.brain === b} disabled={busy} onClick={() => void save({ agents: { ...k.agents, [who1]: { ...setup, brain: b } } })} className={`rounded-xl p-3 text-left ring-1 ${setup.brain === b ? 'bg-umbu-neon/15 ring-umbu-neon' : 'bg-white/[0.04] ring-white/10 hover:bg-white/10'}`}><span className="block text-sm font-bold text-white">{t}</span><span className="block text-xs text-slate-400">{d}</span></button>)}</div>
          <button type="submit" disabled={busy || style === null} className={`${primary} w-full`}>Guardar jeito</button>
        </form>
      )}
    </div>
  );
}
