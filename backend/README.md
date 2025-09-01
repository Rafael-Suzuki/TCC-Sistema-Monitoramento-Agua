# Sistema de Monitoramento de Água - João Monlevade

## Descrição

API Backend para sistema de monitoramento do abastecimento de água nos bairros de João Monlevade. Este sistema permite o gerenciamento de status de fornecimento de água, autenticação de usuários e administração do sistema.

## Tecnologias Utilizadas

- **Node.js** - Runtime JavaScript
- **Express.js** - Framework web para Node.js
- **PostgreSQL** - Banco de dados relacional
- **Sequelize** - ORM para PostgreSQL
- **JWT** - Autenticação via tokens
- **Bcrypt** - Hash de senhas
- **Joi** - Validação de dados
- **Helmet** - Segurança HTTP
- **CORS** - Cross-Origin Resource Sharing

## Funcionalidades

### Autenticação
- Login de usuários
- Registro de novos usuários (apenas admins)
- Validação de tokens JWT
- Controle de acesso baseado em roles (admin/operador)

### Gerenciamento de Usuários
- CRUD completo de usuários
- Diferentes níveis de acesso
- Estatísticas de usuários

### Status dos Bairros
- Cadastro e atualização de status de fornecimento
- Consulta pública de status
- Histórico de status por bairro
- Analytics e estatísticas
- Status disponíveis: `normal`, `intermitente`, `intermitente_manutencao`, `falta`, `falta_manutencao`, `sem_informacao`

## Estrutura do Projeto

```
src/
├── auth/                 # Módulo de autenticação
│   ├── decorators/      # Decorators customizados
│   ├── dto/             # Data Transfer Objects
│   ├── guards/          # Guards de autenticação
│   └── strategies/      # Estratégias JWT
├── common/              # Utilitários compartilhados
│   ├── filters/         # Filtros de exceção
│   ├── interceptors/    # Interceptors
│   ├── pipes/           # Pipes de validação
│   └── utils/           # Funções utilitárias
├── controllers/         # Controllers da API
├── database/            # Configuração do banco
│   └── models/          # Modelos Sequelize
├── interceptors/        # Interceptors de logging
├── middleware/          # Middlewares customizados
├── models/              # Modelos do banco
├── pipes/               # Pipes de validação
├── status/              # Módulo de status dos bairros
│   └── dto/             # DTOs do módulo
├── users/               # Módulo de usuários
│   └── dto/             # DTOs do módulo
└── main.js              # Arquivo principal Express
```

## Instalação

### Pré-requisitos

- Node.js (versão 16 ou superior)
- PostgreSQL (versão 12 ou superior)
- npm ou yarn

### Passos

1. **Clone o repositório**
   ```bash
   git clone <url-do-repositorio>
   cd backend
   ```

2. **Instale as dependências**
   ```bash
   npm install
   ```

3. **Configure o banco de dados**
   - Crie um banco PostgreSQL
   - Configure as credenciais no arquivo `.env`

4. **Configure as variáveis de ambiente**
   ```bash
   cp .env.example .env
   # Edite o arquivo .env com suas configurações
   ```

5. **Execute a aplicação**
   ```bash
   # Desenvolvimento
   npm run start:dev
   
   # Produção
   npm run start:prod
   ```

## Configuração do Banco de Dados

### Variáveis de Ambiente

```env
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=sua_senha
DB_NAME=monitor_agua
JWT_SECRET=seu_jwt_secret_aqui
PORT=3001
CORS_ORIGIN=http://localhost:3000
```

### Modelos

#### User
- `id` - Identificador único
- `nome` - Nome completo
- `email` - Email único
- `senha` - Senha hasheada
- `role` - Papel (admin/operador)
- `created_at` - Data de criação
- `updated_at` - Data de atualização

#### NeighborhoodStatus
- `id` - Identificador único
- `bairro` - Nome do bairro
- `status` - Status do fornecimento
- `created_at` - Data de criação
- `updated_at` - Data de atualização

## 📡 Endpoints da API

### Autenticação
- `POST /api/auth/login` - Login de usuário
- `GET /api/auth/me` - Informações do usuário logado
- `POST /api/auth/logout` - Logout do usuário

### Usuários (Admin apenas)
- `GET /api/users` - Listar usuários com paginação e filtros
- `GET /api/users/:id` - Buscar usuário por ID
- `POST /api/users` - Criar usuário
- `PUT /api/users/:id` - Atualizar usuário
- `POST /api/users/:id/activate` - Ativar/desativar usuário
- `DELETE /api/users/:id` - Remover usuário

### Status dos Bairros
- `GET /api/status` - Listar status com paginação e filtros (público)
- `GET /api/status/summary` - Resumo dos status atuais
- `GET /api/status/:id` - Buscar status por ID
- `POST /api/status` - Criar status (autenticado)
- `PUT /api/status/:id` - Atualizar status (admin)
- `POST /api/status/:id/resolve` - Marcar status como resolvido (admin)
- `POST /api/status/:id/unresolve` - Marcar status como não resolvido (admin)
- `PUT /api/status/:id/coords` - Atualizar coordenadas do bairro (autenticado)
- `DELETE /api/status/:id` - Remover status (admin)

### Analytics (Autenticado)
- `GET /api/analytics/overview` - Visão geral das métricas do sistema
- `GET /api/analytics/ranking` - Ranking de bairros por incidentes e downtime
- `GET /api/analytics/timeseries/incidents` - Série temporal de incidentes

### Analytics Instantâneo (Autenticado)
- `GET /api/analytics-instant/overview` - Métricas em tempo real
- `GET /api/analytics-instant/availability` - Dados de disponibilidade histórica e instantânea

### Sistema
- `GET /api/health` - Health check da aplicação
- `GET /api` - Informações detalhadas da API

## Autenticação e Autorização

### Roles

- **admin**: Acesso completo ao sistema
- **operador**: Pode atualizar status dos bairros

### Guards

- `JwtAuthGuard`: Verifica se o usuário está autenticado
- `RolesGuard`: Verifica se o usuário tem a role necessária

### Uso

```javascript
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@Get('admin-only')
async adminOnlyEndpoint() {
  // Apenas admins podem acessar
}
```

## Validação de Dados

O sistema utiliza `class-validator` para validação:

```javascript
class CreateUserDto {
  @IsString()
  @IsNotEmpty()
  nome;

  @IsEmail()
  email;

  @IsString()
  @MinLength(8)
  senha;
}
```

## Tratamento de Erros

Todos os erros são tratados pelo `HttpExceptionFilter` que retorna:

```json
{
  "success": false,
  "statusCode": 400,
  "timestamp": "2024-01-01T00:00:00.000Z",
  "path": "/api/endpoint",
  "method": "POST",
  "error": {
    "message": "Mensagem do erro",
    "type": "Validation Error",
    "help": "Dica para resolver o erro"
  }
}
```

## Logging

O sistema registra automaticamente:
- Todas as requisições HTTP
- Erros e exceções
- Operações de banco de dados

## Scripts Disponíveis

```bash
npm run start          # Iniciar em produção
npm run start:dev      # Iniciar em desenvolvimento
npm run start:debug    # Iniciar com debug
npm run test           # Executar testes
npm run test:watch     # Testes em modo watch
npm run test:coverage  # Cobertura de testes
npm run lint           # Verificar código
npm run lint:fix       # Corrigir problemas de lint
npm run format         # Formatar código
```

## Contribuição

1. Faça um fork do projeto
2. Crie uma branch para sua feature
3. Commit suas mudanças
4. Push para a branch
5. Abra um Pull Request

## Licença

Este projeto está sob a licença MIT.