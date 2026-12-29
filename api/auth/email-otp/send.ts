import {
  extractClientIp,
  handleSendEmailOtp,
  parseRequestBody,
  sendJson,
} from '../../_lib/otpService.ts';
import type { ApiRequestLike, ApiResponseLike } from '../../_lib/otpService.ts';

export default async function handler(req: ApiRequestLike, res: ApiResponseLike): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }
  try {
    const body = parseRequestBody(req);
    const result = await handleSendEmailOtp(body, extractClientIp(req));
    sendJson(res, result.status, result.payload);
  } catch (err) {
    console.error('OTP send handler error:', err instanceof Error ? err.message : 'Unknown error');
    sendJson(res, 500, { error: 'Could not send OTP right now. Please try again.' });
  }
}
