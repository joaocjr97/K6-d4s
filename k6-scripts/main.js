// main.js

import { check, sleep, group } from 'k6';
import { Trend } from 'k6/metrics';
import { login } from './login.js';
import { getCsrfToken } from './pegarToken.js';
import { uploadFile } from './upload.js';
import { logout } from './logout.js';
import { options } from './options.js';
import { user } from './config.js';

// ========== EXPORTAR OPÇÕES DE TESTE ==========
export { options };

// ========== MÉTRICAS CUSTOMIZADAS ==========
const loginDuration = new Trend('login_duration');
const uploadDuration = new Trend('upload_duration');
const logoutDuration = new Trend('logout_duration');

// ========== FUNÇÃO PRINCIPAL DO TESTE ==========
export default function () {
    // Todos os VUs utilizam o mesmo usuário e cofre definidos em config.js
    console.log(`[VU ${__VU}] Executando como: ${user.usuario}`);
    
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
                const resLogin = login(user, token);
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
                    const resUpload = uploadFile(token, user);
                    const durationUpload = Date.now() - startUpload;
                    
                    const uploadSuccess = check(resUpload, {
                        'Upload com Status < 400': (r) => r.status < 400,
                        'Upload retornou resposta': (r) => r.body != null && r.body.length > 0
                    });

                    if (!uploadSuccess) {
                        console.error(`❌ Falha no upload. Status: ${resUpload ? resUpload.status : 'null'}`);
                        console.error(`Corpo da resposta (DEBUG): ${resUpload && resUpload.body ? resUpload.body.substring(0, 500) : 'BODY NULO/VAZIO'}`);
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

                        if (!resLogout || resLogout.status >= 400) {
                            console.error(`❌ Logout Falhou. Status: ${resLogout ? resLogout.status : 'null'}`);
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
    console.log(`📊 Ambiente: ${__ENV.AMBIENTE || 'homol'}`);
    console.log(`👥 VUs: ${__ENV.VUS || 'conforme options.js'}`);
    return { startTime: Date.now() };
}

// ========== FUNÇÃO DE TEARDOWN (OPCIONAL) ==========
// Executada UMA VEZ após todos os VUs terminarem
export function teardown(data) {
    const duration = (Date.now() - data.startTime) / 1000;
    console.log(`✅ Teste concluído em ${duration}s`);
}