import winston from 'winston'
import LokiTransport from 'winston-loki'

import { inProduction } from '../../config.ts'

const { combine, timestamp, printf, splat } = winston.format

const LOKI_HOST =
  process.env.LOKI_HOST ?? `http://loki-svc.toska-lokki.svc.cluster.local:3100`
const LOKI_TOKEN = process.env.LOKI_TOKEN ?? ''

const transports = []

if (!inProduction) {
  const devFormat = printf(
    ({ level, message, timestamp }) => `${timestamp} ${level}: ${message}`
  )

  transports.push(
    new winston.transports.Console({
      level: 'debug',
      format: combine(splat(), timestamp(), devFormat),
    })
  )
} else {
  const levels: { [key: string]: number } = {
    error: 0,
    warn: 1,
    info: 2,
    http: 3,
    verbose: 4,
    debug: 5,
    silly: 6,
  }

  const prodFormat = winston.format.printf(({ level, ...rest }) =>
    JSON.stringify({
      level: levels[level],
      ...rest,
    })
  )
  transports.push(new winston.transports.Console({ format: prodFormat }))

  transports.push(
    new LokiTransport({
      host: LOKI_HOST,
      headers: {
        token: LOKI_TOKEN,
      },
      labels: {
        app: 'grapa',
        environment: process.env.NODE_ENV || 'production',
      },
    })
  )
}

// Errors can carry circular objects, like the Sequelize instance in a failed
// migration's error, which the transports would throw on when turning them into JSON
const keepOnlyMessage = winston.format((info) => {
  try {
    JSON.stringify(info)
  } catch {
    for (const key of Object.keys(info)) {
      if (!['level', 'message', 'stack'].includes(key)) delete info[key]
    }
  }
  return info
})

const logger = winston.createLogger({ format: keepOnlyMessage(), transports })

export default logger
