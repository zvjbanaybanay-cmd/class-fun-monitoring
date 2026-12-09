# Class Funds Tracker

A simple site for tracking class contributions and expenses, built with
plain HTML/CSS/JS + Firebase (Auth + Firestore), deployed on Vercel.

## File structure

```
index.html        → Login page
main.html         → "Main" tab — dashboard overview
student.html      → "Student" tab — contribution events, roster, payments
expenses.html     → "Expenses" tab — budgets and itemized spending
css/style.css     → ALL styling. Edit colors/spacing/fonts only here.
js/firebase-config.js → YOUR Firebase project keys go here (edit this first)
js/firebase-init.js   → Sets up Firebase, shared by every page
js/auth.js             → Login page logic
js/page-guard.js       → Keeps non-logged-in visitors out of the app pages
js/utils.js             → Shared helpers (currency formatting, etc.)
js/main.js, student.js, expenses.js → Logic for each tab
assets/            → Put your logo.png here
```

Because everything is split up, you can usually guess where to edit:
- Want to change a color, font, spacing, or button style? → `css/style.css` only.
- Want to change what a page shows or how it behaves? → that page's `.js` file only.
- Want to change layout/text on a page? → that page's `.html` file only.

## 1. Create your Firebase project

1. Go to https://console.firebase.google.com → **Add project**.
2. Once created, go to **Build → Authentication → Sign-in method** and enable
   **Email/Password**.
3. Go to **Build → Authentication → Users** and add yourself (your email + a password)
   — this is the only account that should be able to log in.
4. Go to **Build → Firestore Database → Create database** (start in production mode).
5. Go to **Project settings** (gear icon) → scroll to **Your apps** → click the
   **</>** (web) icon → register an app (any nickname) → copy the `firebaseConfig`
   object it gives you.
6. Paste those values into `js/firebase-config.js`, replacing the placeholders.

## 2. Set Firestore security rules

In Firebase Console → Firestore Database → **Rules**, replace the default rules
with this, so only your logged-in account can read/write data:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if request.auth != null;
    }
  }
}
```

Click **Publish**. (This allows any logged-in user to read/write — since only
you have an account, that's just you. If you later add more teacher/officer
accounts, you can tighten this further.)

## 3. Add your class list

Once deployed and logged in, go to the **Student** tab → tap the 👥 icon in
the top right → add each student's name. This roster is shared by every
contribution event you create afterward.

## 4. Deploy to Vercel

Easiest path — no command line needed:

1. Push this folder to a new GitHub repository.
2. Go to https://vercel.com → **Add New → Project** → import that repository.
3. Leave the build settings as default (this is a static site, no build step
   needed) → **Deploy**.
4. Vercel gives you a live URL — that's your site.

Or with the Vercel CLI, from inside this folder:

```
npm install -g vercel
vercel
```

## 5. Add your logo later

Drop a `logo.png` into the `assets/` folder (square image works best) and
redeploy. It's already wired into the login and Main/Student headers — no
code changes needed.

## Data model (for reference)

- `roster/{studentId}` → `{ name, active }`
- `contributionEvents/{eventId}` → `{ title, amountPerStudent, active, createdAt }`
  - `contributionEvents/{eventId}/payments/{studentId}` → `{ studentName, amountPaid, updatedAt }`
- `expenseEvents/{eventId}` → `{ title, budget, alertThreshold, active, createdAt }`
  - `expenseEvents/{eventId}/items/{itemId}` → `{ description, amount, date }`
