import fs from 'node:fs'
import { config as loadEnv } from 'dotenv'
import { getDemoArtifactsInfo, readDemoCacheFromSqlite } from '../src/server/demoCache'

loadEnv({ path: '.env.local' })
loadEnv()

const symbols = ['AAPL', 'NVDA', 'MSFT', 'AMZN', 'META', 'TSLA']

try {
  const cache = readDemoCacheFromSqlite(symbols)
  const { demoJsonPath, databasePath } = getDemoArtifactsInfo()

  fs.writeFileSync(demoJsonPath, JSON.stringify(cache, null, 2))
  console.log(`Exported demo cache from ${databasePath} to ${demoJsonPath}`)
} catch (error) {
  console.error('Failed to export demoData.json')
  console.error(error)
  process.exit(1)
}
