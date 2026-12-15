import mysql from 'mysql2/promise';

export type Pool = mysql.Pool;

export function createPool(databaseUrl: string, opts: { multipleStatements?: boolean } = {}): Pool {
  return mysql.createPool({
    uri: databaseUrl,
    connectionLimit: 10,
    timezone: 'Z',
    charset: 'utf8mb4',
    ...opts,
  });
}
