import { config as loadEnv } from 'dotenv'
import { initializeDatabase, getDatabasePath } from '../src/server/sqlite'

loadEnv({ path: '.env.local' })
loadEnv()

try {
  const db = initializeDatabase()
  console.log(`SQLite initialized at ${getDatabasePath()}`)
  db.close()
} catch (error) {
  console.error('Failed to initialize SQLite database.')
  console.error(error)
  process.exit(1)
}
