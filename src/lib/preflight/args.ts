export type Target = 'local' | 'production';

export interface PreflightArgs {
  envFile?: string;
  appUrl?: string;
  target?: Target;
  help?: boolean;
}

export const USAGE =
  'Cách dùng: npm run preflight -- [--env-file <path>] [--app-url <url>] [--target local|production]';

export function parseArgs(argv: string[]): PreflightArgs {
  const out: PreflightArgs = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      out.help = true;
      continue;
    }
    const eq = arg.indexOf('=');
    const flag = eq === -1 ? arg : arg.slice(0, eq);
    if (flag !== '--env-file' && flag !== '--app-url' && flag !== '--target') {
      throw new Error(`Tham số không hợp lệ: ${arg}. ${USAGE}`);
    }
    const value = eq === -1 ? argv[++i] : arg.slice(eq + 1);
    if (!value || value.startsWith('--')) throw new Error(`${flag} cần một giá trị. ${USAGE}`);
    if (flag === '--env-file') out.envFile = value;
    else if (flag === '--app-url') out.appUrl = value.replace(/\/+$/, '');
    else if (value === 'local' || value === 'production') out.target = value;
    else throw new Error(`--target phải là local|production (nhận "${value}")`);
  }
  return out;
}
