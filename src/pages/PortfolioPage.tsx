import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { Link } from "../components/Link";
import { ArrowRight } from "lucide-react";
import { LazyImage } from "../components/ui/LazyImage";
import { BrandPageHero, BrandNotice } from "../components/brand/BrandPageHero";
import {
  demoSlugFromUrl,
  portfolioCategoryLabel,
  similarProjectHref,
} from "../data/portfolioDemos";

interface PortfolioItem {
  id: string;
  title: string;
  category: string;
  image_url: string;
  project_url?: string;
  description: string;
  is_active: boolean;
  created_at: string;
  project_type?: string | null;
}

const categoryLabel = portfolioCategoryLabel;
const LAST_PROJECT_KEY = "umbulab_portfolio_last_project";

// Valores gravados na base (o painel usa os mesmos); o visitante vê os rótulos de PORTFOLIO_CATEGORY_LABELS.
const categories = [
  "Todos",
  "Criação de Website",
  "Designer de logo",
  "Blog",
  "Branding",
  "Designer Grafico",
  "EmailMarketing",
  "landing page",
  "Paginas Convite",
];

export function PortfolioPage() {
  const navigate = useNavigate();
  const [portfolioItems, setPortfolioItems] = useState<PortfolioItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorStatus, setErrorStatus] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const urlCategory = searchParams.get("categoria");
  const selectedCategory = urlCategory && categories.includes(urlCategory) ? urlCategory : "Todos";
  const setSelectedCategory = (category: string) => {
    setSearchParams(category === "Todos" ? {} : { categoria: category }, { replace: true });
  };

  const filteredItems =
    selectedCategory === "Todos"
      ? portfolioItems
      : portfolioItems.filter((item) => item.category === selectedCategory);

  useEffect(() => {
    const controller = new AbortController();
    loadPortfolio(controller.signal);

    const timeout = setTimeout(() => {
      // Check if it's still loading before firing the fatal error
      setLoading((currentLoading) => {
        if (currentLoading) {
          console.warn('[Portfolio] Aviso: Timeout de 30s da UI atingido (banco muito lento).');
          setErrorStatus(true);
          return false;
        }
        return currentLoading;
      });
    }, 30000);

    return () => {
      controller.abort();
      clearTimeout(timeout);
    };
  }, []);

  const loadPortfolio = async (signal?: AbortSignal) => {
    try {
      setLoading(true);

      const { data, error } = await supabase
        .from("portfolio")
        .select("*")
        .abortSignal(signal || new AbortController().signal)
        .eq("is_active", true)
        .order("created_at", { ascending: false });

      if (error) {
        console.error("[Portfolio] Erro ao carregar itens:", error);
        throw error;
      }
      setPortfolioItems(data || []);
    } catch (error: any) {
      if (error.name === 'AbortError') return;
      console.error("[Portfolio] Error loading portfolio items:", error);
      setErrorStatus(true);
      await supabase.auth.signOut();
    } finally {
      setLoading(false);
    }
  };

  // Ao voltar de um projeto, repõe o foco no cartão que o visitante abriu.
  useEffect(() => {
    if (loading) return;
    const lastId = sessionStorage.getItem(LAST_PROJECT_KEY);
    if (!lastId) return;
    sessionStorage.removeItem(LAST_PROJECT_KEY);
    const el = document.getElementById(`projeto-${lastId}`);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "instant" });
    el.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
  }, [loading]);

  const openProject = (id: string, href: string) => {
    sessionStorage.setItem(LAST_PROJECT_KEY, id);
    navigate(href);
  };

  return (
    <div className="font-tight bg-white text-[#0A1F44] overflow-hidden">
      <BrandPageHero
        labels={[
          '(Portfolio)',
          'Brasil ↔ Portugal',
          <>Sites · Branding<br />Landing pages</>,
          <>(Projetos e<br />demonstrações)</>,
        ]}
        title="Trabalho"
        highlight="que fala por si."
        subtitle="Explore demonstrações completas criadas pela UmbuLab e peça um projeto semelhante para o seu negócio."
      />

      <section className="px-5 sm:px-7 pt-16 pb-24">
        {/* Filtro por categoria */}
        <div className="flex items-baseline justify-between gap-6 mb-5 text-[13px]">
          <p>(01) Projetos</p>
          {!loading && !errorStatus ? <p className="opacity-70">({filteredItems.length})</p> : null}
        </div>
        <div className="flex flex-wrap gap-2 border-t border-[#002776] pt-5 mb-14" role="tablist" aria-label="Categorias do portfólio">
          {categories.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(category)}
                className={`px-4 py-2 text-sm font-medium border transition-colors ${
                  active
                    ? 'bg-[#002776] border-[#002776] text-white'
                    : 'border-[#002776]/25 text-[#0A1F44] hover:border-[#002776] hover:bg-[#002776]/5'
                }`}
              >
                {category === "Todos" ? "Todos" : categoryLabel(category)}
              </button>
            );
          })}
        </div>

        {errorStatus ? (
          <BrandNotice
            title="Erro de ligação"
            text="Os dados demoraram muito a responder. Pode ser uma falha de rede ou do servidor. Tente novamente daqui a pouco."
            actionLabel="Tentar novamente"
            onAction={() => window.location.reload()}
          />
        ) : loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-14">
            {[...Array(4)].map((_, i) => (
              <div key={i} className={`animate-pulse ${i % 2 === 1 ? 'md:mt-28' : ''}`}>
                <div className="aspect-[4/3] bg-[#002776]/10" />
                <div className="h-8 bg-[#002776]/10 w-2/3 mt-5" />
                <div className="h-4 bg-[#002776]/10 w-1/3 mt-3" />
              </div>
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <BrandNotice
            title="Ainda nada por aqui"
            text={
              selectedCategory === "Todos"
                ? "Nenhum projeto disponível no momento."
                : `Nenhum projeto encontrado na categoria "${categoryLabel(selectedCategory)}".`
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-14">
            {filteredItems.map((item, i) => {
              const demoSlug = demoSlugFromUrl(item.project_url);
              const exploreHref = demoSlug ? `/portfolio/demonstracao/${demoSlug}` : `/portfolio/${item.id}`;
              return (
                <article
                  key={item.id}
                  id={`projeto-${item.id}`}
                  className={`group flex flex-col gap-4 ${i % 2 === 1 ? 'md:mt-28' : ''}`}
                >
                  <button
                    type="button"
                    onClick={() => openProject(item.id, exploreHref)}
                    aria-label={`Explorar ${item.title}`}
                    className="relative overflow-hidden aspect-[4/3] bg-[#002776]/10 text-left"
                  >
                    <LazyImage
                      src={item.image_url}
                      alt={`Captura da página ${item.title}`}
                      wrapperClassName="w-full h-full"
                      className="w-full h-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                    <span className="absolute left-0 top-0 bg-[#FFDF00] text-[#002776] text-[12px] font-semibold px-3 py-1.5">
                      {categoryLabel(item.category)}
                    </span>
                    {demoSlug ? (
                      <span className="absolute right-0 top-0 bg-[#002776] text-white text-[12px] font-medium px-3 py-1.5">
                        Projeto UmbuLab
                      </span>
                    ) : null}
                  </button>
                  <div className="flex flex-col gap-2 border-t border-[#002776] pt-4">
                    {item.project_type ? (
                      <p className="text-[12px] uppercase tracking-[0.12em] text-[#009C3B] font-semibold">{item.project_type}</p>
                    ) : null}
                    <h2 className="font-display !font-normal !text-[#002776] text-[clamp(2rem,3.4vw,3rem)] leading-none tracking-[-0.01em]">
                      {item.title}
                    </h2>
                    {item.description ? (
                      <p className="text-[15px] leading-relaxed text-[#3A4A66] line-clamp-2 max-w-lg">{item.description}</p>
                    ) : null}
                    <div className="flex flex-wrap gap-2 pt-2">
                      <Link
                        href={exploreHref}
                        onClick={() => sessionStorage.setItem(LAST_PROJECT_KEY, item.id)}
                        className="inline-flex items-center gap-2 bg-[#002776] text-white px-4 py-2.5 text-[14px] font-medium hover:bg-[#0A1F44] transition-colors"
                      >
                        Explorar projeto <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                      <Link
                        href={similarProjectHref(item)}
                        className="inline-flex items-center gap-2 border border-[#002776] text-[#002776] px-4 py-2.5 text-[14px] font-medium hover:bg-[#FFDF00] transition-colors"
                      >
                        Quero um projeto semelhante
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* CTA — amarelo */}
      <section className="bg-[#FFDF00] text-[#002776] px-5 sm:px-7 pt-14 pb-14 flex flex-col gap-10">
        <div className="flex items-baseline justify-between gap-6 text-[13px]">
          <p>(02) Próximo projeto</p>
          <p className="text-right">Pode ser o seu</p>
        </div>
        <Link
          href="/contact"
          className="font-display text-[clamp(3.5rem,11vw,10rem)] leading-[0.88] tracking-[-0.04em] hover:opacity-80 transition-opacity"
        >
          Vamos começar
          <br />
          <em>o seu? →</em>
        </Link>
        <p className="border-t border-[#002776] pt-5 text-lg max-w-xl">
          Fale connosco e transforme as suas ideias em realidade digital.
        </p>
      </section>
    </div>
  );
}
