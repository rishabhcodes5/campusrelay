import {
  handleVerifyEmailOtp,
  parseRequestBody,
  sendJson,
} from '../../_lib/otpService.ts';
import type { ApiRequestLike, ApiResponseLike } from '../../_lib/otpService.ts';

export default function handler(req: ApiRequestLike, res: ApiResponseLike): void {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }
  try {
    const body = parseRequestBody(req);
    const result = handleVerifyEmailOtp(body);
    sendJson(res, result.status, result.payload);
  } catch (err) {
    console.error('OTP verify handler error:', err instanceof Error ? err.message : 'Unknown error');
    sendJson(res, 500, { error: 'Could not verify OTP right now. Please try again.' });
  }
}
