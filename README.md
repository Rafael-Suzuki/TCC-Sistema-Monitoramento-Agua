# Sistema de Monitoramento de Abastecimento de Agua

Aplicacao web desenvolvida para monitorar e consultar a situacao do abastecimento de agua nos bairros de Joao Monlevade, Minas Gerais.

O sistema disponibiliza um mapa publico com o status atual de cada bairro e uma area administrativa para gerenciamento dos dados, acompanhamento de indicadores e geracao de relatorio em Excel.

## Objetivo

Centralizar as informacoes sobre o abastecimento de agua por bairro e fornecer dados objetivos para apoiar o acompanhamento operacional e administrativo.

O sistema diferencia quatro situacoes:

- `normal`: abastecimento sem problema informado.
- `intermitente`: abastecimento irregular.
- `falta`: bairro sem abastecimento de agua.
- `sem_informacao`: nao existe informacao atual confirmada.

## Funcionalidades

- Mapa publico com os bairros e seus respectivos status.
- Consulta e pesquisa de bairros.
- Login com autenticacao JWT.
- Cadastro, edicao e exclusao de bairros.
- Atualizacao do status de abastecimento.
- Cadastro e ajuste de latitude e longitude pelo mapa.
- Gerenciamento de usuarios e perfis de acesso.
- Registro do historico de alteracoes de status.
- Analises por periodo, bairro e tipo de ocorrencia.
- Indicadores de incidentes, downtime, MTTR e disponibilidade.
- Ranking dos bairros mais afetados.
- Serie temporal de incidentes.
- Relatorio administrativo em Excel.

## Analises e Relatorio

O painel de analises permite selecionar:

- Ultimas 24 horas.
- Ultimos 7 dias.
- Ultimos 30 dias.
- Periodo personalizado.
- Bairro especifico.
- Intermitencia ou falta de agua.

As metricas consideram o historico de mudancas de status gravado no PostgreSQL. O relatorio Excel utiliza os mesmos filtros selecionados no painel e possui somente estas tres abas:

1. Historico de incidentes.
2. Ranking por incidentes.
3. Ranking por downtime.

## Perfis de Acesso

| Perfil | Permissoes |
| --- | --- |
| Administrador | Gerencia usuarios, bairros, status e coordenadas; consulta analises e gera Excel. |
| Operador | Consulta usuarios; gerencia bairros, status e coordenadas; consulta analises e gera Excel. |
| Usuario | Possui autenticacao sem permissoes administrativas ou operacionais. |

## Tecnologias

| Camada | Tecnologias principais |
| --- | --- |
| Frontend | Next.js 14, React 18, React-Leaflet, Leaflet, Tailwind CSS, Axios e Heroicons. |
| Backend | Node.js, Express.js, PostgreSQL, Sequelize, JWT, Joi e ExcelJS. |
| Qualidade | Jest, Supertest, ESLint e Prettier. |

## Requisitos

- Node.js 18 ou superior.
- PostgreSQL.
- npm.

O PostgreSQL e necessario para o funcionamento completo, incluindo persistencia, historico, analises e relatorios. O modo sem banco deve ser utilizado apenas para demonstracoes limitadas com dados mock.

## Instalacao

### Backend

```bash
cd backend
npm install
```

Crie o arquivo `backend/.env` a partir de `backend/.env.example`.

No PowerShell:

```powershell
Copy-Item .env.example .env
```

No Linux ou macOS:

```bash
cp .env.example .env
```

Configuracao principal:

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

JWT_SECRET=defina_uma_chave_segura
JWT_EXPIRES_IN=24h
```

Crie e inicialize o banco:

```bash
npm run db:setup
```

Inicie o backend:

```bash
npm run start:dev
```

### Frontend

```bash
cd frontend
npm install
```

Crie o arquivo `frontend/.env` a partir de `frontend/.env.example` e configure:

```env
NEXT_PUBLIC_API_URL=http://localhost:3001/api
```

Inicie o frontend:

```bash
npm run dev
```

## Enderecos Locais

- Aplicacao: `http://localhost:3000`
- API: `http://localhost:3001/api`
- Verificacao da API: `http://localhost:3001/api/health`

## Banco de Dados e Bairros

O comando `npm run db:setup`:

- Cria o banco definido em `DB_NAME`, quando necessario.
- Cria as tabelas `users`, `neighborhood_status` e `status_history`.
- Configura indices e estruturas auxiliares.
- Cria o usuario administrador inicial do ambiente de desenvolvimento.
- Carrega a base versionada de bairros.

A base principal esta em `backend/data/neighborhoods.joao-monlevade.json` e possui 82 bairros e localidades baseados no Anexo VII da metodologia do Plano Diretor de Joao Monlevade.

As coordenadas obtidas automaticamente pelo Nominatim/OpenStreetMap sao pontos iniciais. A localizacao definitiva deve ser revisada e ajustada pelo dashboard.

> Para a versao final do TCC, inclua a referencia bibliografica completa do documento utilizado como fonte do Anexo VII.

## Estrutura Principal

```text
backend/
  data/                 # Base versionada dos bairros
  database/             # Criacao do banco e migracoes SQL
  scripts/              # Setup, validacao e sincronizacao de dados
  src/
    analytics/          # Calculos, rankings e relatorio Excel
    common/             # Utilitarios compartilhados
    controllers/        # Rotas da API
    database/           # Conexao com PostgreSQL
    interceptors/       # Logging e padronizacao de respostas
    middleware/         # Autenticacao e autorizacao
    models/             # Modelos Sequelize
    pipes/              # Validacao de requisicoes
    status/             # Regras de status e historico

frontend/
  components/           # Mapa e selecao de coordenadas
  pages/                # Paginas publicas e administrativas
  public/leaflet/       # Icones utilizados pelo mapa
  styles/               # Estilos globais

local-only/             # Backups e arquivos locais ignorados pelo Git
```

## API Principal

- `POST /api/auth/login`: autenticacao.
- `GET /api/auth/me`: dados do usuario autenticado.
- `GET /api/status`: consulta publica dos bairros.
- `/api/status`: gerenciamento de bairros, status e coordenadas.
- `/api/users`: gerenciamento de usuarios.
- `/api/analytics`: indicadores, rankings e serie temporal.
- `GET /api/analytics/reports/administrative.xlsx`: relatorio Excel.
- `GET /api/health`: verificacao da API e da conexao com o banco.

As rotas de gerenciamento e analises exigem autenticacao e respeitam o perfil do usuario.

## Testes

Os testes automatizados do backend cobrem os calculos historicos, filtros, rankings, downtime, MTTR, disponibilidade e a estrutura do relatorio Excel.

```bash
cd backend
npm test
```

Para validar a compilacao do frontend:

```bash
cd frontend
npm run build
```

## Arquivos Locais

Backups, caches, configuracoes de editor e utilitarios antigos ficam em `local-only/`. Essa pasta e ignorada pelo Git e nao faz parte do codigo distribuido pelo repositorio.
