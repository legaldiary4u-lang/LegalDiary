import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';

/**
 * Messages about a file are fixed text. A parser's own message can quote the file, which would put
 * case details and client names into the logs.
 */
export const unreadable = (message = 'The file could not be read. Save it again as .xlsx or CSV (UTF-8) and retry.') =>
  new BadRequestException(message);

export const tooLarge = (message: string) => new PayloadTooLargeException(message);
