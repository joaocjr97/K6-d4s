//Importações necessárias
import http from 'k6/http';
import { check } from 'k6';
import { urlbase} from './config.js';

//const ambiente = 'stage';
//export const urlbase = `https://${ambiente}.d4sign.com.br`;
//export const host_header = `${ambiente}.d4sign.com.br`

// Chamando a URL completa
//export const BASE_URL= 'https://stage.d4sign.com.br';
const PAG_INICIAL =`${urlbase}/login`;


//Extrair e retornar o token CSRF
export function getCsrfToken(){
    const res = http.get(PAG_INICIAL); //Faz a requisição GET para obter o HTML da página de login.
    console.log(`GET ${PAG_INICIAL} -> status ${res.status}`);

        if(!res || !res.body){
        console.error('Resposta inválida ao acessar a página inicial');
        return;

    }
    //Usa a Expressão Regular (Regex) para procurar no corpo da resposta (res.body) 
    // por um campo input que tenha o atributo value e o atributo name="csrf_d4sign", capturando o valor.
    const match = res.body.match(/value=['"](.+?)['"][^>]+name=['"]csrf_d4sign['"]/i); 

        if (match && match[1]){//Se a Regex encontrar uma correspondência, match[1] contém o token. A função o retorna para o chamador.
            const token = match[1];
            console.log(`Token Extraído: ${token}`);
            return token;
        }
        else {//Se o token não for encontrado, a função imprime um aviso e retorna null, indicando que o teste deve ser abortado.
           console.warn('Token não encontrado na página de login');
           console.log('Início da resposta:', res.body.substring(0,500));
           return null;
        }       
        
        
        
       
}