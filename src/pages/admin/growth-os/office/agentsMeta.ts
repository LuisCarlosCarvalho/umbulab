import { Clapperboard, Code2, Compass, Languages, LineChart, Megaphone, Palette, PenLine, Search, Server, ShieldCheck, Smartphone, Wand2 } from 'lucide-react';
import type { ElementType } from 'react';
import type { OfficeAgent, OfficeState } from './officeApi';
import type { RoomStatus } from './officeScene';

export const DIRECTOR = 'ul-operacoes';
/** Cada setor do plano de operações é uma sala. O 01, Orquestração, é o palco do Diretor. */
export const SECTOR_META: Record<string, { name: string; short: string; color: string; icon: ElementType; example: string }> = {
  s01: { name: 'Orquestração', short: 'Diretor', color: '#FFDF00', icon: Compass, example: 'Quero uma campanha completa para vender sites a clínicas.' },
  s02: { name: 'Inteligência e Comercial', short: 'Inteligência', color: '#38BDF8', icon: Search, example: 'Compare a procura por sites para clínicas em Portugal e no Brasil.' },
  s03: { name: 'Marketing e SEO', short: 'Marketing e SEO', color: '#22C55E', icon: PenLine, example: 'Monte o plano editorial do mês para o serviço de criação de sites.' },
  s04: { name: 'Redação multilíngue', short: 'Redação', color: '#A3E635', icon: Languages, example: 'Escreva o anúncio do serviço de sites em português, inglês e espanhol.' },
  s05: { name: 'Direção criativa', short: 'Direção criativa', color: '#2DD4BF', icon: Palette, example: 'Crie o conceito e o roteiro de um vídeo sobre sites lentos.' },
  sala: { name: 'Designer de Criação', short: 'Designer', color: '#FACC15', icon: Wand2, example: 'Desenhe a página inicial de uma cafeteria com uma cena 3D.' },
  s06: { name: 'Canais B2C e B2B', short: 'Canais e vendas', color: '#FFB300', icon: Megaphone, example: 'Planeje um teste de anúncios para captar restaurantes.' },
  s07: { name: 'Finanças e governança', short: 'Finanças', color: '#34D399', icon: LineChart, example: 'Confira o orçamento desta campanha e diga o que falta confirmar.' },
  s08: { name: 'Engenharia de back-end', short: 'Back-end', color: '#3B82F6', icon: Code2, example: 'Desenhe o contrato da API de agendamentos.' },
  s09: { name: 'Engenharia de front-end', short: 'Front-end', color: '#60A5FA', icon: Code2, example: 'Estruture os componentes da página de agendamento.' },
  s10: { name: 'Segurança defensiva', short: 'Segurança', color: '#10B981', icon: ShieldCheck, example: 'Reveja os controles de acesso do painel do cliente.' },
  s11: { name: 'Aplicativos móveis', short: 'Aplicativos', color: '#22D3EE', icon: Smartphone, example: 'Planeje o aplicativo de agendamento para Android e iOS.' },
  s12: { name: 'Vídeo e redes sociais', short: 'Vídeo e redes', color: '#84CC16', icon: Clapperboard, example: 'Roteiro e versões de um vídeo curto para Instagram e LinkedIn.' },
  s13: { name: 'Servidores e infraestrutura', short: 'Servidores', color: '#7DD3FC', icon: Server, example: 'Compare a capacidade e o custo do servidor para o próximo ano.' },
};
export const SECTOR_KEYS = Object.keys(SECTOR_META);
/** Lugar de cada sala: criação e mercado atrás, canais e contas ao lado do palco, engenharia à frente. */
export const ROOM_ORDER = ['s02', 's03', 's04', 's05', 'sala', 's06', 's12', 's07', 's08', 's09', 's10', 's11', 's13'];

export const sectorTeam = (office: OfficeState, sector: string): OfficeAgent[] => office.agents.filter((a) => a.sector === sector);
export function sectorStatus(team: OfficeAgent[]): RoomStatus {
  if (team.length && team.every((a) => a.status === 'paused')) return 'paused';
  return team.some((a) => a.status === 'review') ? 'review' : team.some((a) => a.status === 'working') ? 'working' : 'free';
}
export const sectorDoing = (team: OfficeAgent[]): string | null => team.find((a) => a.status === 'review' || a.status === 'working')?.doing || null;

/** Quem é esta chave: um agente ou um setor inteiro. */
export function whoIs(office: OfficeState, key: string) {
  const names = office.config.names, agent = office.agents.find((a) => a.key === key) || null;
  const sector = agent?.sector || (SECTOR_META[key] ? key : 's01');
  const team = agent ? [agent] : sectorTeam(office, sector);
  const role = agent?.name || SECTOR_META[sector].name;
  return { key, agent, sector, meta: SECTOR_META[sector], role, called: names[key] || role, own: names[key] || '', status: agent?.status || sectorStatus(team), doing: agent ? agent.doing : sectorDoing(team), team };
}
