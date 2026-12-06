export interface DcodeRuntimePaths {
  dataBaseDir: string;
  storageDir: string;
  sessionDbPath: string;
  logDir: string;
  mailboxRoot: string;
  credentialsFile: string;
  providerConfigFile: string;
  telemetryHome: string;
  desktopHomeDir: string;
}

export function resolveDcodeRuntimePaths(dataDir: string): DcodeRuntimePaths;
export function prepareDcodeHome(dataDir: string, realHome?: string): void;
export function buildDcodeRuntimeEnv(input: {
  dataDir: string;
  env?: NodeJS.ProcessEnv;
  realHome?: string;
  isolateHome?: boolean;
}): { env: NodeJS.ProcessEnv; paths: DcodeRuntimePaths; realHome: string };
