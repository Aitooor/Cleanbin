export type CompressionType = 'brotli' | 'gzip' | 'none';
export type SqlEngineType = 'sqlite' | 'postgres' | 'mysql';

export interface AppConfig {
  nodeEnv: string;
  port: number;
  dataDir: string;
  trustProxy: boolean;
  pasteExpirationDays: number;
  database: {
    engine: SqlEngineType;
    sqlitePath: string;
    postgresUri?: string;
    mysqlUri?: string;
  };
  compression: {
    type: CompressionType;
    quality: number;
  };
  rateLimit: {
    pastePerMin: number;
    authPer5Min: number;
    totpPer5Min: number;
  };
}
