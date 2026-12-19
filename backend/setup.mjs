import { URL } from 'node:url'
import { readFile } from 'node:fs/promises'
import { db } from './db.mjs'

try {
  await db().query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'))
  console.log('PostgreSQL procurement schema is ready.')
} finally {
  await db().end()
}
