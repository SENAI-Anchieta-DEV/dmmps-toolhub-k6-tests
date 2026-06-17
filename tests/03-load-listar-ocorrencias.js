/**
 * TESTE LOAD - LISTAR OCORRÊNCIAS (VISÃO ALMOXARIFE/ADMIN)
 */
import http from 'k6/http';
import { sleep } from 'k6';
import { BASE_URL } from '../config/environments.js';
import { login, authHeaders } from '../helpers/auth.js';
import { checkJsonResponse } from '../helpers/checks.js';

export const options = {
  stages: [
    { duration: '5s', target: 5 },  // Sobe para 5 usuários virtuais
    { duration: '10s', target: 5 }, // Mantém 5 usuários estáveis
    { duration: '5s', target: 0 },  // Desce para 0 usuários
  ],
  thresholds: {
    http_req_failed: ['rate<0.05'],    // Menos de 5% de falhas
    http_req_duration: ['p(95)<2000'], // Respostas abaixo de 2 segundos
  },
};

export function setup() {
  return login();
}

export default function (tokens) {
  const response = http.get(`${BASE_URL}/ocorrencias`, {
    ...authHeaders(tokens.accessToken),
    tags: {
      endpoint: 'listar-ocorrencias',
      tipo: 'load',
    },
  });

  checkJsonResponse(response, 200, 'Load Listar Ocorrências');

  sleep(1);
}