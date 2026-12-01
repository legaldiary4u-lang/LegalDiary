import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { describeError } from './describe-error.js';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (exception instanceof HttpException) {
      const body = exception.getResponse();
      const message = typeof body === 'string' ? body : ((body as { message?: unknown }).message ?? exception.message);
      res.status(exception.getStatus()).json({ statusCode: exception.getStatus(), message });
      return;
    }
    const req = host.switchToHttp().getRequest<Request>();
    const { status, clientMessage, logMessage } = describeError(exception);
    this.logger.error(`${req.method} ${req.originalUrl.split('?')[0]} failed: ${logMessage}`);
    res.status(status).json({ statusCode: status, message: clientMessage });
  }
}
