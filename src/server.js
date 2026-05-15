const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const WebSocket = require('ws');
const cors = require('cors');
const { parse } = require('csv-parse/sync');
const logger = require('./logger');

const app = express();
const PORT = 4000;

// Garantir que o diretório de logs existe
const logsDir = path.join(__dirname, '..', 'logs');
if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
    logger.info('📁 Diretório de logs criado');
}

// Middleware
app.use(cors());
app.use(express.json());

// Log todas as requisições
app.use((req, res, next) => {
    logger.info(`📥 ${req.method} ${req.path} - IP: ${req.ip}`);
    next();
});

app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

// Configuração do upload de arquivos
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadsDir = path.join(__dirname, '..', 'uploads');
        if (!fs.existsSync(uploadsDir)) {
            fs.mkdirSync(uploadsDir);
        }
        cb(null, uploadsDir);
    },
    filename: (req, file, cb) => {
        // Preserva a extensão original do arquivo
        const ext = path.extname(file.originalname);
        const baseName = path.basename(file.originalname, ext);
        
        if (file.fieldname === 'csvFile') {
            cb(null, 'usuarios-' + Date.now() + '.csv');
        } else if (file.fieldname === 'testFile') {
            cb(null, 'arquivo-teste-' + Date.now() + ext);
        } else {
            cb(null, Date.now() + '-' + file.originalname);
        }
    }
});

const upload = multer({ 
    storage,
    limits: { fileSize: 50 * 1024 * 1024 } // 50MB max
});

// WebSocket para logs em tempo real
const wss = new WebSocket.Server({ 
    port: 4001,
    host: '0.0.0.0'
});

wss.on('connection', (ws) => {
    logger.info('Cliente WebSocket conectado');
    ws.send(JSON.stringify({ type: 'info', message: 'Conectado ao servidor de logs' }));
});

function broadcastLog(message, type = 'info') {
    const logMessage = JSON.stringify({ type, message, timestamp: new Date().toISOString() });
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(logMessage);
        }
    });
}

// Estado do teste (em memória - pode ser substituído por BD)
let testState = {
    running: false,
    lastConfig: null,
    lastResult: null,
    process: null
};

// ========== ROTAS DA API ==========

// GET: Página inicial
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// POST: Upload de CSV
app.post('/api/upload-csv', upload.single('csvFile'), (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'Nenhum arquivo enviado' });
        }

        // Validar CSV
        const csvContent = fs.readFileSync(req.file.path, 'utf-8');
        const records = parse(csvContent, { columns: true, skip_empty_lines: true });

        if (records.length === 0) {
            fs.unlinkSync(req.file.path);
            return res.status(400).json({ error: 'CSV vazio ou inválido' });
        }

        // Validar colunas necessárias
        const requiredColumns = ['usuario', 'senha', 'uuid_cofre'];
        const hasAllColumns = requiredColumns.every(col => col in records[0]);

        if (!hasAllColumns) {
            fs.unlinkSync(req.file.path);
            return res.status(400).json({ 
                error: `CSV deve conter as colunas: ${requiredColumns.join(', ')}` 
            });
        }

        res.json({
            success: true,
            filename: req.file.filename,
            path: req.file.path,
            totalUsers: records.length,
            preview: records.slice(0, 5)
        });
    } catch (error) {
        console.error('Erro ao processar CSV:', error);
        logger.error('Erro ao processar CSV:', error);
        res.status(500).json({ error: 'Erro ao processar CSV: ' + error.message });
    }
});

// POST: Upload de arquivo de teste (PDF, DOC, etc)
app.post('/api/upload-test-file', upload.single('testFile'), (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'Nenhum arquivo enviado' });
        }

        // Validar tamanho
        const fileSizeMB = (req.file.size / (1024 * 1024)).toFixed(2);
        
        res.json({
            success: true,
            filename: req.file.filename,
            originalName: req.file.originalname,
            path: req.file.path,
            size: req.file.size,
            sizeMB: fileSizeMB,
            mimeType: req.file.mimetype
        });
        
        broadcastLog(`✅ Arquivo de teste carregado: ${req.file.originalname} (${fileSizeMB}MB)`, 'success');
        logger.info(`Arquivo de teste carregado: ${req.file.originalname} (${fileSizeMB}MB)`);
    } catch (error) {
        logger.error('Erro ao processar arquivo:', error);
        res.status(500).json({ error: 'Erro ao processar arquivo: ' + error.message });
    }
});

