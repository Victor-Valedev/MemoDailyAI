# 📊 MemoDaily - Assistente IA para Gestão de Finanças Pessoais

**MemoDaily** é uma aplicação web inteligente de gestão financeira pessoal que utiliza **IA Generativa** para classificar automaticamente despesas, receitas e eventos a partir de descrições em linguagem natural (português).

---

## 🎯 Objetivo do Projeto

Simplificar o registro de transações financeiras pessoais permitindo que o usuário descreva gastos, receitas e eventos de forma natural em português. A IA generativa interpreta o texto, extrai automaticamente:
- **Tipo** (Gasto, Receita, Evento ou Nota)
- **Valor** numérico
- **Data e hora**
- **Descrição** estruturada

Tudo isso em uma conversa amigável com um assistente de IA, eliminando a necessidade de preencher formulários tradicionais.

---

## 🏗️ Descrição da Solução

### Arquitetura Geral

**MemoDaily** é uma **SPA (Single Page Application)** moderna que funciona 100% no navegador com persistência em LocalStorage. A aplicação integra:

1. **Chat conversacional** com IA generativa
2. **Classificação inteligente** de transações
3. **Histórico de registros** editável
4. **Relatórios mensais** com análise de fluxo de caixa
5. **Suporte offline** via heurística local

### Como Funciona

1. **Usuário escreve** em linguagem natural: *"Gastei 50 reais no Uber ontem"*
2. **Agente IA processa** a entrada via API (Gemini/Groq)
3. **Sistema extrai** tipo, valor, data e hora automaticamente
4. **Registro é salvo** localmente e exibido no histórico
5. **Usuário pode editar** qualquer registro a qualquer momento

---

## 📦 Stack 

| Camada | Tecnologias |
|--------|-------------|
| **Frontend** | React 18.2 + JSX |
| **Build & Dev** | Vite 5.0 |
| **Estilização** | Tailwind CSS 3.4 |
| **Ícones** | Lucide React |
| **Runtime** | Node.js 18+ |
| **Bundler** | Vite (otimizado para produção) |
| **Persistência** | LocalStorage (navegador) |
| **IA & LLMs** | Google Gemini / Groq (APIs) |

### Stack de Desenvolvimento

```json
{
  "devDependencies": {
    "vite": "^5.0.0",
    "@vitejs/plugin-react": "^4.0.0",
    "tailwindcss": "^3.4.0",
    "postcss": "^8.4.24",
    "autoprefixer": "^10.4.14"
  }
}
```

---

## 🚀 Primeiros Passos

### Pré-requisitos
- **Node.js** 18+ ou superior
- **npm** ou **yarn**

### Instalação

```bash
# 1. Clone ou extraia o projeto
cd memodaily-gtech

# 2. Instale as dependências
npm install

# 3. Inicie o servidor de desenvolvimento
npm run dev
```

O servidor estará rodando em `http://localhost:5173`



---

## 📚 Mini Documentação

### Estrutura de Arquivos

```
memodaily-gtech/
├── index.html                 # Template HTML principal
├── package.json              # Dependências e scripts
├── vite.config.js            # Configuração do Vite
├── tailwind.config.cjs       # Configuração Tailwind CSS
├── postcss.config.cjs        # Configuração PostCSS
├── src/
│   ├── main.jsx             # Ponto de entrada React
│   ├── App.jsx              # Componente principal com toda a lógica
│   └── styles.css           # Estilos globais + importação Tailwind
└── README.md                # Este arquivo
```

### Abas Principais da Interface

| Aba | Função |
|-----|--------|
| **💬 Chat** | Interface conversacional com o agente IA |
| **📅 Dados** | Visualiza e edita todos os registros |
| **📊 Relatório** | Análise mensal de gastos vs. receitas |
| **⚙️ Ajustes** | Configuração de API keys e modelo de IA |

### Estrutura de Dados (Registro)

Cada transação armazenada possui:

```javascript
{
  id: "uuid",           // Identificador único
  tipo: "gasto",        // "gasto" | "receita" | "evento" | "nota"
  descricao: "String",  // Descrição da transação
  valor: 0.00,          // Valor numérico
  data: "YYYY-MM-DD",   // Data em formato ISO
  hora: "HH:mm",        // Hora em formato 24h
  raw: "String"         // Texto original do usuário
}
```

### LocalStorage

A aplicação utiliza três chaves principais:

```javascript
localStorage.getItem('memo_daily_records')   // Array de transações
localStorage.getItem('memo_daily_messages')  // Histórico de chat
localStorage.getItem('memo_daily_settings')  // Configurações (API key)
```

