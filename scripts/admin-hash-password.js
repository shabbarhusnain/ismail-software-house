import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import * as argon2 from '@node-rs/argon2'

const readline = createInterface({ input: stdin, output: stdout })
const password = await readline.question('Enter the new owner password: ')
readline.close()
if (password.length < 12) {
  throw new Error('Password must contain at least 12 characters')
}
const hash = await argon2.hash(password)
process.stdout.write(`${hash}\n`)
