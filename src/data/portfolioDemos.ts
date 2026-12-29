/**
 * Catálogo das demonstrações do portfólio (páginas estáticas em public/demos/<slug>/).
 * É a origem do seed da tabela `portfolio` (migração 20261228120000) e dá ao visualizador
 * os metadados de cada demonstração. O Supabase continua a ser a fonte que a página lê.
 */
export type PortfolioCategory =
  | 'Criação de Website'
  | 'Designer de logo'
  | 'Blog'
  | 'Branding'
  | 'Designer Grafico'
  | 'EmailMarketing'
  | 'landing page'
  | 'Paginas Convite';

/** Valor gravado na base → rótulo mostrado ao visitante. */
export const PORTFOLIO_CATEGORY_LABELS: Record<string, string> = {
  'Criação de Website': 'Criação de Sites',
  'Designer de logo': 'Design de Logotipos',
  Blog: 'Blog',
  Branding: 'Branding',
  'Designer Grafico': 'Design Gráfico',
  EmailMarketing: 'E-mail Marketing',
  'landing page': 'Landing Pages',
  'Paginas Convite': 'Convites Digitais',
};

/** Serviço (tabela `services`) que o formulário de orçamento deve pré-selecionar. */
export const PORTFOLIO_CATEGORY_SERVICE: Record<string, string> = {
  'Criação de Website': 'Criação de Sites',
  'Designer de logo': 'Criação de Logos',
  Blog: 'Criação de Sites',
  Branding: 'Criação de Logos',
  EmailMarketing: 'Criação de Sites',
  'landing page': 'Criação de Sites',
  'Paginas Convite': 'Criação de Sites',
};

/** Rótulo mostrado ao visitante para o valor de categoria gravado na base. */
export const portfolioCategoryLabel = (value: string) => PORTFOLIO_CATEGORY_LABELS[value] || value;

/** Link para o formulário de orçamento, já com o serviço e o modelo escolhido. */
export function similarProjectHref(item: { title: string; category: string }) {
  const params = new URLSearchParams();
  const service = PORTFOLIO_CATEGORY_SERVICE[item.category];
  if (service) params.set('service', service);
  params.set('modelo', `${item.title} (${portfolioCategoryLabel(item.category)})`);
  return `/contact?${params.toString()}`;
}

export interface PortfolioDemo {
  slug: string;
  title: string;
  category: PortfolioCategory;
  segment: string;
  description: string;
}

export const DEMO_PATH_PREFIX = '/demos/';
export const demoUrl = (slug: string) => `${DEMO_PATH_PREFIX}${slug}/index.html`;
export const demoThumb = (slug: string) => `${DEMO_PATH_PREFIX}${slug}/thumb.webp`;
/** Extrai o slug de um project_url do tipo /demos/<slug>/index.html (ou null). */
export function demoSlugFromUrl(url?: string | null): string | null {
  const m = /^\/demos\/([a-z0-9-]+)\/(?:index\.html)?$/.exec(url || '');
  return m ? m[1] : null;
}

