# Sistema de Monitoramento de Agua - Joao Monlevade

Sistema web para consulta do status atual do abastecimento de agua nos bairros de Joao Monlevade - MG. O projeto possui uma API Express.js, banco PostgreSQL opcional e frontend Next.js com mapa interativo.

![Node.js](https://img.shields.io/badge/Node.js-18+-green.svg)
![React](https://img.shields.io/badge/React-18-blue.svg)
![Next.js](https://img.shields.io/badge/Next.js-14-black.svg)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-12+-blue.svg)
![License](https://img.shields.io/badge/License-MIT-yellow.svg)

## Funcionalidades Principais

- **Mapa interativo**: exibicao dos bairros cadastrados com marcadores no mapa.
- **Consulta publica**: visualizacao publica do status atual por bairro.
- **Autenticacao JWT**: login para usuarios autorizados.
- **Dashboard administrativo**: gerenciamento de bairros, usuarios, status e coordenadas.
- **Coordenadas editaveis**: administradores/operadores podem gravar latitude e longitude no banco.
- **Analytics**: metricas e ranking baseados em historico de mudancas de status.
- **Interface responsiva**: frontend em Next.js com Tailwind CSS.

## Tecnologias Utilizadas

### Frontend

- **Next.js 14**
- **React 18**
- **React-Leaflet 4.2**
- **Leaflet 1.9**
- **Tailwind CSS 3.3**
- **Axios 1.6**
- **Heroicons 2.0**
- **js-cookie 3.0**

### Backend

- **Express.js 4.18**
- **PostgreSQL**
- **Sequelize 6.33**
- **JWT 9.0**
- **Bcrypt 5.1**
- **Helmet 7.0**
- **Joi 17.11**
- **CORS 2.8**

### Desenvolvimento

- **ESLint 8**
- **Prettier 3**
- **Jest 29.5**
- **Nodemon 3**
- **dotenv 16**

## Instalacao e Execucao

### Pre-requisitos

- Node.js 18+
- PostgreSQL 12+
- npm

### Backend

```bash
cd backend
npm install
cp .env.example .env
```

Configure o `.env` do backend seguindo o padrao usado pela aplicacao atual:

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

Crie e inicialize o banco:

```bash
npm run db:setup
```

Execute o backend:

```bash
npm run start:dev
```

Observacao: se `ENABLE_DATABASE` nao for `true`, a API sobe em modo mock e nao usa o PostgreSQL.

### Frontend

```bash
cd frontend
npm install
cp .env.example .env
```

Configure a URL da API:

```env
NEXT_PUBLIC_API_URL=http://localhost:3001/api
```

Execute o frontend:

```bash
npm run dev
```

### Acesso

- Frontend: http://localhost:3000
- Backend API: http://localhost:3001/api
- Health check: http://localhost:3001/api/health

## Banco de Dados e Bairros

O setup principal cria o banco `monitor_agua`, as tabelas `users`, `neighborhood_status` e `status_history`, e carrega a lista oficial de bairros baseada no Anexo VII da metodologia do Plano Diretor.

A base versionada fica em `backend/data/neighborhoods.joao-monlevade.json`. Ela contem 82 bairros oficiais do Anexo VII, suas regioes de planejamento, aliases de revisao e coordenadas aproximadas quando encontradas em fonte publica de geocodificacao.

Para persistir coordenadas corretas no banco, o fluxo existente e:

1. Garantir que o bairro exista na tabela `neighborhood_status`.
2. Acessar o dashboard autenticado.
3. Usar a acao de editar coordenadas, que chama `PUT /api/status/:id/coords`.
4. A partir dai, o mapa passa a usar as coordenadas salvas no banco para aquele bairro.

As coordenadas carregadas automaticamente sao pontos iniciais para revisao visual. A posicao definitiva deve ser ajustada no dashboard quando necessario.

## Status de Abastecimento

O modelo ativo usa quatro status:

- `normal`: abastecimento normal.
- `intermitente`: abastecimento intermitente.
- `falta`: falta de agua.
- `sem_informacao`: sem informacao atual.

## Perfis de Usuario

- `admin`: acesso administrativo.
- `operator`: pode atualizar coordenadas de bairros.
- `user`: usuario autenticado comum.

## Estrutura do Projeto

```text
backend/
  src/
    controllers/       # Rotas Express da API
    database/          # Conexao Sequelize
    interceptors/      # Logging e padronizacao de resposta
    middleware/        # JWT e autorizacao
    models/            # Modelos Sequelize ativos
    pipes/             # Validacao Joi
    status/            # Servico de status e historico
    common/            # Utilitarios compartilhados
  database/            # SQL de criacao/init/migrations
  scripts/             # Setup do banco
  package.json

frontend/
  components/          # Mapa e seletor de coordenadas
  pages/               # Paginas Next.js
  public/leaflet/      # Assets do Leaflet
  styles/              # CSS global
  package.json
```

## Scripts Disponiveis

### Backend

```bash
npm start          # Inicia src/main.js
npm run start:dev  # Desenvolvimento com nodemon
npm run db:create  # Executa database/create_database.sql
npm run db:setup   # Cria/inicializa banco e tabelas
npm run db:reset   # Reexecuta setup do banco
npm run neighborhoods:validate # Valida a base oficial versionada
npm run neighborhoods:geocode -- --write # Atualiza coordenadas aproximadas no JSON
npm run neighborhoods:upsert -- --delete-extras # Sincroniza o banco com a lista oficial
npm run neighborhoods:check # Compara JSON oficial e banco
npm run lint       # ESLint com --fix
npm run format     # Prettier em src/**/*.js
npm test           # Jest
npm run test:watch # Jest watch
npm run test:cov   # Jest coverage
```

### Frontend

```bash
npm run dev
npm run build
npm start
npm run lint
```

### Utilitarios do Backend

Os scripts abaixo existem na raiz de `backend/` e usam as variaveis `DB_USER`, `DB_PASS` e `DB_NAME`:

- `insert-data.js`
- `check-neighborhoods.js`
- `clean-duplicates.js`
- `populate-status-history.js`
- `remove-maintenance-status.js`
- `run-migration.js`
- `auto-debug-ranking-final.js`

## API Endpoints

### Autenticacao

- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/auth/logout`

### Status dos Bairros

- `GET /api/status`
- `GET /api/status/summary`
- `GET /api/status/:id`
- `POST /api/status`
- `PUT /api/status/:id`
- `POST /api/status/:id/resolve`
- `POST /api/status/:id/unresolve`
- `PUT /api/status/:id/coords`
- `DELETE /api/status/:id`

### Usuarios

- `GET /api/users`
- `GET /api/users/:id`
- `POST /api/users`
- `PUT /api/users/:id`
- `POST /api/users/:id/activate`
- `DELETE /api/users/:id`

### Analytics

- `GET /api/analytics/overview`
- `GET /api/analytics/ranking`
- `GET /api/analytics/timeseries/incidents`
- `GET /api/analytics/reports/administrative.xlsx`
- `GET /api/analytics-instant/overview`
- `GET /api/analytics-instant/availability`

### Sistema

- `GET /api/health`
- `GET /api`

A listagem publica de bairros/status usa `/api/status`; nao ha uma rota separada para bairros.

## Estado Atual

- Backend Express ativo.
- Frontend Next.js funcional para mapa publico, login e dashboard.
- PostgreSQL opcional via `ENABLE_DATABASE=true`.
- Coordenadas podem ser persistidas via dashboard/API.
- Testes estao configurados no `package.json`, mas a base ainda precisa de arquivos de teste.

## Licenca

MIT, declarada em `backend/package.json`.
