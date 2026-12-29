# Portfólio UmbuLab — 45 projetos demonstrativos

Branch local **feat/portfolio-demos** (7 commits sobre a main c1bea37). Nada foi enviado para o GitHub, nada foi publicado e o banco de produção não foi tocado.

## Como ver

- Portfólio novo: http://localhost:4175/portfolio (build local ligado ao banco local)
- Cada demonstração sozinha: http://localhost:4175/demos/<pasta>/index.html

## O que mudou

**Cartões do portfólio.** Cada cartão mostra a captura real da demonstração, o nome, a categoria e o segmento, uma descrição curta, o selo "Projeto demonstrativo" e dois botões:
- **Explorar projeto** abre o visualizador com a página completa, nos modos computador, tablet e celular, e um botão para a abrir numa nova aba.
- **Quero um projeto semelhante** abre o formulário de orçamento já com o serviço escolhido. A mensagem já diz o modelo, por exemplo: "Gostaria de um projeto semelhante ao modelo do portfólio: Lúmen Odontologia (Criação de Sites)".

**Categorias.** O visitante vê: Todos, Criação de Sites, Design de Logotipos, Blog, Branding, E-mail Marketing, Landing Pages, Convites Digitais. Os valores gravados no banco ficam iguais, para não partir os 77 projetos que já existem.

**Projetos existentes.** Os 77 projetos antigos continuam iguais e continuam a abrir a página de detalhes de sempre. O rótulo "(Projetos reais de clientes)" passou a "(Projetos e demonstrações)": as demonstrações não são clientes reais.

**Painel administrativo.** No formulário do portfólio, as categorias aparecem com os nomes novos e há uma ajuda (?) em cada campo. Para criar mais demonstrações basta pôr /demos/<pasta>/index.html no URL do projeto: o botão Explorar passa a abrir o visualizador.

**Banco de dados.** A migração `20261228120000_portfolio_demo_projects.sql` junta as 45 demonstrações à tabela `portfolio`. Pode correr mais de uma vez sem duplicar nada e não altera nem apaga linhas existentes. Só a apliquei no banco local; para a produção preciso da sua autorização.

## Os 45 projetos

