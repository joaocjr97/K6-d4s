// ========== VARIÁVEIS GLOBAIS ==========
let currentConfig = {
    scriptType: 'web',
    testType: 'custom',
    stages: [
        { duration: '1m', target: 10 },
        { duration: '3m', target: 10 },
        { duration: '1m', target: 0 }
    ],
    thresholds: {
        p95: 2000,
        errorRate: 0.01,
        checksPass: 0.90,
        loginP99: 5000,
        uploadP99: 8000,
        logoutP99: 3000
    },
    csvPath: null,
    totalUsers: 0,
    userCount: 100,
    testFilePath: null,
    testFileName: null,
    testFileMimeType: null
};

let ws = null;

// ========== INICIALIZAÇÃO ==========
document.addEventListener('DOMContentLoaded', () => {
    loadPreset();
    connectWebSocket();
    checkTestStatus();
    setInterval(checkTestStatus, 2000); // Atualiza status a cada 2s
});

// ========== TIPO DE SCRIPT ==========
function onScriptTypeChange() {
    const scriptType = document.getElementById('scriptType').value;
    currentConfig.scriptType = scriptType;

    const isApi = scriptType === 'api';
    document.getElementById('webUsersGroup').style.display     = isApi ? 'none' : '';
    document.getElementById('webThresholdsGroup').style.display = isApi ? 'none' : '';
    document.getElementById('apiInfoBox').style.display         = isApi ? 'block' : 'none';
    updateCurrentConfigDisplay();
}

// ========== TABS ==========
function openTab(tabName) {
    const tabContents = document.querySelectorAll('.tab-content');
    const tabButtons = document.querySelectorAll('.tab-button');
    
    tabContents.forEach(content => content.classList.remove('active'));
    tabButtons.forEach(button => button.classList.remove('active'));
    
    document.getElementById(tabName).classList.add('active');
    event.target.classList.add('active');
}

// ========== PRESETS DE TESTE ==========
const testPresets = {
    smoke: {
        stages: [
            { duration: '30s', target: 2 },
            { duration: '1m', target: 2 },
            { duration: '30s', target: 0 }
        ]
    },
    load: {
        stages: [
            { duration: '1m', target: 10 },
            { duration: '3m', target: 10 },
            { duration: '1m', target: 20 },
            { duration: '3m', target: 20 },
            { duration: '1m', target: 0 }
        ]
    },
    stress: {
        stages: [
            { duration: '2m', target: 10 },
            { duration: '5m', target: 50 },
            { duration: '2m', target: 100 },
            { duration: '5m', target: 100 },
            { duration: '2m', target: 0 }
        ]
    },
    spike: {
        stages: [
            { duration: '10s', target: 5 },
            { duration: '1m', target: 5 },
            { duration: '10s', target: 100 },
            { duration: '3m', target: 100 },
            { duration: '10s', target: 5 },
            { duration: '1m', target: 5 },
            { duration: '10s', target: 0 }
        ]
    }
};

function loadPreset() {
    const testType = document.getElementById('testType').value;
    
    if (testType !== 'custom' && testPresets[testType]) {
        currentConfig.stages = testPresets[testType].stages;
        currentConfig.testType = testType;
    }
    
    renderStages();
    loadThresholds();
}

// ========== STAGES ==========
function renderStages() {
    const container = document.getElementById('stagesContainer');
    container.innerHTML = '';
    
    currentConfig.stages.forEach((stage, index) => {
        const stageDiv = document.createElement('div');
        stageDiv.className = 'stage-item';
        stageDiv.innerHTML = `
            <div class="stage-field">
                <label>
                    Duração 
                    <span class="info-tooltip" data-tooltip="Quanto tempo este stage vai durar. Use: s (segundos), m (minutos), h (horas). Ex: 1m30s, 2m, 30s">ℹ️</span>
                </label>
                <input type="text" placeholder="ex: 1m, 30s" value="${stage.duration}" 
                       onchange="updateStage(${index}, 'duration', this.value)">
            </div>
            <div class="stage-field">
                <label>
                    Target VUs 
                    <span class="info-tooltip" data-tooltip="Quantos Virtual Users (usuários simultâneos) devem estar ativos ao final deste stage. K6 aumenta/diminui gradualmente">ℹ️</span>
                </label>
                <input type="number" placeholder="VUs" value="${stage.target}" 
                       onchange="updateStage(${index}, 'target', this.value)">
            </div>
            <button class="btn-remove" onclick="removeStage(${index})" title="Remover stage">🗑️</button>
        `;
        container.appendChild(stageDiv);
    });
}

