import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Plus, Minus } from 'lucide-react';
import { Link } from '../components/Link';
import { BlogSection } from '../components/BlogSection';
import { LogoCarousel } from '../components/LogoCarousel';
import { supabase } from '../lib/supabase';

/*
 * Página inicial — estilo editorial nas cores do Brasil.
 * Paleta: azul #002776, verde #009C3B, amarelo #FFDF00, branco e texto azul-marinho #0A1F44.
 * Regra de marca: nunca usar vermelho em destaque.
 * Atenção: no tailwind.config a escala `blue-*` foi remapeada para verdes, por isso
 * aqui as cores são sempre valores hexadecimais explícitos.
 */

interface HomeCase {
  id: string;
  title: string;
  category: string;
  image_url: string;
}

const services = [
  {
    n: '01',
    title: 'Sites',
    text: 'Sites institucionais, lojas online e landing pages rápidas e responsivas, feitas para transformar visitantes em clientes.',
    href: '/services',
  },
  {
    n: '02',
    title: 'SEO',
    text: 'Otimização técnica, conteúdo orientado por intenção de busca e autoridade, para aparecer quando o cliente procura o que vende.',
    href: '/services',
  },
  {
    n: '03',
    title: 'Tráfego pago',
    text: 'Campanhas em Google Ads e Meta Ads com orçamento controlado e acompanhamento transparente dos resultados.',
    href: '/services',
  },
  {
    n: '04',
    title: 'Branding',
    text: 'Logotipo, cores, tipografia e manual de marca para transmitir profissionalismo e credibilidade desde o primeiro contacto.',
    href: '/services',
  },
];

const steps = [
  { n: '1', title: 'Diagnóstico', text: 'Analisamos o seu mercado, a concorrência e o comportamento do cliente.' },
  { n: '2', title: 'Estratégia', text: 'Canais, mensagens e prioridades definidos com base em dados, aprovados por si.' },
  { n: '3', title: 'Construção', text: 'Site, conteúdos e campanhas, com cronograma claro e etapas acordadas.' },
  { n: '4', title: 'Crescimento', text: 'Acompanhamos contactos e vendas e ajustamos o que for preciso.' },
];

const pillars = [
  { label: 'Desempenho', big: '90+', text: 'Meta de Lighthouse em mobile em cada site que entregamos.', color: '#009C3B' },
  { label: 'Proximidade', big: 'Direto', text: 'Fala com quem planeia e executa o seu projeto.', color: '#002776' },
  { label: 'Clareza', big: 'Proposta', text: 'Investimento e cronograma definidos antes de começar.', color: '#002776' },
];

const tickerItems = ['Sites que vendem', 'SEO', 'Google Ads', 'Meta Ads', 'Branding', 'Lojas online', 'Landing pages'];

