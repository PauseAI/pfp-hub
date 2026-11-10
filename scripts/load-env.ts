// Imported first by the scripts that need the environment: they read the same .env as
// `next dev`, if there is one. What is already set in the environment wins over the file.
import { existsSync } from 'node:fs'

if (existsSync('.env')) process.loadEnvFile('.env')
