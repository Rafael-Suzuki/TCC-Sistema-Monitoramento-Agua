const { Client } = require('pg');
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { upsertNeighborhoodsFromData } = require('./upsert-neighborhoods-from-data');

/**
 * Script para configurar o banco de dados PostgreSQL.
 */
async function setupDatabase() {
  console.log('Iniciando configuracao do banco de dados...');

  const adminConfig = {
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASS || '',
    database: 'postgres',
  };

  const dbName = process.env.DB_NAME || 'monitor_agua';
  let client;

  try {
    console.log('Conectando ao PostgreSQL...');
    client = new Client(adminConfig);
    await client.connect();

    const checkDbQuery = `
      SELECT 1 FROM pg_database WHERE datname = $1;
    `;
    const dbExists = await client.query(checkDbQuery, [dbName]);

    if (dbExists.rows.length === 0) {
      console.log(`Criando banco de dados '${dbName}'...`);
      await client.query(`CREATE DATABASE "${dbName}";`);
      console.log('Banco de dados criado com sucesso!');
    } else {
      console.log(`Banco de dados '${dbName}' ja existe.`);
    }

    await client.end();

    console.log('Executando script de inicializacao...');
    const appConfig = {
      ...adminConfig,
      database: dbName,
    };

    client = new Client(appConfig);
    await client.connect();

    const sqlPath = path.join(__dirname, '..', 'database', 'init.sql');
    const sqlScript = fs.readFileSync(sqlPath, 'utf8');

    await client.query(sqlScript);

    console.log('Script de inicializacao executado com sucesso!');

    const tablesQuery = `
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      AND table_type = 'BASE TABLE';
    `;
    const tables = await client.query(tablesQuery);

    console.log('Tabelas criadas:');
    tables.rows.forEach(row => {
      console.log(`   - ${row.table_name}`);
    });

    await client.end();

    console.log('Carregando bairros oficiais do Anexo VII...');
    await upsertNeighborhoodsFromData({ deleteExtras: true });

    console.log('Configuracao do banco de dados concluida!');
    console.log('\nProximos passos:');
    console.log('   1. Verifique as configuracoes no arquivo .env');
    console.log('   2. Execute: npm run start:dev');
    console.log('   3. Acesse: http://localhost:3001/api/health');
    console.log('\nUsuario administrador padrao:');
    console.log('   Email: rafaelsuzuki@outlook.com.br');
    console.log('   Senha: admin123');
  } catch (error) {
    console.error('Erro na configuracao do banco:', error.message);
    console.log('\nPossiveis solucoes:');
    console.log('   1. Verifique se o PostgreSQL esta rodando');
    console.log('   2. Confirme as credenciais no arquivo .env');
    console.log('   3. Certifique-se que o usuario tem permissoes para criar bancos');
    process.exit(1);
  } finally {
    if (client) {
      try {
        await client.end();
      } catch (error) {
        // Ignorar erros ao fechar conexao.
      }
    }
  }
}

if (require.main === module) {
  setupDatabase();
}

module.exports = { setupDatabase };
