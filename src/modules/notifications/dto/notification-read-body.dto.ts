/**
 * Corpo das ações de leitura: vazio de propósito.
 *
 * O destinatário vem sempre da sessão e o alcance da leitura em lote é o
 * snapshot de não lidos dele, então nenhum campo do cliente é aceito. Com o
 * `ValidationPipe` global (`forbidNonWhitelisted`), qualquer campo enviado —
 * `recipientId`, lista de ids, filtro — é rejeitado em vez de ignorado em
 * silêncio. Corpo ausente ou `{}` continua válido, como o frontend envia.
 */
export class NotificationReadBodyDto {}
