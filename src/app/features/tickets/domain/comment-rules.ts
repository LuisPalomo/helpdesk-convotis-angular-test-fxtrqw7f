export const COMMENT_MIN_LENGTH = 10;
export const COMMENT_MAX_LENGTH = 500;

export type CommentError = 'too_short' | 'too_long';

/** Valida un comentario; la longitud se mide sin espacios en los extremos. Ver BUSINESS_RULES.md */
export function validateComment(text: string): CommentError | null {
  const length = text.trim().length;
  if (length < COMMENT_MIN_LENGTH) return 'too_short';
  if (length > COMMENT_MAX_LENGTH) return 'too_long';
  return null;
}
