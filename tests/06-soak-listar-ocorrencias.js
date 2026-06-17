/**
 * TESTE SOAK (LONGA DURAÇÃO)
 * 
 * Objetivo:
 * Manter carga constante por muito tempo
 * para detectar problemas acumulativos.
 * 
 * O que este teste verifica:
 * - Vazamento de memória
 * - Consumo crescente de recursos
 * - Estabilidade prolongada
 * - Queda gradual de desempenho
 */
import http from 'k6/http';
import { sleep } from 'k6';
import { BASE_URL } from '../config/environments.js';
import { login, authHeaders } from '../helpers/auth.js';
import { checkJsonResponse } from '../helpers/checks.js';

export const options = {
  stages: [
    { duration: '30s', target: 10 }, // Sobe a carga para 10 usuários
    { duration: '5m', target: 10 },  // 🚀 Mantém 10 usuários por 5 minutos testando a resistência!
    { duration: '30s', target: 0 },  // Desce a carga
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],    // Menos de 1% de falhas toleradas
    http_req_duration: ['p(95)<1500'], // Respostas abaixo de 1.5 segundos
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
      tipo: 'soak',
    },
  });

  checkJsonResponse(response, 200, 'listar ocorrências');

  sleep(1); // Pausa estratégica de 1 segundo entre requisições (padrão do prof)
}