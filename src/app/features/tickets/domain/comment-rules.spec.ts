import { validateComment } from './comment-rules';

describe('validateComment', () => {
  it('rechaza menos de 10 caracteres', () => {
    expect(validateComment('a'.repeat(9))).toBe('too_short');
  });

  it('acepta exactamente 10 y 500 caracteres', () => {
    expect(validateComment('a'.repeat(10))).toBeNull();
    expect(validateComment('a'.repeat(500))).toBeNull();
  });

  it('rechaza m\u00e1s de 500 caracteres', () => {
    expect(validateComment('a'.repeat(501))).toBe('too_long');
  });

  it('no cuenta los espacios al inicio y al final', () => {
    expect(validateComment(`   ${'a'.repeat(9)}   `)).toBe('too_short');
    expect(validateComment(`   ${'a'.repeat(10)}   `)).toBeNull();
    expect(validateComment(`  ${'a'.repeat(500)}  `)).toBeNull();
  });

  it('rechaza un texto formado solo por espacios', () => {
    expect(validateComment(' '.repeat(50))).toBe('too_short');
  });
});