| # | Projeto | Categoria | Segmento | Link local | Tecnologia |
|---|---|---|---|---|---|
| 1 | Lúmen Odontologia | Criação de Sites | Clínica odontológica | http://localhost:4175/portfolio/demonstracao/site-odontologia-lumen | HTML/CSS próprios, navegação por secções, formulário demonstrativo, fotografias Unsplash |
| 2 | Vértice | Criação de Sites | Restaurante contemporâneo | http://localhost:4175/portfolio/demonstracao/site-restaurante-vertice | HTML/CSS próprios, navegação por secções, formulário demonstrativo, fotografias Unsplash |
| 3 | Atrium Imóveis | Criação de Sites | Imobiliária de alto padrão | http://localhost:4175/portfolio/demonstracao/site-imobiliaria-atrium | HTML/CSS próprios, navegação por secções, formulário demonstrativo, fotografias Unsplash |
| 4 | Rotavia Logística | Criação de Sites | Transporte e logística | http://localhost:4175/portfolio/demonstracao/site-logistica-rotavia | HTML/CSS próprios, navegação por secções, formulário demonstrativo, fotografias Unsplash |
| 5 | Navalha Club | Criação de Sites | Barbearia premium | http://localhost:4175/portfolio/demonstracao/site-barbearia-navalha | HTML/CSS próprios, navegação por secções, formulário demonstrativo, fotografias Unsplash |
| 6 | Moenda | Design de Logotipos | Cafeteria artesanal | http://localhost:4175/portfolio/demonstracao/logo-cafe-moenda | SVG próprio, versões clara e escura, apresentação 3D em CSS (perspetiva e inclinação ao rato) |
| 7 | PULSO | Design de Logotipos | Academia e fitness | http://localhost:4175/portfolio/demonstracao/logo-fitness-pulso | SVG próprio, versões clara e escura, apresentação 3D em CSS (perspetiva e inclinação ao rato) |
| 8 | Nódulo | Design de Logotipos | Empresa de tecnologia | http://localhost:4175/portfolio/demonstracao/logo-tech-nodulo | SVG próprio, versões clara e escura, apresentação 3D em CSS (perspetiva e inclinação ao rato) |
| 9 | Aurea | Design de Logotipos | Clínica de estética | http://localhost:4175/portfolio/demonstracao/logo-estetica-aurea | SVG próprio, versões clara e escura, apresentação 3D em CSS (perspetiva e inclinação ao rato) |
| 10 | VERSO | Design de Logotipos | Marca de roupas | http://localhost:4175/portfolio/demonstracao/logo-moda-verso | SVG próprio, versões clara e escura, apresentação 3D em CSS (perspetiva e inclinação ao rato) |
| 11 | Raiz Viva | Design de Logotipos | Produtos naturais | http://localhost:4175/portfolio/demonstracao/logo-natural-raizviva | SVG próprio, versões clara e escura, apresentação 3D em CSS (perspetiva e inclinação ao rato) |
| 12 | Alicerce | Design de Logotipos | Construção civil | http://localhost:4175/portfolio/demonstracao/logo-construcao-alicerce | SVG próprio, versões clara e escura, apresentação 3D em CSS (perspetiva e inclinação ao rato) |
| 13 | Bigode | Design de Logotipos | Pet shop | http://localhost:4175/portfolio/demonstracao/logo-pet-bigode | SVG próprio, versões clara e escura, apresentação 3D em CSS (perspetiva e inclinação ao rato) |
| 14 | Brasa Burger | Design de Logotipos | Hamburgueria | http://localhost:4175/portfolio/demonstracao/logo-hamburgueria-brasa | SVG próprio, versões clara e escura, apresentação 3D em CSS (perspetiva e inclinação ao rato) |
| 15 | Solaris | Design de Logotipos | Energia renovável | http://localhost:4175/portfolio/demonstracao/logo-energia-solaris | SVG próprio, versões clara e escura, apresentação 3D em CSS (perspetiva e inclinação ao rato) |
| 16 | Sinapse | Blog | Tecnologia e IA | http://localhost:4175/portfolio/demonstracao/blog-tecnologia-sinapse | Rotas internas (#/), pesquisa e categorias em JavaScript, páginas de leitura responsivas |
| 17 | Rota Lenta | Blog | Viagens e turismo | http://localhost:4175/portfolio/demonstracao/blog-viagens-rotalenta | Rotas internas (#/), pesquisa e categorias em JavaScript, páginas de leitura responsivas |
| 18 | Panela de Barro | Blog | Gastronomia e receitas | http://localhost:4175/portfolio/demonstracao/blog-receitas-panela | Rotas internas (#/), pesquisa e categorias em JavaScript, páginas de leitura responsivas |
| 19 | Altitude Cafés Especiais | Branding | Café especial | http://localhost:4175/portfolio/demonstracao/branding-cafe-altitude | Case em página única: posicionamento, paleta, tipografia, aplicações e mini manual |
| 20 | Ervália | Branding | Cosméticos naturais | http://localhost:4175/portfolio/demonstracao/branding-cosmeticos-ervalia | Case em página única: posicionamento, paleta, tipografia, aplicações e mini manual |
| 21 | Casa Alvorada | Branding | Hotel boutique | http://localhost:4175/portfolio/demonstracao/branding-hotel-alvorada | Case em página única: posicionamento, paleta, tipografia, aplicações e mini manual |
| 22 | Fio Novo | Branding | Moda sustentável | http://localhost:4175/portfolio/demonstracao/branding-moda-fionovo | Case em página única: posicionamento, paleta, tipografia, aplicações e mini manual |
| 23 | Cadência Automação | Branding | Tecnologia e automação | http://localhost:4175/portfolio/demonstracao/branding-automacao-cadencia | Case em página única: posicionamento, paleta, tipografia, aplicações e mini manual |
| 24 | Atelier Nove | E-mail Marketing | Loja de moda | http://localhost:4175/portfolio/demonstracao/email-moda-atelie | Template HTML em tabelas com estilos inline, sem JavaScript, 600 px e versão celular; visualizador com código HTML |
| 25 | Quintal da Vila | E-mail Marketing | Restaurante | http://localhost:4175/portfolio/demonstracao/email-restaurante-quintal | Template HTML em tabelas com estilos inline, sem JavaScript, 600 px e versão celular; visualizador com código HTML |
| 26 | Prisma Imóveis | E-mail Marketing | Imobiliária | http://localhost:4175/portfolio/demonstracao/email-imobiliaria-prisma | Template HTML em tabelas com estilos inline, sem JavaScript, 600 px e versão celular; visualizador com código HTML |
| 27 | Ritmo Academia | E-mail Marketing | Academia | http://localhost:4175/portfolio/demonstracao/email-academia-ritmo | Template HTML em tabelas com estilos inline, sem JavaScript, 600 px e versão celular; visualizador com código HTML |
| 28 | Horizonte Viagens | E-mail Marketing | Agência de turismo | http://localhost:4175/portfolio/demonstracao/email-turismo-horizonte | Template HTML em tabelas com estilos inline, sem JavaScript, 600 px e versão celular; visualizador com código HTML |
| 29 | Lume Estética | E-mail Marketing | Clínica de estética | http://localhost:4175/portfolio/demonstracao/email-estetica-lume | Template HTML em tabelas com estilos inline, sem JavaScript, 600 px e versão celular; visualizador com código HTML |
| 30 | Órbita Software | E-mail Marketing | Empresa de tecnologia | http://localhost:4175/portfolio/demonstracao/email-tech-orbita | Template HTML em tabelas com estilos inline, sem JavaScript, 600 px e versão celular; visualizador com código HTML |
| 31 | Voltz Store | E-mail Marketing | Loja de eletrónicos | http://localhost:4175/portfolio/demonstracao/email-eletronicos-voltz | Template HTML em tabelas com estilos inline, sem JavaScript, 600 px e versão celular; visualizador com código HTML |
| 32 | Mirante Jardins | Landing Pages | Lançamento imobiliário | http://localhost:4175/portfolio/demonstracao/lp-lancamento-mirante | Proposta de valor, benefícios, chamada e formulário demonstrativo; interações próprias por página |
| 33 | Prompta | Landing Pages | Curso de IA | http://localhost:4175/portfolio/demonstracao/lp-curso-ia-prompta | Proposta de valor, benefícios, chamada e formulário demonstrativo; interações próprias por página |
| 34 | Balanço Contabilidade | Landing Pages | Escritório de contabilidade | http://localhost:4175/portfolio/demonstracao/lp-contabilidade-balanco | Proposta de valor, benefícios, chamada e formulário demonstrativo; interações próprias por página |
| 35 | Maison Nácar | Landing Pages | Clínica de estética | http://localhost:4175/portfolio/demonstracao/lp-estetica-maison | Proposta de valor, benefícios, chamada e formulário demonstrativo; interações próprias por página |
| 36 | Gestor+ | Landing Pages | Software de gestão | http://localhost:4175/portfolio/demonstracao/lp-software-gestor | Proposta de valor, benefícios, chamada e formulário demonstrativo; interações próprias por página |
| 37 | Raiar Energia Solar | Landing Pages | Energia solar | http://localhost:4175/portfolio/demonstracao/lp-solar-raiar | Proposta de valor, benefícios, chamada e formulário demonstrativo; interações próprias por página |
| 38 | Theo 7 anos | Convites Digitais | Aniversário infantil · 7 anos | http://localhost:4175/portfolio/demonstracao/convite-7anos-theo | Contagem regressiva, programa, confirmação demonstrativa e compartilhamento no WhatsApp com Open Graph |
| 39 | Expedição Lara 10 | Convites Digitais | Aniversário · 10 anos | http://localhost:4175/portfolio/demonstracao/convite-10anos-lara | Contagem regressiva, programa, confirmação demonstrativa e compartilhamento no WhatsApp com Open Graph |
| 40 | Valentina XV | Convites Digitais | Festa de 15 anos | http://localhost:4175/portfolio/demonstracao/convite-15anos-valentina | Contagem regressiva, programa, confirmação demonstrativa e compartilhamento no WhatsApp com Open Graph |
| 41 | Rafa 30 | Convites Digitais | Aniversário · 30 anos | http://localhost:4175/portfolio/demonstracao/convite-30anos-rafa | Contagem regressiva, programa, confirmação demonstrativa e compartilhamento no WhatsApp com Open Graph |
| 42 | Helena 60 | Convites Digitais | Aniversário · 60 anos | http://localhost:4175/portfolio/demonstracao/convite-60anos-helena | Contagem regressiva, programa, confirmação demonstrativa e compartilhamento no WhatsApp com Open Graph |
| 43 | Vô Antônio 80 | Convites Digitais | Aniversário · 80 anos | http://localhost:4175/portfolio/demonstracao/convite-80anos-antonio | Contagem regressiva, programa, confirmação demonstrativa e compartilhamento no WhatsApp com Open Graph |
| 44 | Ana & Pedro | Convites Digitais | Casamento | http://localhost:4175/portfolio/demonstracao/convite-casamento-ana-pedro | Contagem regressiva, programa, confirmação demonstrativa e compartilhamento no WhatsApp com Open Graph |
| 45 | Conecta Summit | Convites Digitais | Evento corporativo | http://localhost:4175/portfolio/demonstracao/convite-corporativo-conecta | Contagem regressiva, programa, confirmação demonstrativa e compartilhamento no WhatsApp com Open Graph |

