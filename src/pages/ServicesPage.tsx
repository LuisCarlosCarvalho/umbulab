import { useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

/*
 * Página Serviços — estilo editorial nas cores do Brasil (igual à página inicial).
 * Paleta: azul #002776, verde #009C3B, amarelo #FFDF00, branco e texto #0A1F44. Sem vermelho.
 * As cores são hexadecimais explícitos porque `blue-*` no tailwind.config foi remapeado para verdes.
 */

interface ServiceItem {
  n: string;
  title: string;
  tagline: string;
  description: string;
  bullets: string[];
  contactService: string;
  showGenerate?: boolean;
}

const services: ServiceItem[] = [
  {
    n: '01',
    title: 'Criação de Sites',
    tagline: 'Desenvolvimento web de alta conversão',
    description:
      'Sites profissionais, responsivos e otimizados para conversão. Desenvolvemos a sua presença digital do zero, com design moderno e tecnologia de ponta.',
    bullets: [
      'Design responsivo e mobile-first',
      'Otimizado técnica e estruturalmente para SEO',
      'Foco total em performance (Lighthouse 90+)',
      'Painel administrativo integrado para gestão',
    ],
    contactService: 'Criação de Sites',
    showGenerate: true,
  },
  {
    n: '02',
    title: 'Logos & Branding',
    tagline: 'Marcas visuais inesquecíveis',
    description:
      'Identidade visual profissional que representa a essência da sua marca. Criamos logos únicos, memoráveis e aplicáveis em diversos formatos.',
    bullets: [
      'Design exclusivo e original',
      'Mapeamento de posicionamento de mercado',
      'Manual completo de identidade visual',
      'Tipografia e cores estratégicas',
    ],
    contactService: 'Criação de Logos',
  },
  {
    n: '03',
    title: 'Gestão de Tráfego',
    tagline: 'Mais contactos, clientes e vendas',
    description:
      'Campanhas de tráfego pago geridas por especialistas, com acompanhamento próximo e otimização contínua do investimento.',
    bullets: [
      'Google Ads e Meta Ads (Instagram/Facebook)',
      'Análise de conversão e otimização contínua',
      'Relatórios transparentes de investimento',
      'Estratégias de remarketing',
    ],
    contactService: 'Gerenciamento de Tráfego',
  },
  {
    n: '04',
    title: 'SEO de Gestão',
    tagline: 'Busca orgânica no Google',
    description:
      'Otimização completa de SEO e gestão de presença digital. Melhoramos o seu posicionamento nos motores de busca e gerimos a sua estratégia online.',
    bullets: [
      'Auditoria técnica completa e correções estruturais',
      'Pesquisa estratégica de palavras-chave do setor',
      'Criação de artigos focados em intenção de busca',
      'Link building profissional para autoridade',
    ],
    contactService: 'SEO de Gestão',
  },
];

const tickerItems = ['Sites', 'Branding', 'Google Ads', 'Meta Ads', 'SEO', 'Lojas online', 'Projetos sob medida'];

export function ServicesPage() {
  const [propostaCode, setPropostaCode] = useState('');
  const navigate = useNavigate();

  const handlePropostaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (propostaCode.trim()) {
      navigate(`/proposta/${propostaCode.trim().toLowerCase()}`);
    }
  };

  return (
    <div className="font-tight bg-white text-[#0A1F44] overflow-hidden">
      {/* TOPO — azul Brasil */}
      <section className="relative -mt-16 bg-[#002776] text-white overflow-hidden px-5 sm:px-7 pt-32 pb-10 min-h-[70vh] flex flex-col justify-between gap-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-40 top-20 w-[520px] h-[520px] rotate-45 border-2 border-[#FFDF00]/55"
          style={{ background: 'linear-gradient(135deg, rgba(0,156,59,0.35), rgba(0,156,59,0) 70%)' }}
        />

        <div className="relative grid grid-cols-2 md:grid-cols-4 gap-6 text-[13px] text-white/90">
          <p>(Serviços)</p>
          <p>Brasil ↔ Portugal</p>
          <p className="hidden md:block">Sites · Branding<br />Tráfego · SEO</p>
          <p className="hidden md:block text-right">(4 áreas + projetos<br />sob medida)</p>
        </div>

        <div className="relative flex flex-col gap-9">
          <h1 className="font-display !font-normal !text-white text-[clamp(3.2rem,9.5vw,9rem)] leading-[0.9] tracking-[-0.035em]">
            Soluções digitais
            <br />
            <em className="text-[#FFDF00]">para crescer.</em>
          </h1>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-end border-t border-white/50 pt-5">
            <p className="text-lg sm:text-xl leading-relaxed max-w-xl text-white/90">
              Soluções digitais completas para estruturar a presença online e acelerar o crescimento do seu negócio.
            </p>

            {/* Acesso à proposta do cliente */}
            <form onSubmit={handlePropostaSubmit} className="flex flex-col gap-2 w-full">
              <label htmlFor="proposta" className="text-[13px] text-white/85">
                (Já tem uma proposta? Escreva o código)
              </label>
              <div className="flex items-stretch border-b border-white">
                <input
                  id="proposta"
                  type="text"
                  placeholder="código da proposta"
                  value={propostaCode}
                  onChange={(e) => setPropostaCode(e.target.value)}
                  className="font-display flex-1 min-w-0 bg-transparent border-0 outline-none py-2 text-[26px] sm:text-[30px] !text-white placeholder:text-white/50"
                />
                <button
                  type="submit"
                  aria-label="Abrir proposta"
                  className="inline-flex items-center gap-2 px-5 text-[15px] font-semibold bg-[#FFDF00] text-[#002776] hover:opacity-85 transition-opacity"
                >
                  <Search size={16} /> Abrir
                </button>
              </div>
            </form>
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

      {/* SERVIÇOS */}
      <section className="px-5 sm:px-7 pt-24 pb-24">
        <div className="flex items-baseline justify-between gap-6 mb-5 text-[13px]">
          <p>(01) O que fazemos</p>
          <p className="opacity-70">(4)</p>
        </div>

        {services.map((s, i) => (
          <article
            key={s.n}
            className={`grid grid-cols-1 lg:grid-cols-12 gap-8 border-t border-[#002776] py-12 ${
              i === services.length - 1 ? 'border-b' : ''
            }`}
          >
            <div className="lg:col-span-1 text-[13px]">{s.n}</div>
            <div className="lg:col-span-5 flex flex-col gap-3">
              <h2 className="font-display !font-normal !text-[#002776] text-[clamp(2.8rem,5.5vw,5rem)] leading-[0.95] tracking-[-0.02em]">
                {s.title}
              </h2>
              <p className="font-display italic text-2xl text-[#009C3B]">{s.tagline}</p>
            </div>
            <div className="lg:col-span-6 flex flex-col gap-6">
              <p className="text-lg leading-relaxed text-[#3A4A66]">{s.description}</p>
              <ul className="border-t border-[#002776]/20">
                {s.bullets.map((b) => (
                  <li key={b} className="flex items-start gap-3 py-3 border-b border-[#002776]/20 text-base">
                    <span className="text-[#009C3B]" aria-hidden="true">✺</span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
              <div className="flex flex-col sm:flex-row gap-3">
                {s.showGenerate && (
                  <Link
                    to="/generate"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-[#002776] text-white font-semibold text-[15px] hover:bg-[#001E5C] transition-colors"
                  >
                    Gerar a sua ideia <ArrowRight size={16} />
                  </Link>
                )}
                <Link
                  to={`/contact?service=${encodeURIComponent(s.contactService)}`}
                  className={`inline-flex items-center justify-center gap-2 px-6 py-3.5 font-semibold text-[15px] transition-colors ${
                    s.showGenerate
                      ? 'border border-[#002776] text-[#002776] hover:bg-[#002776] hover:text-white'
                      : 'bg-[#002776] text-white hover:bg-[#001E5C]'
                  }`}
                >
                  Pedir orçamento <ArrowRight size={16} />
                </Link>
              </div>
            </div>
          </article>
        ))}
      </section>

      {/* PROJETO PERSONALIZADO — verde */}
      <section className="bg-[#009C3B] text-white px-5 sm:px-7 py-24 flex flex-col gap-10">
        <div className="flex items-baseline justify-between gap-6 text-[13px]">
          <p>(02) Projeto personalizado</p>
          <p className="text-right">Sob medida</p>
        </div>
        <h2 className="font-display !font-normal !text-white text-[clamp(3rem,8vw,7.5rem)] leading-[0.9] tracking-[-0.03em] max-w-5xl">
          Precisa de algo <em className="text-[#FFDF00]">fora da caixa?</em>
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-end border-t border-white/50 pt-5">
          <p className="text-lg leading-relaxed text-white/90 max-w-xl">
            Desenvolvemos sistemas web, software dedicado e consultoria estratégica sob medida para as necessidades
            específicas do seu negócio.
          </p>
          <div className="lg:text-right">
            <Link
              to="/contact?service=Projeto Personalizado"
              className="inline-flex items-center gap-2 px-7 py-4 bg-[#FFDF00] text-[#002776] font-semibold text-[15px] hover:opacity-90 transition-opacity"
            >
              Falar com um especialista <ArrowRight size={18} />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
