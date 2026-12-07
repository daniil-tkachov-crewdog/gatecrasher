export type ErrorCode =
  | 'NOT_IMPLEMENTED'
  | 'VALIDATION'
  | 'NETWORK'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'EXTERNAL'
  | 'INTERNAL';

export class PipelineError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly retryable = false,
    override readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'PipelineError';
  }
}

export const notImplemented = (fn: string): PipelineError =>
  new PipelineError('NOT_IMPLEMENTED', `${fn} is not implemented yet`);
