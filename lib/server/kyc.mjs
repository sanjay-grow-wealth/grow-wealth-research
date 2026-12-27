// An approval must come from an authenticated provider and the approved agreement workflow.
// Keep these checks on the server, even when a client hides the checkout buttons.
import { Problem } from './security.mjs'
export const disabled = {
  id: 'disabled',
  available: false,
  async start() {
    throw new Problem('Identity verification is not open. No documents are being collected.', 403)
  },
  async verifyCallback() {
    throw new Problem('KYC provider is offline.', 403)
  },
  canActivate() {
    return false
  },
}
export function kyc() {
  if ((process.env.KYC_PROVIDER || 'disabled') !== 'disabled')
    throw new Problem('This verification provider has not been installed.', 503)
  return disabled
}
