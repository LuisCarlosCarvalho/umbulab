import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Monitor, Smartphone, Tablet } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { Link } from '../components/Link';
import {
  PORTFOLIO_DEMOS,
  demoUrl,
  portfolioCategoryLabel,
  similarProjectHref,
} from '../data/portfolioDemos';

type Device = 'desktop' | 'tablet' | 'mobile';

const DEVICES: { key: Device; label: string; width: string; Icon: typeof Monitor }[] = [
  { key: 'desktop', label: 'Computador', width: '100%', Icon: Monitor },
  { key: 'tablet', label: 'Tablet', width: '820px', Icon: Tablet },
  { key: 'mobile', label: 'Celular', width: '390px', Icon: Smartphone },
];

interface DemoMeta {
  title: string;
  category: string;
  segment: string;
  description: string;
}

/**
 * Visualizador de uma demonstração do portfólio: mostra a página completa num iframe,
 * com troca de dispositivo e o pedido de um projeto semelhante.
 * Os metadados vêm da tabela `portfolio` (editável no painel); o catálogo local é só o recurso
 * para quando a linha ainda não existe.
 */
export function PortfolioDemoViewerPage() {
  const { slug = '' } = useParams();
  const fallback = useMemo(() => PORTFOLIO_DEMOS.find((d) => d.slug === slug) || null, [slug]);
  const [meta, setMeta] = useState<DemoMeta | null>(fallback);
  const [device, setDevice] = useState<Device>('desktop');
  const [loaded, setLoaded] = useState(false);
  const validSlug = /^[a-z0-9-]+$/.test(slug);
  const src = validSlug ? demoUrl(slug) : '';

  useEffect(() => {
    if (!validSlug) return;
    const controller = new AbortController();
    supabase
      .from('portfolio')
      .select('title, category, project_type, description')
      .eq('project_url', demoUrl(slug))
      .eq('is_active', true)
      .abortSignal(controller.signal)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setMeta({
            title: data.title,
            category: data.category,
            segment: data.project_type || fallback?.segment || '',
            description: data.description || '',
          });
        }
      });
    return () => controller.abort();
  }, [slug, validSlug, fallback]);

  // Abre sempre no topo, com a demonstração em foco (a página anterior podia estar a meio do scroll).
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [slug]);

  useEffect(() => {
    if (meta) document.title = `${meta.title} — Projeto UmbuLab`;
  }, [meta]);

  if (!validSlug || (!meta && !fallback)) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4 px-6 text-center text-[#0A1F44]">
        <h1 className="font-display text-4xl">Demonstração não encontrada</h1>
        <Link href="/portfolio" className="underline">Voltar ao portfólio</Link>
      </div>
    );
  }

  const info = meta || fallback!;
  const width = DEVICES.find((d) => d.key === device)!.width;

  return (
    <div className="font-tight bg-[#EEF1F7] text-[#0A1F44] min-h-[calc(100vh-4rem)] flex flex-col pt-7 sm:pt-9">
      <div className="bg-white border-b border-[#002776]/15 px-4 sm:px-6 py-3 flex flex-wrap items-center gap-x-5 gap-y-3">
        <Link href={`/portfolio?categoria=${encodeURIComponent(info.category)}`} className="inline-flex items-center gap-1.5 text-[14px] hover:text-[#009C3B]">
          <ArrowLeft size={16} aria-hidden="true" /> Portfólio
        </Link>
        <div className="flex-1 min-w-[200px]">
          <h1 className="text-[18px] font-semibold leading-tight">{info.title}</h1>
          <p className="text-[13px] text-[#3A4A66]">
            {portfolioCategoryLabel(info.category)}
            {info.segment ? ` · ${info.segment}` : ''}
            <span className="ml-2 inline-block bg-[#FFDF00] text-[#002776] px-2 py-0.5 text-[11px] font-semibold align-middle">
              Projeto UmbuLab
            </span>
          </p>
        </div>
        <div className="hidden sm:flex border border-[#002776]/25" role="group" aria-label="Ver como">
          {DEVICES.map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              aria-pressed={device === key}
              onClick={() => setDevice(key)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-[13px] ${
                device === key ? 'bg-[#002776] text-white' : 'hover:bg-[#002776]/5'
              }`}
            >
              <Icon size={15} aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
        <a
          href={src}
          target="_blank"
          rel="noopener"
          className="inline-flex items-center gap-1.5 text-[14px] border border-[#002776]/25 px-3 py-2 hover:border-[#002776]"
        >
          Abrir em nova aba <ExternalLink size={14} aria-hidden="true" />
        </a>
        <Link
          href={similarProjectHref(info)}
          className="inline-flex items-center bg-[#009C3B] text-white px-4 py-2 text-[14px] font-medium hover:bg-[#007a2e]"
        >
          Quero um projeto semelhante
        </Link>
      </div>

      <div className="flex-1 flex justify-center p-0 sm:p-5">
        <div
          className="relative bg-white shadow-[0_20px_60px_rgba(10,31,68,0.18)] transition-[width] duration-300 w-full"
          style={{ maxWidth: width }}
        >
          {!loaded ? (
            <div className="absolute inset-0 grid place-items-center text-[14px] text-[#3A4A66]" aria-hidden="true">
              Carregando a demonstração…
            </div>
          ) : null}
          <iframe
            key={src}
            src={src}
            title={`Demonstração: ${info.title}`}
            onLoad={() => setLoaded(true)}
            className="block w-full h-[calc(100svh-12rem)] min-h-[520px] border-0 bg-white"
          />
        </div>
      </div>

      <p className="px-6 py-4 text-center text-[13px] text-[#3A4A66]">
        {info.description ? `${info.description} ` : ''}
        Empresa e conteúdos fictícios, criados pela UmbuLab para mostrar o que podemos fazer pelo seu negócio.
      </p>
    </div>
  );
}
