import http from 'k6/http';
import { BASE_URL, DEFAULT_EMAIL, DEFAULT_PASSWORD } from '../config/environments.js';

/**
 * Realiza o login na API e retorna o token de acesso
 */
export function login() {
    const payload = JSON.stringify({
        email: __ENV.ADMIN_EMAIL || DEFAULT_EMAIL,
        senha: __ENV.ADMIN_PASSWORD || DEFAULT_PASSWORD
    });

    const params = {
        headers: {
            'Content-Type': 'application/json',
        },
    };

    const res = http.post(`${BASE_URL}/auth/login`, payload, params);

    // Se o login der certo, extrai o token do JSON de resposta
    if (res.status === 200) {
        const body = JSON.parse(res.body);
        return {
            accessToken: body.token 
        };
    }

    console.error(`❌ Falha no login do Setup. Status: ${res.status}`);
    return { accessToken: null };
}


export function authHeaders(token) {
    return {
        headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
        },
    };
}
export { login as obterTokenJWT };