import type { VercelRequest, VercelResponse } from '@vercel/node';
import growthOsHandler from './growth-os.js';

/**
 * URL de retorno da Meta sem query string (a Meta recusa URLs de redirecionamento com "?action=").
 * Encaminha para a ação meta_oauth_callback do endpoint do Growth OS, que valida o "state" assinado.
 */
export const config = { maxDuration: 60 };

export default async function handler(req: VercelRequest, res: VercelResponse) {
  req.query = { ...(req.query || {}), action: 'meta_oauth_callback' };
  return growthOsHandler(req, res);
}