const faqItems = [
  {
    q: "Quanto custa a criação de um site profissional?",
    a: "Cada projeto é único. O investimento é definido após uma breve reunião de diagnóstico, onde analisamos objetivos, funcionalidades, dimensão do projeto, integrações e necessidades do negócio. A partir dessa análise, apresentamos uma proposta clara e personalizada, sem compromisso."
  },
  {
    q: "Qual é o prazo de entrega?",
    a: "O prazo depende da dimensão, complexidade e funcionalidades do projeto. Após a reunião inicial e análise do briefing, apresentamos um cronograma com as principais etapas de desenvolvimento e uma previsão realista de entrega."
  },
  {
    q: "Preciso fornecer todo o conteúdo (textos e imagens)?",
    a: "Não. Se já tiver textos, fotografias e materiais da sua marca, podemos utilizá-los e adaptá-los ao projeto. Caso ainda não tenha todo o conteúdo preparado, a UmbuLab pode apoiar na estruturação dos textos, organização das informações e seleção ou tratamento das imagens necessárias."
  },
  {
    q: "Quais tecnologias vocês utilizam?",
    a: "Trabalhamos com tecnologias modernas como React, Next.js, Tailwind CSS, WordPress e outras soluções adequadas a cada projeto. A tecnologia não é escolhida apenas por preferência técnica: analisamos desempenho, segurança, escalabilidade, facilidade de gestão e objetivos do negócio para definir a solução mais indicada."
  },
  {
    q: "O site já vem otimizado para o Google (SEO)?",
    a: "Os nossos projetos são desenvolvidos seguindo boas práticas de SEO técnico e estrutural, incluindo organização de títulos e conteúdos, metadados, sitemap, responsividade, desempenho e preparação para indexação. O posicionamento nos resultados de pesquisa, no entanto, depende também da concorrência, conteúdo, autoridade do domínio e estratégia contínua de SEO."
  },
  {
    q: "Como funciona a performance para celulares (Mobile)?",
    a: "Os projetos são desenvolvidos com abordagem responsiva e atenção especial à experiência mobile. Layout, navegação, imagens e componentes são preparados para diferentes tamanhos de ecrã, procurando oferecer uma experiência rápida, intuitiva e consistente em smartphones, tablets e computadores."
  },
  {
    q: "Vocês fazem lojas online integradas com meios de pagamento?",
    a: "Sim. Desenvolvemos lojas online e podemos integrar diferentes soluções de pagamento, gestão de produtos, encomendas, entregas e outras funcionalidades. Os meios de pagamento e integrações disponíveis são definidos de acordo com o país, plataforma escolhida e necessidades específicas de cada negócio."
  },
  {
    q: "Como funciona o suporte pós-lançamento?",
    a: "Após a publicação, acompanhamos o projeto para verificar o funcionamento da solução entregue e tratar eventuais ajustes técnicos relacionados com o desenvolvimento. Para necessidades contínuas, também podemos disponibilizar soluções de manutenção, atualização e suporte, definidas de acordo com as necessidades de cada cliente."
  }
];

// Categorias do portfólio que não representam trabalho de crescimento (ficam só na página Portfolio).
const HOME_EXCLUDED_CATEGORIES = ['Paginas Convite'];

function SectionLabel({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-6 mb-5 text-[13px] text-[#0A1F44]">
      <p>{children}</p>
      {right ? <p className="text-right opacity-70">{right}</p> : null}
    </div>
  );
}

function SiteRequestForm({ id, tone }: { id: string; tone: 'blue' | 'yellow' }) {
  const navigate = useNavigate();
  const [site, setSite] = useState('');
  const onBlue = tone === 'blue';

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = site.trim();
    navigate(value ? `/contact?site=${encodeURIComponent(value)}` : '/contact');
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 w-full">
      <label htmlFor={id} className={`text-[13px] ${onBlue ? 'text-white/85' : 'text-[#002776]'}`}>
        (Peça uma análise do seu site, sem compromisso)
      </label>
      <div className={`flex items-stretch border-b ${onBlue ? 'border-white' : 'border-[#002776]'}`}>
        <input
          id={id}
          type="text"
          inputMode="url"
          autoComplete="url"
          value={site}
          onChange={(e) => setSite(e.target.value)}
          placeholder="oseusite.com"
          className={`font-display flex-1 min-w-0 bg-transparent border-0 outline-none py-2 text-[26px] sm:text-[30px] ${
            onBlue ? '!text-white placeholder:text-white/50' : '!text-[#002776] placeholder:text-[#002776]/45'
          }`}
        />
        <button
          type="submit"
          className={`font-tight px-5 text-[15px] font-semibold transition-opacity hover:opacity-85 ${
            onBlue ? 'bg-[#FFDF00] text-[#002776]' : 'bg-[#002776] text-white'
          }`}
        >
          Analisar →
        </button>
      </div>
    </form>
  );
}

