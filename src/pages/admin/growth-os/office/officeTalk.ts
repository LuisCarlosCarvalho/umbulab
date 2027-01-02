import type { OfficeOrder } from './officeApi';
import type { SpaceKey } from './officePlan';

/** Falas curtas dos agentes livres. São só ambiente: nunca descrevem trabalho que não aconteceu. */
type Lines = string[];
const SPACE_TALK: Record<SpaceKey, Lines[]> = {
  cafe: [['Café?', 'Sempre!'], ['Com açúcar?', 'Puro, por favor.'], ['Esse cheirinho…', 'Acabou de passar!'], ['Pausa rápida?', 'Cinco minutos.']],
  praca: [['Que sombra boa!', 'O umbuzeiro ajuda.'], ['Já provou umbu?', 'Direto do pé!'], ['Tudo bem aí?', 'Tudo ótimo!'], ['Dia bonito!', 'Dá até ideia nova.']],
  recepcao: [['Oi! Tudo certo?', 'Tudo pronto!']],
  jogos: [['Valendo?', 'Valendo!'], ['Boa jogada!', 'Quero revanche!'], ['Bati o recorde!', 'Não acredito!'], ['Minha vez!', 'Capricha!']],
};
const DESK_TALK: Lines[] = [['Precisa de ajuda?', 'Agora não, valeu!'], ['Vamos de café?', 'Já já!'], ['Gostei da mesa!', 'Arrumei hoje.'], ['Bora?', 'Bora!']];
const VISIT_TALK: Lines[] = [['Oi! Vim dar um alô.', 'Que bom ver você!'], ['Como vai o setor?', 'Tudo em paz!'], ['Sinuca mais tarde?', 'Combinado!'], ['Trouxe um umbu.', 'Oba, obrigado!']];
const HELLO = ['Oi! Em que posso ajudar?', 'Olá! Vamos trabalhar?', 'Estou aqui. Pode pedir!'];
export const MASCOT_TALK = ['Toque numa sala para entrar.', 'Arraste para passear pela sede.', 'Escreva ao Diretor e a equipe começa.', 'Toque em qualquer agente para conversar.'];

const any = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
export const spaceTalk = (s: SpaceKey) => any(SPACE_TALK[s]);
export const deskTalk = () => any(DESK_TALK);
export const visitTalk = () => any(VISIT_TALK);
export const hello = () => any(HELLO);

export interface Handoff { from: string; to: string; title: string }
/** Passagens de trabalho reais: uma etapa que acabou de ficar pronta e a pessoa da etapa seguinte. */
export function handoffs(before: OfficeOrder[], after: OfficeOrder[]): Handoff[] {
  return after.flatMap((o) => {
    const old = before.find((x) => x.id === o.id);
    if (!old || o.status === 'cancelled') return [];
    const fresh = o.steps.filter((s, i) => s.status === 'done' && o.steps[i + 1] && o.steps[i + 1].status !== 'done' && o.steps[i + 1].who !== s.who && old.steps.find((x) => x.n === s.n)?.status !== 'done');
    const s = fresh[fresh.length - 1];
    return s ? [{ from: s.who, to: o.steps[o.steps.indexOf(s) + 1].who, title: s.title }] : [];
  });
}
