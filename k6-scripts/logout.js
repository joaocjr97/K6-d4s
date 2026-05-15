// Importações necessárias
import http from 'k6/http';
import { check } from 'k6';
import { urlbase, host_header } from './config.js';

// URL de logout
export const urllogout = `${urlbase}/login/sair`;

/**
 * Executa o logout do usuário
 * @param {string} token - Token CSRF necessário para o logout
 * @returns {object} - Objeto de resposta da requisição HTTP
 */
export function logout(token) {
    
    if (!token) {
        console.error('Token CSRF não encontrado. Logout não pode ser feito.');
        return null;
    }
    
    // Payload do logout (se necessário enviar o token)
    const payload = `csrf_d4sign=${encodeURIComponent(token)}`;
    
    const params = {
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Host': host_header
        },
        redirects: 0, // Não segue redirecionamentos automaticamente
        tags: { name: 'Logout' } // Tag para métricas específicas
    };

    console.log(`INFO: Executando logout em ${urllogout}`);
    
    const res = http.post(urllogout, payload, params);
    
    // Verifica se o logout foi bem-sucedido
    // Geralmente retorna 302/303 (redirect) ou 200
    const logoutSuccess = check(res, {
        'Logout Bem Sucedido (Status 200 ou 302)': (r) => r.status === 200 || r.status === 302 || r.status === 303
    });
    
    if (!logoutSuccess) {
        console.error(`❌ Logout Falhou! Status: ${res.status}`);
        console.error(`Corpo da Resposta (DEBUG): ${res.body.substring(0, 500)}`);
    } else {
        console.log(`✅ Logout executado com sucesso! Status: ${res.status}`);
    }

    return res;
}

