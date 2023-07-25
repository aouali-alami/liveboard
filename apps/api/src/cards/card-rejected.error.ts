import type { Card, ErrorReason } from '@liveboard/shared';

/**
 * A change to an existing card was refused. Carries the server's current
 * version of the card so the sender can drop its optimistic state and resync.
 */
export class CardRejectedError extends Error {
  constructor(
    readonly cardId: string,
    readonly reason: ErrorReason,
    message: string,
    /** Null when the card no longer exists. */
    readonly current: Card | null,
  ) {
    super(message);
    this.name = 'CardRejectedError';
  }
}
