-- Portfólio: 45 projetos demonstrativos (páginas estáticas em public/demos/<slug>/).
-- Idempotente: as colunas só são criadas se faltarem (a produção já as tem) e cada demonstração
-- só é inserida se ainda não existir uma linha com o mesmo project_url. Não altera nem apaga projetos existentes.

ALTER TABLE public.portfolio ADD COLUMN IF NOT EXISTS client_name text;
ALTER TABLE public.portfolio ADD COLUMN IF NOT EXISTS project_type text;
ALTER TABLE public.portfolio ADD COLUMN IF NOT EXISTS gallery_images text[] DEFAULT '{}'::text[];
ALTER TABLE public.portfolio ADD COLUMN IF NOT EXISTS challenge text;
ALTER TABLE public.portfolio ADD COLUMN IF NOT EXISTS solution text;
ALTER TABLE public.portfolio ADD COLUMN IF NOT EXISTS is_featured boolean DEFAULT false;
ALTER TABLE public.portfolio ADD COLUMN IF NOT EXISTS laptop_image_url text;
ALTER TABLE public.portfolio ADD COLUMN IF NOT EXISTS tablet_image_url text;
ALTER TABLE public.portfolio ADD COLUMN IF NOT EXISTS mobile_image_url text;

INSERT INTO public.portfolio (title, category, image_url, project_url, description, is_active, client_name, project_type, created_at)
SELECT v.title, v.category, v.image_url, v.project_url, v.description, true, 'Projeto demonstrativo', v.segment,
       now() - (v.ord * interval '1 second')
