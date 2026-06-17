/**
 * ==========================================================================================
 * TESTE 07: ABERTURA DE OCORRÊNCIA (POST /ocorrencias - RF14)
 * ==========================================================================================
 * * ⚠️ ATENÇÃO - PRÉ-REQUISITOS PARA EXECUÇÃO:
 * Para que este teste funcione sem erros (Status 403 ou 404), o banco de dados local
 * precisa conter a massa de dados correta devido às regras de negócio do Spring Security:
 * * 1. PERMISSÃO (Erro 403): O endpoint exige a Role 'TECNICO' ou 'ALMOXARIFE'.
 * -> Cadastre um usuário com perfil TECNICO via Frontend/Postman e configure suas 
 * credenciais no arquivo '../config/environments.js' (DEFAULT_EMAIL e DEFAULT_PASSWORD).
 * * 2. VÍNCULO DE ENTIDADE (Erro 404): A ocorrência precisa obrigatoriamente de uma ferramenta válida.
 * -> Cadastre uma ferramenta no sistema, copie seu UUID gerado e substitua na propriedade 
 * 'ferramentaId' dentro do arquivo '../helpers/payloads.js' na função 'gerarNovaOcorrenciaPayload'.
 * * ==========================================================================================
 * O que este teste verifica:
 * - Resiliência do endpoint POST sob carga de gravação de dados.
 * - Geração dinâmica de títulos para evitar concorrência ou travas de banco.
 * - Persistência correta retornando o Status HTTP 201 (Created).
 */


import http from 'k6/http';
import { BASE_URL } from '../config/environments.js';
import { login, authHeaders } from '../helpers/auth.js';
import { gerarNovaOcorrenciaPayload } from '../helpers/payloads.js'; 
import { checkJsonResponse } from '../helpers/checks.js';

export const options = {
  vus: 2,
  duration: '30s',
  thresholds: {
    http_req_failed: ['rate<0.05'],    // Menos de 5% de falhas toleradas
    http_req_duration: ['p(95)<2000'], // Respostas de escrita abaixo de 2 segundos
  },
};

// Autentica o usuário uma única vez antes de disparar o tráfego
export function setup() {
  return login();
}

export default function (tokens) {
  // 2. Pega o payload que já vem pronto como string do seu helper
  const payload = gerarNovaOcorrenciaPayload();

  // 3. Dispara o POST enviando o JSON com os headers de autenticação
    // Dispara o POST enviando o JSON com os headers de autenticação
  const response = http.post(`${BASE_URL}/ocorrencias`, payload, {
    ...authHeaders(tokens.accessToken),
    tags: {
      endpoint: 'abrir-ocorrencia',
      tipo: 'post-json',
    },
  });

  // ADICIONE ESSA LINHA PARA PEGAR O CODIGO DO ERRO:
  if (response.status !== 201) {
    console.log(`❌ Erro detectado! Status: ${response.status} | Resposta do Banco: ${response.body}`);
  }

  checkJsonResponse(response, 201, 'abrir ocorrência');
}