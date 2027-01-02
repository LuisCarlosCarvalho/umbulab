import { BadgeCheck, Building2, Compass, Handshake, LineChart, Megaphone, Palette, PenLine, Search, ShoppingBag } from 'lucide-react';
import type { ElementType } from 'react';

/** Cor e lugar de cada agente na planta (9 salas à volta do Diretor). */
export const ROOM_META: Record<string, { short: string; color: string; icon: ElementType; example: string }> = {
  market_intel: { short: 'Mercado', color: '#38BDF8', icon: Search, example: 'Analise o site https://… e diga o que melhorar.' },
  commercial_analyst: { short: 'Comercial', color: '#FFDF00', icon: Handshake, example: 'Monte uma proposta de site para uma clínica odontológica.' },
  marketing_seo: { short: 'Marketing e SEO', color: '#22C55E', icon: PenLine, example: 'Escreva a página de vendas do serviço de criação de sites.' },
  creative_director: { short: 'Criação', color: '#2DD4BF', icon: Palette, example: 'Crie o roteiro de um carrossel sobre sites lentos.' },
  traffic_manager: { short: 'Tráfego', color: '#3B82F6', icon: Megaphone, example: 'Planeje uma campanha para captar restaurantes.' },
  affiliate_ecom: { short: 'Afiliados', color: '#FFB300', icon: ShoppingBag, example: 'Escolha um produto do Radar e explique como promover.' },
  b2b_prospector: { short: 'Prospecção', color: '#A3E635', icon: Building2, example: 'Escreva a abordagem para empresas sem site.' },
  finance_analyst: { short: 'Financeiro', color: '#34D399', icon: LineChart, example: 'Resuma as contas dos últimos 90 dias.' },
  quality_auditor: { short: 'Qualidade', color: '#818CF8', icon: BadgeCheck, example: '' },
  ops_director: { short: 'Diretor', color: '#FFDF00', icon: Compass, example: 'Quero uma campanha completa para vender sites a clínicas.' },
};
export const ROOM_ORDER = ['market_intel', 'commercial_analyst', 'marketing_seo', 'creative_director', 'traffic_manager', 'quality_auditor', 'affiliate_ecom', 'b2b_prospector', 'finance_analyst'];
