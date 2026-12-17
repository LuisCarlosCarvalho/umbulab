/**
 * Regras de copy profissional para os agentes de conteúdo, anúncios e abordagem.
 *
 * Condensado e adaptado para português a partir das skills "social", "copywriting",
 * "ad-creative" e "cold-email" de coreyhaines31/marketingskills (licença MIT,
 * https://github.com/coreyhaines31/marketingskills). Mantido curto de propósito:
 * cada linha entra no prompt e custa tokens.
 */

/** Pilares de conteúdo: cada post do calendário usa um, e no máximo 1 em cada 6 é promocional. */
export const CONTENT_PILLARS = ['educativo', 'bastidores', 'prova', 'objeção', 'história', 'oferta'] as const;

/** Famílias de gancho: o calendário alterna entre elas para não repetir a mesma abertura. */
export const HOOK_FAMILIES = ['curiosidade', 'história', 'valor', 'contrário', 'pergunta do cliente'] as const;

export const COPY_PRINCIPLES = [
  'PRINCÍPIOS DE COPY PROFISSIONAL:',
  '- Clareza antes de criatividade: o leitor percebe o que ganha na primeira frase.',
  '- Benefício antes de característica: diz o que muda na vida do cliente, não só o que o serviço faz.',
  '- Específico em vez de vago: um detalhe concreto do negócio, do cliente ou do processo vale mais do que três adjetivos.',
  '- Linguagem do cliente: usa as palavras que o público usa no briefing, não jargão de agência ("soluções", "sinergias").',
  '- Uma ideia por peça. Se precisa de duas, são duas peças.',
  '- Afirmações só com base na estratégia e no briefing. Nada de números, clientes, credenciais ou garantias que ninguém forneceu; se faltar a prova, descreve o que o serviço faz.',
].join('\n');

export const NO_AI_TELLS = [
  'PROIBIDO (o público reconhece texto gerado por IA e ignora-o):',
  '- Contrastes feitos: "Não é X, é Y", "Não porque X. Porque Y." Diz Y diretamente.',
  '- Listas de negações ("Sem X, sem Y, sem Z") e perguntas respondidas por ti ("O resultado? Mais clientes.").',
  '- Frases feitas: "Diga adeus a", "leve o seu negócio ao próximo nível", "descubra o poder de", "desbloqueie", "no mundo de hoje", "mais do que nunca", "transforme o seu negócio".',
  '- Travessões (—) no texto dos posts: usa ponto final ou mudança de linha.',
  '- Uma frase curta por linha no post inteiro; escreve parágrafos e quebra a linha onde uma pessoa faria pausa.',
  '- Isco de interação ("Concorda?", "Leia outra vez", "Comente SIM") e emojis a abrir cada linha.',
].join('\n');

export const SOCIAL_RULES = [
  'REGRAS DE CONTEÚDO PARA REDES SOCIAIS:',
  '- A primeira linha decide se alguém lê o resto. Ganchos possíveis: curiosidade (uma causa surpreendente para um problema comum), história (algo concreto que aconteceu), valor ("Como [resultado] sem [dor]"), contrário (uma ideia comum que está errada), pergunta que o cliente faz.',
  '- Preenche o gancho com um facto, um detalhe ou uma situação do negócio; a fórmula sozinha soa genérica.',
  '- Cada post serve um pilar: educativo (ensina algo útil), bastidores (como o trabalho é feito), prova (o que se entrega, sem inventar resultados), objeção (responde a uma dúvida que trava a compra), história (cliente-tipo ou situação real do setor), oferta (convite direto). No máximo 1 em cada 6 posts é oferta.',
  '- Termina com uma chamada para ação concreta e de baixo esforço (enviar mensagem, guardar o post, marcar um diagnóstico), ou com uma pergunta real que queres ver respondida.',
  '- Hashtags: 3 a 6, específicas do setor e da localidade; nada de #sucesso ou #motivação.',
].join('\n');

export const CAROUSEL_RULES = [
  'CARROSSÉIS (o slide 1 é a miniatura: tem de funcionar sozinho no feed). Escolhe uma estrutura e escreve cada slide com uma ideia:',
  '- "lista de valor": capa com um número exato e o que se entrega ("5 erros que afastam clientes do seu site"), um item por slide, fecho com ação.',
  '- "problema e sistema": capa com o problema, o problema real por trás, os passos concretos, fecho com convite.',
  '- "técnicas com nome": capa contrária, porque a forma comum falha, uma técnica com nome por slide, síntese e ação.',
  '- "passo a passo": capa com o resultado final, a dor que resolve, a lista de passos, um passo por slide, resultado.',
  'Usa 4 a 6 slides, sem slides de enchimento. A legenda repete o gancho por outras palavras e dá contexto; não copia o slide 1.',
].join('\n');

export const ADS_RULES = [
  'REGRAS DE ANÚNCIOS:',
  '- Cada variante testa UM ângulo diferente (dor, resultado, objeção, prova, urgência legítima); variantes que dizem o mesmo por outras palavras não servem para testar.',
  '- Título curto com o benefício principal; texto principal com o problema do cliente na primeira frase e a ação no fim.',
  '- Chamada para ação de baixo compromisso e clara sobre o que acontece a seguir.',
].join('\n');

export const OUTREACH_RULES = [
  'REGRAS DE ABORDAGEM (e-mail e WhatsApp a frio):',
  '- Soa a uma pessoa a escrever a outra: frases curtas, sem linguagem de folheto.',
  '- A primeira frase é sobre o negócio da pessoa ({{constatacao}}), não sobre a agência.',
  '- Um só pedido, pequeno e fácil de aceitar (uma resposta, 10 minutos, ver o diagnóstico).',
  '- Assunto curto, em minúsculas naturais, sem sensacionalismo nem "Re:" falso.',
].join('\n');

const TELL_PATTERNS: Array<[RegExp, string]> = [
  [/\bn[ãa]o [ée] (?:s[óo] )?[^.,;!?\n]{1,40}[,.]\s*[ée]\s/i, '"Não é X, é Y"'],
  [/diga adeus/i, '"Diga adeus"'],
  [/pr[óo]ximo n[íi]vel/i, '"próximo nível"'],
  [/descubra o poder/i, '"descubra o poder"'],
  [/desbloque(ie|ar|e)/i, '"desbloquear"'],
  [/no mundo de hoje|mais do que nunca/i, 'frase feita'],
  [/\?\s*(concorda|o que acha(m)?|leia outra vez)\??\s*$/i, 'isco de interação'],
  [/—/, 'travessão'],
  [/(^|\n)\s*(o resultado|a melhor parte|o segredo)\?\s/i, 'pergunta respondida pelo próprio texto'],
];

/** Marcas de texto gerado por IA encontradas no texto (avisos para o admin, não bloqueiam). */
export function findAiTells(text: string): string[] {
  const found = TELL_PATTERNS.filter(([re]) => re.test(text)).map(([, label]) => label);
  return [...new Set(found)];
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 3);

/** Semelhança entre dois textos curtos (0 a 1), para apanhar ganchos repetidos de semanas anteriores. */
export function textSimilarity(a: string, b: string): number {
  const A = new Set(norm(a));
  const B = new Set(norm(b));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / Math.min(A.size, B.size);
}
