import { sleep } from 'k6';
import http from 'k6/http';
import { BASE_URL } from '../config/environments.js';
import { obterTokenJWT } from '../helpers/auth.js';
import { checkJsonResponse, checkMaxDuration } from '../helpers/checks.js';

export const options = {
    vus: 1,
    duration: '5s',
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
        
        checkJsonResponse(res, 200, 'Smoke Listar Ocorrências');
        checkMaxDuration(res, 600, 'Smoke Listar Ocorrências'); // 600ms para tolerar o primeiro carregamento do banco
    }

    sleep(1);
}