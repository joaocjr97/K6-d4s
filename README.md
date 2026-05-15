# K6 Test Dashboard — D4Sign

Dashboard web para configuração, execução e visualização de testes de carga com K6, Grafana e InfluxDB, específico para a plataforma D4Sign.

---

## Pré-requisitos

- Docker e Docker Compose instalados

---

## Subir o Projeto

### Desenvolvimento (com hot-reload)

```bash
docker compose up --build -d
```

### Produção

```bash
docker compose -f docker-compose.prod.yml up --build -d
```

### Verificar Status

```bash
docker compose ps
```

### Parar

```bash
docker compose down
```

### Limpar tudo (incluindo dados do InfluxDB)

```bash
docker compose down -v
```

---

## Serviços

| Serviço    | URL                                        | Credenciais |
|------------|--------------------------------------------|-------------|
| Dashboard  | http://localhost:4000                      | —           |
| Grafana    | http://localhost:3000                      | admin/admin |
| InfluxDB   | http://localhost:8086                      | —           |

---

## Scripts de Teste Disponíveis

O projeto suporta dois fluxos de teste distintos, selecionáveis pelo dashboard:

### 1. Web — Login → Upload → Logout (`main.js`)

Simula um usuário navegando na plataforma D4Sign:

1. **Obter Token CSRF** — GET `/login`, extrai o token via regex do HTML
2. **Login** — POST `/login/logar` com email, senha e token CSRF
3. **Upload** — POST `/desk/upload` com arquivo multipart/form-data
4. **Logout** — POST `/login/sair`

**Configuração necessária:**
- CSV de usuários (colunas: `usuario`, `senha`, `uuid_cofre`)
- Arquivo de teste para upload (PDF, DOC, etc.)

O ambiente é configurado em `k6-scripts/config.js`:

```javascript
const ambiente = 'hotfix'; // hotfix | stage | prod
```

---

### 2. API — Upload → Signatário → Envio (`api-d4sign.js`)

Testa os endpoints REST da API D4Sign sem necessidade de login:

1. **Upload do documento** — `POST /documents/{UUID-SAFE}/upload`
2. **Adicionar signatário** — `POST /documents/{UUID-DOC}/createlist`
3. **Enviar para assinatura** — `POST /documents/{UUID-DOC}/sendtosigner`

A autenticação usa `tokenAPI` e `cryptKey` passados como query parameters em cada requisição.

**Configuração necessária:**  
Edite `k6-scripts/api-config.js` com suas credenciais:

```javascript
export const API_CONFIG = {
    baseUrl:  'https://secure.d4sign.com.br/api/v1', // URL da API (produção)
    tokenAPI: 'live_SEU_TOKEN_AQUI',
    cryptKey: 'live_crypt_SUA_CHAVE_AQUI',
    uuidSafe: 'UUID-DO-SEU-COFRE',

    signatario: {
        email: 'signatario@exemplo.com.br',
        act:   1,  // 1 = assinar, 2 = aprovar, etc.
        // demais campos opcionais...
    },
};
```

> **Atenção:** Tokens com prefixo `live_` são exclusivos do ambiente de **produção** (`secure.d4sign.com.br`). Para sandbox, use tokens com prefixo `sandbox_` e a URL correspondente.

---

## Como Usar o Dashboard

### Aba Configuração

#### Script de Teste
Selecione o fluxo a ser executado:
- **Web (Login → Upload → Logout)** — testa o fluxo completo via navegador
- **API (Upload → Signatário → Envio)** — testa os endpoints REST da API D4Sign

#### Tipo de Teste
Escolha um preset de carga ou configure manualmente:

| Preset | VUs | Duração aproximada |
|--------|-----|--------------------|
| Smoke  | 2   | 2 min              |
| Load   | 10–20 | 9 min            |
| Stress | até 100 | 16 min         |
| Spike  | pico de 100 | 6 min      |

#### Stages
Configure as fases do teste (duração e VUs alvo). Exemplos de unidade: `30s`, `1m`, `2m30s`.

#### Thresholds
Critérios de sucesso — o teste é considerado falho se algum threshold for violado:

| Campo | Descrição |
|-------|-----------|
| P95 < (ms) | 95% das requisições devem responder abaixo deste tempo |
| Taxa de Erro < (%) | Percentual máximo de erros HTTP permitidos |
| Checks Pass > (%) | Percentual mínimo de validações que devem passar |
| Login/Upload/Logout P99 | Apenas para o script Web |

#### Upload de Arquivos (apenas script Web)
- **CSV de Usuários**: deve conter as colunas `usuario`, `senha`, `uuid_cofre`
- **Arquivo de Teste**: PDF, DOC ou imagem que será enviado no teste de upload

