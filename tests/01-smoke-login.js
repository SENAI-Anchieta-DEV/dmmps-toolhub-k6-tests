import { sleep } from 'k6';
import http from 'k6/http';
import { BASE_URL } from '../config/environments.js';
import { checkJsonResponse, checkMaxDuration } from '../helpers/checks.js';

export const options = {
    vus: 1,
    duration: '5s',
};

export default function () {
    const url = `${BASE_URL}/auth/login`; 
    
    const payload = JSON.stringify({
        email: 'admin@toolhub.com',
        senha: 'senha123' 
    });

    const params = {
        headers: {
            'Content-Type': 'application/json',
        },
    };

    const resposta = http.post(url, payload, params);

    checkJsonResponse(resposta, 200, 'Smoke Login');
    checkMaxDuration(resposta, 600, 'Smoke Login');
    sleep(1);
}