const { upsertNeighborhoodsFromData } = require('./scripts/upsert-neighborhoods-from-data');

upsertNeighborhoodsFromData({ deleteExtras: false }).catch(error => {
  console.error('Erro ao inserir bairros oficiais:', error.message);
  process.exit(1);
});
