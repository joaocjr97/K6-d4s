// api-d4sign.js
// Fluxo de API: Upload de PDF → Adicionar Signatário → Enviar para Assinatura

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';
import { b64decode } from 'k6/encoding';
import { API_CONFIG } from './api-config.js';
import { arquivoTeste } from './arquivo-teste-data.js';
import { options as dashboardOptions } from './api-options.js';

// ========== OPÇÕES DO TESTE ==========
export const options = dashboardOptions;

// ========== MÉTRICAS CUSTOMIZADAS ==========
const uploadDuration      = new Trend('api_upload_duration');
const signatariosDuration = new Trend('api_signatarios_duration');
const envioDuration       = new Trend('api_envio_duration');

// Auth via query params — funciona para todos os endpoints
const authParams = `tokenAPI=${API_CONFIG.tokenAPI}&cryptKey=${API_CONFIG.cryptKey}`;

const jsonHeaders = {
    'Content-Type': 'application/json',
    Accept:         'application/json',
};

// ========== FUNÇÃO PRINCIPAL ==========
export default function () {

    // ------ ETAPA 1: UPLOAD DO PDF ------
    const fileBytes = b64decode(arquivoTeste.base64);

    const uploadStart = Date.now();
    const uploadRes = http.post(
        `${API_CONFIG.baseUrl}/documents/${API_CONFIG.uuidSafe}/upload?tokenAPI=${API_CONFIG.tokenAPI}&cryptKey=${API_CONFIG.cryptKey}`,
        { file: http.file(fileBytes, arquivoTeste.nome, arquivoTeste.tipo) },
        { tags: { operacao: 'upload' } }
    );
    uploadDuration.add(Date.now() - uploadStart);

    const uploadOk = check(uploadRes, {
        'upload: status 200':      (r) => r.status === 200,
        'upload: uuid presente':   (r) => { try { return !!r.json('uuid'); }      catch { return false; } },
        'upload: message success': (r) => { try { return r.json('message') === 'success'; } catch { return false; } },
    });

    if (!uploadOk) {
        console.error(`[VU ${__VU}] Falha no upload. Status: ${uploadRes.status} | Body: ${uploadRes.body}`);
        return;
    }

    const uuidDocumento = uploadRes.json('uuid');
    console.log(`[VU ${__VU}] Upload OK — UUID: ${uuidDocumento}`);

    sleep(1);

    // ------ ETAPA 2: ADICIONAR SIGNATÁRIO ------
    const signStart = Date.now();
    const signRes = http.post(
        `${API_CONFIG.baseUrl}/documents/${uuidDocumento}/createlist?${authParams}`,
        JSON.stringify({ signers: [API_CONFIG.signatario] }),
        { headers: jsonHeaders, tags: { operacao: 'createlist' } }
    );
    signatariosDuration.add(Date.now() - signStart);

    const signOk = check(signRes, {
        'signatarios: status 200': (r) => r.status === 200,
        'signatarios: email ok':   (r) => {
            try { return r.json().message[0].email === API_CONFIG.signatario.email; }
            catch { return false; }
        },
    });

    if (!signOk) {
        console.error(`[VU ${__VU}] Falha ao adicionar signatário. Status: ${signRes.status} | Body: ${signRes.body}`);
        return;
    }

    console.log(`[VU ${__VU}] Signatário adicionado — doc: ${uuidDocumento}`);

    sleep(1);

    // ------ ETAPA 3: ENVIAR PARA ASSINATURA ------
    const sendStart = Date.now();
    const sendRes = http.post(
        `${API_CONFIG.baseUrl}/documents/${uuidDocumento}/sendtosigner?${authParams}`,
        JSON.stringify({ skip_email: 1, workflow: 0 }),
        { headers: jsonHeaders, tags: { operacao: 'sendtosigner' } }
    );
    envioDuration.add(Date.now() - sendStart);

    check(sendRes, {
        'envio: status 200': (r) => r.status === 200,
        'envio: message ok': (r) => {
            try { return r.json('message') === 'File sent to successfully signing'; }
            catch { return false; }
        },
    });

    console.log(`[VU ${__VU}] Documento ${uuidDocumento} enviado para assinatura`);

    sleep(Math.random() * 2 + 1);
}

// ========== SETUP / TEARDOWN ==========
export function setup() {
    console.log('Iniciando teste de API D4Sign');
    console.log(`Arquivo: ${arquivoTeste.nome}`);
    console.log(`Cofre:   ${API_CONFIG.uuidSafe}`);
}

export function teardown() {
    console.log('Teste de API D4Sign concluído');
}
