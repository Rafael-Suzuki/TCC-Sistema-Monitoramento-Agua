const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config();

const dataPath = path.join(__dirname, '..', 'data', 'neighborhoods.joao-monlevade.json');
const backupDirectory = path.join(__dirname, '..', '..', 'local-only', 'backups');
const backupPath = path.join(backupDirectory, `neighborhood-status-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);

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

async function upsertNeighborhoodsFromData(options = {}) {
  const client = await pool.connect();
  const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  const items = data.neighborhoods.filter(item => item.status_revisao !== 'descartado');
  const sourceLookup = new Set(items.flatMap(buildLookupNames));
  const deleteExtras = options.deleteExtras || process.argv.includes('--delete-extras');

  const result = {
    inserted: 0,
    updated: 0,
    withoutCoordinates: 0,
    extras: [],
  };

  try {
    await client.query('BEGIN');

    const existingRows = await client.query(
      'SELECT id, bairro, status, latitude, longitude FROM neighborhood_status ORDER BY bairro'
    );

    if (deleteExtras) {
      fs.mkdirSync(backupDirectory, { recursive: true });
      fs.writeFileSync(backupPath, `${JSON.stringify(existingRows.rows, null, 2)}\n`, 'utf8');
      console.log(`Backup antes da limpeza: ${backupPath}`);
    }

    const existingByName = new Map();
    existingRows.rows.forEach(row => {
      existingByName.set(normalizeName(row.bairro), row);
    });

    for (const item of items) {
      const existing = buildLookupNames(item)
        .map(name => existingByName.get(name))
        .find(Boolean);

      const latitude = item.latitude === null || item.latitude === undefined ? null : item.latitude;
      const longitude = item.longitude === null || item.longitude === undefined ? null : item.longitude;

      if (latitude === null || longitude === null) {
        result.withoutCoordinates += 1;
      }

      if (existing) {
        await client.query(
          `
          UPDATE neighborhood_status
          SET bairro = $1,
              latitude = $2,
              longitude = $3,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $4
          `,
          [item.nome, latitude, longitude, existing.id]
        );
        result.updated += 1;
      } else {
        await client.query(
          `
          INSERT INTO neighborhood_status (bairro, status, latitude, longitude)
          VALUES ($1, $2, $3, $4)
          `,
          [item.nome, data.default_status || 'sem_informacao', latitude, longitude]
        );
        result.inserted += 1;
      }
    }

    const finalRows = await client.query(
      'SELECT id, bairro, status, latitude, longitude FROM neighborhood_status ORDER BY bairro'
    );

    result.extras = finalRows.rows
      .filter(row => !sourceLookup.has(normalizeName(row.bairro)))
      .map(row => ({
        id: row.id,
        bairro: row.bairro,
        status: row.status,
        latitude: row.latitude,
        longitude: row.longitude,
      }));

    await client.query('COMMIT');

    console.log(`Inseridos: ${result.inserted}`);
    console.log(`Atualizados: ${result.updated}`);
    console.log(`Sem coordenadas: ${result.withoutCoordinates}`);
    console.log(`Extras no banco para revisao: ${result.extras.length}`);

    if (result.extras.length > 0) {
      console.log('\nRegistros extras no banco:');
      result.extras.forEach(row => console.log(`- [${row.id}] ${row.bairro}`));

      if (deleteExtras) {
        const idsToDelete = result.extras.map(row => row.id);
        await client.query('DELETE FROM neighborhood_status WHERE id = ANY($1::int[])', [idsToDelete]);
        console.log(`\nRegistros extras removidos: ${idsToDelete.length}`);
      } else {
        console.log('\nUse --delete-extras para remover estes registros do banco.');
      }
    }
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

if (require.main === module) {
  upsertNeighborhoodsFromData().catch(error => {
    console.error('Erro ao subir bairros para o banco:', error);
    process.exit(1);
  });
}

module.exports = { upsertNeighborhoodsFromData };