Todas as empresas, pessoas e conteúdos são fictícios. Cada página diz que é uma demonstração da UmbuLab e nenhum formulário envia dados.

## Testes

- **Demonstrações (as 45):** em computador (1440 px) e celular (390 px), sem erros de JavaScript, sem pedidos falhados e sem rolagem horizontal.
- **Blogs:** pesquisa, categorias e páginas de artigo testadas. Na Panela de Barro, as porções recalculam os ingredientes e o cronómetro conta.
- **E-mails (os 8):** sem nenhum script e sem cortes a 375 px.
- **Portfólio, visualizador e orçamento:** 42 de 42 verificações passam em computador e celular. Testei:
  - os 45 cartões e a contagem de cada filtro;
  - as capas, os dois botões e o selo;
  - o visualizador e a troca para celular;
  - o modelo e o serviço no orçamento;
  - a página inicial, os serviços, o contacto, o blog, o login e o diagnóstico, que continuam a abrir sem erros.
- **Código:** o typecheck e o build de produção passam.

## Limitações

- As fotografias vêm do Unsplash (licença gratuita) e são carregadas a partir do servidor deles.
- As capas são capturas do topo de cada página (webp, 980 KB no total), carregadas só quando aparecem no ecrã.
- Não medi o Lighthouse.
- Não testei num telemóvel real.
