import type { NextFunction, Request, Response } from "express";

export class AppError extends Error {
  public readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export interface ApiResponseBody<T = unknown> {
  status: boolean;
  statusCode: number;
  message: string;
  data?: T;
}

export const sendResponse = <T>(
  res: Response,
  statusCode: number,
  message: string,
  data?: T
): Response<ApiResponseBody<T>> => {
  const payload: ApiResponseBody<T> = {
    status: true,
    statusCode,
    message
  };
  if (data !== undefined) {
    payload.data = data;
  }
  return res.status(statusCode).json(payload);
};

export const notFoundHandler = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

export const globalErrorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): Response<ApiResponseBody<null>> => {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      status: false,
      statusCode: err.statusCode,
      message: err.message
    });
  }

  if (err instanceof SyntaxError && "status" in err) {
    return res.status(400).json({
      status: false,
      statusCode: 400,
      message: "Invalid JSON payload"
    });
  }

  const message = err instanceof Error ? err.message : "Internal server error";
  return res.status(500).json({
    status: false,
    statusCode: 500,
    message
  });
};
