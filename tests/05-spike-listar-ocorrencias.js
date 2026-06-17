/**
 * TESTE DE SPIKE
 * * Objetivo:
 * Simular um pico repentino de acessos.
 * * O que este teste verifica:
 * - Reação da aplicação a explosões de tráfego
 * - Recuperação após pico
 * - Escalabilidade
 * - Estabilidade em acessos repentinos
 */
import http from 'k6/http';
import { BASE_URL } from '../config/environments.js';
import { login, authHeaders } from '../helpers/auth.js';
import { checkJsonResponse } from '../helpers/checks.js';

export const options = {
  stages: [
    { duration: '10s', target: 5 },
    { duration: '10s', target: 50 },  // Salto para o pico de 50 usuários virtuais
    { duration: '20s', target: 50 },  // Segura o bombardeio do pico
    { duration: '10s', target: 5 },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.10'],    // Menos de 10% de falhas
    http_req_duration: ['p(95)<5000'], // 95% das requisições abaixo de 5 segundos
  },
};

// Faz o login uma única vez antes do teste começar
export function setup() {
  return login();
}

export default function (tokens) {
  // Bate no seu endpoint de ocorrências usando as funções de autenticação do prof
  const response = http.get(`${BASE_URL}/ocorrencias`, {
    ...authHeaders(tokens.accessToken),
    tags: {
      endpoint: 'listar-ocorrencias',
      tipo: 'spike',
    },
  });

  // Validação oficial do professor
  checkJsonResponse(response, 200, 'listar ocorrências');
}