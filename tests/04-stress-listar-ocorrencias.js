import http from 'k6/http';
import { BASE_URL } from '../config/environments.js';
import { login, authHeaders } from '../helpers/auth.js';
import { checkJsonResponse } from '../helpers/checks.js';

export const options = {
  stages: [
    { duration: '5s', target: 5 },
    { duration: '10s', target: 20 }, // Sobe para 20 usuários
    { duration: '5s', target: 0 },
  ],
};

export function setup() {
  return login();
}

export default function (tokens) {
  const response = http.get(`${BASE_URL}/ocorrencias`, {
    ...authHeaders(tokens.accessToken),
    tags: {
      endpoint: 'listar-ocorrencias',
      tipo: 'stress',
    },
  });

  checkJsonResponse(response, 200, 'Stress Listar Ocorrências');
}