import { sleep } from 'k6';
import http from 'k6/http';
import { BASE_URL } from '../config/environments.js';
import { obterTokenJWT } from '../helpers/auth.js';
import { checkJsonResponse, checkMaxDuration } from '../helpers/checks.js';

export const options = {
    stages: [
        { duration: '5s', target: 5 },  // Sobe em rampa até 5 usuários simultâneos
        { duration: '10s', target: 5 }, // Mantém os 5 usuários forçando o sistema por 10s
        { duration: '5s', target: 0 },  // Desce suavemente a carga para 0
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
        
        checkJsonResponse(res, 200, 'Load Listar Ocorrências');
        checkMaxDuration(res, 400, 'Load Listar Ocorrências'); 
    }

    sleep(1);
}