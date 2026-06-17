/**
 * ==========================================================================================
 * TESTE 08: END-TO-END / FLUXO COMPLETO DE OCORRÊNCIAS (PERFIL: TÉCNICO)
 * ==========================================================================================
 * * ⚠️ ATENÇÃO - PRÉ-REQUISITOS PARA EXECUÇÃO:
 * Para manter a integridade das regras de negócio e a hierarquia do ToolHub, este teste 
 * simula estritamente a jornada de um TÉCNICO no sistema:
 * * 1. PERMISSÃO: O usuário em '../config/environments.js' DEVE ser um TÉCNICO cadastrado.
 * * 2. VÍNCULO DE ENTIDADE: O UUID da ferramenta em '../helpers/payloads.js' deve ser real (deve-se criar uma ferramenta e pegar seu id via postman).
 * * ==========================================================================================
 * Fluxo executado por iteração (Jornada do Técnico):
 * - Login e Autenticação JWT do Técnico
 * - Consulta ao painel "Minhas Ocorrências" para verificar seu histórico pessoal
 * - Abertura de uma nova ocorrência de manutenção vinculada a uma ferramenta do estoque
 */

import http from 'k6/http';
import { sleep } from 'k6';
import { BASE_URL } from '../config/environments.js';
import { login, authHeaders } from '../helpers/auth.js';
import { gerarNovaOcorrenciaPayload } from '../helpers/payloads.js';
import { checkJsonResponse } from '../helpers/checks.js';

export const options = {
  vus: 3,
  duration: '1m',
  thresholds: {
    http_req_failed: ['rate<0.05'], // Menos de 5% de falhas totais toleradas
    http_req_duration: ['p(95)<3000'], // Tempo total aceitável
    'http_req_duration{endpoint:listar-minhas-ocorrencias}': ['p(95)<1500'],
    'http_req_duration{endpoint:abrir-nova-ocorrencia}': ['p(95)<2500'],
  },
};

export function setup() {
  return login();
}

export default function (tokens) {
  
  // 1. FLUXO: Técnico visualiza suas próprias ocorrências abertas anteriormente
  const listarMinhasResponse = http.get(`${BASE_URL}/ocorrencias/minhas`, {
    ...authHeaders(tokens.accessToken),
    tags: {
      endpoint: 'listar-minhas-ocorrencias',
      tipo: 'fluxo-completo',
    },
  });
  checkJsonResponse(listarMinhasResponse, 200, 'Listar minhas ocorrências');

  // 2. FLUXO: Técnico abre um novo chamado de manutenção para uma ferramenta com defeito
  const payload = gerarNovaOcorrenciaPayload();
  const criarOcorrenciaResponse = http.post(`${BASE_URL}/ocorrencias`, payload, {
    ...authHeaders(tokens.accessToken),
    tags: {
      endpoint: 'abrir-nova-ocorrencia',
      tipo: 'post-json',
    },
  });
  checkJsonResponse(criarOcorrenciaResponse, 201, 'Abrir nova ocorrência');

  sleep(1); // Pausa estratégica de 1s exigida pelo padrão do prof
}