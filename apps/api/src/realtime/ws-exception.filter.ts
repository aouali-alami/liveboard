import { ServerEvent, type AckError, type ErrorReason } from '@liveboard/shared';
import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { CardRejectedError } from '../cards/card-rejected.error';
import type { BoardSocket } from './socket.types';

const REASON_BY_STATUS: Record<number, ErrorReason> = {
  400: 'invalid',
  401: 'forbidden',
  403: 'forbidden',
  404: 'not_found',
};

/**
 * Turns anything thrown by a gateway handler into the protocol's failure
 * shape: the request is acknowledged with `{ ok: false, reason, message }`,
 * and a rejected card change also sends `card:rejected` with the current card
 * so the sender can roll back.
 */
@Catch()
export class WsExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(WsExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const socket = host.switchToWs().getClient<BoardSocket>();
    const error = this.toAckError(exception);

    if (exception instanceof CardRejectedError) {
      socket.emit(ServerEvent.CardRejected, {
        cardId: exception.cardId,
        reason: exception.reason,
        current: exception.current,
      });
    }

    // Handlers are invoked as (socket, payload, ack); fire-and-forget events have no ack.
    const ack = host.getArgs().find((arg) => typeof arg === 'function');
    if (ack) ack(error);
  }

  private toAckError(exception: unknown): AckError {
    if (exception instanceof CardRejectedError) {
      return { ok: false, reason: exception.reason, message: exception.message };
    }

    if (exception instanceof HttpException) {
      const reason = REASON_BY_STATUS[exception.getStatus()];
      if (reason) return { ok: false, reason, message: messageOf(exception) };
    }

    this.logger.error(exception instanceof Error ? exception.stack : exception);
    return { ok: false, reason: 'internal', message: 'Something went wrong. Try again.' };
  }
}

/** ValidationPipe reports one message per failed constraint; join them into a sentence. */
function messageOf(exception: HttpException): string {
  const response = exception.getResponse();
  const message =
    typeof response === 'string' ? response : (response as { message?: unknown }).message;
  if (Array.isArray(message)) return message.join('; ');
  return typeof message === 'string' ? message : exception.message;
}
