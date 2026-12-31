# CRIMSON WAV — Cloud-Based Record Label Management System

A student project starter built with Vite, vanilla JavaScript and Firebase. Deploy the frontend on Vercel; Firebase provides authentication, Firestore and Storage.

## Features included
- Artist and manager workspaces
- Passwordless Firebase email-link sign-in
- Manager email allowlist in `src/main.js`
- Artist song, cover-art and lyrics submission
- Manager audio preview and approve/reject actions
- Artist catalogue, basic status analytics and profile editing
- Firestore and Storage security rules

## Important limitations
- Firebase email-link sign-in is passwordless, but it is not a numeric six-digit email OTP.
- Royalty/revenue values are intentionally not fabricated. Connect verified statements and contract rates before adding payout calculations.
- Spotify, Apple Music and YouTube Music are not connected. Platform APIs and label/distributor permissions are required for real streaming analytics.
- For a production deployment, manager roles should be provisioned by a trusted administrator or Cloud Function, not by an open public registration form.

## 1. Install tools
Install Node.js LTS and Git. Verify:
```bash
node -v
npm -v
git --version
```

## 2. Create Firebase project
1. Open https://console.firebase.google.com/
2. Create a project.
3. Add a Web App and copy its Firebase configuration.
4. In Authentication → Sign-in method, enable **Email link (passwordless sign-in)**.
5. In Authentication → Settings → Authorized domains, add `localhost` and your Vercel domain.
6. Create a Cloud Firestore database.
7. Enable Firebase Storage.
8. Paste the web app configuration into `src/firebase.js`.

## 3. Configure manager email
Open `src/main.js` and change:
```js
const MANAGER_EMAILS = [
  "manager@example.com"
];
```
Replace it with the exact email address(es) allowed to use the manager portal. Do not publish real private email addresses in a public repository if that matters for your project. For a real production system, use administrator-provisioned roles and custom claims.

## 4. Apply Firebase rules
In Firebase Console:
- Firestore Database → Rules: paste `firestore.rules`.
- Storage → Rules: paste `storage.rules`.
- Publish both.

These starter rules only allow a user to create an artist profile. Manager account provisioning requires a trusted admin process. For a classroom demo, the included allowlist check in the UI is not sufficient to grant manager privileges under the strict rules. To enable manager accounts securely, create their user profile from Firebase Console after their first sign-in, setting `role` to `manager`, or use an Admin SDK script in a trusted environment. Never put a Firebase Admin private key in frontend code.

## 5. Run locally
Open a terminal in this folder:
```bash
npm install
npm run dev
```
Open the localhost URL printed by Vite.

## 6. Push to GitHub
Create an empty repository on GitHub, then run:
```bash
git init
git add .
git commit -m "Initial CRIMSON WAV record label management system"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
git push -u origin main
```
Replace the URL with your own repository URL.

## 7. Deploy on Vercel
1. Sign in at https://vercel.com/
2. Choose Add New → Project.
3. Import your GitHub repository.
4. Framework preset: Vite.
5. Build command: `npm run build`.
6. Output directory: `dist`.
7. Deploy.
8. Copy your Vercel URL and add it under Firebase Authentication → Settings → Authorized domains.

## 8. Test the project
- Sign in as an artist using an email you can access.
- Upload a small audio file and optional cover.
- Sign in with a manager account that has been provisioned in Firestore with `role: manager`.
- Open Song requests, listen to the submission, approve or reject it.
- Return to the artist account and verify the status.

## Common issues
- `auth/unauthorized-continue-uri`: add your domain to Firebase Authorized domains.
- Permission denied: publish Firestore and Storage rules and check the user's profile role.
- Upload fails: confirm Storage is enabled and the file is an audio or image type within the configured size limit.
- No email arrives: check spam and confirm Email link sign-in is enabled.
