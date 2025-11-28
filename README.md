# 🤖 WhatsApp Agent Backend - Agente de Vendas com IA

Backend do agente de vendas WhatsApp integrado com Claude AI.

## 📋 Pré-requisitos

- Node.js 18+
- Conta no Supabase
- API Key da Anthropic (Claude)
- Evolution API configurada

## 🚀 Deploy no Railway

### 1. Fazer fork/clone deste repositório

### 2. Conectar com Railway
1. Acesse: https://railway.app/
2. Faça login com GitHub
3. Clique em "New Project"
4. Selecione "Deploy from GitHub repo"
5. Escolha este repositório

### 3. Configurar Variáveis de Ambiente

No Railway, vá em **Variables** e adicione:

```
ANTHROPIC_API_KEY=sua_chave_anthropic_aqui
SUPABASE_URL=https://seu-projeto.supabase.co
SUPABASE_KEY=sua_chave_supabase_aqui
EVOLUTION_API_URL=url_da_evolution_api
EVOLUTION_API_KEY=chave_da_evolution_api
PORT=3000
```

### 4. Deploy Automático

O Railway vai detectar automaticamente que é um projeto Node.js e fazer o deploy.

## 📡 Endpoints

### Health Check
```
GET /health
```

### Webhook WhatsApp
```
POST /webhook/whatsapp
```

### API Conversas
```
GET /api/conversations
GET /api/conversations/:id/messages
POST /api/conversations/:id/send
```

## 🔧 Desenvolvimento Local

1. Clone o repositório
2. Instale as dependências:
```bash
npm install
```

3. Crie arquivo `.env` com as variáveis necessárias

4. Rode o servidor:
```bash
npm start
```

Ou em modo desenvolvimento:
```bash
npm run dev
```

## 📝 Configuração do Bot

Edite a seção `BOT_CONFIG` no arquivo `server.js` para:
- Alterar nome da empresa
- Adicionar/remover produtos
- Customizar o prompt do assistente

## 🆘 Suporte

Em caso de dúvidas, verifique:
- Logs no Railway
- Configuração das variáveis de ambiente
- Conexão com Supabase
- API Key da Anthropic válida