function addStage() {
    currentConfig.stages.push({ duration: '1m', target: 10 });
    renderStages();
}

function removeStage(index) {
    currentConfig.stages.splice(index, 1);
    renderStages();
}

function updateStage(index, field, value) {
    if (field === 'target') value = parseInt(value);
    currentConfig.stages[index][field] = value;
}

// ========== THRESHOLDS ==========
function loadThresholds() {
    document.getElementById('thresholdP95').value = currentConfig.thresholds.p95;
    document.getElementById('thresholdErrorRate').value = currentConfig.thresholds.errorRate;
    document.getElementById('thresholdChecks').value = currentConfig.thresholds.checksPass;
    document.getElementById('thresholdLoginP99').value = currentConfig.thresholds.loginP99;
    document.getElementById('thresholdUploadP99').value = currentConfig.thresholds.uploadP99;
    document.getElementById('thresholdLogoutP99').value = currentConfig.thresholds.logoutP99;
}

function saveThresholds() {
    currentConfig.thresholds = {
        p95: parseInt(document.getElementById('thresholdP95').value),
        errorRate: parseFloat(document.getElementById('thresholdErrorRate').value),
        checksPass: parseFloat(document.getElementById('thresholdChecks').value),
        loginP99: parseInt(document.getElementById('thresholdLoginP99').value),
        uploadP99: parseInt(document.getElementById('thresholdUploadP99').value),
        logoutP99: parseInt(document.getElementById('thresholdLogoutP99').value)
    };
}

// ========== UPLOAD CSV ==========
async function uploadCSV() {
    const fileInput = document.getElementById('csvFile');
    const file = fileInput.files[0];
    
    if (!file) return;
    
    const formData = new FormData();
    formData.append('csvFile', file);
    
    try {
        const response = await fetch('/api/upload-csv', {
            method: 'POST',
            body: formData
        });
        
        const data = await response.json();
        
        if (data.success) {
            currentConfig.csvPath = data.path;
            currentConfig.totalUsers = data.totalUsers;
            
            const infoBox = document.getElementById('csvInfo');
            infoBox.style.display = 'block';
            infoBox.className = 'info-box success';
            infoBox.innerHTML = `
                ✅ CSV carregado com sucesso!<br>
                📊 Total de usuários: ${data.totalUsers}<br>
                📁 Arquivo: ${data.path.split('/').pop()}
            `;

            // Mostrar campo de quantidade de usuários
            const userCountGroup = document.getElementById('userCountGroup');
            const maxUsersSpan = document.getElementById('maxUsers');
            const userCountInput = document.getElementById('userCount');
            
            userCountGroup.style.display = 'block';
            maxUsersSpan.textContent = data.totalUsers;
            userCountInput.max = data.totalUsers;
            userCountInput.value = Math.min(100, data.totalUsers);
            currentConfig.userCount = parseInt(userCountInput.value);
            
            validateUserCount();
        } else {
            showError('Erro ao carregar CSV: ' + data.error);
        }
    } catch (error) {
        showError('Erro ao fazer upload: ' + error.message);
    }
}

// ========== UPLOAD ARQUIVO DE TESTE ==========
async function uploadTestFile() {
    const fileInput = document.getElementById('testFile');
    const file = fileInput.files[0];
    
    if (!file) return;
    
    const formData = new FormData();
    formData.append('testFile', file);
    
    try {
        const response = await fetch('/api/upload-test-file', {
            method: 'POST',
            body: formData
        });
        
        const data = await response.json();
        
        if (data.success) {
            currentConfig.testFilePath = data.path;
            currentConfig.testFileName = data.originalName;
            currentConfig.testFileMimeType = data.mimeType;
            
            const infoBox = document.getElementById('testFileInfo');
            infoBox.style.display = 'block';
            infoBox.className = 'info-box success';
            infoBox.innerHTML = `
                ✅ Arquivo carregado com sucesso!<br>
                📄 Nome: ${data.originalName}<br>
                📏 Tamanho: ${data.sizeMB} MB<br>
                📋 Tipo: ${data.mimeType}
            `;
        } else {
            showError('Erro ao carregar arquivo: ' + data.error);
        }
    } catch (error) {
        showError('Erro ao fazer upload: ' + error.message);
    }
}

