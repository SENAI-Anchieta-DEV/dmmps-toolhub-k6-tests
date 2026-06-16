import http from 'k6/http';
import { BASE_URL } from '../config/environments.js'; // 🟢 Mude de ./ para ../ aqui também!

export function obterTokenJWT() {
    const url = `${BASE_URL}/auth/login`; 
    
    const payload = JSON.stringify({
        email: 'admin@toolhub.com', // 🟢 Atualizado para o seu usuário Administrador
        senha: 'senha123'
    });

    const params = {
        headers: {
            'Content-Type': 'application/json',
        },
    };

    const response = http.post(url, payload, params);

    if (response.status === 200) {
        return response.json('token'); 
    }

    console.error(`Erro na autenticação do Admin. Status recebido: ${response.status}`);
    return null;
}