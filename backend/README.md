# Backend - Sistema de Monitoramento de Agua

API Express.js para consulta e administracao do status de abastecimento de agua por bairro em Joao Monlevade.

## Tecnologias

- Node.js
- Express.js
- PostgreSQL
- Sequelize
- JWT
- Bcrypt
- Joi
- Helmet
- CORS

## Funcionalidades

- Login com JWT.
- Consulta publica de status por bairro.
- CRUD administrativo de usuarios.
- Criacao, edicao, resolucao e remocao de status.
- Edicao de coordenadas por bairro.
- Historico de mudancas em `status_history`.
- Analytics por periodo, ranking e disponibilidade.

## Estrutura Ativa

```text
src/
  controllers/       # Routers Express
  database/          # Conexao Sequelize
  interceptors/      # Logging e resposta padronizada
  middleware/        # Autenticacao e autorizacao JWT
  models/            # Modelos Sequelize
  pipes/             # Validacao Joi
  status/            # Servico de status/historico
  common/            # Utilitarios
  main.js            # Entrada da API
```

## Variaveis de Ambiente

Copie `.env.example` para `.env` e ajuste:

```env
NODE_ENV=development
PORT=3001
CORS_ORIGIN=http://localhost:3000

ENABLE_DATABASE=true
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASS=sua_senha
DB_NAME=monitor_agua

JWT_SECRET=seu_jwt_secret_seguro
JWT_EXPIRES_IN=24h
```

Se `ENABLE_DATABASE` nao for `true`, a API roda em modo mock.

## Instalacao

```bash
npm install
npm run db:setup
npm run start:dev
```

## Scripts NPM

```bash
npm start
npm run start:dev
npm run db:create
npm run db:setup
npm run db:reset
npm run format
npm run lint
npm test
npm run test:watch
npm run test:cov
```

## Modelos Ativos

### users

- `id`
- `nome`
- `email`
- `senha`
- `role`
- `isActive`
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

Status validos:

- `normal`
- `intermitente`
- `falta`
- `sem_informacao`

### status_history

- `id`
- `neighborhood_id`
- `status`
- `changed_at`
- `changed_by`
- `source`
- `notes`

## Endpoints

### Autenticacao

- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/auth/logout`

### Usuarios

- `GET /api/users`
- `GET /api/users/:id`
- `POST /api/users`
- `PUT /api/users/:id`
- `POST /api/users/:id/activate`
- `DELETE /api/users/:id`

### Status

- `GET /api/status`
- `GET /api/status/summary`
- `GET /api/status/:id`
- `POST /api/status`
- `PUT /api/status/:id`
- `POST /api/status/:id/resolve`
- `POST /api/status/:id/unresolve`
- `PUT /api/status/:id/coords`
- `DELETE /api/status/:id`

### Analytics

- `GET /api/analytics/overview`
- `GET /api/analytics/ranking`
- `GET /api/analytics/timeseries/incidents`
- `GET /api/analytics/reports/administrative.xlsx`
- `GET /api/analytics-instant/overview`
- `GET /api/analytics-instant/availability`

O relatorio Excel aceita os mesmos parametros `from`, `to`, `neighborhoodId` e `status` usados no painel de analises. O arquivo apresenta o historico de incidentes, o ranking por incidentes e o ranking por downtime.

### Sistema

- `GET /api/health`
- `GET /api`

## Observacao Sobre Bairros e Coordenadas

O `npm run db:setup` cria a estrutura, o usuario administrador inicial e carrega os 82 bairros oficiais do Anexo VII a partir de `data/neighborhoods.joao-monlevade.json`.

As coordenadas carregadas automaticamente sao pontos iniciais para revisao visual. O fluxo para coordenadas definitivas e gravar latitude/longitude pelo dashboard, via `PUT /api/status/:id/coords`.

Comandos de apoio:

```bash
npm run neighborhoods:validate
npm run neighborhoods:geocode -- --write
npm run neighborhoods:upsert -- --delete-extras
npm run neighborhoods:check
```

## Licenca

MIT.
