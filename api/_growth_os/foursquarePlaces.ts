/**
 * 3.ª fonte: Foursquare Open Source Places (licença Apache-2.0, uso comercial permitido; atribuição © Foursquare).
 *
 * - Distribuído no Hugging Face como dataset "gated": requer conta e token de leitura (HF_TOKEN no servidor).
 * - Lido com DuckDB apenas para a caixa da região pesquisada (pruning por row groups, ~9 s na 1.ª vez);
 *   a região fica em Parquet local e as pesquisas seguintes respondem em milissegundos.
 * - Exclui locais marcados como fechados (date_closed). O token nunca sai do servidor.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const FSQ_RELEASE = process.env.FSQ_RELEASE || '2026-11-17';
const HF_GLOB = (dt: string) => `hf://datasets/foursquare/fsq-os-places/release/dt=${dt}/places/parquet/*.parquet`;

export class FoursquareUnavailableError extends Error {}

export interface FsqPlace {
  id: string;
  name: string;
  labels: string[];
  website: string | null;
  phone: string | null;
  email: string | null;
  instagram: string | null;
  facebook_id: string | null;
  address: string | null;
  locality: string | null;
  postcode: string | null;
  lat: number;
  lon: number;
  date_refreshed: string | null;
}

type Conn = { run: (sql: string) => Promise<unknown>; runAndReadAll: (sql: string) => Promise<{ getRowObjects: () => Record<string, unknown>[] }> };
let connPromise: Promise<Conn> | null = null;

async function getConnection(): Promise<Conn> {
  const token = process.env.HF_TOKEN;
  if (!token) throw new FoursquareUnavailableError('Foursquare indisponível: falta HF_TOKEN (conta Hugging Face com acesso ao dataset) neste ambiente.');
  if (!/^hf_[A-Za-z0-9]+$/.test(token)) throw new FoursquareUnavailableError('Foursquare indisponível: HF_TOKEN com formato inválido.');
  if (!connPromise) {
    connPromise = (async () => {
      const moduleName = '@duckdb/node-api';
      let mod: { DuckDBInstance: { create: (p: string) => Promise<{ connect: () => Promise<Conn> }> } };
      try {
        mod = await import(/* @vite-ignore */ moduleName);
      } catch {
        throw new FoursquareUnavailableError('Foursquare indisponível neste ambiente (motor DuckDB não instalado).');
      }
      const db = await mod.DuckDBInstance.create(':memory:');
      const c = await db.connect();
      // Em serverless (Vercel) não há HOME: o DuckDB precisa de uma pasta gravável para as extensões.
      const home = (process.env.DUCKDB_HOME_DIR || os.tmpdir()).replace(/\\/g, '/').replace(/'/g, '');
      await c.run(`SET home_directory='${home}'; SET extension_directory='${home}/duckdb_extensions';`);
      await c.run('INSTALL httpfs; LOAD httpfs;');
      await c.run(`CREATE OR REPLACE SECRET fsq_hf (TYPE huggingface, TOKEN '${token}')`);
      return c;
    })().catch((e) => {
      connPromise = null;
      throw e;
    });
  }
  return connPromise;
}

function cacheDir(): string {
  const dir = process.env.FSQ_CACHE_DIR || process.env.OVERTURE_CACHE_DIR || path.join(os.tmpdir(), 'umbulab-overture-cache');
  const full = path.join(dir, `fsq-${FSQ_RELEASE}`);
  fs.mkdirSync(full, { recursive: true });
  return full;
}

