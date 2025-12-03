import mysql, { type ResultSetHeader, type PoolConnection } from "mysql2/promise"

const { DB_HOST, DB_USER, DB_PASSWORD, DB_NAME } = process.env

const requireEnv = (value: string | undefined, name: string) => {
  if (value === undefined || value.trim() === "") {
    throw new Error(`Missing database configuration in environment variables: ${name}`)
  }
  return value
}

const host = requireEnv(DB_HOST, "DB_HOST")
const user = requireEnv(DB_USER, "DB_USER")
const database = requireEnv(DB_NAME, "DB_NAME")
const password = DB_PASSWORD ?? ""

export const pool = mysql.createPool({
  host,
  user,
  password,
  database,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
})

type QueryExecutor = PoolConnection | typeof pool

function getExecutor(connection?: PoolConnection): QueryExecutor {
  return connection ?? pool
}

export async function query<T = any>(sql: string, params: any[] = [], connection?: PoolConnection): Promise<T[]> {
  const executor = getExecutor(connection)
  const [rows] = await executor.query(sql, params)
  return rows as T[]
}

export async function queryOne<T = any>(
  sql: string,
  params: any[] = [],
  connection?: PoolConnection,
): Promise<T | null> {
  const executor = getExecutor(connection)
  const [rows] = await executor.query(sql, params)
  const data = rows as T[]
  return data.length > 0 ? data[0] : null
}

export async function execute(
  sql: string,
  params: any[] = [],
  connection?: PoolConnection,
): Promise<ResultSetHeader> {
  const executor = getExecutor(connection)
  const [result] = await executor.execute(sql, params)
  return result as ResultSetHeader
}

export async function withTransaction<T>(handler: (connection: PoolConnection) => Promise<T>): Promise<T> {
  const connection = await pool.getConnection()

  try {
    await connection.beginTransaction()
    const result = await handler(connection)
    await connection.commit()
    return result
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

export type DBConnection = PoolConnection
