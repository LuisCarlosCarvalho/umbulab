import React from 'react';

/** Markdown simples das entregas, sem HTML: títulos, listas, negrito e tabelas. */
const inline = (s: string) => s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <strong key={i} className="font-bold text-white">{p.slice(2, -2)}</strong> : <React.Fragment key={i}>{p.replace(/`/g, '')}</React.Fragment>));
const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

export function MiniMarkdown({ text }: { text: string }) {
  const lines = text.replace(/\r/g, '').split('\n');
  const out: React.ReactNode[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!l.trim()) continue;
    const h = /^(#{1,4})\s+(.*)/.exec(l);
    if (h) { out.push(h[1].length < 3 ? <h4 key={i} className="pt-3 text-base font-extrabold text-white">{inline(h[2])}</h4> : <h5 key={i} className="pt-2 text-sm font-bold text-white">{inline(h[2])}</h5>); continue; }
    if (/^\s*([-*_])\1{2,}\s*$/.test(l)) { out.push(<hr key={i} className="border-white/10" />); continue; }
    if (l.includes('|') && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[i + 1] || '')) {
      const head = cells(l), rows: string[][] = [];
      let j = i + 2;
      for (; j < lines.length && lines[j].includes('|'); j++) rows.push(cells(lines[j]));
      out.push(
        <div key={i} className="overflow-x-auto"><table className="w-full text-left text-xs">
          <thead><tr>{head.map((c, k) => <th key={k} className="border-b border-white/20 px-2 py-1.5 font-bold text-white">{inline(c)}</th>)}</tr></thead>
          <tbody>{rows.map((r, a) => <tr key={a}>{r.map((c, k) => <td key={k} className="border-b border-white/10 px-2 py-1.5 align-top">{inline(c)}</td>)}</tr>)}</tbody>
        </table></div>
      );
      i = j - 1;
      continue;
    }
    const li = /^(\s*)(?:([-*•])|(\d+)[.)])\s+(.*)/.exec(l);
    if (li) { out.push(<p key={i} className="flex gap-2" style={{ paddingLeft: Math.min(3, Math.floor(li[1].length / 2)) * 14 }}><span className="shrink-0 font-bold text-umbu-neon">{li[3] ? `${li[3]}.` : '•'}</span><span>{inline(li[4])}</span></p>); continue; }
    out.push(<p key={i}>{inline(l.replace(/^>\s?/, ''))}</p>);
  }
  return <div className="space-y-2 break-words text-sm leading-relaxed text-slate-300">{out}</div>;
}