export const PORTFOLIO_DEMOS: PortfolioDemo[] = [
  // Criação de Sites
  { slug: 'site-odontologia-lumen', title: 'Lúmen Odontologia', category: 'Criação de Website', segment: 'Clínica odontológica', description: 'Site minimalista e acolhedor, com tratamentos, equipa, marcação de consulta e perguntas frequentes.' },
  { slug: 'site-restaurante-vertice', title: 'Vértice', category: 'Criação de Website', segment: 'Restaurante contemporâneo', description: 'Site editorial e fotográfico, com menu de degustação, história da casa e reservas.' },
  { slug: 'site-imobiliaria-atrium', title: 'Atrium Imóveis', category: 'Criação de Website', segment: 'Imobiliária de alto padrão', description: 'Vitrine premium com filtros de imóveis, ficha detalhada e contacto com um consultor.' },
  { slug: 'site-logistica-rotavia', title: 'Rotavia Logística', category: 'Criação de Website', segment: 'Transporte e logística', description: 'Site corporativo e industrial, com serviços, rastreio demonstrativo, frota e pedido de cotação.' },
  { slug: 'site-barbearia-navalha', title: 'Navalha Club', category: 'Criação de Website', segment: 'Barbearia premium', description: 'Identidade urbana e contemporânea, com serviços, barbeiros, galeria e agendamento.' },
  // Design de Logotipos
  { slug: 'logo-cafe-moenda', title: 'Moenda', category: 'Designer de logo', segment: 'Cafeteria artesanal', description: 'Marca com selo, variações claras e escuras, apresentação 3D e aplicações em copos e embalagens.' },
  { slug: 'logo-fitness-pulso', title: 'PULSO', category: 'Designer de logo', segment: 'Academia e fitness', description: 'Marca de alta energia, com símbolo dinâmico, versões e mockups de camiseta e fachada.' },
  { slug: 'logo-tech-nodulo', title: 'Nódulo', category: 'Designer de logo', segment: 'Empresa de tecnologia', description: 'Símbolo geométrico em rede, sistema de variações e apresentação tridimensional.' },
  { slug: 'logo-estetica-aurea', title: 'Aurea', category: 'Designer de logo', segment: 'Clínica de estética', description: 'Marca delicada e premium, com bloco acrílico 3D e aplicações em embalagens.' },
  { slug: 'logo-moda-verso', title: 'VERSO', category: 'Designer de logo', segment: 'Marca de roupas', description: 'Wordmark ousado, etiqueta 3D animada e aplicações em sacolas e peças.' },
  { slug: 'logo-natural-raizviva', title: 'Raiz Viva', category: 'Designer de logo', segment: 'Produtos naturais', description: 'Marca orgânica com carimbo de madeira 3D e aplicações em rótulos e sacos de papel.' },
  { slug: 'logo-construcao-alicerce', title: 'Alicerce', category: 'Designer de logo', segment: 'Construção civil', description: 'Símbolo estrutural com vigas em 3D, versões e aplicações em capacete e obra.' },
  { slug: 'logo-pet-bigode', title: 'Bigode', category: 'Designer de logo', segment: 'Pet shop', description: 'Mascote simpático de cão e gato, versões de cor e aplicações em embalagens.' },
  { slug: 'logo-hamburgueria-brasa', title: 'Brasa Burger', category: 'Designer de logo', segment: 'Hamburgueria', description: 'Letreiro neon sobre tijolo, versões e aplicações em embalagem e uniforme.' },
  { slug: 'logo-energia-solaris', title: 'Solaris', category: 'Designer de logo', segment: 'Energia renovável', description: 'Medalhão 3D com símbolo solar em rotação, versões e aplicações institucionais.' },
  // Blog
  { slug: 'blog-tecnologia-sinapse', title: 'Sinapse', category: 'Blog', segment: 'Tecnologia e IA', description: 'Blog com categorias, pesquisa, artigos com barra de leitura e newsletter demonstrativa.' },
  { slug: 'blog-viagens-rotalenta', title: 'Rota Lenta', category: 'Blog', segment: 'Viagens e turismo', description: 'Revista de viagens com grelha editorial, regiões, pesquisa e páginas de reportagem.' },
  { slug: 'blog-receitas-panela', title: 'Panela de Barro', category: 'Blog', segment: 'Gastronomia e receitas', description: 'Receitas com filtros, ajuste de porções, lista de ingredientes e cronómetro por passo.' },
  // Branding
  { slug: 'branding-cafe-altitude', title: 'Altitude Cafés Especiais', category: 'Branding', segment: 'Café especial', description: 'Case completo: posicionamento, logotipo, paleta, tipografia, embalagens e mini manual.' },
  { slug: 'branding-cosmeticos-ervalia', title: 'Ervália', category: 'Branding', segment: 'Cosméticos naturais', description: 'Identidade botânica com arcos, paleta suave, frascos e materiais digitais.' },
  { slug: 'branding-hotel-alvorada', title: 'Casa Alvorada', category: 'Branding', segment: 'Hotel boutique', description: 'Identidade inspirada em azulejos, com papelaria, sinalética e comunicação.' },
  { slug: 'branding-moda-fionovo', title: 'Fio Novo', category: 'Branding', segment: 'Moda sustentável', description: 'Branding de denim reaproveitado, com etiquetas, sacolas e campanha digital.' },
  { slug: 'branding-automacao-cadencia', title: 'Cadência Automação', category: 'Branding', segment: 'Tecnologia e automação', description: 'Sistema visual técnico, com grelha, ícones, interface e apresentação comercial.' },
  // E-mail Marketing
  { slug: 'email-moda-atelie', title: 'Atelier Nove', category: 'EmailMarketing', segment: 'Loja de moda', description: 'Lançamento de coleção, com assunto, preheader, vitrine de peças e versão para celular.' },
  { slug: 'email-restaurante-quintal', title: 'Quintal da Vila', category: 'EmailMarketing', segment: 'Restaurante', description: 'Menu semanal com pratos da horta, chamada para reserva e template HTML para e-mail.' },
  { slug: 'email-imobiliaria-prisma', title: 'Prisma Imóveis', category: 'EmailMarketing', segment: 'Imobiliária', description: 'Seleção de imóveis personalizada, com cartões de imóvel e chamada para visita.' },
  { slug: 'email-academia-ritmo', title: 'Ritmo Academia', category: 'EmailMarketing', segment: 'Academia', description: 'Campanha de desafio de 30 dias, com plano semanal e chamada para garantir a vaga.' },
  { slug: 'email-turismo-horizonte', title: 'Horizonte Viagens', category: 'EmailMarketing', segment: 'Agência de turismo', description: 'Pacote de viagem com roteiro, o que está incluído e chamada para reservar.' },
  { slug: 'email-estetica-lume', title: 'Lume Estética', category: 'EmailMarketing', segment: 'Clínica de estética', description: 'Lançamento de protocolo facial, com etapas do tratamento e agendamento.' },
  { slug: 'email-tech-orbita', title: 'Órbita Software', category: 'EmailMarketing', segment: 'Empresa de tecnologia', description: 'Newsletter de novidades do produto, com destaques e chamada para experimentar.' },
  { slug: 'email-eletronicos-voltz', title: 'Voltz Store', category: 'EmailMarketing', segment: 'Loja de eletrónicos', description: 'Campanha promocional com cupom, grelha de produtos e versão responsiva.' },
  // Landing Pages
  { slug: 'lp-lancamento-mirante', title: 'Mirante Jardins', category: 'landing page', segment: 'Lançamento imobiliário', description: 'Landing editorial com plantas, localização, diferenciais e formulário de interesse.' },
  { slug: 'lp-curso-ia-prompta', title: 'Prompta', category: 'landing page', segment: 'Curso de IA', description: 'Página tecnológica com terminal animado, módulos do curso e perguntas frequentes.' },
  { slug: 'lp-contabilidade-balanco', title: 'Balanço Contabilidade', category: 'landing page', segment: 'Escritório de contabilidade', description: 'Página corporativa com planos, benefícios, perguntas frequentes e pedido de proposta.' },
  { slug: 'lp-estetica-maison', title: 'Maison Nácar', category: 'landing page', segment: 'Clínica de estética', description: 'Página premium com tratamentos faciais, etapas da consulta e agendamento.' },
  { slug: 'lp-software-gestor', title: 'Gestor+', category: 'landing page', segment: 'Software de gestão', description: 'Página SaaS minimalista com painel interativo, funcionalidades e pedido de demonstração.' },
  { slug: 'lp-solar-raiar', title: 'Raiar Energia Solar', category: 'landing page', segment: 'Energia solar', description: 'Página comercial com simulador ilustrativo de economia e pedido de orçamento.' },
  // Convites Digitais
  { slug: 'convite-7anos-theo', title: 'Theo 7 anos', category: 'Paginas Convite', segment: 'Aniversário infantil · 7 anos', description: 'Convite espacial lúdico, com contagem regressiva, confirmação e compartilhamento no WhatsApp.' },
  { slug: 'convite-10anos-lara', title: 'Expedição Lara 10', category: 'Paginas Convite', segment: 'Aniversário · 10 anos', description: 'Mapa do tesouro ilustrado, programação da aventura e confirmação por equipe.' },
  { slug: 'convite-15anos-valentina', title: 'Valentina XV', category: 'Paginas Convite', segment: 'Festa de 15 anos', description: 'Convite elegante azul-noite, com galeria, traje, contagem e confirmação.' },
  { slug: 'convite-30anos-rafa', title: 'Rafa 30', category: 'Paginas Convite', segment: 'Aniversário · 30 anos', description: 'Convite retrô e descontraído, com playlist coletiva para votar e confirmação.' },
  { slug: 'convite-60anos-helena', title: 'Helena 60', category: 'Paginas Convite', segment: 'Aniversário · 60 anos', description: 'Convite clássico com louros dourados, programa do almoço e recado para a aniversariante.' },
  { slug: 'convite-80anos-antonio', title: 'Vô Antônio 80', category: 'Paginas Convite', segment: 'Aniversário · 80 anos', description: 'Convite afetivo com carta, linha do tempo da família e confirmação.' },
  { slug: 'convite-casamento-ana-pedro', title: 'Ana & Pedro', category: 'Paginas Convite', segment: 'Casamento', description: 'Convite romântico com história do casal, programa, galeria, lista de presentes e RSVP.' },
  { slug: 'convite-corporativo-conecta', title: 'Conecta Summit', category: 'Paginas Convite', segment: 'Evento corporativo', description: 'Convite institucional com agenda por período, oradores, local e inscrição.' },
];
