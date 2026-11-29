import { app } from './app.mjs'
import { connect } from './db.mjs'

await connect()
const port = Number(process.env.PORT || 4173)
app.listen(port, '127.0.0.1', () => console.log(`Dashboard API available at http://127.0.0.1:${port}/dashboard`))
