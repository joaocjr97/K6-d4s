//Importações necessárias
import http from 'k6/http';
import { urlbase } from './config.js';

const PAG_INICIAL = `${urlbase}/login`;

//Extrair e retornar o token CSRF
export function getCsrfToken(){
    const res = http.get(PAG_INICIAL);
    console.log(`GET ${PAG_INICIAL} -> status ${res.status}`);

    if (!res || !res.body) {
        console.error('Resposta inválida ao acessar a página inicial');
        return null;
    }

    // Localiza o input csrf_d4sign independente da ordem dos atributos no HTML
    const inputMatch = res.body.match(/<input[^>]+name=['"]csrf_d4sign['"][^>]*>/i);
    const valueMatch = inputMatch ? inputMatch[0].match(/value=['"](.+?)['"]/i) : null;

    if (valueMatch && valueMatch[1]) {
        const token = valueMatch[1];
        console.log(`Token Extraído: ${token}`);
        return token;
    } else {
        console.warn('Token não encontrado na página de login');
        console.log('Início da resposta:', res.body.substring(0, 500));
        return null;
    }
}