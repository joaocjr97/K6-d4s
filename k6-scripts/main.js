// main.js

import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Trend } from 'k6/metrics';
import { SharedArray } from 'k6/data';
import { login } from './login.js';
import { getCsrfToken } from './pegarToken.js'; 
import { urlbase, user } from './config.js';
import { uploadFile } from './upload.js';
import { logout } from './logout.js';
import { options } from './options.js';

// ========== EXPORTAR OPÇÕES DE TESTE ==========
export { options };

// ========== CARREGAR DADOS DE USUÁRIOS ==========
// Importa os dados de usuários (gerado dinamicamente pelo servidor ou usa padrão)
import { usuarios as usuariosData } from './usuarios-data.js';

const usuarios = new SharedArray('usuarios', function() {
    return usuariosData;
});

console.log(`✅ Carregados ${usuarios.length} usuário(s) para o teste`);

// ========== MÉTRICAS CUSTOMIZADAS ==========
const loginDuration = new Trend('login_duration');
const uploadDuration = new Trend('upload_duration');
const logoutDuration = new Trend('logout_duration');

// ========== CONTADOR SEQUENCIAL DE USUÁRIOS ==========
let userIndex = 0;

// ========== FUNÇÃO PRINCIPAL DO TESTE ==========
export default function () {
    // Seleciona o próximo usuário sequencialmente (round-robin)
    const usuarioAtual = usuarios[userIndex % usuarios.length];
    userIndex++;
    
    console.log(`[VU ${__VU}] Usando usuário #${userIndex}: ${usuarioAtual.usuario}`);
    
    // Agrupa todas as requisições do fluxo completo
    group('Fluxo Completo: Login -> Upload -> Logout', () => {
        
        // 1. OBTENÇÃO DO TOKEN CSRF
        group('1. Obter Token CSRF', () => {
            const token = getCsrfToken(); 
            if (!token) {
                console.error('❌ Teste abortado: Não foi possível obter o token CSRF.');
                return;
            }
            
            // 2. LOGIN
            group('2. Login', () => {
                const startLogin = Date.now();
                const resLogin = login(usuarioAtual, token);
                const durationLogin = Date.now() - startLogin;
                
                if (!resLogin) {
                    console.error('❌ Falha no login. Abortando teste.');
                    return;
                }
                
                // Registra métrica customizada de duração do login
                loginDuration.add(durationLogin);
                console.log(`✅ Login concluído em ${durationLogin}ms`);
                
                sleep(Math.random() * 2 + 1); // Sleep aleatório entre 1-3s (mais realista)
                
                // 3. UPLOAD DE ARQUIVO
                group('3. Upload de Arquivo', () => {
                    const startUpload = Date.now();
                    const resUpload = uploadFile(token, usuarioAtual);
                    const durationUpload = Date.now() - startUpload;
                    
                    const uploadSuccess = check(resUpload, { 
                        'Upload com Status < 400': (r) => r.status < 400,
                        'Upload retornou resposta': (r) => r.body.length > 0
                    });
                    
                    if (!uploadSuccess) {
                        console.error('❌ Falha no upload. Abortando teste.');
                        return;
                    }
                    
                    // Registra métrica customizada de duração do upload
                    uploadDuration.add(durationUpload);
                    console.log(`✅ Upload concluído em ${durationUpload}ms`);
                    
                    sleep(Math.random() * 2 + 1); // Sleep aleatório entre 1-3s
                    
                    // 4. LOGOUT
                    group('4. Logout', () => {
                        const startLogout = Date.now();
                        const resLogout = logout(token);
                        const durationLogout = Date.now() - startLogout;
                        
                        if (!resLogout) {
                            console.error('❌ Erro ao executar logout.');
                            return;
                        }
                        
                        // Registra métrica customizada de duração do logout
                        logoutDuration.add(durationLogout);
                        console.log(`✅ Logout concluído em ${durationLogout}ms`);
                        
                        sleep(Math.random() * 2 + 1); // Sleep aleatório entre 1-3s
                    });
                });
            });
        });
    });
}

// ========== FUNÇÃO DE SETUP (OPCIONAL) ==========
// Executada UMA VEZ antes de todos os VUs iniciarem
export function setup() {
    console.log('🚀 Iniciando teste de carga...');
    console.log(`📊 Ambiente: ${__ENV.AMBIENTE || 'hotfix'}`);
    console.log(`👥 VUs: ${__ENV.VUS || 'conforme options.js'}`);
    return { startTime: Date.now() };
}

// ========== FUNÇÃO DE TEARDOWN (OPCIONAL) ==========
// Executada UMA VEZ após todos os VUs terminarem
export function teardown(data) {
    const duration = (Date.now() - data.startTime) / 1000;
    console.log(`✅ Teste concluído em ${duration}s`);
}