```csv
usuario,senha,uuid_cofre
automacao1@d4sign.com.br,senha123,uuid-do-cofre-aqui
automacao2@d4sign.com.br,senha123,uuid-do-cofre-aqui
```

Clique em **Salvar Configuração** ao finalizar.

---

### Aba Execução

1. Revise o resumo da configuração
2. Clique em **Iniciar Teste**
3. Acompanhe os logs em tempo real
4. Clique em **Parar Teste** para interromper se necessário

---

### Aba Resultados

Visualiza as métricas no Grafana embutido. Se o iframe não carregar, acesse diretamente:

**http://localhost:3000/d/k6-dashboard** (login: admin / admin)

**Métricas disponíveis:**
- VUs ativos ao longo do tempo
- Requisições por segundo
- Tempos de resposta: P50, P95, P99
- Taxa de erros
- Checks pass rate
- Métricas customizadas por etapa (duração de login, upload, logout — script Web; duração de upload API, signatário, envio — script API)

---

## Estrutura do Projeto

```
K6/
├── k6-scripts/
│   ├── main.js                 # Script Web: fluxo Login → Upload → Logout
│   ├── api-d4sign.js           # Script API: Upload → Signatário → Envio
│   ├── config.js               # Configurações Web (ambiente, URLs, arquivo base64)
│   ├── api-config.js           # Credenciais e configurações da API D4Sign
│   ├── login.js                # Lógica de login (extração CSRF + POST)
│   ├── logout.js               # Lógica de logout
│   ├── upload.js               # Lógica de upload Web (multipart)
│   ├── pegarToken.js           # Extração de token CSRF da página de login
│   ├── options.js              # Gerado pelo dashboard (opções do script Web)
│   ├── api-options.js          # Gerado pelo dashboard (opções do script API)
│   ├── usuarios-data.js        # Gerado do CSV carregado no dashboard
│   └── arquivo-teste-data.js  # Gerado do arquivo carregado no dashboard (base64)
├── src/
│   ├── server.js               # Backend Node.js/Express (porta 4000 + WS 4001)
│   ├── logger.js               # Logger Winston (arquivo + console)
│   └── public/
│       ├── index.html          # Interface web do dashboard
│       ├── app.js              # JavaScript do frontend
│       └── styles.css          # Estilos
├── grafana/
│   └── provisioning/
│       ├── dashboards/         # Dashboard K6 pré-configurado
│       └── datasources/        # Datasource InfluxDB
├── uploads/                    # CSVs e arquivos enviados pelo dashboard
├── logs/                       # Logs do servidor (gerados automaticamente)
├── Dockerfile
├── docker-compose.yml
├── docker-compose.prod.yml
└── package.json
```

---

## Comandos Úteis

```bash
# Ver logs do dashboard em tempo real
docker compose logs -f app

# Ver logs do Grafana
docker compose logs -f grafana

# Reiniciar apenas o dashboard (após mudanças no código em dev)
docker compose restart app

# Rodar script de API diretamente (sem dashboard)
docker exec k6-dashboard sh -c "cd /app/k6-scripts && k6 run --out influxdb=http://influxdb:8086/k6 api-d4sign.js"

# Rodar script Web diretamente (sem dashboard)
docker exec k6-dashboard sh -c "cd /app/k6-scripts && k6 run --out influxdb=http://influxdb:8086/k6 main.js"
```

---

## Troubleshooting

### Dashboard não abre (localhost:4000)

```bash
docker compose ps          # verificar se o container está rodando
docker compose logs app    # ver erros do servidor
```

### Grafana não carrega

```bash
docker compose restart grafana
docker compose logs grafana
```

### Teste de API retorna 401 (Chave de API inválida)

- Confirme que o `tokenAPI` em `api-config.js` corresponde ao ambiente da `baseUrl`
- Tokens `live_` são válidos apenas em `secure.d4sign.com.br`
- Tokens `sandbox_` são válidos apenas em `sandbox.d4sign.com.br`

### Teste Web falha no login (`login_cliente` ≠ 1)

- Verifique se o ambiente em `config.js` (`const ambiente`) corresponde às credenciais do CSV
- O campo `Host` do header é gerado automaticamente a partir do `host_header` do `config.js`

### CSV com erro de importação

- Codificação: UTF-8
- Separador: vírgula
- Header obrigatório: `usuario,senha,uuid_cofre`
- Pelo menos 1 linha de dados

---

**Acesse http://localhost:4000 e comece a testar.**