### Comandos Especiais no Chat

| Comando | Efeito |
|---------|--------|
| `/daily` | Gera resumo do dia atual |
| `resumo do dia` | Alias para `/daily` |
| `resumo hoje` | Alias para `/daily` |

---

## 🤖 Integração com IA Generativa

### Como a IA Foi Aplicada

#### 1. **Processamento de Linguagem Natural**

A IA generativa interpreta descrições em português livre. Exemplo:

**Input:** *"Paguei 85 reais de conta de luz ontem às 14:30"*

**Saída (JSON):**
```json
{
  "tipo": "gasto",
  "descricao": "Conta de luz",
  "valor": 85.00,
  "data": "2026-04-17",
  "hora": "14:30",
  "botResponse": "Gasto registrado com sucesso!"
}
```

#### 2. **Multi-Provider Support**

O sistema suporta múltiplos provedores de IA:

- **Google Gemini** (`gemini-1.5-flash`)
  - Endpoint: `generativelanguage.googleapis.com`
  - Resposta: Modo JSON nativo
  
- **Groq** (OpenAI compatible)
  - Endpoint: `api.groq.com`
  - Resposta: Chat completions format

#### 3. **System Prompt Inteligente**

O sistema injeta contexto dinâmico para melhorar classificações:

```
Contexto: Hoje é 2026-04-18 (quinta-feira). Hora atual: 14:25.
Categorias aceitas: 'gasto', 'receita', 'evento', 'nota'.

Regras:
- Se for gasto (pagou, comprou, custou) → tipo = 'gasto'
- Se for ganho (recebi, salário, caiu na conta) → tipo = 'receita'
- Extraia o valor numérico sempre que houver dinheiro envolvido
- Responda no JSON: { "tipo": "...", "descricao": "...", "valor": ..., ... }
```

#### 4. **Heurística Local como Fallback**

Se a API falhar ou não retornar JSON válido, o sistema utiliza uma **heurística local** em tempo real:

```javascript
// Detecção de gastos por palavras-chave
const gastoKeywords = ['gastei', 'paguei', 'custou', 'barbeiro', 'uber', 'gasolina', ...];

// Detecção de receitas
const receitaKeywords = ['recebi', 'salário', 'pix', 'deposito', 'ganho', ...];

// Extração de valores com regex
const moneyRegex = /(?:r\$|reais?|rs\.?)(?:\s*)?([0-9]+(?:[.,][0-9]{1,2})?)/i;
```

**Benefício:** Aplicação funciona 100% offline se necessário.

#### 5. **Corrigir Registros Automaticamente**

O sistema oferece um botão "**Corrigir Registros**" em Ajustes que:

1. Relê todos os registros marcados como `'nota'`
2. Aplica a heurística local
3. Se detectar gasto/receita, reclassifica automaticamente
4. Notifica o usuário sobre quantos foram corrigidos


#### 6. **Tratamento de Erros com Fallback**

```
1. Tenta chamada à IA via API
2. Se falhar → Usa heurística local
3. Salva o registro mesmo assim
4. Mostra erro ao usuário mas mantém funcionalidade
5. Notifica "Classificação via heurística (fallback)"
```

---

## ⚙️ Configuração de API Keys

### Google Gemini

1. Acesse [Google AI Studio](https://aistudio.google.com/app/apikeys)
2. Clique em **"Create API Key"**
3. Cole a chave em **Ajustes** → **API Key** do MemoDaily
4. Modelo: `gemini-1.5-flash`

### Groq

1. Acesse [console.groq.com](https://console.groq.com)
2. Gere uma API Key
3. Cole em **Ajustes** do MemoDaily
4. Modelo: `mixtral-8x7b-32768`

---

## 🎨 Personalizações


---

## 📊 Exemplo de Uso Completo

### Cenário: Dia comum

```
Usuário: Gastei 45 reais na padaria esta manhã
↓
IA classifica: {tipo: 'gasto', valor: 45.00, descricao: 'Padaria'}
↓
Usuário: Recebi 1500 de salário
↓
IA classifica: {tipo: 'receita', valor: 1500.00, descricao: 'Salário'}
↓
Usuário: /daily
↓
Sistema mostra:
   📥 Receitas: R$ 1500.00
   📤 Despesas: R$ 45.00
   Saldo do dia: R$ 1455.00
```

---

## 🔒 Privacidade & Dados

- ✅ **100% Local:** Todos os dados salvos apenas em LocalStorage
- ⚠️ **API Calls:** Descrições são enviadas à IA apenas para classificação
- 🔐 **API Keys:** Armazenadas localmente; nunca compartilhadas

---