// ========== VALIDAR QUANTIDADE DE USUÁRIOS ==========
function validateUserCount() {
    const userCountInput = document.getElementById('userCount');
    const errorBox = document.getElementById('userCountError');
    const userCount = parseInt(userCountInput.value);
    
    if (!currentConfig.totalUsers) {
        return true;
    }
    
    if (isNaN(userCount) || userCount < 1) {
        errorBox.style.display = 'block';
        errorBox.textContent = '⚠️ Quantidade deve ser maior que 0';
        userCountInput.classList.add('error');
        return false;
    }
    
    if (userCount > currentConfig.totalUsers) {
        errorBox.style.display = 'block';
        errorBox.textContent = `⚠️ Quantidade não pode exceder ${currentConfig.totalUsers} usuários disponíveis no CSV`;
        userCountInput.classList.add('error');
        return false;
    }
    
    errorBox.style.display = 'none';
    userCountInput.classList.remove('error');
    currentConfig.userCount = userCount;
    return true;
}

// ========== CONFIGURAÇÃO ==========
function saveConfig() {
    saveThresholds();
    
    // Salvar no localStorage
    localStorage.setItem('k6TestConfig', JSON.stringify(currentConfig));
    
    alert('✅ Configuração salva com sucesso!');
    updateCurrentConfigDisplay();
}

function resetConfig() {
    if (confirm('Tem certeza que deseja resetar a configuração?')) {
        localStorage.removeItem('k6TestConfig');
        location.reload();
    }
}

function updateCurrentConfigDisplay() {
    const configDiv = document.getElementById('currentConfig');
    
    const totalVUs = Math.max(...currentConfig.stages.map(s => s.target));
    const totalDuration = currentConfig.stages.reduce((acc, s) => {
        return acc + parseDuration(s.duration);
    }, 0);
    
    const isApi = currentConfig.scriptType === 'api';
    configDiv.innerHTML = `
        <p><strong>Script:</strong> ${isApi ? '🔌 API (Upload → Signatário → Envio)' : '🌐 Web (Login → Upload → Logout)'}</p>
        <p><strong>Tipo:</strong> ${currentConfig.testType}</p>
        <p><strong>VUs Máximo:</strong> ${totalVUs}</p>
        <p><strong>Duração Total:</strong> ${formatDuration(totalDuration)}</p>
        <p><strong>Stages:</strong> ${currentConfig.stages.length}</p>
        ${!isApi ? `
        <p><strong>CSV Usuários:</strong> ${currentConfig.csvPath ? '✅ Carregado' : '❌ Não carregado'}</p>
        <p><strong>Arquivo Teste:</strong> ${currentConfig.testFilePath ? `✅ ${currentConfig.testFileName}` : '❌ Não carregado (usará padrão)'}</p>
        ` : '<p><em>Credenciais configuradas em api-config.js</em></p>'}
    `;
}

function parseDuration(duration) {
    const match = duration.match(/(\d+)([smh])/);
    if (!match) return 0;
    
    const value = parseInt(match[1]);
    const unit = match[2];
    
    const multipliers = { s: 1, m: 60, h: 3600 };
    return value * multipliers[unit];
}

function formatDuration(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    
    const parts = [];
    if (hours > 0) parts.push(`${hours}h`);
    if (minutes > 0) parts.push(`${minutes}m`);
    if (secs > 0) parts.push(`${secs}s`);
    
    return parts.join(' ') || '0s';
}

