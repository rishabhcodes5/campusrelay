import { getOtpStatusPayload, sendJson } from '../../_lib/otpService.ts';
import type { ApiRequestLike, ApiResponseLike } from '../../_lib/otpService.ts';

export default function handler(req: ApiRequestLike, res: ApiResponseLike): void {
  if (req.method && req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }
  sendJson(res, 200, getOtpStatusPayload());
}
