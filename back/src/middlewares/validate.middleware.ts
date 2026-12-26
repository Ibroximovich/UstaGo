import { NextFunction, Request, Response } from 'express';
import { AnyZodObject, ZodError, ZodTypeAny } from 'zod';
import { AppError } from '../utils/appError';

interface ValidationSchemas {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

function formatZodIssues(error: ZodError): Array<{ path: string; message: string }> {
  return error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));
}

/**
 * Validates request body, query, and/or params against Zod schemas.
 * Accepts either a `{ body?, query?, params? }` map or a single Zod schema for `req.body`.
 */
export function validate(schema: ValidationSchemas | AnyZodObject) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if ('safeParse' in schema) {
        const result = schema.safeParse(req.body);
        if (!result.success) {
          next(
            AppError.badRequest(
              'Request validation failed',
              formatZodIssues(result.error),
              'VALIDATION_ERROR',
            ),
          );
          return;
        }
        req.body = result.data;
        next();
        return;
      }

      if (schema.body) {
        const result = schema.body.safeParse(req.body);
        if (!result.success) {
          next(
            AppError.badRequest(
              'Request body validation failed',
              formatZodIssues(result.error),
              'VALIDATION_ERROR',
            ),
          );
          return;
        }
        req.body = result.data;
      }

      if (schema.query) {
        const result = schema.query.safeParse(req.query);
        if (!result.success) {
          next(
            AppError.badRequest(
              'Query parameters validation failed',
              formatZodIssues(result.error),
              'VALIDATION_ERROR',
            ),
          );
          return;
        }
        req.query = result.data;
      }

      if (schema.params) {
        const result = schema.params.safeParse(req.params);
        if (!result.success) {
          next(
            AppError.badRequest(
              'Route parameters validation failed',
              formatZodIssues(result.error),
              'VALIDATION_ERROR',
            ),
          );
          return;
        }
        req.params = result.data;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
