# Configuracao do Banco de Dados PostgreSQL

Este backend usa PostgreSQL somente quando `ENABLE_DATABASE=true`.

## Variaveis

Use estes nomes, que sao os nomes lidos pela aplicacao Express atual:

```env
ENABLE_DATABASE=true
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASS=sua_senha
DB_NAME=monitor_agua
```

## Setup

```bash
cd backend
npm install
cp .env.example .env
npm run db:setup
```

O script `npm run db:setup`:

- conecta no banco administrativo `postgres`;
- cria o banco `monitor_agua`, se ele ainda nao existir;
- executa `database/init.sql`;
- cria as tabelas `users`, `neighborhood_status` e `status_history`;
- insere um usuario administrador inicial;
- carrega os bairros oficiais do Anexo VII a partir de `data/neighborhoods.joao-monlevade.json`.

## Usuario Administrador Inicial

O seed em `database/init.sql` cria:

```text
Email: rafaelsuzuki@outlook.com.br
Senha: admin123
```

Altere a senha antes de usar em qualquer ambiente real.

## Estrutura do Banco

### users

- `id`
- `nome`
- `email`
- `senha`
- `role`
- `created_at`
- `updated_at`

Roles validas: `admin`, `operator`, `user`.

### neighborhood_status

- `id`
- `bairro`
- `status`
- `latitude`
- `longitude`
- `created_at`
- `updated_at`

### status_history

- `id`
- `neighborhood_id`
- `status`
- `changed_at`
- `changed_by`
- `source`
- `notes`

## Comandos PostgreSQL Uteis

```sql
\c monitor_agua
\dt
SELECT * FROM users;
SELECT * FROM neighborhood_status;
SELECT * FROM status_history;
```

## Backup e Restore

```bash
pg_dump -U postgres -h localhost monitor_agua > backup.sql
psql -U postgres -h localhost monitor_agua < backup.sql
```

## Solucao de Problemas

Se a API subir em modo mock, confira se `ENABLE_DATABASE=true`.

Se houver erro de senha, confira `DB_PASS`.

Se o banco nao existir, rode `npm run db:setup` ou crie manualmente:

```sql
CREATE DATABASE monitor_agua;
```

## Bairros Oficiais

Para conferir e sincronizar a lista oficial do Anexo VII:

```bash
npm run neighborhoods:validate
npm run neighborhoods:upsert -- --delete-extras
npm run neighborhoods:check
```

Para atualizar coordenadas aproximadas a partir do geocodificador publico antes da revisao visual:

```bash
npm run neighborhoods:geocode -- --write
```