// POST: Iniciar teste
app.post('/api/start-test', (req, res) => {
    if (testState.running) {
        return res.status(400).json({ error: 'Já existe um teste em execução' });
    }

    try {
        const config = req.body;
        
        // Validar configuração
        if (!config.vus || !config.duration) {
            return res.status(400).json({ error: 'Configuração inválida' });
        }

        testState.running = true;
        testState.lastConfig = config;

        const isApi = config.scriptType === 'api';

        if (isApi) {
            // Script de API: gera apenas as stages/opções básicas
            generateApiOptionsFile(config);
        } else {
            // Script Web: gera opções completas + dados de usuários + arquivo de teste
            generateOptionsFile(config);

            if (config.csvPath) {
                generateUserDataFile(config.csvPath, config.userCount);
            } else {
                generateDefaultUserDataFile();
                logger.warn('Nenhum CSV carregado - usando dados padrão do config.js');
            }

            if (config.testFilePath) {
                generateTestFileConfig(config.testFilePath, config.testFileName, config.testFileMimeType);
            } else {
                generateDefaultTestFileConfig();
                logger.warn('Nenhum arquivo de teste carregado - usando dados padrão do config.js');
            }
        }

        // Executar K6
        const script = isApi ? 'api-d4sign.js' : 'main.js';
        const k6Command = `k6 run --out influxdb=http://influxdb:8086/k6 ${script}`;
        
        logger.info(`🚀 Iniciando teste K6 - VUs: ${config.vus}, Duração: ${config.duration}`);
        broadcastLog('🚀 Iniciando teste K6...', 'info');
        broadcastLog(`⚙️ Configuração: ${config.vus} VUs por ${config.duration}`, 'info');

        testState.process = exec(k6Command, { 
            cwd: path.join(__dirname, '..', 'k6-scripts'),
            maxBuffer: 50 * 1024 * 1024 // 50MB para suportar testes grandes
        }, (error, stdout, stderr) => {
            testState.running = false;
            
            if (error) {
                logger.error('Erro ao executar teste K6:', error);
                logger.error('STDERR:', stderr);
                broadcastLog(`❌ Erro ao executar teste: ${error.message}`, 'error');
                testState.lastResult = { success: false, error: error.message };
                return;
            }

            logger.info('✅ Teste K6 concluído com sucesso');
            logger.info('STDOUT:', stdout);
            broadcastLog('✅ Teste concluído com sucesso!', 'success');
            testState.lastResult = { success: true, output: stdout };
        });

        // Capturar output em tempo real
        testState.process.stdout.on('data', (data) => {
            const output = data.toString();
            logger.info(`K6 STDOUT: ${output.trim()}`);
            broadcastLog(output, 'stdout');
        });

        testState.process.stderr.on('data', (data) => {
            const output = data.toString();
            logger.warn(`K6 STDERR: ${output.trim()}`);
            broadcastLog(output, 'stderr');
        });

        res.json({ 
            success: true, 
            message: 'Teste iniciado com sucesso',
            config 
        });

    } catch (error) {
        testState.running = false;
        logger.error('Erro ao iniciar teste:', error);
        res.status(500).json({ error: 'Erro ao iniciar teste: ' + error.message });
    }
});

// POST: Parar teste
app.post('/api/stop-test', (req, res) => {
    if (!testState.running || !testState.process) {
        return res.status(400).json({ error: 'Nenhum teste em execução' });
    }

    try {
        testState.process.kill('SIGINT');
        testState.running = false;
        logger.warn('⚠️ Teste interrompido pelo usuário');
        broadcastLog('⚠️ Teste interrompido pelo usuário', 'warning');
        
        res.json({ success: true, message: 'Teste interrompido' });
    } catch (error) {
        logger.error('Erro ao parar teste:', error);
        res.status(500).json({ error: 'Erro ao parar teste: ' + error.message });
    }
});

