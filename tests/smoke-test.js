import { check, sleep } from 'k6';
import http from 'k6/http';
import { BASE_URL } from '../config/environments.js'; // 🟢 Garanta os dois pontos (../) aqui
import { obterTokenJWT } from '../helpers/auth.js';      // 🟢 Garanta os dois pontos (../) aqui

// Configuração do Teste de Carga do K6
export const options = {
    vus: 3,         // 3 Usuários Virtuais simultâneos
    duration: '10s' // O teste vai rodar por 10 segundos
};

// 🎯 ESSA É A FUNÇÃO QUE O K6 ESTAVA SENTINDO FALTA (PRECISA TER O "export default")
export default function () {
    // 1. Executa o login e captura o Token de acesso como Admin
    const token = obterTokenJWT();

    if (token) {
        const params = {
            headers: {
                'Authorization': `Bearer ${token}`, 
                'Content-Type': 'application/json',
            },
        };

        // 2. Chamando o endpoint do seu CRUD de Ocorrências
        const resposta = http.get(`${BASE_URL}/ocorrencias`, params);

        // 3. Validação: Deu Status 200?
        check(resposta, {
            'Status é 200 (CRUD Ocorrências OK)': (r) => r.status === 200,
        });
    }

    sleep(1); // Pausa de 1 segundo entre as requisições dos robôs
}