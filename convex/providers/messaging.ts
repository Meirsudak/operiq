// Server-only outbound transport contract. The caller resolves and authorizes the
// recipient before invoking an adapter. Adapters never access the database.
export interface TextDelivery {
  projectId: string;
  spaceId: string;
  senderId: string;
  body: string;
  idempotencyKey: string;
  parentMessageId?: string;
}

export type DeliveryResult = { ok: true; providerId?: string } | { ok: false };

export interface MessagingTransport {
  sendText(message: TextDelivery): Promise<DeliveryResult>;
}
