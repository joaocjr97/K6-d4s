// Credenciais e configurações da API D4Sign
// IMPORTANTE: Não commitar este arquivo — contém chaves sensíveis

export const API_CONFIG = {
    baseUrl: 'https://secure.d4sign.com.br/api/v1',
    tokenAPI: 'live_edbbbe82a765d29e08d33066fca8187d4d33af4ae5069f63f2532a33e157a3cc',
    cryptKey: 'live_crypt_986BQliUIFNKCO2ZlDCubKHZkIapJpTA',

    // UUID do cofre onde os documentos serão enviados
    uuidSafe: '27431c09-bf98-418b-8727-1abfabae28c9',

    // Signatário adicionado em cada documento enviado
    signatario: {
        email: 'joao.carlos@d4sign.com.br',
        act: 1,
        foreign: 0,
        certificadoicpbr: 0,
        assinatura_presencial: 0,
        docauth: 0,
        docauthandselfie: 0,
        embed_methodauth: '',
        embed_smsnumber: '',
        upload_allow: 0,
        upload_obs: '',
        whatsapp_number: '',
    },
};
