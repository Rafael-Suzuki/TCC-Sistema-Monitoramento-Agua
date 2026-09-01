const fs = require('fs');
const path = require('path');

const dataPath = path.join(__dirname, '..', 'data', 'neighborhoods.joao-monlevade.json');
const cachePath = path.join(__dirname, '..', '..', 'local-only', 'cache', 'geocoding-cache.json');

const USER_AGENT = 'monitor-agua-joao-monlevade-dev/1.0 (local geocoding review)';
const SEARCH_DELAY_MS = 1100;

// Approximate bounding box around Joao Monlevade.
const BOUNDS = {
  minLat: -19.88,
  maxLat: -19.75,
  minLon: -43.24,
  maxLon: -43.11,
};

const NOMINATIM_VIEWBOX = `${BOUNDS.minLon},${BOUNDS.maxLat},${BOUNDS.maxLon},${BOUNDS.minLat}`;

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function normalizeName(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function loadJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) {
    return fallback;
  }

  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function saveJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function isInsideBounds(lat, lon) {
  return lat >= BOUNDS.minLat && lat <= BOUNDS.maxLat && lon >= BOUNDS.minLon && lon <= BOUNDS.maxLon;
}

function buildQueries(item) {
  const names = [item.nome, ...(item.aliases || [])]
    .filter(Boolean)
    .filter((name, index, all) => all.findIndex(other => normalizeName(other) === normalizeName(name)) === index);

  return names.flatMap(name => [
    `${name}, Joao Monlevade, Minas Gerais, Brasil`,
    `${name}, João Monlevade, Minas Gerais, Brasil`,
    `Bairro ${name}, Joao Monlevade, Minas Gerais, Brasil`,
  ]);
}

function scoreResult(result, item, query) {
  const lat = Number(result.lat);
  const lon = Number(result.lon);
  const displayName = normalizeName(result.display_name);
  const targetNames = [item.nome, ...(item.aliases || [])].map(normalizeName);

  let score = 0;
  if (isInsideBounds(lat, lon)) score += 40;
  if (displayName.includes('joao monlevade')) score += 25;
  if (displayName.includes('minas gerais')) score += 10;
  if (targetNames.some(name => displayName.includes(name))) score += 20;
  if (['neighbourhood', 'suburb', 'quarter', 'residential'].includes(result.type)) score += 10;
  if (['place', 'boundary', 'landuse'].includes(result.class)) score += 5;

  const importance = Number(result.importance || 0);
  score += Math.min(importance * 10, 5);

  return {
    score,
    query,
    lat,
    lon,
    display_name: result.display_name,
    class: result.class,
    type: result.type,
    importance,
    osm_type: result.osm_type,
    osm_id: result.osm_id,
  };
}

function confidenceFromScore(score) {
  if (score >= 90) return 'alta';
  if (score >= 70) return 'media';
  if (score >= 50) return 'baixa';
  return 'nao_confirmada';
}

async function fetchNominatim(query) {
  const params = new URLSearchParams({
    format: 'jsonv2',
    q: query,
    limit: '5',
    addressdetails: '1',
    bounded: '1',
    viewbox: NOMINATIM_VIEWBOX,
    countrycodes: 'br',
  });

  const url = `https://nominatim.openstreetmap.org/search?${params.toString()}`;
  const response = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
    },
  });

  if (!response.ok) {
    throw new Error(`Nominatim retornou HTTP ${response.status} para ${query}`);
  }

  return response.json();
}

async function geocodeItem(item, cache) {
  const cacheKeys = [item.nome, ...(item.aliases || [])].map(normalizeName);
  const cacheKey = cacheKeys[0];
  const existingCacheKey = cacheKeys.find(key => cache[key]);

  if (existingCacheKey) {
    return { ...cache[existingCacheKey], from_cache: true };
  }

  const candidates = [];
  for (const query of buildQueries(item)) {
    const results = await fetchNominatim(query);
    candidates.push(...results.map(result => scoreResult(result, item, query)));
    await sleep(SEARCH_DELAY_MS);
  }

  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0] || null;
  const geocoding = best
    ? {
        provider: 'nominatim_openstreetmap',
        confidence: confidenceFromScore(best.score),
        score: Number(best.score.toFixed(2)),
        query: best.query,
        display_name: best.display_name,
        class: best.class,
        type: best.type,
        osm_type: best.osm_type,
        osm_id: best.osm_id,
      }
    : {
        provider: 'nominatim_openstreetmap',
        confidence: 'nao_confirmada',
        score: 0,
        query: null,
        display_name: null,
        class: null,
        type: null,
        osm_type: null,
        osm_id: null,
      };

  const result = {
    latitude: best && best.score >= 50 ? Number(best.lat.toFixed(6)) : null,
    longitude: best && best.score >= 50 ? Number(best.lon.toFixed(6)) : null,
    geocoding,
    from_cache: false,
  };

  cache[cacheKey] = result;
  saveJson(cachePath, cache);
  return result;
}

async function main() {
  const write = process.argv.includes('--write');
  const data = loadJson(dataPath);
  const cache = loadJson(cachePath, {});

  const summary = {
    alta: 0,
    media: 0,
    baixa: 0,
    nao_confirmada: 0,
  };

  for (const item of data.neighborhoods) {
    const result = await geocodeItem(item, cache);
    summary[result.geocoding.confidence] += 1;

    const status = result.geocoding.confidence.padEnd(14);
    console.log(`${status} ${item.nome} -> ${result.latitude ?? '-'}, ${result.longitude ?? '-'} (${result.geocoding.display_name || 'sem resultado'})`);

    if (write) {
      item.latitude = result.latitude;
      item.longitude = result.longitude;
      item.status_revisao = result.geocoding.confidence === 'alta' ? 'revisado' : 'pendente';
      item.geocoding = result.geocoding;
      data.updated_at = new Date().toISOString().slice(0, 10);
      saveJson(dataPath, data);
    }
  }

  console.log('\nResumo:');
  Object.entries(summary).forEach(([key, value]) => console.log(`- ${key}: ${value}`));

  if (write) {
    saveJson(dataPath, data);
    console.log(`\nArquivo atualizado: ${dataPath}`);
  } else {
    console.log('\nExecucao em modo leitura. Use --write para atualizar o JSON.');
  }
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