FROM (VALUES
  (0, 'Lúmen Odontologia', 'Criação de Website', 'Clínica odontológica', 'Site minimalista e acolhedor, com tratamentos, equipa, marcação de consulta e perguntas frequentes.', '/demos/site-odontologia-lumen/thumb.webp', '/demos/site-odontologia-lumen/index.html'),
  (1, 'Vértice', 'Criação de Website', 'Restaurante contemporâneo', 'Site editorial e fotográfico, com menu de degustação, história da casa e reservas.', '/demos/site-restaurante-vertice/thumb.webp', '/demos/site-restaurante-vertice/index.html'),
  (2, 'Atrium Imóveis', 'Criação de Website', 'Imobiliária de alto padrão', 'Vitrine premium com filtros de imóveis, ficha detalhada e contacto com um consultor.', '/demos/site-imobiliaria-atrium/thumb.webp', '/demos/site-imobiliaria-atrium/index.html'),
  (3, 'Rotavia Logística', 'Criação de Website', 'Transporte e logística', 'Site corporativo e industrial, com serviços, rastreio demonstrativo, frota e pedido de cotação.', '/demos/site-logistica-rotavia/thumb.webp', '/demos/site-logistica-rotavia/index.html'),
  (4, 'Navalha Club', 'Criação de Website', 'Barbearia premium', 'Identidade urbana e contemporânea, com serviços, barbeiros, galeria e agendamento.', '/demos/site-barbearia-navalha/thumb.webp', '/demos/site-barbearia-navalha/index.html'),
  (5, 'Moenda', 'Designer de logo', 'Cafeteria artesanal', 'Marca com selo, variações claras e escuras, apresentação 3D e aplicações em copos e embalagens.', '/demos/logo-cafe-moenda/thumb.webp', '/demos/logo-cafe-moenda/index.html'),
  (6, 'PULSO', 'Designer de logo', 'Academia e fitness', 'Marca de alta energia, com símbolo dinâmico, versões e mockups de camiseta e fachada.', '/demos/logo-fitness-pulso/thumb.webp', '/demos/logo-fitness-pulso/index.html'),
  (7, 'Nódulo', 'Designer de logo', 'Empresa de tecnologia', 'Símbolo geométrico em rede, sistema de variações e apresentação tridimensional.', '/demos/logo-tech-nodulo/thumb.webp', '/demos/logo-tech-nodulo/index.html'),
  (8, 'Aurea', 'Designer de logo', 'Clínica de estética', 'Marca delicada e premium, com bloco acrílico 3D e aplicações em embalagens.', '/demos/logo-estetica-aurea/thumb.webp', '/demos/logo-estetica-aurea/index.html'),
  (9, 'VERSO', 'Designer de logo', 'Marca de roupas', 'Wordmark ousado, etiqueta 3D animada e aplicações em sacolas e peças.', '/demos/logo-moda-verso/thumb.webp', '/demos/logo-moda-verso/index.html'),
  (10, 'Raiz Viva', 'Designer de logo', 'Produtos naturais', 'Marca orgânica com carimbo de madeira 3D e aplicações em rótulos e sacos de papel.', '/demos/logo-natural-raizviva/thumb.webp', '/demos/logo-natural-raizviva/index.html'),
  (11, 'Alicerce', 'Designer de logo', 'Construção civil', 'Símbolo estrutural com vigas em 3D, versões e aplicações em capacete e obra.', '/demos/logo-construcao-alicerce/thumb.webp', '/demos/logo-construcao-alicerce/index.html'),
  (12, 'Bigode', 'Designer de logo', 'Pet shop', 'Mascote simpático de cão e gato, versões de cor e aplicações em embalagens.', '/demos/logo-pet-bigode/thumb.webp', '/demos/logo-pet-bigode/index.html'),
  (13, 'Brasa Burger', 'Designer de logo', 'Hamburgueria', 'Letreiro neon sobre tijolo, versões e aplicações em embalagem e uniforme.', '/demos/logo-hamburgueria-brasa/thumb.webp', '/demos/logo-hamburgueria-brasa/index.html'),
  (14, 'Solaris', 'Designer de logo', 'Energia renovável', 'Medalhão 3D com símbolo solar em rotação, versões e aplicações institucionais.', '/demos/logo-energia-solaris/thumb.webp', '/demos/logo-energia-solaris/index.html'),
  (15, 'Sinapse', 'Blog', 'Tecnologia e IA', 'Blog com categorias, pesquisa, artigos com barra de leitura e newsletter demonstrativa.', '/demos/blog-tecnologia-sinapse/thumb.webp', '/demos/blog-tecnologia-sinapse/index.html'),
  (16, 'Rota Lenta', 'Blog', 'Viagens e turismo', 'Revista de viagens com grelha editorial, regiões, pesquisa e páginas de reportagem.', '/demos/blog-viagens-rotalenta/thumb.webp', '/demos/blog-viagens-rotalenta/index.html'),
  (17, 'Panela de Barro', 'Blog', 'Gastronomia e receitas', 'Receitas com filtros, ajuste de porções, lista de ingredientes e cronómetro por passo.', '/demos/blog-receitas-panela/thumb.webp', '/demos/blog-receitas-panela/index.html'),
  (18, 'Altitude Cafés Especiais', 'Branding', 'Café especial', 'Case completo: posicionamento, logotipo, paleta, tipografia, embalagens e mini manual.', '/demos/branding-cafe-altitude/thumb.webp', '/demos/branding-cafe-altitude/index.html'),
  (19, 'Ervália', 'Branding', 'Cosméticos naturais', 'Identidade botânica com arcos, paleta suave, frascos e materiais digitais.', '/demos/branding-cosmeticos-ervalia/thumb.webp', '/demos/branding-cosmeticos-ervalia/index.html'),
  (20, 'Casa Alvorada', 'Branding', 'Hotel boutique', 'Identidade inspirada em azulejos, com papelaria, sinalética e comunicação.', '/demos/branding-hotel-alvorada/thumb.webp', '/demos/branding-hotel-alvorada/index.html'),
  (21, 'Fio Novo', 'Branding', 'Moda sustentável', 'Branding de denim reaproveitado, com etiquetas, sacolas e campanha digital.', '/demos/branding-moda-fionovo/thumb.webp', '/demos/branding-moda-fionovo/index.html'),
  (22, 'Cadência Automação', 'Branding', 'Tecnologia e automação', 'Sistema visual técnico, com grelha, ícones, interface e apresentação comercial.', '/demos/branding-automacao-cadencia/thumb.webp', '/demos/branding-automacao-cadencia/index.html'),
  (23, 'Atelier Nove', 'EmailMarketing', 'Loja de moda', 'Lançamento de coleção, com assunto, preheader, vitrine de peças e versão para celular.', '/demos/email-moda-atelie/thumb.webp', '/demos/email-moda-atelie/index.html'),
  (24, 'Quintal da Vila', 'EmailMarketing', 'Restaurante', 'Menu semanal com pratos da horta, chamada para reserva e template HTML para e-mail.', '/demos/email-restaurante-quintal/thumb.webp', '/demos/email-restaurante-quintal/index.html'),
  (25, 'Prisma Imóveis', 'EmailMarketing', 'Imobiliária', 'Seleção de imóveis personalizada, com cartões de imóvel e chamada para visita.', '/demos/email-imobiliaria-prisma/thumb.webp', '/demos/email-imobiliaria-prisma/index.html'),
  (26, 'Ritmo Academia', 'EmailMarketing', 'Academia', 'Campanha de desafio de 30 dias, com plano semanal e chamada para garantir a vaga.', '/demos/email-academia-ritmo/thumb.webp', '/demos/email-academia-ritmo/index.html'),
  (27, 'Horizonte Viagens', 'EmailMarketing', 'Agência de turismo', 'Pacote de viagem com roteiro, o que está incluído e chamada para reservar.', '/demos/email-turismo-horizonte/thumb.webp', '/demos/email-turismo-horizonte/index.html'),
  (28, 'Lume Estética', 'EmailMarketing', 'Clínica de estética', 'Lançamento de protocolo facial, com etapas do tratamento e agendamento.', '/demos/email-estetica-lume/thumb.webp', '/demos/email-estetica-lume/index.html'),
  (29, 'Órbita Software', 'EmailMarketing', 'Empresa de tecnologia', 'Newsletter de novidades do produto, com destaques e chamada para experimentar.', '/demos/email-tech-orbita/thumb.webp', '/demos/email-tech-orbita/index.html'),
  (30, 'Voltz Store', 'EmailMarketing', 'Loja de eletrónicos', 'Campanha promocional com cupom, grelha de produtos e versão responsiva.', '/demos/email-eletronicos-voltz/thumb.webp', '/demos/email-eletronicos-voltz/index.html'),
  (31, 'Mirante Jardins', 'landing page', 'Lançamento imobiliário', 'Landing editorial com plantas, localização, diferenciais e formulário de interesse.', '/demos/lp-lancamento-mirante/thumb.webp', '/demos/lp-lancamento-mirante/index.html'),
  (32, 'Prompta', 'landing page', 'Curso de IA', 'Página tecnológica com terminal animado, módulos do curso e perguntas frequentes.', '/demos/lp-curso-ia-prompta/thumb.webp', '/demos/lp-curso-ia-prompta/index.html'),
  (33, 'Balanço Contabilidade', 'landing page', 'Escritório de contabilidade', 'Página corporativa com planos, benefícios, perguntas frequentes e pedido de proposta.', '/demos/lp-contabilidade-balanco/thumb.webp', '/demos/lp-contabilidade-balanco/index.html'),
  (34, 'Maison Nácar', 'landing page', 'Clínica de estética', 'Página premium com tratamentos faciais, etapas da consulta e agendamento.', '/demos/lp-estetica-maison/thumb.webp', '/demos/lp-estetica-maison/index.html'),
  (35, 'Gestor+', 'landing page', 'Software de gestão', 'Página SaaS minimalista com painel interativo, funcionalidades e pedido de demonstração.', '/demos/lp-software-gestor/thumb.webp', '/demos/lp-software-gestor/index.html'),
  (36, 'Raiar Energia Solar', 'landing page', 'Energia solar', 'Página comercial com simulador ilustrativo de economia e pedido de orçamento.', '/demos/lp-solar-raiar/thumb.webp', '/demos/lp-solar-raiar/index.html'),
  (37, 'Theo 7 anos', 'Paginas Convite', 'Aniversário infantil · 7 anos', 'Convite espacial lúdico, com contagem regressiva, confirmação e compartilhamento no WhatsApp.', '/demos/convite-7anos-theo/thumb.webp', '/demos/convite-7anos-theo/index.html'),
  (38, 'Expedição Lara 10', 'Paginas Convite', 'Aniversário · 10 anos', 'Mapa do tesouro ilustrado, programação da aventura e confirmação por equipe.', '/demos/convite-10anos-lara/thumb.webp', '/demos/convite-10anos-lara/index.html'),
  (39, 'Valentina XV', 'Paginas Convite', 'Festa de 15 anos', 'Convite elegante azul-noite, com galeria, traje, contagem e confirmação.', '/demos/convite-15anos-valentina/thumb.webp', '/demos/convite-15anos-valentina/index.html'),
  (40, 'Rafa 30', 'Paginas Convite', 'Aniversário · 30 anos', 'Convite retrô e descontraído, com playlist coletiva para votar e confirmação.', '/demos/convite-30anos-rafa/thumb.webp', '/demos/convite-30anos-rafa/index.html'),
  (41, 'Helena 60', 'Paginas Convite', 'Aniversário · 60 anos', 'Convite clássico com louros dourados, programa do almoço e recado para a aniversariante.', '/demos/convite-60anos-helena/thumb.webp', '/demos/convite-60anos-helena/index.html'),
  (42, 'Vô Antônio 80', 'Paginas Convite', 'Aniversário · 80 anos', 'Convite afetivo com carta, linha do tempo da família e confirmação.', '/demos/convite-80anos-antonio/thumb.webp', '/demos/convite-80anos-antonio/index.html'),
  (43, 'Ana & Pedro', 'Paginas Convite', 'Casamento', 'Convite romântico com história do casal, programa, galeria, lista de presentes e RSVP.', '/demos/convite-casamento-ana-pedro/thumb.webp', '/demos/convite-casamento-ana-pedro/index.html'),
  (44, 'Conecta Summit', 'Paginas Convite', 'Evento corporativo', 'Convite institucional com agenda por período, oradores, local e inscrição.', '/demos/convite-corporativo-conecta/thumb.webp', '/demos/convite-corporativo-conecta/index.html')
) AS v(ord, title, category, segment, description, image_url, project_url)
WHERE NOT EXISTS (SELECT 1 FROM public.portfolio p WHERE p.project_url = v.project_url);
