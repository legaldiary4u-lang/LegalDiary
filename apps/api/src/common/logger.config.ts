import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Params } from 'nestjs-pino';

const path = (url: string | undefined) => String(url).split('?')[0];
const summary = (req: IncomingMessage, res: ServerResponse) =>
  // originalUrl survives Express route mounting; the query string is dropped so search terms are never logged.
  `${req.method} ${path((req as IncomingMessage & { originalUrl?: string }).originalUrl ?? req.url)} ${res.statusCode}`;

/** Readable one-line output in development; structured JSON everywhere else. */
export function loggerConfig(nodeEnv = 'development'): Params {
  return {
    pinoHttp: {
      level: nodeEnv === 'test' ? 'silent' : 'info',
      redact: ['req.headers.authorization', 'req.headers.cookie', 'req.body'],
      serializers: {
        req: (r: { id: unknown; method: string; url: string }) => ({ id: r.id, method: r.method, url: path(r.url) }),
        res: (r: { statusCode: number }) => ({ statusCode: r.statusCode }),
      },
      customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info'),
      customSuccessMessage: (req, res, time) => `${summary(req, res)} ${Math.round(time)}ms`,
      customErrorMessage: (req, res) => summary(req, res),
      transport:
        nodeEnv === 'development'
          ? {
              target: 'pino-pretty',
              options: {
                colorize: true,
                translateTime: 'SYS:HH:MM:ss',
                // `err` here is pino-http's synthetic "failed with status code 500" stack; the real cause is logged by the exception filter.
                ignore: 'pid,hostname,req,res,err,responseTime,context',
                messageFormat: '{if context}[{context}] {end}{msg}',
              },
            }
          : undefined,
    },
  };
}
