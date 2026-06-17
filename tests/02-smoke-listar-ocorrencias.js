/**
 * TESTE SMOKE - LISTAR OCORRÊNCIAS (VISÃO ALMOXARIFE/ADMIN)
 */
import http from 'k6/http';
import { sleep } from 'k6';
import { BASE_URL } from '../config/environments.js';
import { login, authHeaders } from '../helpers/auth.js';
import { checkJsonResponse } from '../helpers/checks.js';

export const options = {
  vus: 1,
  duration: '5s',
};

// 1. Gera o token do usuário configurado no environments.js
export function setup() {
  return login();
}

export default function (tokens) {
  // 2. Bate no endpoint global de listagem
  const response = http.get(`${BASE_URL}/ocorrencias`, {
    ...authHeaders(tokens.accessToken),
    tags: {
      endpoint: 'listar-ocorrencias',
      tipo: 'smoke',
    },
  });

  checkJsonResponse(response, 200, 'Smoke Listar Ocorrências');

  sleep(1);
}