type Region = { xmin: number; xmax: number; ymin: number; ymax: number; file: string; created_at: string };
const readIndex = (): Region[] => {
  try {
    return JSON.parse(fs.readFileSync(path.join(cacheDir(), 'index.json'), 'utf8')) as Region[];
  } catch {
    return [];
  }
};
const writeIndex = (r: Region[]) => fs.writeFileSync(path.join(cacheDir(), 'index.json'), JSON.stringify(r, null, 1));
const snap = (v: number, step: number, dir: 'down' | 'up') => (dir === 'down' ? Math.floor(v / step) * step : Math.ceil(v / step) * step);
const sqlPath = (p: string) => p.replace(/\\/g, '/').replace(/'/g, "''");

export async function getFoursquarePlaces(
  center: { lat: number; lon: number },
  radiusKm: number,
  signal?: AbortSignal
): Promise<{ places: FsqPlace[]; cached: boolean; fetch_ms: number; query_ms: number; region_file: string }> {
  const c = await getConnection();
  const dLat = radiusKm / 111;
  const dLon = radiusKm / (111 * Math.cos((center.lat * Math.PI) / 180));
  const box = { xmin: center.lon - dLon, xmax: center.lon + dLon, ymin: center.lat - dLat, ymax: center.lat + dLat };

  let regions = readIndex();
  let region = regions.find((r) => r.xmin <= box.xmin && r.xmax >= box.xmax && r.ymin <= box.ymin && r.ymax >= box.ymax && fs.existsSync(r.file));
  const cached = Boolean(region);
  let fetchMs = 0;
  if (!region) {
    if (signal?.aborted) throw new FoursquareUnavailableError('Pesquisa cancelada.');
    const step = 0.05;
    const rb = { xmin: snap(box.xmin, step, 'down'), xmax: snap(box.xmax, step, 'up'), ymin: snap(box.ymin, step, 'down'), ymax: snap(box.ymax, step, 'up') };
    const file = path.join(cacheDir(), `fsq_${rb.ymin.toFixed(2)}_${rb.xmin.toFixed(2)}_${rb.ymax.toFixed(2)}_${rb.xmax.toFixed(2)}.parquet`);
    const t0 = Date.now();
    await c.run(`
      COPY (
        SELECT fsq_place_id AS id, name, fsq_category_labels AS labels, website, tel AS phone, email, instagram,
               CAST(facebook_id AS VARCHAR) AS facebook_id, address, locality, postcode,
               latitude AS lat, longitude AS lon, date_refreshed
        FROM read_parquet('${HF_GLOB(FSQ_RELEASE)}')
        WHERE latitude BETWEEN ${rb.ymin} AND ${rb.ymax}
          AND longitude BETWEEN ${rb.xmin} AND ${rb.xmax}
          AND date_closed IS NULL
          AND name IS NOT NULL
      ) TO '${sqlPath(file)}' (FORMAT parquet)`);
    fetchMs = Date.now() - t0;
    region = { ...rb, file, created_at: new Date().toISOString() };
    regions = [...regions.filter((r) => r.file !== file), region];
    writeIndex(regions);
  }
  const t1 = Date.now();
  const r = await c.runAndReadAll(`
    SELECT * FROM read_parquet('${sqlPath(region.file)}')
    WHERE lon BETWEEN ${box.xmin} AND ${box.xmax} AND lat BETWEEN ${box.ymin} AND ${box.ymax}`);
  const places = r.getRowObjects().map((x) => {
    const labelsRaw = x.labels as unknown;
    const labels = Array.isArray(labelsRaw)
      ? labelsRaw.map(String)
      : labelsRaw && typeof labelsRaw === 'object' && 'items' in (labelsRaw as Record<string, unknown>)
        ? ((labelsRaw as { items: unknown[] }).items || []).map(String)
        : [];
    return {
      id: String(x.id),
      name: String(x.name),
      labels,
      website: (x.website as string) || null,
      phone: (x.phone as string) || null,
      email: (x.email as string) || null,
      instagram: (x.instagram as string) || null,
      facebook_id: (x.facebook_id as string) || null,
      address: (x.address as string) || null,
      locality: (x.locality as string) || null,
      postcode: (x.postcode as string) || null,
      lat: Number(x.lat),
      lon: Number(x.lon),
      date_refreshed: (x.date_refreshed as string) || null,
    };
  });
  return { places, cached, fetch_ms: fetchMs, query_ms: Date.now() - t1, region_file: path.basename(region.file) };
}