export function HomePage() {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);
  const [cases, setCases] = useState<HomeCase[]>([]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data, error } = await supabase
          .from('portfolio')
          .select('id, title, category, image_url')
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .limit(12);
        if (error) throw error;
        const filtered = (data || [])
          .filter((item: HomeCase) => !HOME_EXCLUDED_CATEGORIES.includes(item.category))
          .slice(0, 4);
        if (active) setCases(filtered);
      } catch (err) {
        // A página continua útil sem os casos: mostramos só o link para o portfólio.
        console.error('[Home] Erro ao carregar casos do portfólio:', err);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const toggleFaq = (index: number) => {
    setOpenFaqIndex(openFaqIndex === index ? null : index);
  };

  return (
    <div className="font-tight bg-white text-[#0A1F44] overflow-hidden">
      {/* HERO — azul Brasil */}
      <section className="relative -mt-16 bg-[#002776] text-white overflow-hidden px-5 sm:px-7 pt-32 pb-8 min-h-[92vh] flex flex-col justify-between gap-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-36 top-24 w-[620px] h-[620px] rotate-45 border-2 border-[#FFDF00]/55"
          style={{ background: 'linear-gradient(135deg, rgba(0,156,59,0.35), rgba(0,156,59,0) 70%)' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-16 top-[300px] w-56 h-56 rounded-full border-2 border-white/35"
        />

        <div className="relative grid grid-cols-2 md:grid-cols-4 gap-6 text-[13px] text-white/90">
          <p>Agência digital<br />de crescimento</p>
          <p>Brasil ↔ Portugal</p>
          <p className="hidden md:block">Sites · SEO<br />Tráfego · Branding</p>
          <p className="hidden md:block text-right">(Disponível para<br />novos projetos)</p>
        </div>

        <div className="relative flex flex-col gap-9">
          <h1 className="font-display !font-normal !text-white text-[clamp(3.4rem,11vw,10.5rem)] leading-[0.88] tracking-[-0.035em]">
            Crescimento digital,
            <br />
            <em className="text-[#FFDF00]">com raízes.</em>
          </h1>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-end border-t border-white/50 pt-5">
            <p className="text-lg sm:text-xl leading-relaxed max-w-xl text-white/90">
              Sites, SEO e campanhas para empresas que querem clientes, não só visitas. Design, tecnologia e estratégia
              a trabalhar juntos para fazer o seu negócio crescer.
            </p>
            <SiteRequestForm id="home-site-hero" tone="blue" />
          </div>
        </div>
      </section>

      {/* FAIXA AMARELA */}
      <div className="bg-[#FFDF00] text-[#002776] overflow-hidden py-4" aria-hidden="true">
        <div className="flex w-max gap-12 whitespace-nowrap animate-home-ticker font-display text-[34px] sm:text-[44px]">
          {[...tickerItems, ...tickerItems].map((item, i) => (
            <span key={i}>{item} ✺</span>
          ))}
        </div>
      </div>

      {/* CASOS */}
      <section className="px-5 sm:px-7 pt-28 pb-10">
        <SectionLabel right={cases.length > 0 ? 'Passe o rato sobre um nome' : undefined}>(01) Casos em destaque</SectionLabel>
        <div>
          {cases.map((item) => (
            <Link
              key={item.id}
              href={`/portfolio/${item.id}`}
              className="group relative grid grid-cols-[1fr_auto] md:grid-cols-[150px_1fr_200px_32px] items-center gap-4 md:gap-6 py-4 border-t border-[#002776]/85 text-[#0A1F44] transition-all duration-300 hover:bg-[#002776] hover:text-white md:hover:px-4"
            >
              <span className="hidden md:block text-[13px]">{item.category}</span>
              <span className="font-display text-[clamp(2.4rem,6.5vw,6rem)] leading-none tracking-[-0.02em] md:text-center truncate">
                {item.title}
              </span>
              <span className="hidden md:block text-[13px] text-right">Ver projeto</span>
              <span className="text-[13px] text-right">→</span>
              {item.image_url ? (
                <img
                  src={item.image_url}
                  alt=""
                  loading="lazy"
                  className="hidden md:block pointer-events-none absolute left-1/2 top-1/2 w-56 aspect-[4/3] object-cover -translate-x-1/2 -translate-y-1/2 scale-75 opacity-0 transition-all duration-300 group-hover:opacity-100 group-hover:scale-100 group-hover:-rotate-3 border-4 border-[#FFDF00]"
                />
              ) : null}
            </Link>
          ))}
          <Link
            href="/portfolio"
            className="group grid grid-cols-[1fr_auto] md:grid-cols-[150px_1fr_200px_32px] items-center gap-4 md:gap-6 py-4 border-y border-[#002776]/85 transition-all duration-300 hover:bg-[#009C3B] hover:text-white md:hover:px-4"
          >
            <span className="hidden md:block text-[13px]">Portfólio</span>
            <span className="font-display italic text-[clamp(2.4rem,6.5vw,6rem)] leading-none tracking-[-0.02em] md:text-center">
              Todos os casos
            </span>
            <span className="hidden md:block text-[13px] text-right">Ver tudo</span>
            <span className="text-[13px] text-right">→</span>
          </Link>
        </div>
      </section>

      {/* QUEM SOMOS */}
      <section className="px-5 sm:px-7 py-28 grid grid-cols-1 lg:grid-cols-4 gap-10">
        <p className="text-[13px]">(02) Quem somos</p>
        <div className="lg:col-span-3 flex flex-col gap-10">
          <p className="font-display text-[#002776] text-[clamp(2rem,4.4vw,3.6rem)] leading-[1.06] tracking-[-0.015em] max-w-5xl">
            ✺ O umbu é a árvore do sertão brasileiro com raízes tão fundas que guarda água para florescer mesmo na seca.
            Foi daí que nasceu a UmbuLab: construir a base digital das empresas{' '}
            <em className="text-[#009C3B]">para crescer de forma sólida.</em>
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 border-t border-[#002776] pt-5 text-base leading-relaxed text-[#3A4A66]">
            <p>
              Não acreditamos em soluções genéricas nem em atalhos de curto prazo. Cada decisão parte do seu mercado,
              da concorrência e do comportamento do cliente.
            </p>
            <p>
              Métricas de vaidade não pagam contas. O nosso foco são contactos qualificados, conversões e vendas
              mensuráveis, com comunicação clara em cada etapa.
            </p>
          </div>
        </div>
      </section>

      {/* SERVIÇOS */}
      <section className="px-5 sm:px-7 pt-10 pb-28">
        <SectionLabel right="(4)">(03) Serviços</SectionLabel>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-[#002776]">
          {services.map((s, i) => (
            <div
              key={s.n}
              className={`flex flex-col gap-4 min-h-[300px] py-6 sm:px-6 ${i === 0 ? 'sm:pl-0' : ''} ${
                i < services.length - 1 ? 'border-b sm:border-b-0 lg:border-r border-[#002776]/20' : ''
              }`}
            >
              <p className="text-[13px]">{s.n}</p>
              <h3 className="font-display !font-normal !text-[#0A1F44] text-5xl leading-none tracking-normal">{s.title}</h3>
              <p className="text-base leading-relaxed text-[#3A4A66]">{s.text}</p>
              <Link
                href={s.href}
                className="mt-auto self-start inline-flex items-center gap-2 border-b border-current pb-1 text-[13px] text-[#002776] hover:text-[#009C3B] transition-colors"
              >
                Saber mais <ArrowRight size={14} />
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* MÉTODO — verde */}
      <section className="bg-[#009C3B] text-white px-5 sm:px-7 py-28">
        <div className="flex items-baseline justify-between gap-6 mb-14 text-[13px]">
          <p>(04) Método</p>
          <p className="text-right">Diagnóstico → Crescimento</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s) => (
            <div key={s.n} className="flex flex-col gap-3 border-t border-white/50 pt-5 pb-10 pr-6">
              <p className="font-display text-[120px] leading-[0.9] text-[#FFDF00]">{s.n}</p>
              <h3 className="font-display !font-normal !text-white text-[40px] leading-tight tracking-normal">{s.title}</h3>
              <p className="text-base leading-relaxed text-white/90">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* PILARES */}
      <section className="px-5 sm:px-7 py-28 grid grid-cols-1 md:grid-cols-3">
        {pillars.map((p) => (
          <div key={p.label} className="flex flex-col gap-2 border-t border-[#002776] pt-5 pb-10 md:pr-6">
            <p className="text-[13px]">({p.label})</p>
            <p className="font-display text-[clamp(4rem,9vw,8.5rem)] leading-[0.9] tracking-[-0.03em]" style={{ color: p.color }}>
              {p.big}
            </p>
            <p className="text-base text-[#3A4A66]">{p.text}</p>
          </div>
        ))}
      </section>

      {/* LOGOS DE CLIENTES (só aparece se houver logos ativos) */}
      <LogoCarousel />

      {/* BLOG (controlado pelas configurações do painel) */}
      <BlogSection />

      {/* PERGUNTAS FREQUENTES */}
      <section className="px-5 sm:px-7 py-28 grid grid-cols-1 lg:grid-cols-4 gap-10">
        <div className="flex flex-col gap-4">
          <p className="text-[13px]">(05) Perguntas frequentes</p>
          <h2 className="font-display !font-normal !text-[#002776] text-5xl leading-none tracking-normal">Dúvidas?</h2>
        </div>
        <div className="lg:col-span-3 border-b border-[#002776]">
          {faqItems.map((item, index) => {
            const isOpen = openFaqIndex === index;
            return (
              <div key={item.q} className="border-t border-[#002776]">
                <button
                  type="button"
                  onClick={() => toggleFaq(index)}
                  aria-expanded={isOpen}
                  className="w-full py-5 flex items-center justify-between gap-6 text-left text-lg sm:text-xl font-medium text-[#0A1F44] hover:text-[#009C3B] transition-colors"
                >
                  <span>{item.q}</span>
                  <span className="shrink-0 text-[#009C3B]">{isOpen ? <Minus size={20} /> : <Plus size={20} />}</span>
                </button>
                {isOpen && <p className="pb-6 max-w-3xl text-base leading-relaxed text-[#3A4A66]">{item.a}</p>}
              </div>
            );
          })}
        </div>
      </section>

      {/* CONTACTO — amarelo */}
      <section className="bg-[#FFDF00] text-[#002776] px-5 sm:px-7 pt-14 pb-10 flex flex-col gap-14">
        <div className="flex items-baseline justify-between gap-6 text-[13px]">
          <p>(06) Contato</p>
          <p className="text-right">Brasil ↔ Portugal</p>
        </div>
        <Link
          href="/contact"
          className="font-display text-[clamp(4rem,14vw,12.5rem)] leading-[0.85] tracking-[-0.04em] hover:opacity-80 transition-opacity"
        >
          Vamos
          <br />
          <em>conversar →</em>
        </Link>
        <div className="max-w-2xl">
          <SiteRequestForm id="home-site-final" tone="yellow" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-7 border-t border-[#002776] pt-5 text-[13px]">
          <div className="flex flex-col gap-1.5">
            <p className="font-semibold">Escrever</p>
            <a href="mailto:info@umbulab.com" className="hover:underline">info@umbulab.com</a>
          </div>
          <div className="flex flex-col gap-1.5">
            <p className="font-semibold">Brasil</p>
            <p>+55 77 99809-2910</p>
          </div>
          <div className="flex flex-col gap-1.5">
            <p className="font-semibold">Portugal</p>
            <p>+351 928 485 483</p>
          </div>
          <div className="flex flex-col gap-1.5">
            <p className="font-semibold">Explorar</p>
            <Link href="/services" className="hover:underline inline-flex items-center gap-1">Serviços <ArrowUpRight size={12} /></Link>
            <Link href="/portfolio" className="hover:underline inline-flex items-center gap-1">Portfólio <ArrowUpRight size={12} /></Link>
          </div>
        </div>
      </section>
    </div>
  );
}
