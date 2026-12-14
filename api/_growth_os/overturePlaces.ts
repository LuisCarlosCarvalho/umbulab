/**
 * Fonte complementar: Overture Maps Foundation — tema "places" (dados abertos).
 *
 * - Licença CDLA-Permissive-2.0 (uso comercial permitido; atribuição "© Overture Maps Foundation";
 *   registos derivados do OSM mantêm ODbL — a licença de cada registo é guardada).
 * - Acesso: ficheiros GeoParquet públicos no S3 (sem conta, sem custos), lidos com DuckDB.
 * - Cache regional: cada pesquisa lê só a caixa da região (bbox) e guarda-a em Parquet local;
 *   pesquisas seguintes na mesma região respondem em milissegundos. Nada é copiado em massa.
 * - DuckDB é uma dependência de desenvolvimento: noutros ambientes (ex.: Vercel) a fonte aparece
 *   como "indisponível neste ambiente" sem afetar a pesquisa OpenStreetMap.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const OVERTURE_RELEASE = process.env.OVERTURE_RELEASE || '2026-11-18.0';
const S3_GLOB = (release: string) =>
  `s3://overturemaps-us-west-2/release/${release}/theme=places/type=place/*`;

export interface OverturePlace {
  id: string;
  name: string;
  basic_category: string | null;
  taxonomy: string | null;
  confidence: number;
  website: string | null;
  phone: string | null;
  email: string | null;
  social: string | null;
  locality: string | null;
  freeform: string | null;
  postcode: string | null;
  lat: number;
  lon: number;
  license: string | null;
  dataset: string | null;
  operating_status: string | null;
}

export class OvertureUnavailableError extends Error {}

type Conn = { run: (sql: string) => Promise<unknown>; runAndReadAll: (sql: string) => Promise<{ getRowObjects: () => Record<string, unknown>[] }> };
let connPromise: Promise<Conn> | null = null;

async function getConnection(): Promise<Conn> {
  if (process.env.UMBULAB_SOURCE_OVERTURE === 'disabled') {
    throw new OvertureUnavailableError('Fonte Overture desativada por configuração.');
  }
  if (!connPromise) {
    connPromise = (async () => {
      const moduleName = '@duckdb/node-api';
      let mod: { DuckDBInstance: { create: (p: string) => Promise<{ connect: () => Promise<Conn> }> } };
      try {
        mod = await import(/* @vite-ignore */ moduleName);
      } catch {
        throw new OvertureUnavailableError('Fonte Overture indisponível neste ambiente (motor DuckDB não instalado).');
      }
      const db = await mod.DuckDBInstance.create(':memory:');
      const c = await db.connect();
      // Em serverless (Vercel) não há HOME: o DuckDB precisa de uma pasta gravável para as extensões.
      const home = (process.env.DUCKDB_HOME_DIR || os.tmpdir()).replace(/\\/g, '/').replace(/'/g, '');
      await c.run(`SET home_directory='${home}'; SET extension_directory='${home}/duckdb_extensions';`);
      await c.run("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2';");
      return c;
    })().catch((e) => {
      connPromise = null;
      throw e;
    });
  }
  return connPromise;
}

function cacheDir(): string {
  const dir = process.env.OVERTURE_CACHE_DIR || path.join(os.tmpdir(), 'umbulab-overture-cache');
  const full = path.join(dir, OVERTURE_RELEASE);
  fs.mkdirSync(full, { recursive: true });
  return full;
}

type Region = { xmin: number; xmax: number; ymin: number; ymax: number; file: string; created_at: string };

function readIndex(): Region[] {
  try {
    return JSON.parse(fs.readFileSync(path.join(cacheDir(), 'index.json'), 'utf8')) as Region[];
  } catch {
    return [];
  }
}

function writeIndex(regions: Region[]) {
  fs.writeFileSync(path.join(cacheDir(), 'index.json'), JSON.stringify(regions, null, 1));
}

