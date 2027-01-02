// A planta ilustrada da sede, desenhada pelo dono. Todas as medidas são pixels da imagem (1672 x 941).
export type RoomStatus = 'free' | 'working' | 'review' | 'paused';
export const PLAN_W = 1672;
export const PLAN_H = 941;
export const SERVER = 'server_room';

type Rect = [x: number, y: number, w: number, h: number];
type Point = [x: number, y: number];
interface Room { area: Rect; label: Point; seats: Point[] }

/** `seats` é onde os pés de cada agente tocam o chão, pela ordem dos agentes do setor. */
export const ROOMS: Record<string, Room> = {
  sala: { area: [66, 46, 300, 200], label: [212, 252], seats: [[112, 232], [180, 236], [248, 236], [322, 232]] },
  s05: { area: [376, 46, 262, 200], label: [508, 252], seats: [[410, 234], [472, 238], [548, 238], [606, 234]] },
  s01: { area: [648, 36, 380, 205], label: [832, 30], seats: [[690, 238]] },
  s12: { area: [1036, 46, 312, 200], label: [1190, 252], seats: [[1074, 234], [1142, 238], [1250, 238], [1312, 234]] },
  s13: { area: [1362, 46, 246, 200], label: [1492, 252], seats: [[1432, 232], [1540, 232]] },
  s03: { area: [52, 250, 388, 112], label: [236, 374], seats: [[150, 356], [240, 358], [336, 356]] },
  s04: { area: [444, 250, 150, 112], label: [516, 374], seats: [[466, 352], [516, 360], [566, 354]] },
  s08: { area: [1066, 250, 176, 112], label: [1152, 374], seats: [[1126, 356], [1216, 358]] },
  s09: { area: [1246, 250, 162, 112], label: [1322, 374], seats: [[1298, 358], [1382, 356]] },
  s06: { area: [1412, 236, 206, 128], label: [1516, 374], seats: [[1444, 312], [1508, 308], [1576, 312], [1434, 358], [1512, 362], [1590, 358]] },
  s02: { area: [38, 366, 368, 140], label: [206, 512], seats: [[112, 492], [206, 496], [306, 496], [370, 490]] },
  s07: { area: [408, 366, 170, 140], label: [492, 512], seats: [[434, 492], [552, 494]] },
  s11: { area: [1092, 366, 252, 140], label: [1216, 512], seats: [[1114, 492], [1206, 496], [1306, 494]] },
  s10: { area: [1346, 366, 284, 140], label: [1470, 512], seats: [[1374, 492], [1464, 496]] },
};
export const SERVER_ROOM = { area: [1380, 56, 200, 130] as Rect, label: [1480, 58] as Point };

export type SpaceKey = 'cafe' | 'praca' | 'recepcao' | 'jogos';
export const SPACES: Record<SpaceKey, { name: string; text: string; color: string; area: Rect; label: Point; door: Point[]; spots: Point[] }> = {
  praca: { name: 'Praça do Umbu', text: 'O umbuzeiro marca o ponto de encontro das equipes. Os bancos em círculo servem para uma conversa rápida entre setores ou uma pausa.', color: '#A3E635', area: [620, 250, 440, 310], label: [834, 590], door: [], spots: [[694, 552], [790, 572], [884, 572], [978, 552]] },
  recepcao: { name: 'Recepção', text: 'O balcão em frente à entrada orienta os visitantes. É aqui que se abre um pedido ou se fala com o Diretor.', color: '#FFB300', area: [600, 575, 470, 300], label: [832, 872], door: [], spots: [[744, 838]] },
  cafe: { name: 'Café', text: 'Balcão de madeira, máquina de espresso e mesas para pequenos grupos. Um espaço para conversar e fazer uma pausa entre projetos.', color: '#FFB300', area: [20, 520, 555, 365], label: [300, 892], door: [[628, 720], [560, 800]], spots: [[110, 776], [270, 786], [446, 846], [236, 866], [532, 838]] },
  jogos: { name: 'Sala de jogos', text: 'Quatro fliperamas, mesa de sinuca e um sofá de frente para a TV. Agentes de setores diferentes se encontram em partidas rápidas.', color: '#38BDF8', area: [1095, 520, 545, 365], label: [1380, 892], door: [[1046, 720], [1120, 800]], spots: [[1228, 722], [1352, 722], [1154, 812], [1436, 846], [1300, 868]] },
};
export const SPACE_KEYS = Object.keys(SPACES) as SpaceKey[];
export const MASCOT: Point = [936, 842];

/** Altura de uma pessoa: cresce para a frente, como na perspectiva da ilustração. */
export const heightAt = (y: number) => 98 + Math.max(0, y - 230) * 0.052;

const hallOf = (p: Point) => (p[0] < PLAN_W / 2 ? 618 : 1054);
/** Caminho de uma mesa até ao lado da mesa de um colega. Entre alas, passa pela frente da praça. */
export function visitRoute(home: Point, desk: Point): Point[] {
  const a = hallOf(home), b = hallOf(desk), side: Point = [desk[0] + (b > desk[0] ? 38 : -38), desk[1] + 5];
  if (a === b && Math.abs(home[1] - desk[1]) < 12) return [home, side];
  return [home, [a, home[1] + 6], ...(a === b ? [] : [[a, 540], [b, 540]] as Point[]), [b, desk[1] + 6], side];
}

/** Caminho entre a mesa e uma área comum: sai da sala, desce o corredor da sua ala e entra. */
export function route(home: Point, space: SpaceKey, spot: Point): Point[] {
  const hall = hallOf(home);
  return [home, [hall, home[1] + 6], [hall, 540], ...SPACES[space].door, spot];
}
