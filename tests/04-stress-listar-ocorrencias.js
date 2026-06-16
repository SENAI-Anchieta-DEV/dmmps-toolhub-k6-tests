import { sleep } from 'k6';
import http from 'k6/http';
import { BASE_URL } from '../config/environments.js';
import { obterTokenJWT } from '../helpers/auth.js';
import { checkJsonResponse, checkMaxDuration } from '../helpers/checks.js';

export const options = {
    stages: [
        { duration: '5s', target: 10 },  // Sobe rápido para 10 usuários
        { duration: '10s', target: 20 }, // Força a API ao limite com 20 usuários juntos!
        { duration: '5s', target: 0 },   // Desce a carga
    ],
};

export default function () {
    const token = obterTokenJWT();
    if (token) {
        const params = {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
            },
        };
        const res = http.get(`${BASE_URL}/ocorrencias`, params);
        
        checkJsonResponse(res, 200, 'Stress Listar Ocorrências');
        checkMaxDuration(res, 500, 'Stress Listar Ocorrências'); // Tolerância de 500ms para o estresse
    }
    sleep(1);
}