
/**
 * ============================================================
 *  DMMPS ToolHub — Script de Teste de Carga com k6
 *  Projeto: Gerenciador de Ferramentas (SENAI Anchieta)
 *
 *  Estrutura de jornadas simuladas:
 *   1. ADMIN   → Login → Cadastrar ferramenta → Listar ferramentas → Atualizar ferramenta → Deletar ferramenta
 *   2. TECNICO → Login → Listar ferramentas → Check-out → Devolver ferramenta (BOM_ESTADO)
 *   3. ALMOXARIFE → Login → Listar empréstimos → Abrir ocorrência → Resolver ocorrência
 *
 *  Cada VU sorteia aleatoriamente uma das três jornadas,
 *  simulando o mix real de perfis do sistema.
 *
 *  Como executar:
 *    # Ambiente local (padrão):
 *    k6 run load-test.js
 *
 *    # Passando a URL base como variável de ambiente:
 *    k6 run -e BASE_URL=http://localhost:8080 load-test.js
 *
 *    # Apontando para homologação na Render:
 *    k6 run -e BASE_URL=https://dmmps-gerenciador-api.onrender.com load-test.js
 *
 *    # Gerando relatório HTML (requer k6-reporter):
 *    k6 run --out json=resultado.json load-test.js
 * ============================================================
 */

import http from "k6/http";
import { check, group, sleep } from "k6";
import { Rate, Trend } from "k6/metrics";

// ============================================================
//  CONFIGURAÇÃO GLOBAL
// ============================================================

// URL base lida da variável de ambiente; fallback para local
const BASE_URL = __ENV.BASE_URL || "http://localhost:8080";

// Credenciais dos três perfis existentes no DatabaseSeeder / banco de testes.
// Em ambiente real, considere criar usuários dedicados para carga
// e passar as credenciais via variáveis de ambiente também.
const CREDENTIALS = {
    admin: {
        email: __ENV.ADMIN_EMAIL || "admin@toolhub.com",
        senha: __ENV.ADMIN_SENHA || "senha123",
    },
    tecnico: {
        email: __ENV.TECNICO_EMAIL || "tecnico@toolhub.com",
        senha: __ENV.TECNICO_SENHA || "senha123",
    },
    almoxarife: {
        email: __ENV.ALMOXARIFE_EMAIL || "almoxarife@toolhub.com",
        senha: __ENV.ALMOXARIFE_SENHA || "senha123",
    },
};

// ============================================================
//  MÉTRICAS CUSTOMIZADAS
//  Além das métricas nativas do k6, criamos contadores por
//  jornada para facilitar a análise pós-teste.
// ============================================================
const erroLoginRate = new Rate("errors_login");
const erroAdminRate = new Rate("errors_fluxo_admin");
const erroTecnicoRate = new Rate("errors_fluxo_tecnico");
const erroAlmoxarifeRate = new Rate("errors_fluxo_almoxarife");

const duracaoCheckout = new Trend("duracao_checkout_ms", true);
const duracaoCheckin = new Trend("duracao_checkin_ms", true);
const duracaoCadastroFerramenta = new Trend(
    "duracao_cadastro_ferramenta_ms",
    true
);

// ============================================================
//  CENÁRIO DE CARGA (Ramping VUs)
//  Fase 1 — Ramp-up:   0 → 50 VUs em 1 minuto
//  Fase 2 — Sustentação: 50 VUs por 3 minutos
//  Fase 3 — Ramp-down: 50 → 0 VUs em 1 minuto
//  Total: ~5 minutos de execução
// ============================================================
export const options = {
    scenarios: {
        jornadas_usuario: {
            executor: "ramping-vus",
            startVUs: 0,
            stages: [
                { duration: "1m", target: 50 }, // Fase 1: sobe para 50 VUs
                { duration: "3m", target: 50 }, // Fase 2: mantém 50 VUs (estressa GC e pool de conexões)
                { duration: "1m", target: 0 }, //  Fase 3: desaquece
            ],
            gracefulRampDown: "30s",
        },
    },

    // ============================================================
    //  THRESHOLDS — Critérios de sucesso/falha do teste
    //  O teste falha automaticamente se qualquer threshold for violado.
    // ============================================================
    thresholds: {
        // Taxa de erro HTTP global abaixo de 1%
        http_req_failed: ["rate<0.01"],

        // 95% de todas as requisições devem responder em menos de 400ms
        http_req_duration: ["p(95)<400"],

        // 99% das requisições devem responder em menos de 1500ms
        // (garante que outliers não são catastróficos)
        "http_req_duration{scenario:jornadas_usuario}": ["p(99)<1500"],

        // Métricas específicas das operações críticas de negócio
        duracao_checkout_ms: ["p(95)<500"],
        duracao_checkin_ms: ["p(95)<500"],
        duracao_cadastro_ferramenta_ms: ["p(95)<600"],

        // Erros por fluxo não devem ultrapassar 2%
        errors_fluxo_admin: ["rate<0.02"],
        errors_fluxo_tecnico: ["rate<0.02"],
        errors_fluxo_almoxarife: ["rate<0.02"],
    },
};

