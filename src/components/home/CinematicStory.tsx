import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from '../Link';
import type { UmbuSceneHandle } from './umbuScene';

/*
 * Abertura cinematográfica da Home — "Da semente ao site".
 *
 * Storyboard (progresso p do scroll nesta secção, 0..1; o mesmo p dá sempre o mesmo quadro):
 *  0.00  Plano aberto: céu azul, sol, horizonte verde; o umbu flutua ao lado do título.   → mensagem + formulário
 *  0.25  A câmara mergulha na terra: o umbu enterra-se como semente e nascem raízes de luz. → Diagnóstico
 *  0.50  Travelling pelas raízes: o tronco sobe e as "folhas" começam a ser camadas do site. → Estratégia e SEO
 *  0.75  Órbita à volta do site em camadas (vista explodida) com SEO, Ads e IA a orbitar.    → Construção
 *  1.00  As camadas juntam-se num ecrã; o mascote aparece; CTA final.                         → Resultado
 *
 * O texto vive sempre no HTML (SEO e leitores de ecrã); a cena é decorativa (aria-hidden).
 * Sem WebGL, com movimento reduzido ou em aparelhos fracos: imagem estática + o mesmo texto.
 */

type Mode = 'loading' | 'live' | 'static';

const chapters = [
  {
    id: 'historia-semente',
    label: '(01) A semente',
    title: 'Tudo começa por perceber o seu negócio.',
    text: 'Antes de desenhar, analisamos o mercado, a concorrência e o que o seu cliente procura. É a semente de cada projeto.',
  },
  {
    id: 'historia-raizes',
    label: '(02) As raízes',
    title: 'Raízes fortes: estratégia, dados e SEO.',
    text: 'Estrutura técnica, as palavras que o seu cliente pesquisa e uma arquitetura pensada para crescer. O que não se vê é o que segura o resto.',
  },
  {
    id: 'historia-crescimento',
    label: '(03) O crescimento',
    title: 'Do plano ao site, camada a camada.',
    text: 'Design, conteúdo, desempenho e integrações com Google, Meta e inteligência artificial, construídos em conjunto e aprovados por si.',
  },
];

