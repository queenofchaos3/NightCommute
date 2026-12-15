# NightCommute

NightCommute is a foreground traveller safety prototype for the Full Stack Development mini project at Dayananda Sagar College of Engineering. It supports GPS routes, trusted contact alerts, private live sharing, and an interactive Bengaluru simulation. The project aligns with SDG 11 through safer access to urban mobility.

## Start on Windows

From the workspace root in PowerShell with Node.js 22, Python 3.14 and the local MongoDB service running:

```powershell
npm.cmd ci
npm.cmd run setup
npm.cmd run dev
```

Open http://localhost:5173. For later sessions, run only `npm.cmd run dev`.

| Demo sign-in | Value |
| --- | --- |
| Email | demo@nightcommute.test |
| Password | NightCommuteDemo2026! |

Use **Try the demo** to prefill the credentials. The first backend start seeds one fictional contact. All notifications for this account and for simulation trips are simulated.

## MongoDB

The default is `mongodb://127.0.0.1:27017/nightcommute`. Check with `Get-Service MongoDB`. If you already have MongoDB installed as a service and it is stopped, start it with `Start-Service MongoDB` from an authorised PowerShell session. For Atlas, create a database user and network access rule, then use your private Atlas connection string as `MONGO_URI` in the local `.env` file. The setup command creates a fresh JWT secret when that file is absent.

## Verification and production build

```powershell
npm.cmd test
.\scripts\verify.ps1
npm.cmd run build
```

The verification script generates installable PWA icons, builds the frontend, and runs the MongoDB/API integration suite with disposable data. Serve the built `dist` directory over localhost or HTTPS with an SPA fallback and same-origin reverse proxy for `/api` and `/socket.io`. The service worker caches application assets. To test mobile GPS, use a trusted HTTPS origin on your network, point its reverse proxy at local Vite, and set `FRONTEND_ORIGIN` to that exact browser origin before starting. Allow the OS/browser to grant location access, and select **Enable GPS** on the live journey page. Keep backend and ML ports private.

## Notifications and admin

Use a regular account to open an SMS draft in your phone's messaging app, or show its QR code on the laptop. Provider-backed delivery supports SMTP for email and Twilio for SMS. See [delivery and admin setup](docs/DELIVERY_AND_ADMIN.md), the [demonstration guide](docs/DEMONSTRATION_GUIDE.md) and [build status](BUILD_STATUS.md).