// GET: Status do teste
app.get('/api/test-status', (req, res) => {
    res.json({
        running: testState.running,
        lastConfig: testState.lastConfig,
        lastResult: testState.lastResult
    });
});

// GET: Listar CSVs disponíveis
app.get('/api/csv-files', (req, res) => {
    try {
        const uploadsDir = './uploads';
        if (!fs.existsSync(uploadsDir)) {
            return res.json([]);
        }

        const files = fs.readdirSync(uploadsDir)
            .filter(file => file.endsWith('.csv'))
            .map(file => ({
                filename: file,
                path: path.join(uploadsDir, file),
                size: fs.statSync(path.join(uploadsDir, file)).size,
                modified: fs.statSync(path.join(uploadsDir, file)).mtime
            }));

        res.json(files);
    } catch (error) {
        logger.error('Erro ao listar CSVs:', error);
        res.status(500).json({ error: 'Erro ao listar CSVs: ' + error.message });
    }
});

// ========== FUNÇÕES AUXILIARES ==========

function generateApiOptionsFile(config) {
    const optionsContent = `// Gerado automaticamente pelo Dashboard
// Data: ${new Date().toISOString()}

export const options = {
    stages: ${JSON.stringify(config.stages, null, 8)},

    thresholds: {
        'api_upload_duration':      ['p(95)<20000'],
        'api_signatarios_duration': ['p(95)<12000'],
        'api_envio_duration':       ['p(95)<12000'],
        'http_req_failed':          ['rate<${config.thresholds.errorRate}'],
        'checks':                   ['rate>${config.thresholds.checksPass}'],
    },

    noConnectionReuse: false,
    userAgent: 'K6-LoadTest/1.0',

    tags: {
        test_type: '${config.testType || 'custom'}',
        environment: 'production',
    },

    summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};
`;
    fs.writeFileSync(path.join(__dirname, '..', 'k6-scripts', 'api-options.js'), optionsContent);
    broadcastLog('✅ Arquivo api-options.js gerado', 'success');
}

function generateOptionsFile(config) {
    const optionsContent = `// Gerado automaticamente pelo Dashboard
// Data: ${new Date().toISOString()}

export const options = {
    stages: ${JSON.stringify(config.stages, null, 8)},
    
    thresholds: {
        'http_req_duration': ['p(95)<${config.thresholds.p95}'],
        'http_req_failed': ['rate<${config.thresholds.errorRate}'],
        'checks': ['rate>${config.thresholds.checksPass}'],
        'http_req_duration{name:Login}': ['p(99)<${config.thresholds.loginP99}'],
        'http_req_duration{name:Upload de Arquivo no Cofre}': ['p(99)<${config.thresholds.uploadP99}'],
        'http_req_duration{name:Logout}': ['p(99)<${config.thresholds.logoutP99}'],
    },
    
    noConnectionReuse: false,
    userAgent: 'K6-LoadTest/1.0',
    
    tags: {
        test_type: '${config.testType || 'custom'}',
        environment: 'hotfix',
    },
    
    summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};
`;

    fs.writeFileSync(path.join(__dirname, '..', 'k6-scripts', 'options.js'), optionsContent);
    broadcastLog('✅ Arquivo options.js gerado', 'success');
}

function generateUserDataFile(csvPath, userCount = null) {
    try {
        const csvContent = fs.readFileSync(csvPath, 'utf-8');
        const records = parse(csvContent, { columns: true, skip_empty_lines: true });

        // Se userCount foi especificado, limita a quantidade
        const selectedUsers = userCount && userCount > 0 && userCount < records.length 
            ? records.slice(0, userCount) 
            : records;

        const dataContent = `// Gerado automaticamente do CSV
// Total de usuários no CSV: ${records.length}
// Usuários selecionados para o teste: ${selectedUsers.length}

export const usuarios = ${JSON.stringify(selectedUsers, null, 4)};
`;

        fs.writeFileSync(path.join(__dirname, '..', 'k6-scripts', 'usuarios-data.js'), dataContent);
        broadcastLog(`✅ Arquivo usuarios-data.js gerado com ${selectedUsers.length} usuários (de ${records.length} disponíveis)`, 'success');
    } catch (error) {
        broadcastLog(`❌ Erro ao gerar arquivo de usuários: ${error.message}`, 'error');
    }
}

