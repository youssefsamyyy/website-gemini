# Proposal email delivery setup

The consultation form sends proposal requests to `a.barakat@cloud-11.com`.

Automatic email delivery uses Resend from the Express backend. Configure these environment variables on the Cloud Run service:

- `RESEND_API_KEY`: Resend API key (store as a Secret Manager secret; do not commit it).
- `CONSULTATION_FROM_EMAIL`: sender address on a domain verified in Resend, for example `Gemini Enterprise Portal <proposals@your-verified-domain.com>`.
- `CONSULTATION_RECIPIENT_EMAIL`: optional override; defaults to `a.barakat@cloud-11.com`.

The sender domain must be verified in Resend before delivery will work. The API key must remain server-side.

Example Cloud Run configuration after creating the secrets:

```bash
gcloud run services update cloud11-gemini-portal \
  --project=cloud-11-hr \
  --region=us-central1 \
  --update-secrets=RESEND_API_KEY=resend-api-key:latest \
  --update-env-vars=CONSULTATION_FROM_EMAIL='Gemini Enterprise Portal <proposals@your-verified-domain.com>',CONSULTATION_RECIPIENT_EMAIL=a.barakat@cloud-11.com
```

Until the provider credentials and verified sender are configured, the form reports that automatic delivery is not configured and offers a pre-filled email draft. It does not claim that an email was sent.
