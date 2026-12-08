import * as Sentry from '@sentry/node'

import { inProduction, inE2EMode, GIT_SHA } from '../config.ts'

const IGNORED_STATUSES = [401, 403, 404]

const getStatus = (error: { status?: unknown; statusCode?: unknown }) =>
  Number(error.status ?? error.statusCode ?? 500)

// Loaded with --import in start:prod, Sentry must init before Express is imported
if (inProduction && !inE2EMode) {
  Sentry.init({
    dsn: 'https://da619cebec66a0a08e01dc19b820c7be@toska.it.helsinki.fi/14',
    release: GIT_SHA,
    integrations: [
      Sentry.httpIntegration({ breadcrumbs: true }),
      Sentry.expressIntegration({
        shouldHandleError: (error) =>
          !IGNORED_STATUSES.includes(getStatus(error)),
      }),
    ],
    tracesSampleRate: 1.0,
  })
}
