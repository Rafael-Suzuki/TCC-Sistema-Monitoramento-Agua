const fs = require('fs');
const path = require('path');

const dataPath = path.join(__dirname, '..', 'data', 'neighborhoods.joao-monlevade.json');
const allowedReviewStatuses = new Set(['pendente', 'revisado', 'descartado']);
const allowedTypes = new Set(['bairro', 'localidade']);

function normalizeName(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function validateCoordinate(value, min, max, field, index) {
  if (value === null) {
    return [];
  }

  if (typeof value !== 'number' || value < min || value > max) {
    return [`Registro ${index + 1}: ${field} deve ser null ou numero entre ${min} e ${max}.`];
  }

  return [];
}

function validateNeighborhoodsData() {
  const raw = fs.readFileSync(dataPath, 'utf8');
  const data = JSON.parse(raw);
  const errors = [];

  if (!Array.isArray(data.neighborhoods)) {
    errors.push('Campo neighborhoods deve ser um array.');
  }

  if (!Array.isArray(data.review_candidates)) {
    errors.push('Campo review_candidates deve ser um array.');
  }

  const seenNames = new Map();

  (data.neighborhoods || []).forEach((item, index) => {
    if (!item.nome || typeof item.nome !== 'string') {
      errors.push(`Registro ${index + 1}: nome e obrigatorio.`);
      return;
    }

    const normalizedName = normalizeName(item.nome);
    if (seenNames.has(normalizedName)) {
      errors.push(`Nome duplicado: ${item.nome} tambem aparece no registro ${seenNames.get(normalizedName) + 1}.`);
    }
    seenNames.set(normalizedName, index);

    if (!allowedTypes.has(item.tipo)) {
      errors.push(`Registro ${index + 1}: tipo invalido para ${item.nome}.`);
    }

    if (!Array.isArray(item.aliases)) {
      errors.push(`Registro ${index + 1}: aliases deve ser um array.`);
    }

    if (!allowedReviewStatuses.has(item.status_revisao)) {
      errors.push(`Registro ${index + 1}: status_revisao invalido para ${item.nome}.`);
    }

    errors.push(...validateCoordinate(item.latitude, -90, 90, 'latitude', index));
    errors.push(...validateCoordinate(item.longitude, -180, 180, 'longitude', index));
  });

  if (errors.length > 0) {
    console.error('Erros encontrados na base de bairros:');
    errors.forEach(error => console.error(`- ${error}`));
    process.exit(1);
  }

  console.log(`Base valida: ${data.neighborhoods.length} bairros/localidades e ${data.review_candidates.length} candidatos para revisao.`);
}

if (require.main === module) {
  validateNeighborhoodsData();
}

module.exports = { validateNeighborhoodsData };
