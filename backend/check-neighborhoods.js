const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config();

const dataPath = path.join(__dirname, 'data', 'neighborhoods.joao-monlevade.json');
const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));

const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'monitor_agua',
  password: process.env.DB_PASS || '',
  port: process.env.DB_PORT || 5432,
});

function normalizeName(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function buildLookupNames(item) {
  return [item.nome, ...(item.aliases || [])]
    .filter(Boolean)
    .map(normalizeName);
}

async function checkNeighborhoods() {
  const client = await pool.connect();

  try {
    const officialNeighborhoods = data.neighborhoods.filter(item => item.status_revisao !== 'descartado');
    const officialLookup = new Set(officialNeighborhoods.flatMap(buildLookupNames));

    const existingResult = await client.query(
      'SELECT id, bairro, latitude, longitude FROM neighborhood_status ORDER BY bairro'
    );
    const existingNeighborhoods = existingResult.rows;
    const existingLookup = new Set(existingNeighborhoods.map(row => normalizeName(row.bairro)));

    const missingNeighborhoods = officialNeighborhoods.filter(item => {
      return !buildLookupNames(item).some(name => existingLookup.has(name));
    });

    const extraNeighborhoods = existingNeighborhoods.filter(row => {
      return !officialLookup.has(normalizeName(row.bairro));
    });

    const withoutCoordinates = existingNeighborhoods.filter(row => {
      return row.latitude === null || row.longitude === null;
    });

    console.log(`Bairros oficiais no Anexo VII: ${officialNeighborhoods.length}`);
    console.log(`Bairros no banco: ${existingNeighborhoods.length}`);
    console.log(`Faltando no banco: ${missingNeighborhoods.length}`);
    console.log(`Extras no banco: ${extraNeighborhoods.length}`);
    console.log(`Sem coordenadas: ${withoutCoordinates.length}`);

    if (missingNeighborhoods.length > 0) {
      console.log('\nBairros oficiais faltando:');
      missingNeighborhoods.forEach(item => console.log(`- ${item.nome}`));
    }

    if (extraNeighborhoods.length > 0) {
      console.log('\nBairros extras no banco:');
      extraNeighborhoods.forEach(row => console.log(`- [${row.id}] ${row.bairro}`));
    }

    if (withoutCoordinates.length > 0) {
      console.log('\nBairros sem coordenadas:');
      withoutCoordinates.forEach(row => console.log(`- [${row.id}] ${row.bairro}`));
    }
  } catch (error) {
    console.error('Erro ao verificar bairros:', error.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

checkNeighborhoods();