const snap = (v: number, step: number, dir: 'down' | 'up') => (dir === 'down' ? Math.floor(v / step) * step : Math.ceil(v / step) * step);
const sqlPath = (p: string) => p.replace(/\\/g, '/').replace(/'/g, "''");

/**
 * Devolve os locais Overture dentro do raio (km) do centro. Usa a cache regional quando cobre a caixa;
 * caso contrário lê uma única vez do S3 a caixa arredondada (grelha de 0,05°) e guarda-a.
 */
export async function getOverturePlaces(
  center: { lat: number; lon: number },
  radiusKm: number,
  signal?: AbortSignal
): Promise<{ places: OverturePlace[]; cached: boolean; fetch_ms: number; query_ms: number; region_file: string }> {
  const c = await getConnection();
  const dLat = radiusKm / 111;
  const dLon = radiusKm / (111 * Math.cos((center.lat * Math.PI) / 180));
  const box = { xmin: center.lon - dLon, xmax: center.lon + dLon, ymin: center.lat - dLat, ymax: center.lat + dLat };

  let regions = readIndex();
  let region = regions.find((r) => r.xmin <= box.xmin && r.xmax >= box.xmax && r.ymin <= box.ymin && r.ymax >= box.ymax && fs.existsSync(r.file));
  let fetchMs = 0;
  const cached = Boolean(region);
  if (!region) {
    if (signal?.aborted) throw new OvertureUnavailableError('Pesquisa cancelada.');
    const step = 0.05;
    const rb = {
      xmin: snap(box.xmin, step, 'down'),
      xmax: snap(box.xmax, step, 'up'),
      ymin: snap(box.ymin, step, 'down'),
      ymax: snap(box.ymax, step, 'up'),
    };
    const file = path.join(cacheDir(), `places_${rb.ymin.toFixed(2)}_${rb.xmin.toFixed(2)}_${rb.ymax.toFixed(2)}_${rb.xmax.toFixed(2)}.parquet`);
    const t0 = Date.now();
    await c.run(`
      COPY (
        SELECT id, names.primary AS name, basic_category, taxonomy.primary AS taxonomy, confidence,
               websites[1] AS website, phones[1] AS phone, emails[1] AS email, socials[1] AS social,
               addresses[1].locality AS locality, addresses[1].freeform AS freeform, addresses[1].postcode AS postcode,
               (bbox.ymin + bbox.ymax) / 2 AS lat, (bbox.xmin + bbox.xmax) / 2 AS lon,
               sources[1].license AS license, sources[1].dataset AS dataset, operating_status
        FROM read_parquet('${S3_GLOB(OVERTURE_RELEASE)}', hive_partitioning=1)
        WHERE bbox.xmin BETWEEN ${rb.xmin} AND ${rb.xmax}
          AND bbox.ymin BETWEEN ${rb.ymin} AND ${rb.ymax}
          AND names.primary IS NOT NULL
      ) TO '${sqlPath(file)}' (FORMAT parquet)`);
    fetchMs = Date.now() - t0;
    region = { ...rb, file, created_at: new Date().toISOString() };
    regions = [...regions.filter((r) => r.file !== file), region];
    writeIndex(regions);
  }

  const t1 = Date.now();
  const r = await c.runAndReadAll(`
    SELECT * FROM read_parquet('${sqlPath(region.file)}')
    WHERE lon BETWEEN ${box.xmin} AND ${box.xmax} AND lat BETWEEN ${box.ymin} AND ${box.ymax}
      AND confidence >= 0.5
      AND (operating_status IS NULL OR operating_status = 'open')`);
  const places = r.getRowObjects().map((x) => ({
    id: String(x.id),
    name: String(x.name),
    basic_category: (x.basic_category as string) ?? null,
    taxonomy: (x.taxonomy as string) ?? null,
    confidence: Number(x.confidence),
    website: (x.website as string) ?? null,
    phone: (x.phone as string) ?? null,
    email: (x.email as string) ?? null,
    social: (x.social as string) ?? null,
    locality: (x.locality as string) ?? null,
    freeform: (x.freeform as string) ?? null,
    postcode: (x.postcode as string) ?? null,
    lat: Number(x.lat),
    lon: Number(x.lon),
    license: (x.license as string) ?? null,
    dataset: (x.dataset as string) ?? null,
    operating_status: (x.operating_status as string) ?? null,
  }));
  return { places, cached, fetch_ms: fetchMs, query_ms: Date.now() - t1, region_file: path.basename(region.file) };
}
