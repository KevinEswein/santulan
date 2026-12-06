import type { Request, Response, NextFunction } from 'express'

export const CLIENT_HEADER = 'X-Santulan-Client'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * CSRF-Schutz: Jede schreibende Anfrage muss den Header `X-Santulan-Client` tragen.
 *
 * Ein eigener Header erzwingt im Browser einen CORS-Preflight, den das Backend nur für
 * `FRONTEND_ORIGIN` erlaubt. Fremde Seiten können ihn also nicht mitschicken. Das ist nötig,
 * weil das Session-Cookie in Produktion `sameSite: 'none'` hat (Frontend auf GitHub Pages,
 * Backend auf eigener Domain) und der Browser es sonst auch bei Formular-POSTs von fremden
 * Seiten mitsenden würde.
 */
export function requireClientHeader(req: Request, res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method) || req.get(CLIENT_HEADER) === '1') {
    next()
    return
  }
  res.status(403).json({ error: 'missing_client_header' })
}
