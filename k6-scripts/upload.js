import http from 'k6/http';
import { check } from 'k6';
import { urlupload, cofreuuid, host_header } from './config.js';
import encoding from 'k6/encoding';
import { arquivoTeste } from './arquivo-teste-data.js';

// Decodifica o arquivo base64 uma única vez no contexto init (por VU).
// O arquivo-teste-data.js é gerado pelo server.js antes de cada execução:
// - Se o usuário fez upload de um arquivo no frontend → usa esse arquivo
// - Caso contrário → server.js escreve o arquivo padrão do config.js
const fileData = encoding.b64decode(arquivoTeste.base64, 's');
const fileName = arquivoTeste.nome;
const fileMimeType = arquivoTeste.tipo;

console.log(`✅ Usando arquivo para teste: ${fileName}`);
/**
 * Executa a requisição de upload de arquivo (multipart/form-data),
 * incluindo os IDs do cofre no payload da requisição.
 * @returns {object} - Objeto de resposta da requisição HTTP.
 */
export function uploadFile(token, usuario = null) {
    // Se foi passado um objeto usuario com uuid_cofre, usa ele. Senão usa o padrão
    const uuidCofre = (usuario && usuario.uuid_cofre) ? usuario.uuid_cofre : cofreuuid;
    
    // ⬇️ 2. Monta o Payload MULTIPART/FORM-DATA
    // O k6 usa o objeto formData para criar o corpo da requisição
    const formData = {
       
        
        // ⬇️ Campos adicionais (ID e UUID do cofre)
        'csrf_d4sign':token,
        'uuid-cofre': uuidCofre, // Usa o UUID do usuário atual ou padrão
        'uuid-pasta':'',
        //'id_cofre': cofreid, // Use o nome exato do campo que o backend espera
        // Campo do arquivo: http.file(dados_binarios, nome_arquivo, tipo_mime)
        // **IMPORTANTE:** O primeiro campo ('arquivo') deve ser o nome exato do campo no formulário HTML/requisição.
        'arquivo': http.file(fileData, fileName, fileMimeType), 
        
     
        
        // Adicione outros campos necessários aqui (e.g., nome do documento, token, etc.)
    };

    const params = {
        headers: {
            'Host': host_header,
            // O Content-Type será automaticamente definido pelo k6 como multipart/form-data
        },
        tags: { name: 'Upload de Arquivo no Cofre' } // Tag para métricas
    };

    console.log(`INFO[${__VU}]: Iniciando Upload para: ${urlupload}`);

    const res = http.post(urlupload, formData, params);
    
    // 3. Verifica o sucesso do upload
    check(res, {
        'Upload Bem Sucedido (Status 200/201)': (r) => r.status === 200 || r.status === 201,
       // 'Resposta não vazia': (r) => r.body.length > 0,
    });
    
    console.log(`Upload POST -> Status: ${res.status} | Body: ${res.body ? res.body.substring(0, 200) : 'NULO'}`);

    return res;
}