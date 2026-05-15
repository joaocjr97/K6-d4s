# ========== STAGE 1: Base ==========
FROM node:18-alpine AS base

# Instalar dependências para download do K6
RUN apk add --no-cache wget tar ca-certificates

# Baixar e instalar K6
RUN wget -q -O - https://github.com/grafana/k6/releases/download/v0.56.0/k6-v0.56.0-linux-amd64.tar.gz | tar -xz -C /tmp && \
    mv /tmp/k6-v0.56.0-linux-amd64/k6 /usr/local/bin/k6 && \
    rm -rf /tmp/k6-v0.56.0-linux-amd64 && \
    chmod +x /usr/local/bin/k6 && \
    k6 version

# Diretório de trabalho
WORKDIR /app

# Copiar arquivos de dependências
COPY package*.json ./

# ========== STAGE 2: Development ==========
FROM base AS development

# Instalar todas as dependências (incluindo dev)
RUN npm install

# Expor portas
EXPOSE 4000 4001

# Comando para desenvolvimento (com nodemon para hot reload)
CMD ["npm", "run", "dev"]

# ========== STAGE 3: Production ==========
FROM base AS production

# Instalar apenas dependências de produção
RUN npm ci --only=production

# Copiar código da aplicação
COPY . .

# Criar diretório de uploads
RUN mkdir -p uploads

# Usuário não-root para segurança
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001 && \
    chown -R nodejs:nodejs /app

USER nodejs

# Expor portas
EXPOSE 4000 4001

# Comando para produção
CMD ["npm", "start"]