// ============================================================
//  UTILITÁRIOS
// ============================================================

/**
 * Gera um sufixo aleatório para evitar colisões de UNIQUE constraint
 * no banco (codigoPatrimonio, email, registro).
 * Ex: "PAT-1718032845123-7842"
 */
function uid() {
    return `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

/**
 * Headers padrão para requisições autenticadas.
 * O token JWT é obtido no login de cada VU.
 */
function authHeaders(token) {
    return {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
    };
}

/**
 * Realiza o login e retorna o token JWT.
 * Mapeia: POST /auth/login  →  AuthController.login()
 * Front-end React: página de Login (AuthPage / LoginForm)
 */
function realizarLogin(email, senha) {
    const payload = JSON.stringify({ email, senha });
    const res = http.post(`${BASE_URL}/auth/login`, payload, {
        headers: { "Content-Type": "application/json" },
        tags: { name: "POST /auth/login" },
    });

    const ok = check(res, {
        "login: status 200": (r) => r.status === 200,
        "login: token presente": (r) => {
            try {
                return JSON.parse(r.body).token !== undefined;
            } catch {
                return false;
            }
        },
    });

    erroLoginRate.add(!ok);

    if (!ok) {
        // Retorna null para que o VU abandone o fluxo graciosamente
        return null;
    }

    return JSON.parse(res.body).token;
}

// ============================================================
//  JORNADA 1 — ADMIN
//  Simula o fluxo de um administrador cadastrando e gerenciando ferramentas.
//  Front-end: Dashboard Admin → Tela "Ferramentas" → Formulário de Cadastro
// ============================================================
function jornadaAdmin() {
    group("Jornada Admin", () => {
        // --- Passo 1: Login ---
        const token = realizarLogin(
            CREDENTIALS.admin.email,
            CREDENTIALS.admin.senha
        );
        if (!token) return;
        sleep(0.5); // Simula tempo de renderização da página

        // --- Passo 2: Listar usuários (menu lateral do Admin carrega ao montar)
        // Mapeia: GET /api/v1/usuarios  →  UsuarioController.listar()
        // Front-end: componente de menu/sidebar que busca a lista de usuários
        group("Admin: listar usuários", () => {
            const res = http.get(`${BASE_URL}/api/v1/usuarios`, {
                headers: authHeaders(token),
                tags: { name: "GET /api/v1/usuarios" },
            });
            const ok = check(res, { "listar usuários: 200": (r) => r.status === 200 });
            erroAdminRate.add(!ok);
        });
        sleep(0.3);

        // --- Passo 3: Listar ferramentas (Dashboard principal)
        // Mapeia: GET /ferramentas  →  FerramentaController.listar()
        // Front-end: página inicial com grid/tabela de ferramentas disponíveis
        let ferramentaIdCadastrada = null;
        group("Admin: listar ferramentas", () => {
            const res = http.get(`${BASE_URL}/ferramentas`, {
                headers: authHeaders(token),
                tags: { name: "GET /ferramentas" },
            });
            const ok = check(res, {
                "listar ferramentas: 200": (r) => r.status === 200,
                "listar ferramentas: array": (r) => {
                    try {
                        return Array.isArray(JSON.parse(r.body));
                    } catch {
                        return false;
                    }
                },
            });
            erroAdminRate.add(!ok);
        });
        sleep(1); // Simula o admin lendo a lista antes de cadastrar

        // --- Passo 4: Cadastrar nova ferramenta (clicou em "Nova Ferramenta")
        // Mapeia: POST /ferramentas  →  FerramentaController.cadastrar()
        // Front-end: modal/formulário de cadastro de ferramenta (FerramentaForm)
        const id = uid();
        const novaFerramenta = JSON.stringify({
            nome: `Chave Dinamométrica k6-${id}`,
            descricao: `Ferramenta de carga gerada automaticamente pelo teste k6 — ID ${id}`,
            fabricante: "StanleyFatMax",
            codigoPatrimonio: `PAT-${id}`, // Único por execução para evitar 409
            gavetaLocalizacao: `B${Math.floor(Math.random() * 10) + 1}`,
        });

        group("Admin: cadastrar ferramenta", () => {
            const start = Date.now();
            const res = http.post(`${BASE_URL}/ferramentas`, novaFerramenta, {
                headers: authHeaders(token),
                tags: { name: "POST /ferramentas" },
            });
            duracaoCadastroFerramenta.add(Date.now() - start);

            const ok = check(res, {
                "cadastrar ferramenta: 201": (r) => r.status === 201,
                "cadastrar ferramenta: id presente": (r) => {
                    try {
                        return JSON.parse(r.body).id !== undefined;
                    } catch {
                        return false;
                    }
                },
            });
            erroAdminRate.add(!ok);

            if (ok) {
                ferramentaIdCadastrada = JSON.parse(res.body).id;
            }
        });
        sleep(0.8);

        // --- Passo 5: Atualizar a ferramenta recém-cadastrada (botão "Editar")
        // Mapeia: PUT /ferramentas/{id}  →  FerramentaController.atualizar()
        // Front-end: formulário de edição pré-populado com os dados atuais
        if (ferramentaIdCadastrada) {
            group("Admin: atualizar ferramenta", () => {
                const atualizacao = JSON.stringify({
                    nome: `Chave Dinamométrica k6-${id} (editada)`,
                    descricao: "Descrição atualizada pelo teste de carga.",
                    fabricante: "StanleyFatMax Pro",
                    codigoPatrimonio: `PAT-${id}`, // mantém o mesmo código
                    gavetaLocalizacao: "C5",
                });
                const res = http.put(
                    `${BASE_URL}/ferramentas/${ferramentaIdCadastrada}`,
                    atualizacao,
                    {
                        headers: authHeaders(token),
                        tags: { name: "PUT /ferramentas/{id}" },
                    }
                );
                const ok = check(res, {
                    "atualizar ferramenta: 200": (r) => r.status === 200,
                });
                erroAdminRate.add(!ok);
            });
            sleep(0.5);

            // --- Passo 6: Deletar a ferramenta (limpeza - botão "Excluir")
            // Mapeia: DELETE /ferramentas/{id}  →  FerramentaController.deletar()
            // Front-end: modal de confirmação de exclusão
            group("Admin: deletar ferramenta", () => {
                const res = http.del(
                    `${BASE_URL}/ferramentas/${ferramentaIdCadastrada}`,
                    null,
                    {
                        headers: authHeaders(token),
                        tags: { name: "DELETE /ferramentas/{id}" },
                    }
                );
                const ok = check(res, {
                    "deletar ferramenta: 204": (r) => r.status === 204,
                });
                erroAdminRate.add(!ok);
            });
        }

        sleep(1); // Pausa antes do próximo ciclo (think time)
    });
}

// ============================================================
//  JORNADA 2 — TÉCNICO
//  Simula o fluxo de um técnico fazendo check-out e check-in.
//  Front-end: Dashboard Técnico → "Retirar Ferramenta" → "Devolver Ferramenta"
// ============================================================
function jornadaTecnico() {
    group("Jornada Técnico", () => {
        // --- Passo 1: Login ---
        const token = realizarLogin(
            CREDENTIALS.tecnico.email,
            CREDENTIALS.tecnico.senha
        );
        if (!token) return;
        sleep(0.5);

        // --- Passo 2: Listar ferramentas disponíveis (tela "Em Uso" ou Dashboard)
        // Mapeia: GET /ferramentas  →  FerramentaController.listar()
        // Front-end: grid de ferramentas com filtro de status "DISPONIVEL"
        let ferramentasDisponiveis = [];
        group("Técnico: listar ferramentas disponíveis", () => {
            const res = http.get(`${BASE_URL}/ferramentas`, {
                headers: authHeaders(token),
                tags: { name: "GET /ferramentas" },
            });
            const ok = check(res, {
                "listar ferramentas: 200": (r) => r.status === 200,
            });
            erroTecnicoRate.add(!ok);

            if (ok) {
                try {
                    const todas = JSON.parse(res.body);
                    // Filtra localmente as disponíveis (mesmo comportamento do React)
                    ferramentasDisponiveis = todas.filter(
                        (f) => f.status === "DISPONIVEL"
                    );
                } catch (_) { }
            }
        });
        sleep(0.8); // Técnico lendo a lista na tela

        // --- Passo 3: Consultar "Meus Empréstimos" (aba lateral do técnico)
        // Mapeia: GET /emprestimos/meus  →  EmprestimosController.listarMeus()
        // Front-end: componente "MinhasFerramentas" / "Em Uso" do técnico
        group("Técnico: meus empréstimos", () => {
            const res = http.get(`${BASE_URL}/emprestimos/meus`, {
                headers: authHeaders(token),
                tags: { name: "GET /emprestimos/meus" },
            });
            const ok = check(res, {
                "meus empréstimos: 200": (r) => r.status === 200,
            });
            erroTecnicoRate.add(!ok);
        });
        sleep(0.5);

        // --- Passo 4: Check-out (Técnico clicou em "Retirar Ferramenta")
        // Mapeia: POST /emprestimos  →  EmprestimosController.realizarCheckOut()
        // Front-end: componente de scanner QR Code / seleção de ferramenta + botão "Confirmar Retirada"
        // IMPORTANTE: Só tenta o checkout se há ferramentas disponíveis.
        // Em carga alta, pode haver contenção — isso é exatamente o que queremos testar (RN01).
        let emprestimoId = null;
        if (ferramentasDisponiveis.length > 0) {
            // Escolhe uma ferramenta aleatória da lista para simular o uso do scanner QR
            const ferramentaAlvo =
                ferramentasDisponiveis[
                Math.floor(Math.random() * ferramentasDisponiveis.length)
                ];

            group("Técnico: check-out (retirada)", () => {
                const payload = JSON.stringify({ ferramentaId: ferramentaAlvo.id });
                const start = Date.now();
                const res = http.post(`${BASE_URL}/emprestimos`, payload, {
                    headers: authHeaders(token),
                    tags: { name: "POST /emprestimos" },
                });
                duracaoCheckout.add(Date.now() - start);

                // O check-out pode retornar 201 (sucesso) ou 409 (concorrência/indisponível).
                // Ambos são respostas válidas do sistema — o 409 testa a integridade concorrente (RN01).
                const ok = check(res, {
                    "check-out: 201 ou 409": (r) =>
                        r.status === 201 || r.status === 409,
                });
                erroTecnicoRate.add(!ok);

                if (res.status === 201) {
                    try {
                        emprestimoId = JSON.parse(res.body).id;
                    } catch (_) { }
                }
            });
            sleep(2); // Simula o técnico "usando" a ferramenta (think time)
        }

        // --- Passo 5: Check-in (Técnico clicou em "Devolver Ferramenta")
        // Mapeia: PATCH /emprestimos/{id}/devolucao  →  EmprestimosController.realizarCheckIn()
        // Front-end: tela "Em Uso" → botão "Devolver" → seleção do estado de conservação
        if (emprestimoId) {
            group("Técnico: check-in (devolução BOM_ESTADO)", () => {
                const payload = JSON.stringify({
                    estadoConservacao: "BOM_ESTADO",
                    // tituloOcorrencia e descricaoOcorrencia são nulos pois o estado é BOM_ESTADO
                });
                const start = Date.now();
                const res = http.patch(
                    `${BASE_URL}/emprestimos/${emprestimoId}/devolucao`,
                    payload,
                    {
                        headers: authHeaders(token),
                        tags: { name: "PATCH /emprestimos/{id}/devolucao" },
                    }
                );
                duracaoCheckin.add(Date.now() - start);

                const ok = check(res, {
                    "check-in: 200": (r) => r.status === 200,
                    "check-in: status FINALIZADO": (r) => {
                        try {
                            return JSON.parse(r.body).status === "FINALIZADO";
                        } catch {
                            return false;
                        }
                    },
                });
                erroTecnicoRate.add(!ok);
            });
        }

        // --- Passo 6: Consultar "Minhas Ocorrências" (menu lateral do técnico)
        // Mapeia: GET /ocorrencias/minhas  →  OcorrenciaController.listarMinhas()
        // Front-end: aba/tela "Minhas Ocorrências" do técnico logado
        group("Técnico: minhas ocorrências", () => {
            const res = http.get(`${BASE_URL}/ocorrencias/minhas`, {
                headers: authHeaders(token),
                tags: { name: "GET /ocorrencias/minhas" },
            });
            const ok = check(res, {
                "minhas ocorrências: 200": (r) => r.status === 200,
            });
            erroTecnicoRate.add(!ok);
        });

        sleep(1);
    });
}

// ============================================================
//  JORNADA 3 — ALMOXARIFE
//  Simula o fluxo de gestão de ocorrências e consulta de empréstimos.
//  Front-end: Dashboard Almoxarife → "Ocorrências" → Resolver / Descartar
// ============================================================
function jornadaAlmoxarife() {
    group("Jornada Almoxarife", () => {
        // --- Passo 1: Login ---
        const token = realizarLogin(
            CREDENTIALS.almoxarife.email,
            CREDENTIALS.almoxarife.senha
        );
        if (!token) return;
        sleep(0.5);

        // --- Passo 2: Listar todos os empréstimos (visão gerencial)
        // Mapeia: GET /emprestimos  →  EmprestimosController.listarTodos()
        // Front-end: tabela de histórico de movimentações (HistoricoMovimentacoes)
        group("Almoxarife: listar todos os empréstimos", () => {
            const res = http.get(`${BASE_URL}/emprestimos`, {
                headers: authHeaders(token),
                tags: { name: "GET /emprestimos" },
            });
            const ok = check(res, {
                "listar empréstimos: 200": (r) => r.status === 200,
            });
            erroAlmoxarifeRate.add(!ok);
        });
        sleep(0.5);

        // --- Passo 3: Listar todas as ocorrências (tela principal do almoxarife)
        // Mapeia: GET /ocorrencias  →  OcorrenciaController.listarTodas()
        // Front-end: painel de ocorrências pendentes (OcorrenciasPanel)
        let ocorrencias = [];
        group("Almoxarife: listar ocorrências", () => {
            const res = http.get(`${BASE_URL}/ocorrencias`, {
                headers: authHeaders(token),
                tags: { name: "GET /ocorrencias" },
            });
            const ok = check(res, {
                "listar ocorrências: 200": (r) => r.status === 200,
            });
            erroAlmoxarifeRate.add(!ok);

            if (ok) {
                try {
                    ocorrencias = JSON.parse(res.body);
                } catch (_) { }
            }
        });
        sleep(0.8);

        // --- Passo 4: Listar ferramentas (visualização do almoxarife)
        // Mapeia: GET /ferramentas  →  FerramentaController.listar()
        // Front-end: painel de status das ferramentas (FerramentasStatus)
        group("Almoxarife: listar ferramentas", () => {
            const res = http.get(`${BASE_URL}/ferramentas`, {
                headers: authHeaders(token),
                tags: { name: "GET /ferramentas" },
            });
            const ok = check(res, {
                "listar ferramentas: 200": (r) => r.status === 200,
            });
            erroAlmoxarifeRate.add(!ok);
        });
        sleep(0.5);

        // --- Passo 5: Abrir nova ocorrência para uma ferramenta em manutenção
        // Mapeia: POST /ocorrencias  →  OcorrenciaController.abrirOcorrencia()
        // Front-end: botão "Relatar Problema" em qualquer ferramenta
        // NOTA: O almoxarife também pode abrir ocorrências (hasAnyRole TECNICO, ALMOXARIFE)
        let novaOcorrenciaId = null;
        group("Almoxarife: abrir ocorrência", () => {
            // Primeiro, precisamos de uma ferramenta para referenciar.
            // Em ambiente de carga, usamos GET /ferramentas e pegamos a primeira disponível.
            const resFerr = http.get(`${BASE_URL}/ferramentas`, {
                headers: authHeaders(token),
                tags: { name: "GET /ferramentas (pre-ocorrencia)" },
            });

            let ferramentaId = null;
            if (resFerr.status === 200) {
                try {
                    const lista = JSON.parse(resFerr.body);
                    // Pega qualquer ferramenta que não seja DESCARTADA para abrir ocorrência
                    const candidata = lista.find(
                        (f) => f.status !== "DESCARTADA"
                    );
                    if (candidata) ferramentaId = candidata.id;
                } catch (_) { }
            }

            if (ferramentaId) {
                const id = uid();
                const payload = JSON.stringify({
                    ferramentaId,
                    titulo: `Problema detectado k6-${id}`,
                    descricao: `Falha identificada durante inspeção de rotina. Ref: k6-${id}`,
                });

                const res = http.post(`${BASE_URL}/ocorrencias`, payload, {
                    headers: authHeaders(token),
                    tags: { name: "POST /ocorrencias" },
                });

                // 201 = criada, 409/404 = concorrência legítima (ferramenta foi deletada ou indisponível)
                const ok = check(res, {
                    "abrir ocorrência: 201 ou 404": (r) =>
                        r.status === 201 || r.status === 404,
                });
                erroAlmoxarifeRate.add(!ok);

                if (res.status === 201) {
                    try {
                        novaOcorrenciaId = JSON.parse(res.body).id;
                    } catch (_) { }
                }
            }
        });
        sleep(1);

        // --- Passo 6: Resolver a ocorrência que acabou de abrir (RESOLVIDA)
        // Mapeia: PATCH /ocorrencias/{id}/status  →  OcorrenciaController.atualizarStatus()
        // Front-end: botão "Resolver" no card de ocorrência (OcorrenciaCard → modal de status)
        if (novaOcorrenciaId) {
            group("Almoxarife: resolver ocorrência", () => {
                const payload = JSON.stringify({
                    statusOcorrencia: "RESOLVIDA",
                    // justificativaDescarte é null pois é RESOLVIDA (só obrigatória em DESCARTADA — RN06)
                });

                const res = http.patch(
                    `${BASE_URL}/ocorrencias/${novaOcorrenciaId}/status`,
                    payload,
                    {
                        headers: authHeaders(token),
                        tags: { name: "PATCH /ocorrencias/{id}/status" },
                    }
                );

                const ok = check(res, {
                    "resolver ocorrência: 200": (r) => r.status === 200,
                    "resolver ocorrência: status RESOLVIDA": (r) => {
                        try {
                            return JSON.parse(r.body).statusOcorrencia === "RESOLVIDA";
                        } catch {
                            return false;
                        }
                    },
                });
                erroAlmoxarifeRate.add(!ok);
            });
        } else if (ocorrencias.length > 0) {
            // Se não criou uma nova, busca o histórico de uma ferramenta já com ocorrências
            // Mapeia: GET /ocorrencias/ferramenta/{id}  →  OcorrenciaController.listarPorFerramenta()
            // Front-end: tela de detalhe da ferramenta (FerramentaDetalhe → aba "Histórico")
            const ocorrenciaAleatoria =
                ocorrencias[Math.floor(Math.random() * ocorrencias.length)];

            group("Almoxarife: histórico ocorrências por ferramenta", () => {
                const res = http.get(
                    `${BASE_URL}/ocorrencias/ferramenta/${ocorrenciaAleatoria.ferramentaId}`,
                    {
                        headers: authHeaders(token),
                        tags: { name: "GET /ocorrencias/ferramenta/{id}" },
                    }
                );
                const ok = check(res, {
                    "histórico ocorrências: 200": (r) => r.status === 200,
                });
                erroAlmoxarifeRate.add(!ok);
            });
        }

        sleep(1);
    });
}

// ============================================================
//  FUNÇÃO PRINCIPAL — executada por cada VU em cada iteração
//  Sorteia aleatoriamente uma das 3 jornadas para simular o
//  mix real de usuários do sistema.
// ============================================================
export default function () {
    // Distribuição de probabilidade baseada no perfil de uso esperado:
    // 20% Admin | 60% Técnico | 20% Almoxarife
    const sorteio = Math.random();

    if (sorteio < 0.20) {
        jornadaAdmin();
    } else if (sorteio < 0.80) {
        jornadaTecnico();
    } else {
        jornadaAlmoxarife();
    }
}

// ============================================================
//  SETUP — executado UMA VEZ antes de todas as iterações
//  Valida se a API está online antes de começar o teste.
// ============================================================
export function setup() {
    console.log(`\n🚀 Iniciando teste de carga DMMPS ToolHub`);
    console.log(`📡 BASE_URL: ${BASE_URL}`);
    console.log(`\nVerificando disponibilidade da API...`);

    const res = http.get(`${BASE_URL}/v3/api-docs`, {
        timeout: "10s",
    });

    if (res.status !== 200) {
        console.error(
            `❌ API não está respondendo em ${BASE_URL}. Status: ${res.status}`
        );
        // Em k6, não podemos lançar exceção no setup para abortar; logamos o aviso.
    } else {
        console.log(`✅ API online e respondendo.\n`);
    }
}

// ============================================================
//  TEARDOWN — executado UMA VEZ após todas as iterações
// ============================================================
export function teardown(data) {
    console.log(`\n✅ Teste de carga concluído.`);
    console.log(
        `📊 Verifique os resultados no terminal e no relatório gerado (se --out json foi usado).`
    );
}