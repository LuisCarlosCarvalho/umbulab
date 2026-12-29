import type { BlogPost } from '../types';

export type BlogListItem = Pick<BlogPost, 'id' | 'title' | 'slug' | 'excerpt' | 'featured_image_url' | 'published_at'>;
/** Colunas da listagem: o conteúdo completo só é pedido na página do artigo. */
export const BLOG_LIST_COLUMNS = 'id, title, slug, excerpt, featured_image_url, published_at';

export const foldText = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export const BLOG_TOPICS = [
  { key: 'seguranca', label: 'Segurança', re: /\b(seguranca|privacidade|golpes?|fraudes?|hackers?|ataques?|vazamentos?|senhas?|virus|malware|phishing|criptografia|ciber\w*)\b/ },
  { key: 'marketing', label: 'Marketing e SEO', re: /\b(marketing|seo|anuncios?|publicidade|trafego|redes sociais|instagram|google ads|buscas?|pesquisa do google|conversao|branding)\b/ },
  { key: 'ia', label: 'Inteligência Artificial', re: /\b(ia|ai|inteligencia artificial|chatgpt|gpt[-\w]*|openai|gemini|claude|anthropic|copilot|chatbots?|llms?|deepseek)\b/ },
  { key: 'negocios', label: 'Negócios', re: /\b(negocios?|empresas?|mercado|vendas|startups?|investiment\w*|economia|empreended\w*|loja|e-?commerce|clientes?)\b/ },
  { key: 'tecnologia', label: 'Tecnologia', re: /./ },
] as const;

export type BlogTopicKey = (typeof BLOG_TOPICS)[number]['key'];

/** Tema do artigo a partir do título e do resumo (os artigos não têm coluna de categoria). O título tem prioridade. */
export function blogTopic(post: { title: string; excerpt?: string | null }): (typeof BLOG_TOPICS)[number] {
  const title = foldText(post.title);
  const all = foldText(`${post.title} ${post.excerpt || ''}`);
  const specific = BLOG_TOPICS.slice(0, -1);
  return specific.find((t) => t.re.test(title)) || specific.find((t) => t.re.test(all)) || BLOG_TOPICS[BLOG_TOPICS.length - 1];
}

/** Foto genérica que o antigo importador RSS punha em todos os artigos sem imagem. */
const IMPORT_PLACEHOLDER = 'photo-1499951360447-b19be8fe80f5';

/** URL de capa utilizável; null quando falta, é a foto genérica do importador ou nem sequer é uma imagem. */
export function blogCoverUrl(url: string | null | undefined): string | null {
  if (!url || url.includes(IMPORT_PLACEHOLDER) || /youtube\.com|youtu\.be|vimeo\.com/i.test(url)) return null;
  return url;
}

/** Artigo copiado de outro site pelo antigo importador RSS. */
export function isImportedPost(post: { featured_image_url?: string | null }): boolean {
  const url = post.featured_image_url || '';
  return url.includes(IMPORT_PLACEHOLDER) || /youtube\.com\/embed/i.test(url);
}

export const formatBlogDate = (value: string) =>
  new Date(value).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