// ========== EXECUÇÃO DO TESTE ==========
async function startTest() {
    saveThresholds();
    
    // Validar quantidade de usuários se CSV foi carregado
    if (currentConfig.csvPath && !validateUserCount()) {
        showError('Por favor, corrija a quantidade de usuários antes de iniciar o teste');
        return;
    }
    
    // Avisar se não há CSV ou arquivo carregado
    if (!currentConfig.csvPath) {
        if (!confirm('⚠️ Nenhum CSV de usuários carregado.\nSerá usado o usuário padrão do config.js.\n\nDeseja continuar?')) {
            return;
        }
    }
    
    if (!currentConfig.testFilePath) {
        if (!confirm('⚠️ Nenhum arquivo de teste carregado.\nSerá usado o arquivo padrão do config.js.\n\nDeseja continuar?')) {
            return;
        }
    }
    
    // Calcular VUs e duração do config atual
    const maxVUs = Math.max(...currentConfig.stages.map(s => s.target));
    const totalSeconds = currentConfig.stages.reduce((acc, s) => acc + parseDuration(s.duration), 0);
    
    const payload = {
        ...currentConfig,
        vus: maxVUs,
        duration: `${totalSeconds}s`
    };
    
    try {
        const response = await fetch('/api/start-test', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        
        const data = await response.json();
        
        if (data.success) {
            updateTestStatus(true);
            addLog('✅ Teste iniciado com sucesso!', 'success');
        } else {
            showError('Erro ao iniciar teste: ' + data.error);
        }
    } catch (error) {
        showError('Erro ao conectar com servidor: ' + error.message);
    }
}

async function stopTest() {
    if (!confirm('Tem certeza que deseja parar o teste?')) return;
    
    try {
        const response = await fetch('/api/stop-test', {
            method: 'POST'
        });
        
        const data = await response.json();
        
        if (data.success) {
            updateTestStatus(false);
            addLog('⚠️ Teste interrompido', 'warning');
        }
    } catch (error) {
        showError('Erro ao parar teste: ' + error.message);
    }
}

async function checkTestStatus() {
    try {
        const response = await fetch('/api/test-status');
        const data = await response.json();
        
        updateTestStatus(data.running);
    } catch (error) {
        console.error('Erro ao verificar status:', error);
    }
}

function updateTestStatus(running) {
    const statusBadge = document.getElementById('statusBadge');
    const btnStart = document.getElementById('btnStart');
    const btnStop = document.getElementById('btnStop');
    
    if (running) {
        statusBadge.classList.add('running');
        statusBadge.querySelector('.status-text').textContent = 'Teste em Execução';
        btnStart.disabled = true;
        btnStop.disabled = false;
    } else {
        statusBadge.classList.remove('running');
        statusBadge.querySelector('.status-text').textContent = 'Pronto';
        btnStart.disabled = false;
        btnStop.disabled = true;
    }
}

// ========== WEBSOCKET (LOGS) ==========
function connectWebSocket() {
    // Usa o mesmo host que a página está sendo servida
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsHost = window.location.hostname;
    const wsPort = '4001';
    ws = new WebSocket(`${wsProtocol}//${wsHost}:${wsPort}`);
    
    ws.onopen = () => {
        console.log('WebSocket conectado');
        addLog('🔌 Conectado ao servidor de logs', 'info');
    };
    
    ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        addLog(data.message, data.type);
    };
    
    ws.onerror = (error) => {
        console.error('Erro WebSocket:', error);
        addLog('❌ Erro na conexão WebSocket', 'error');
    };
    
    ws.onclose = () => {
        console.log('WebSocket desconectado');
        addLog('🔌 Desconectado do servidor', 'warning');
        
        // Tentar reconectar após 5s
        setTimeout(connectWebSocket, 5000);
    };
}

function addLog(message, type = 'info') {
    const logsContent = document.getElementById('logsContent');
    const logLine = document.createElement('div');
    logLine.className = `log-line ${type}`;
    
    const timestamp = new Date().toLocaleTimeString('pt-BR');
    logLine.textContent = `[${timestamp}] ${message}`;
    
    logsContent.appendChild(logLine);
    logsContent.scrollTop = logsContent.scrollHeight;
}

function clearLogs() {
    document.getElementById('logsContent').innerHTML = '';
}

// ========== GRAFANA ==========
function refreshGrafana() {
    const iframe = document.getElementById('grafanaFrame');
    iframe.src = iframe.src;
}

// ========== UTILS ==========
function showError(message) {
    alert('❌ ' + message);
    addLog(message, 'error');
}

// Inicializar display da configuração
updateCurrentConfigDisplay();

