<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/3863889e-21e2-4d15-9097-bf5a841e614d

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`



## Payment provider configuration

Payment credentials are entered in Admin Studio → API Integrations and stored by the Express backend in `.data/api_integrations.json` (server-side; do not put secret keys in frontend code).

- **SasaPay**: select SasaPay, choose Sandbox or Production, enter Client ID, Client Secret and Merchant Code, set the public HTTPS callback URL, then use **Test Payment API** to verify OAuth credentials. The backend initiates M-Pesa C2B STK requests and B2C payouts. Callback: `/api/sasapay/callback`; IPN: `/api/sasapay/ipn`.
- **Daraja**: the admin form includes Consumer Key, Consumer Secret, Business Shortcode and Passkey fields, and the test action verifies OAuth credentials. Direct Daraja customer transactions are not enabled in this version.
- **Other compatible payment gateway**: select Custom and provide an HTTPS base URL, API key, deposit path and withdrawal path for a provider implementing the existing SwariBet-compatible request/response contract.

The selected provider must be explicitly enabled in Admin Studio. If it is disabled or missing required credentials, customer deposits and withdrawals remain unavailable. Only the selected provider is used for the existing M-Pesa wallet flow.

Before enabling live collections or payouts, obtain written confirmation from the payment provider that your merchant account and business category are approved, and complete all applicable Kenyan licensing and compliance requirements.