function supportsWebGL() {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

function isLowEnd() {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return Boolean(nav.connection?.saveData) || (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2);
}

declare global {
  interface Window {
    __umbuStory?: { p: number; rendered: number; mode: Mode };
  }
}

export function CinematicStory({ heroForm }: { heroForm: React.ReactNode }) {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<Mode>('loading');
  const [active, setActive] = useState(0);

  useEffect(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!section || !stage || !canvas) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !supportsWebGL() || isLowEnd()) {
      setMode('static');
      window.__umbuStory = { p: 0, rendered: 0, mode: 'static' };
      return;
    }

    let disposed = false;
    let handle: UmbuSceneHandle | null = null;
    let target = 0;
    let current = 0;
    let raf = 0;

    const progress = () => {
      const r = section.getBoundingClientRect();
      const span = r.height - window.innerHeight;
      return span > 0 ? Math.max(0, Math.min(1, -r.top / span)) : 0;
    };
    const publish = () => {
      window.__umbuStory = { p: target, rendered: current, mode: handle ? 'live' : 'loading' };
    };
    const tick = () => {
      raf = 0;
      if (!handle) return;
      // Suavização curta que converge sempre para o progresso absoluto (sem acumular deltas).
      const diff = target - current;
      current = Math.abs(diff) < 0.0008 ? target : current + diff * 0.2;
      handle.render(current);
      publish();
      if (current !== target) raf = requestAnimationFrame(tick);
    };
    const onScroll = () => {
      target = progress();
      setActive(Math.min(4, Math.round(target * 4)));
      publish();
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const resize = () => {
      if (!handle) return;
      handle.resize(stage.clientWidth, stage.clientHeight);
      handle.render(current);
    };

    const start = async () => {
      try {
        const { createUmbuScene } = await import('./umbuScene');
        if (disposed) return;
        const mobile = window.matchMedia('(max-width: 767px)').matches;
        handle = await createUmbuScene(canvas, { mobile, mascotUrl: '/brand/umbulab-mascote.webp' });
        if (disposed) {
          handle.dispose();
          return;
        }
        target = current = progress();
        resize();
        setMode('live');
        publish();
      } catch (err) {
        console.warn('[Home] Cena 3D indisponível, a usar imagem estática:', err);
        if (!disposed) setMode('static');
      }
    };

    const ro = new ResizeObserver(resize);
    ro.observe(stage);
    window.addEventListener('scroll', onScroll, { passive: true });
    target = progress();
    publish();
    // A cena carrega depois do primeiro desenho: o título e o formulário aparecem primeiro (LCP).
    const hasIdle = typeof window.requestIdleCallback === 'function';
    const idle = hasIdle ? window.requestIdleCallback(() => void start(), { timeout: 900 }) : globalThis.setTimeout(() => void start(), 250);

    return () => {
      disposed = true;
      if (hasIdle) window.cancelIdleCallback(idle as number);
      else globalThis.clearTimeout(idle as ReturnType<typeof setTimeout>);
      window.removeEventListener('scroll', onScroll);
      ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
      handle?.dispose();
      handle = null;
    };
  }, []);

  const goTo = (i: number) => (e: React.MouseEvent) => {
    const section = sectionRef.current;
    if (!section) return;
    e.preventDefault();
    const span = section.offsetHeight - window.innerHeight;
    const top = section.getBoundingClientRect().top + window.scrollY + (span * i) / 4;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' });
  };

  const navItems = ['Início', 'A semente', 'As raízes', 'O crescimento', 'O resultado'];
  const chapterBox = 'max-w-xl rounded-2xl bg-[#002776]/55 p-6 backdrop-blur-md sm:p-8 md:bg-transparent md:p-0 md:backdrop-blur-none';

  return (
    <section ref={sectionRef} data-cinematic-story data-mode={mode} aria-label="Da semente ao site: como trabalhamos" className="relative -mt-16 bg-[#002776] text-white">
      {/* Palco: fica preso ao ecrã enquanto os capítulos passam por cima */}
      <div ref={stageRef} className="sticky top-0 h-[100svh] w-full overflow-hidden">
        {/* Fundo antes da cena carregar / sem WebGL: céu, sol e horizonte nas cores da marca */}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(60% 50% at 22% 22%, rgba(255,223,0,0.28), rgba(255,223,0,0) 60%), linear-gradient(180deg, #002776 0%, #00379e 62%, #0d6b34 63%, #0d2a1c 100%)',
          }}
        />
        {mode === 'static' && (
          <img
            src="/brand/home-story-poster.webp"
            alt=""
            aria-hidden="true"
            className="absolute right-0 top-0 h-full w-full object-cover object-[72%_50%] opacity-30 md:w-[62%] md:opacity-55"
            style={{ maskImage: 'linear-gradient(to right, transparent, #000 35%)', WebkitMaskImage: 'linear-gradient(to right, transparent, #000 35%)' }}
            loading="eager"
            decoding="async"
            onError={(e) => ((e.currentTarget as HTMLImageElement).style.display = 'none')}
          />
        )}
        <canvas ref={canvasRef} aria-hidden="true" className={`absolute inset-0 h-full w-full transition-opacity duration-700 ${mode === 'live' ? 'opacity-100' : 'opacity-0'}`} />
        {/* Leitura do texto sobre a cena */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#002776]/80 via-[#002776]/25 to-transparent max-md:bg-gradient-to-t max-md:from-[#002776]/85 max-md:via-transparent" />

      </div>

      {/* Índice de capítulos: coluna própria por cima dos capítulos, para ser sempre clicável */}
      <div className="pointer-events-none absolute inset-y-0 right-4 z-30 hidden md:block">
          {/* Índice de capítulos: permite saltar a história sem a percorrer */}
          <nav aria-label="Capítulos da história" className="pointer-events-auto sticky top-[calc(50svh-5rem)] flex flex-col gap-3">
            {navItems.map((label, i) => (
              <a
                key={label}
                href={i === 0 ? '#topo-historia' : `#${chapters[i - 1]?.id || 'historia-resultado'}`}
                onClick={goTo(i)}
                className="group flex items-center justify-end gap-2 text-[12px] text-white/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FFDF00]"
                aria-current={active === i ? 'step' : undefined}
              >
                <span className={`transition-opacity duration-200 ${active === i ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'}`}>{label}</span>
                <span className={`block h-2.5 w-2.5 rounded-full border border-white transition-all duration-200 ${active === i ? 'scale-125 bg-[#FFDF00] border-[#FFDF00]' : 'bg-transparent'}`} />
              </a>
            ))}
          </nav>
      </div>

      {/* Capítulos em fluxo normal (indexáveis), por cima do palco */}
      <div className="pointer-events-none relative z-10 -mt-[100svh]">
        {/* 0 — Abertura: a mensagem e o formulário de sempre */}
        <div id="topo-historia" className="pointer-events-auto flex min-h-[100svh] flex-col justify-between gap-10 px-5 pb-8 pt-32 sm:px-7">
          <div className="grid grid-cols-2 gap-6 text-[13px] text-white/90 md:grid-cols-4">
            <p>
              Agência digital
              <br />
              de crescimento
            </p>
            <p>Brasil ↔ Portugal</p>
            <p className="hidden md:block">
              Sites · SEO
              <br />
              Tráfego · Branding
            </p>
            <p className="hidden text-right md:block">
              (Disponível para
              <br />
              novos projetos)
            </p>
          </div>
          <div className="flex flex-col gap-9">
            <h1 className="font-display !font-normal !text-white text-[clamp(3.2rem,10vw,9.5rem)] leading-[0.88] tracking-[-0.035em] drop-shadow-[0_2px_24px_rgba(0,20,60,0.45)]">
              Crescimento digital,
              <br />
              <em className="text-[#FFDF00]">com raízes.</em>
            </h1>
            <div className="grid grid-cols-1 items-end gap-8 border-t border-white/50 pt-5 lg:grid-cols-2">
              <p className="max-w-xl text-lg leading-relaxed text-white/90 sm:text-xl">
                Sites, SEO e campanhas para empresas que querem clientes, não só visitas. Design, tecnologia e estratégia a trabalhar juntos para fazer o seu negócio crescer.
              </p>
              {heroForm}
            </div>
            <p className="flex items-center gap-2 text-[13px] text-white/75" aria-hidden="true">
              <span className="inline-block h-6 w-px animate-pulse bg-white/70 motion-reduce:animate-none" /> Role para ver um site nascer
            </p>
          </div>
        </div>

        {/* 1–3 — A história */}
        {chapters.map((c) => (
          <div key={c.id} id={c.id} className="flex min-h-[100svh] items-end px-5 pb-16 sm:px-7 md:items-center md:pb-0">
            <div className={`pointer-events-auto ${chapterBox}`}>
              <p className="mb-4 text-[13px] text-[#FFDF00]">{c.label}</p>
              <h2 className="font-display !font-normal !text-white text-[clamp(2.4rem,5.2vw,4.6rem)] leading-[0.98] tracking-[-0.02em]">{c.title}</h2>
              <p className="mt-5 text-base leading-relaxed text-white/90 sm:text-lg">{c.text}</p>
            </div>
          </div>
        ))}

        {/* 4 — Resultado e CTA */}
        <div id="historia-resultado" className="flex min-h-[100svh] items-end px-5 pb-16 sm:px-7 md:items-center md:pb-0">
          <div className={`pointer-events-auto ${chapterBox}`}>
            <p className="mb-4 text-[13px] text-[#FFDF00]">(04) O resultado</p>
            <h2 className="font-display !font-normal !text-white text-[clamp(2.4rem,5.2vw,4.6rem)] leading-[0.98] tracking-[-0.02em]">
              Um site que trabalha <em className="text-[#FFDF00]">por si.</em>
            </h2>
            <p className="mt-5 text-base leading-relaxed text-white/90 sm:text-lg">
              Rápido, encontrado no Google e feito para transformar visitas em contactos. Esta página é um exemplo do que construímos.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/contact" className="inline-flex items-center gap-2 bg-[#FFDF00] px-6 py-3.5 text-[15px] font-semibold text-[#002776] transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0">
                Pedir proposta <ArrowRight size={16} />
              </Link>
              <Link href="/portfolio" className="inline-flex items-center gap-2 border border-white px-6 py-3.5 text-[15px] font-semibold text-white transition-colors duration-150 hover:bg-white hover:text-[#002776]">
                Ver portfólio
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
