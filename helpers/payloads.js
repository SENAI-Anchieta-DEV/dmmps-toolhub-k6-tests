export function gerarTextoUnico(prefixo = 'Ocorrência') {
  const timestamp = Date.now();
  const random = Math.floor(Math.random() * 1000);
  return `${prefixo} - ${timestamp} - ${random}`;
}

export function gerarNovaOcorrenciaPayload() {
  const tituloDinamico = gerarTextoUnico('Chave com cabo quebrado');

  return JSON.stringify({
    ferramentaId: "79b17452-ce82-4502-a651-538a4729edbd", 
    titulo: tituloDinamico,
    descricao: "O cabo está rachado e pode causar acidentes. Gerado automaticamente via K6."
  });
}

