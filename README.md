# 💧 Sistema de Monitoramento de Água - João Monlevade

Sistema web para monitoramento em tempo real do abastecimento de água nos bairros de João Monlevade - MG. Desenvolvido como Trabalho de Conclusão de Curso (TCC) para auxiliar a população e autoridades no acompanhamento da situação hídrica da cidade.

[![Node.js](https://img.shields.io/badge/Node.js-18+-green.svg)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18-blue.svg)](https://reactjs.org/)
[![Next.js](https://img.shields.io/badge/Next.js-14-black.svg)](https://nextjs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-12+-blue.svg)](https://postgresql.org/)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

> Sistema web para monitoramento em tempo real do abastecimento de água nos 65 bairros de João Monlevade/MG

## ✨ Funcionalidades Principais

- 🗺️ **Mapa Interativo**: Visualização em tempo real dos 65 bairros de João Monlevade
- 🔴🟡🔵 **Status Colorido**: Sistema visual intuitivo para status de abastecimento
- 🔐 **Autenticação Segura**: Sistema de login com JWT para usuários autorizados
- 📊 **Dashboard Responsivo**: Interface adaptável para desktop e mobile
- ⚡ **Tempo Real**: Atualizações instantâneas do status de abastecimento
- 🏘️ **Cobertura Completa**: Monitoramento de todos os bairros oficiais da cidade
- 📱 **Interface Moderna**: Design clean e intuitivo com Tailwind CSS
- 🔍 **Popups Informativos**: Detalhes específicos de cada bairro no mapa

## 🛠️ Tecnologias Utilizadas

### Frontend
- **Next.js 14** - Framework React para produção
- **React 18** - Biblioteca para interfaces de usuário
- **React-Leaflet 4.2** - Mapas interativos
- **Leaflet 1.9** - Biblioteca de mapas JavaScript
- **Tailwind CSS 3.3** - Framework CSS utilitário
- **Axios 1.6** - Cliente HTTP
- **Heroicons 2.0** - Ícones SVG
- **js-cookie 3.0** - Manipulação de cookies

### Backend
- **Express.js 4.18** - Framework web para Node.js
- **PostgreSQL** - Banco de dados relacional
- **Sequelize 6.33** - ORM para Node.js
- **JWT 9.0** - Autenticação via tokens
- **Bcrypt 5.1** - Hash de senhas
- **Helmet 7.0** - Segurança HTTP
- **Joi 17.11** - Validação de dados
- **CORS 2.8** - Cross-Origin Resource Sharing

### DevOps & Ferramentas
- **ESLint 8.0** - Linting de código
- **Prettier 5.0** - Formatação de código
- **Jest 29.5** - Framework de testes
- **Nodemon 3.0** - Desenvolvimento com hot reload
- **dotenv 16.3** - Variáveis de ambiente



## 🚀 Instalação e Execução

### Pré-requisitos
- **Node.js** 18+ 
- **PostgreSQL** 12+
- **npm** ou **yarn**

### 1. Clone o Repositório
```bash
git clone <repository-url>
cd joao-monlevade-water-monitoring
```

### 2. Backend (Express.js)

#### Instalação
```bash
cd backend
npm install
```

#### Configuração do Banco de Dados
1. **Instale o PostgreSQL** e inicie o serviço

2. **Crie o banco de dados:**
```bash
# Usando psql
psql -U postgres
CREATE DATABASE monitor_agua;
\q

# Ou usando o script fornecido
psql -U postgres -f database/create_database.sql
```

3. **Configure as variáveis de ambiente:**
```bash
cp .env.example .env
```
Edite o arquivo `.env` com suas configurações:
```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=monitor_agua
DB_USER=postgres
DB_PASSWORD=sua_senha
JWT_SECRET=seu_jwt_secret
PORT=3001
```

4. **Execute a configuração inicial:**
```bash
npm run db:setup
```

#### Execução do Backend
```bash
# Desenvolvimento (com hot reload)
npm run start:dev

# Produção
npm start
```

### 3. Frontend (Next.js)

#### Instalação
```bash
cd frontend
npm install
```

#### Execução do Frontend
```bash
# Desenvolvimento
npm run dev

# Build para produção
npm run build
npm start
```

### 4. Acesso à Aplicação

- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:3001
- **Health Check**: http://localhost:3001/api/health

### 5. Scripts Úteis

```bash
# No diretório backend/
npm run db:reset          # Resetar banco de dados
npm run lint              # Verificar código
npm run format            # Formatar código
npm test                  # Executar testes

# Scripts de desenvolvimento
node scripts/setup-database.js                    # Configurar BD
node scripts/coordinates/verify-map-coordinates.js # Verificar coordenadas
node scripts/frontend/test-map-integration.js     # Testar integração
```

## 📁 Estrutura do Projeto

```
joao-monlevade-water-monitoring/
├── backend/                    # API Express.js
│   ├── src/
│   │   ├── auth/              # Módulo de autenticação
│   │   ├── users/             # Módulo de usuários
│   │   ├── status/            # Módulo de status dos bairros
│   │   ├── controllers/       # Controladores da API
│   │   ├── models/            # Modelos do Sequelize
│   │   ├── middleware/        # Middlewares customizados
│   │   ├── database/          # Configuração do banco
│   │   ├── common/            # Utilitários compartilhados
│   │   ├── interceptors/      # Interceptors de logging e resposta
│   │   ├── pipes/             # Pipes de validação
│   │   └── main.js           # Arquivo principal
│   ├── database/
│   │   ├── migrations/        # Migrações do banco
│   │   └── models/            # Modelos do banco
│   ├── *.js                   # Scripts utilitários na raiz
│   └── package.json
├── frontend/                   # Interface Next.js
│   ├── components/
│   │   ├── Map.js            # Componente principal do mapa
│   │   └── MapPicker.js      # Seletor de coordenadas
│   ├── pages/
│   │   ├── dashboard.js      # Dashboard principal
│   │   ├── login.js          # Página de login
│   │   ├── index.js          # Página inicial
│   │   └── _app.js           # Configuração global
│   ├── styles/
│   │   └── globals.css       # Estilos globais
│   ├── public/
│   │   └── leaflet/          # Assets do Leaflet
│   └── package.json
├── .gitignore                  # Arquivos ignorados pelo Git
├── package.json               # Dependências do projeto
└── README.md                  # Documentação
```

## 🗺️ Mapa e Coordenadas

### Bairros Monitorados (65 total)
Todos os 65 bairros oficiais de João Monlevade possuem:
- Coordenadas geográficas aproximadas
- Status de abastecimento em tempo real
- Marcadores visuais no mapa
- Popups informativos

### Sistema de Cores
- 🔵 **Azul**: Abastecimento normal
- 🟡 **Amarelo**: Abastecimento intermitente
- 🟠 **Laranja**: Abastecimento intermitente devido à manutenção
- 🔴 **Vermelho**: Falta de água
- 🔴 **Vermelho Escuro**: Falta de água devido à manutenção programada
- ⚪ **Cinza**: Sem informações sobre o status atual

## 🧪 Scripts e Desenvolvimento

### Scripts Disponíveis
O projeto possui diversos scripts utilitários na raiz do backend:

- `auto-debug-ranking-final.js` - Debug e análise de ranking
- `check-neighborhoods.js` - Verificação de bairros
- `clean-duplicates.js` - Limpeza de dados duplicados
- `insert-data.js` - Inserção de dados
- `populate-status-history.js` - Popular histórico de status
- `remove-maintenance-status.js` - Remover status de manutenção
- `run-migration.js` - Executar migrações

### Comandos Principais
```bash
# Configurar banco de dados
npm run db:setup

# Executar testes
npm test

# Desenvolvimento com hot reload
npm run start:dev

# Formatação de código
npm run format

# Linting
npm run lint
```

## 📡 API Endpoints

### Autenticação
- `POST /api/auth/login` - Login de usuário
- `GET /api/auth/me` - Informações do usuário logado
- `POST /api/auth/logout` - Logout do usuário

### Status dos Bairros
- `GET /api/status` - Listar status dos bairros (público)
- `GET /api/status/summary` - Resumo dos status
- `GET /api/status/:id` - Buscar status específico
- `POST /api/status` - Criar novo status (autenticado)
- `PUT /api/status/:id` - Atualizar status (admin)
- `POST /api/status/:id/resolve` - Marcar como resolvido (admin)
- `POST /api/status/:id/unresolve` - Marcar como não resolvido (admin)
- `PUT /api/status/:id/coords` - Atualizar coordenadas (autenticado)
- `DELETE /api/status/:id` - Remover status (admin)

### Usuários (Admin)
- `GET /api/users` - Listar usuários
- `GET /api/users/:id` - Buscar usuário específico
- `POST /api/users` - Criar usuário
- `PUT /api/users/:id` - Atualizar usuário
- `POST /api/users/:id/activate` - Ativar/desativar usuário
- `DELETE /api/users/:id` - Remover usuário

### Analytics (Autenticado)
- `GET /api/analytics/overview` - Visão geral das métricas
- `GET /api/analytics/ranking` - Ranking de bairros por incidentes
- `GET /api/analytics/timeseries/incidents` - Série temporal de incidentes

### Analytics Instantâneo (Autenticado)
- `GET /api/analytics-instant/overview` - Métricas em tempo real
- `GET /api/analytics-instant/availability` - Dados de disponibilidade

### Sistema
- `GET /api/health` - Verificação de saúde da API
- `GET /api/neighborhoods` - Lista todos os bairros com coordenadas
- `GET /api` - Informações da API

## 🔄 Próximas Versões

### v1.1 (Atual)
- ✅ Sistema de monitoramento em tempo real
- ✅ Mapa interativo com 65 bairros
- ✅ Sistema de autenticação JWT
- ✅ API REST completa
- ✅ Dashboard responsivo
- ✅ Scripts de teste e desenvolvimento organizados

### v1.2 (Planejada)
- 📍 Coordenadas GPS precisas dos bairros
- 📊 Histórico detalhado de status por bairro
- 🔔 Notificações push em tempo real
- 📈 Relatórios e analytics avançados
- 🎨 Interface aprimorada

### v1.3 (Planejada)
- 📱 Aplicativo mobile (React Native)
- 🏛️ Integração com sistemas municipais
- 🔧 Previsão de manutenções
- 👨‍💼 Dashboard administrativo avançado
- 🌐 API pública para desenvolvedores

## 🤝 Contribuição

Este projeto faz parte do TCC (Trabalho de Conclusão de Curso) da UFOP e está aberto para contribuições da comunidade.

### Como Contribuir
1. Faça um fork do projeto
2. Crie uma branch para sua feature (`git checkout -b feature/AmazingFeature`)
3. Commit suas mudanças (`git commit -m 'Add some AmazingFeature'`)
4. Push para a branch (`git push origin feature/AmazingFeature`)
5. Abra um Pull Request

### Desenvolvedor Principal
- **Rafael Suzuki** - Desenvolvimento Full Stack
- 📧 Email: [seu-email@exemplo.com]
- 💼 LinkedIn: [seu-linkedin]

### Orientação Acadêmica
- **UFOP** - Universidade Federal de Ouro Preto
- **Curso**: Engenharia de Computação
- **Período**: 2024

## 📊 Status do Projeto

- ✅ **Backend API**: Funcional e estável
- ✅ **Frontend Web**: Interface responsiva completa
- ✅ **Banco de Dados**: PostgreSQL configurado
- ✅ **Autenticação**: Sistema JWT implementado
- ✅ **Mapas**: Integração Leaflet funcionando
- 🔄 **Testes**: Em desenvolvimento
- 📱 **Mobile**: Planejado para v1.3

## 📞 Suporte

Para dúvidas, sugestões ou reportar problemas:

- 🐛 **Issues**: [GitHub Issues](link-para-issues)
- 📧 **Email**: [seu-email@exemplo.com]
- 📚 **Documentação**: Consulte este README

## 📄 Licença

Este projeto está licenciado sob a Licença MIT - veja o arquivo [LICENSE](LICENSE) para detalhes.

**Desenvolvido para fins acadêmicos como parte do TCC da UFOP.**

---

<div align="center">

**🚰 João Monlevade Water Monitoring System v1.1**  
*Monitoramento inteligente para uma cidade conectada* 🏙️💧

**Feito com ❤️ por [Rafael Suzuki](link-para-perfil)**

</div>