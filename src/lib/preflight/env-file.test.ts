import { describe, expect, it } from 'vitest';
import { parseEnvFile } from './env-file';

describe('parseEnvFile', () => {
  it('parses simple KEY=VALUE lines and trims whitespace', () => {
    expect(parseEnvFile('A=1\n  B = two  \nC=')).toEqual({ A: '1', B: 'two', C: '' });
  });

  it('skips blank lines and comments', () => {
    expect(parseEnvFile('# comment\n\n   # indented\nA=1\n')).toEqual({ A: '1' });
  });

  it('handles CRLF line endings', () => {
    expect(parseEnvFile('A=1\r\nB=2\r\n')).toEqual({ A: '1', B: '2' });
  });

  it('accepts an optional export prefix', () => {
    expect(parseEnvFile('export A=1')).toEqual({ A: '1' });
  });

  it('keeps = signs inside the value', () => {
    expect(parseEnvFile('A=x=y==')).toEqual({ A: 'x=y==' });
  });

  it('strips double quotes and unescapes \\n, \\" and \\\\', () => {
    expect(parseEnvFile('A="hello world"\nB="line1\\nline2"\nC="say \\"hi\\""\nD="back\\\\slash"')).toEqual({
      A: 'hello world',
      B: 'line1\nline2',
      C: 'say "hi"',
      D: 'back\\slash',
    });
  });

  it('keeps single-quoted values literally', () => {
    expect(parseEnvFile("A='a\\nb # not comment'")).toEqual({ A: 'a\\nb # not comment' });
  });

  it('strips trailing inline comments on unquoted values but keeps # without leading space', () => {
    expect(parseEnvFile('A=value # comment\nB=a#b')).toEqual({ A: 'value', B: 'a#b' });
  });

  it('ignores text after the closing quote', () => {
    expect(parseEnvFile('A="v" # comment')).toEqual({ A: 'v' });
  });

  it('ignores malformed lines', () => {
    expect(parseEnvFile('not a pair\n1BAD=x\nGOOD=y')).toEqual({ GOOD: 'y' });
  });

  it('later keys override earlier ones', () => {
    expect(parseEnvFile('A=1\nA=2')).toEqual({ A: '2' });
  });

  it('parses vercel env pull output', () => {
    const text = '# Created by Vercel CLI\nNEXT_PUBLIC_SUPABASE_URL="https://abc.supabase.co"\nVERCEL="1"\n';
    expect(parseEnvFile(text)).toEqual({ NEXT_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co', VERCEL: '1' });
  });
});
