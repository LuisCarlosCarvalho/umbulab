/**
 * Validação de empresas brasileiras por CNPJ — BrasilAPI (dados públicos da Receita Federal).
 * Gratuita, sem chave. Só se guarda informação da EMPRESA: o quadro de sócios (QSA), que contém
 * dados pessoais, nunca é armazenado (minimização LGPD).
 */

export class CnpjError extends Error {
  constructor(message: string, readonly code: 'INVALID_CNPJ' | 'NOT_FOUND' | 'SOURCE_UNAVAILABLE') {
    super(message);
  }
}

/** Valida os dígitos verificadores do CNPJ (sem pedidos externos). */
export function normalizeCnpj(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length !== 14) throw new CnpjError('CNPJ inválido: deve ter 14 dígitos.', 'INVALID_CNPJ');
  if (/^(\d)\1{13}$/.test(digits)) throw new CnpjError('CNPJ inválido: sequência de dígitos repetidos.', 'INVALID_CNPJ');
  const calc = (base: string, weights: number[]) => {
    const sum = base.split('').reduce((acc, d, i) => acc + Number(d) * weights[i], 0);
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  const d1 = calc(digits.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = calc(digits.slice(0, 12) + d1, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  if (Number(digits[12]) !== d1 || Number(digits[13]) !== d2) {
    throw new CnpjError('CNPJ inválido: dígitos verificadores não conferem.', 'INVALID_CNPJ');
  }
  return digits;
}

export interface CnpjRecord {
  cnpj: string;
  razao_social: string | null;
  nome_fantasia: string | null;
  situacao_cadastral: string | null;
  data_inicio_atividade: string | null;
  cnae_principal: string | null;
  porte: string | null;
  opcao_pelo_simples: boolean | null;
  opcao_pelo_mei: boolean | null;
  municipio: string | null;
  uf: string | null;
  bairro: string | null;
  source: 'BrasilAPI (Receita Federal)';
  validated_at: string;
}

export async function lookupCnpj(raw: string, fetchFn: typeof fetch = fetch): Promise<CnpjRecord> {
  const cnpj = normalizeCnpj(raw);
  let resp: Response;
  try {
    resp = await fetchFn(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'UmbuLab-GrowthOS/0.2 (validacao CNPJ)' },
      signal: AbortSignal.timeout(12000),
    });
  } catch (err) {
    throw new CnpjError(`BrasilAPI indisponível: ${(err as Error).message}`, 'SOURCE_UNAVAILABLE');
  }
  if (resp.status === 404) throw new CnpjError('CNPJ não encontrado na Receita Federal (via BrasilAPI).', 'NOT_FOUND');
  if (!resp.ok) throw new CnpjError(`BrasilAPI respondeu HTTP ${resp.status}.`, 'SOURCE_UNAVAILABLE');
  const j = (await resp.json()) as Record<string, any>;
  return {
    cnpj,
    razao_social: j.razao_social ?? null,
    nome_fantasia: j.nome_fantasia || null,
    situacao_cadastral: j.descricao_situacao_cadastral ?? null,
    data_inicio_atividade: j.data_inicio_atividade ?? null,
    cnae_principal: j.cnae_fiscal_descricao ?? null,
    porte: j.porte ?? null,
    opcao_pelo_simples: typeof j.opcao_pelo_simples === 'boolean' ? j.opcao_pelo_simples : null,
    opcao_pelo_mei: typeof j.opcao_pelo_mei === 'boolean' ? j.opcao_pelo_mei : null,
    municipio: j.municipio ?? null,
    uf: j.uf ?? null,
    bairro: j.bairro ?? null,
    source: 'BrasilAPI (Receita Federal)',
    validated_at: new Date().toISOString(),
  };
}