function generateTestFileConfig(filePath, originalName, mimeType) {
    try {
        // Ler arquivo e converter para base64
        const fileBuffer = fs.readFileSync(filePath);
        const base64Content = fileBuffer.toString('base64');
        
        const configContent = `// Gerado automaticamente do upload
// Arquivo: ${originalName}

export const arquivoTeste = {
    nome: '${originalName}',
    tipo: '${mimeType}',
    base64: '${base64Content}'
};
`;

        fs.writeFileSync(path.join(__dirname, '..', 'k6-scripts', 'arquivo-teste-data.js'), configContent);
        broadcastLog(`✅ Arquivo arquivo-teste-data.js gerado`, 'success');
    } catch (error) {
        broadcastLog(`❌ Erro ao gerar arquivo de teste: ${error.message}`, 'error');
    }
}

function generateDefaultUserDataFile() {
    try {
        const content = `// Dados padrão do config.js
export const usuarios = [
    { usuario: 'automacao1@d4sign.com.br', senha: 'd4sign123', uuid_cofre: '07a91406-bc0e-11f0-96ca-0ac5b07a817f' }
];`;
        fs.writeFileSync(path.join(__dirname, '..', 'k6-scripts', 'usuarios-data.js'), content);
        broadcastLog(`⚠️ Usando usuário padrão do config.js`, 'warning');
    } catch (error) {
        broadcastLog(`❌ Erro ao gerar arquivo padrão de usuários: ${error.message}`, 'error');
    }
}

function generateDefaultTestFileConfig() {
    try {
        // Lê o arquivo config.js para pegar os dados padrão
        const configContent = fs.readFileSync(path.join(__dirname, '..', 'k6-scripts', 'config.js'), 'utf-8');
        
        // Extrai as variáveis usando regex
        const nomeMatch = configContent.match(/nomearquivo\s*=\s*'([^']+)'/);
        const tipoMatch = configContent.match(/tipoarquivo\s*=\s*'([^']+)'/);
        const base64Match = configContent.match(/arquivo64\s*=\s*'([^']+)'/);
        
        const nome = nomeMatch ? nomeMatch[1] : 'Arquivo Teste K6.pdf';
        const tipo = tipoMatch ? tipoMatch[1] : 'application/pdf';
        const base64 = base64Match ? base64Match[1] : '';
        
        const content = `// Dados padrão do config.js
export const arquivoTeste = {
    nome: '${nome}',
    tipo: '${tipo}',
    base64: '${base64}'
};`;
        fs.writeFileSync(path.join(__dirname, '..', 'k6-scripts', 'arquivo-teste-data.js'), content);
        broadcastLog(`⚠️ Usando arquivo padrão do config.js`, 'warning');
    } catch (error) {
        broadcastLog(`❌ Erro ao gerar arquivo padrão de teste: ${error.message}`, 'error');
    }
}

// ========== INICIAR SERVIDOR ==========

app.listen(PORT, '0.0.0.0', () => {
    const banner = `
╔═══════════════════════════════════════════════════════════╗
║                                                           ║
║   🚀 K6 Test Dashboard está rodando!                     ║
║                                                           ║
║   📊 Dashboard: http://localhost:${PORT}                    ║
║   📈 Grafana:   http://localhost:3000                     ║
║   🔌 WebSocket: ws://localhost:4001                       ║
║                                                           ║
╚═══════════════════════════════════════════════════════════╝
    `;
    console.log(banner);
    logger.info('🚀 K6 Test Dashboard iniciado');
    logger.info(`📊 Dashboard: http://localhost:${PORT}`);
    logger.info(`📈 Grafana: http://localhost:3000`);
    logger.info(`📁 Logs salvos em: ${path.join(__dirname, 'logs')}`);
});

