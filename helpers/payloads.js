export function gerarTextoUnico(prefixo = 'Ocorrência') {
  const timestamp = Date.now();
  const random = Math.floor(Math.random() * 1000);
  return `${prefixo} - ${timestamp} - ${random}`;
}

export function gerarNovaOcorrenciaPayload() {
  const tituloDinamico = gerarTextoUnico('Chave com cabo quebrado');

  return JSON.stringify({
    // Importante: Substitua por um UUID de ferramenta real que já exista no seu banco local
    ferramentaId: "123e4567-e89b-12d3-a456-426614174000", 
    titulo: tituloDinamico,
    descricao: "O cabo está rachado e pode causar acidentes. Gerado automaticamente via K6."
  });
}