# Message delivery and administrator access

## Send a regular SMS from your phone

1. Sign up for a regular NightCommute account on the phone.
2. In **Trusted contacts**, add a consenting contact with a country code, enable SMS, and record consent.
3. Tap **Open SMS draft** and press **Send** in your messaging app. The message is marked as a test.
4. From the laptop, you can also click **Show SMS QR** and scan it with your phone camera. This works without connecting the phone to NightCommute if the camera supports SMS codes.
5. Show the received message on the contact's phone. This uses the phone's SMS plan. NightCommute cannot track delivery for messages sent by the phone app.

For a live alert with a saved SMS preview, **Safety centre** also offers **Open SMS draft** on that preview. A phone must have a messaging app registered for SMS links. To use NightCommute on a different device, serve it on a trusted HTTPS address reachable from that device. The localhost address on a phone refers to the phone itself.

## Automatic delivery

**Email** — enable `REAL_EMAIL`, set `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, and the SMTP user and password in the local `.env`. Restart. With a regular account, add an enabled and consenting contact, click **Verify email**, and enter the emailed code in NightCommute. The code works from a local laptop because the recipient does not need to access its server. Click **Send test email** to deliver a clearly marked test.

**SMS** — enable `REAL_SMS`, set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID`, and either `TWILIO_MESSAGING_SERVICE_SID` or `TWILIO_FROM`. Restart. Use **Verify SMS** and the contact's one-time code, then **Send test SMS**. Carrier and country restrictions apply. Use **Check delivery** in Safety centre for the provider's latest status.

Provider credentials belong only in the local environment file. SMTP acceptance confirms handoff to an email server. Practice trips and the bundled sample account keep emergency alerts as previews. Verified channels on a regular account can receive real test messages independently of a trip.

## Administrator dashboard

Register a separate account for the administrator. From the workspace, have the local operator run:

```powershell
node scripts/grant-admin.js admin@example.com
```

Replace the example address with the actual existing NightCommute account. Sign in again to see **Admin dashboard**. Admin services use the current role stored in MongoDB and display aggregate activity, service health, and delivery counts. Traveller accounts cannot access the admin API. The dashboard does not include addresses, locations, or contact identities.
