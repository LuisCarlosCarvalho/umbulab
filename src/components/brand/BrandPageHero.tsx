import React from 'react';

/*
 * Topo azul das páginas públicas no estilo editorial com as cores do Brasil.
 * Paleta: azul #002776, verde #009C3B, amarelo #FFDF00, branco. Sem vermelho em destaque.
 * As cores são hexadecimais explícitos porque `blue-*` no tailwind.config foi remapeado para verdes.
 */

interface BrandPageHeroProps {
  /** Até 4 etiquetas pequenas na linha de cima. */
  labels: React.ReactNode[];
  title: React.ReactNode;
  /** Parte do título em itálico amarelo, na linha de baixo. */
  highlight?: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Conteúdo à direita do subtítulo (por exemplo, um formulário). */
  aside?: React.ReactNode;
}

export function BrandPageHero({ labels, title, highlight, subtitle, aside }: BrandPageHeroProps) {
  return (
    <section className="font-tight relative -mt-16 bg-[#002776] text-white overflow-hidden px-5 sm:px-7 pt-32 pb-10 min-h-[62vh] flex flex-col justify-between gap-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-40 top-20 w-[520px] h-[520px] rotate-45 border-2 border-[#FFDF00]/55"
        style={{ background: 'linear-gradient(135deg, rgba(0,156,59,0.35), rgba(0,156,59,0) 70%)' }}
      />

      <div className="relative grid grid-cols-2 md:grid-cols-4 gap-6 text-[13px] text-white/90">
        {labels.slice(0, 4).map((label, i) => (
          <div key={i} className={`${i >= 2 ? 'hidden md:block' : ''} ${i === 3 ? 'text-right' : ''}`}>
            {label}
          </div>
        ))}
      </div>

      <div className="relative flex flex-col gap-9">
        <h1 className="font-display !font-normal !text-white text-[clamp(3.2rem,9.5vw,9rem)] leading-[0.9] tracking-[-0.035em]">
          {title}
          {highlight ? (
            <>
              <br />
              <em className="text-[#FFDF00]">{highlight}</em>
            </>
          ) : null}
        </h1>
        {(subtitle || aside) && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-end border-t border-white/50 pt-5">
            {subtitle ? <p className="text-lg sm:text-xl leading-relaxed max-w-xl text-white/90">{subtitle}</p> : <span />}
            {aside ?? null}
          </div>
        )}
      </div>
    </section>
  );
}

/** Estado de aviso (erro, vazio ou inativo) no estilo da marca, sem vermelho. */
export function BrandNotice({
  title,
  text,
  actionLabel,
  onAction,
}: {
  title: string;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="font-tight border-y border-[#002776] py-14 flex flex-col items-center text-center gap-4 text-[#0A1F44]">
      <span aria-hidden="true" className="font-display text-5xl text-[#009C3B]">✺</span>
      <h3 className="font-display !font-normal !text-[#002776] text-4xl tracking-normal">{title}</h3>
      <p className="max-w-md text-[#3A4A66]">{text}</p>
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="mt-2 px-6 py-3.5 bg-[#002776] text-white font-semibold text-[15px] hover:bg-[#001E5C] transition-colors"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
