# Smart Study Hall Management System

A web app for managing a study hall: students, cabins, monthly fees, due dates, reports and WhatsApp fee reminders.

**Current state: Phase 5 of 8 (fees and due dates).** An admin must log in to see any page. The Dashboard, Students, Cabins and Fees pages work; the others are placeholders.

Built with React (Vite), Node.js, Express and MongoDB (Mongoose).

## Setup on Windows

Already set up Phase 1? Run `npm install` again, then do steps 5 to 7.

### 1. Install the tools

- [Node.js](https://nodejs.org) version 22.12 or newer (LTS)
- [Git](https://git-scm.com/download/win)

Check them in PowerShell:

```powershell
node -v
npm -v
git --version
```

If PowerShell says "running scripts is disabled on this system", use `npm.cmd` instead of `npm`, or use Command Prompt.

### 2. Install the packages

In the project's main folder (the one containing this README):

```powershell
npm install
```

This installs the packages for both `client` and `server`.

### 3. Get a free MongoDB Atlas connection string

Atlas changes its screens from time to time, so button names may differ slightly.

1. Sign up at <https://www.mongodb.com/cloud/atlas/register>.
2. Create a cluster and choose the **Free** plan. Pick a region near you.
3. Create a **database user** with a username and password. Use only letters and numbers in the password; symbols such as `@` or `#` must be specially encoded in the connection string. This is not your Atlas login.
4. Under **Network Access**, add your current IP address. If your internet provider changes your IP, you will need to add the new one.
5. On your cluster, click **Connect**, then **Drivers**, and copy the connection string.

It looks like this:

```
mongodb+srv://USERNAME:PASSWORD@CLUSTER.mongodb.net/?retryWrites=true&w=majority
```

### 4. Create your .env file

```powershell
Copy-Item server\.env.example server\.env
notepad server\.env
```

Set `MONGODB_URI` to your connection string. Put in your real password, and add the database name `study_hall` between `.net/` and `?`:

```
MONGODB_URI=mongodb+srv://USERNAME:PASSWORD@CLUSTER.mongodb.net/study_hall?retryWrites=true&w=majority
```

Git ignores `.env`, so your password stays on your computer. Never put it in `.env.example`.

### 5. Add a JWT_SECRET

The server signs login tokens with this secret. Generate a random one:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Copy the output into `server\.env`:

```
JWT_SECRET=paste-the-long-random-text-here
```

Keep it private. Anyone who has it could log in as the admin. If you change it, everyone has to log in again.

### 6. Create your admin

```powershell
npm run create-admin
```

Type a username, then a password of at least 8 characters, twice. The password stays invisible while you type. There is no sign-up page, so this command is the only way to add an admin.

Forgot the password? In Atlas, open **Browse Collections**, delete your entry in `admins`, and run the command again.

### 7. Start the app

```powershell
npm run dev
```

Open <http://localhost:5173> and log in with your admin account. The Dashboard should show **Server connected** and **Database connected**.

Press `Ctrl+C` to stop. After changing `.env`, stop and start the app again.

## What each main file does

| File | Purpose |
| --- | --- |
| `package.json` | Holds the `npm run dev` command that starts client and server together |
| `server/server.js` | Starts the server and connects to the database |
| `server/app.js` | Sets up Express: routes first, then error handling |
| `server/config/db.js` | Connects to MongoDB and prints a clear error if it fails |
| `server/config/auth.js` | Cookie settings, and the check that `JWT_SECRET` is set |
| `server/models/Admin.js` | How an admin is stored: username, password hash, timestamps |
| `server/scripts/createAdmin.js` | The `npm run create-admin` command |
| `server/routes/` | Match a URL to a controller |
| `server/controllers/` | Do the work and send the answer |
| `server/middleware/errorMiddleware.js` | 404 response and central error handling |
| `server/controllers/authController.js` | Login, logout and "who am I?" |
| `server/middleware/requireAdmin.js` | Blocks requests from anyone who is not logged in |
| `server/middleware/loginLimiter.js` | Limits failed login attempts |
| `server/middleware/requireDatabase.js` | Clear error when the database is down |
| `server/config/fees.js` | Monthly fee for each cabin type, and when the first fee is due |
| `server/models/Cabin.js` | How a cabin is stored |
| `server/controllers/cabinController.js` | Lists, creates, updates and deletes cabins |
| `server/services/occupancyService.js` | Decides which cabins are occupied, and by whom |
| `server/models/Student.js` | How a student is stored, and the rule of one Active student per cabin |
| `server/controllers/studentController.js` | Lists, creates, updates and deletes students |
| `server/services/dateService.js` | Today's date in India, and the monthly due dates |
| `server/models/FeeDue.js` | One fee per student and due date, with its payments |
| `server/services/feeStatus.js` | Rules for the paid amount and the four statuses |
| `server/services/feeService.js` | Creates fee records, records and cancels payments |
| `server/services/feeJob.js` | Creates new fees at startup and every night at 00:05 |
| `server/controllers/feeController.js` | Lists fees, shows totals, checks payment input |
| `server/services/inputHelpers.js` | Input checks shared by the controllers |
| `server/scripts/setFeeStart.js` | The `npm run set-fee-start` command |
| `server/scripts/terminal.js` | Asks questions in the terminal, for both scripts |
| `server/tests/` | Automated tests for the dates and the fees |
| `client/vite.config.js` | Vite settings, including the proxy to the server |
| `client/src/main.jsx` | Starts React |
| `client/src/api.js` | Helper for all server calls; notices when the session has ended |
| `client/src/context/AuthContext.jsx` | Remembers who is logged in |
| `client/src/App.jsx` | Matches a URL to a page |
| `client/src/components/ProtectedRoute.jsx` | Sends logged-out visitors to the Login page |
| `client/src/components/Layout.jsx` | Sidebar, admin name, Logout button and page frame |
| `client/src/format.js` | Turns amounts, dates and cabin types into text for the screen |
| `client/src/components/CabinForm.jsx` | Pop-up form for adding and editing a cabin |
| `client/src/pages/Cabins.jsx` | Cabin counts, search, filters and list |
| `client/src/components/StudentForm.jsx` | Pop-up form for adding and editing a student |
| `client/src/pages/Students.jsx` | Student list with search, filters and pages |
| `client/src/pages/StudentDetails.jsx` | Everything about one student |
| `client/src/pages/Fees.jsx` | Fee totals, search, filters and list |
| `client/src/components/StudentFees.jsx` | Fees and payment history on the student page |
| `client/src/components/PaymentForm.jsx` | Pop-up form for recording a payment |
| `client/src/components/CancelPaymentForm.jsx` | Pop-up form for cancelling a payment |
| `client/src/components/Count.jsx` | Small box with a number and a label |
| `client/src/pages/Login.jsx` | The login form |
| `client/src/pages/` | One file per page |

How the health check travels:

```
Dashboard.jsx -> /api/health -> Vite proxy -> app.js -> healthRoutes.js -> healthController.js
```

## How login works

1. The Login page sends the username and password to the server.
2. The server compares the password with the stored bcrypt hash.
3. If they match, it puts a signed token (JWT) in an httpOnly cookie that lasts 1 day. JavaScript in the browser cannot read this cookie.
4. The browser sends the cookie with every request, and `requireAdmin` checks it.

In `server/app.js`, every route added below the `requireAdmin` line is protected automatically.

When hosting the app, set `NODE_ENV=production` so that the cookie is sent only over HTTPS.

## Changing the monthly fees

Edit the amounts in `server/config/fees.js`. The server always sets the fee from the cabin type, and ignores any fee sent by the browser.

After a change, restart the server. Future fees with no payment get the new amount. Fees that are already due keep the old one.

## Due dates

A fee is due every month on the same day as the joining date. If a month is too short, the last day of that month is used: joining on 31 January gives 28 (or 29) February, then 31 March. Dates always follow the calendar in India (Asia/Kolkata).

The first fee is due on the joining date. To make it one month later, change `FIRST_FEE_DUE` in `server/config/fees.js` before you add students.

## Fees

- The server creates the fees by itself: when a student is added, when the server starts, and every night at 00:05 in India. Each active student has all fees up to today, plus the next one.
- Paying late never moves the next due date.
- A wrong payment is cancelled with a reason, never deleted.
- "Track fees from" (on the student form) prevents old fees for students who joined before you used this system.

### Students added before Phase 5

They have no "Track fees from" date, so no fees are created for them until you choose one:

```powershell
npm run set-fee-start
```

The command lists these students, asks for the date, and shows what it will create. Nothing is saved until you type `yes`.

## Automated tests

```powershell
npm test
```

The fee tests need `MONGODB_URI` in `server/.env`; without it they are skipped. They use a separate database called `study_hall_test`, so your real data is not touched.

## API

| Request | Answer |
| --- | --- |
| `GET /api/health` | `{ "server": "running", "database": "connected" }` (or `"disconnected"`) |
| `POST /api/auth/login` | `{ "username": "..." }` and the login cookie, or status 401 |
| `POST /api/auth/logout` | Clears the cookie |
| `GET /api/auth/me` | `{ "username": "..." }`, or status 401 |
| `GET /api/cabins` | `cabins`, `counts` and `monthlyFees`. Optional: `?search=a-1&type=AC&status=Available` |
| `GET /api/cabins/:id` | One cabin |
| `POST /api/cabins` | Creates a cabin from `cabinNumber`, `type`, and optionally `floor` and `isActive` |
| `PUT /api/cabins/:id` | Updates a cabin (same fields) |
| `DELETE /api/cabins/:id` | Deletes a cabin |
| `GET /api/students` | `students`, `total`, `page` and `totalPages`. Optional: `?search=ravi&status=Active&type=AC&page=1&limit=10` |
| `GET /api/students/:id` | One student |
| `POST /api/students` | Creates a student from `name`, `studentNumber`, `mobileNumber`, `joiningDate` (`YYYY-MM-DD`), `cabinId`, and optionally `status`, `whatsappConsent` and `feesTrackedFrom` |
| `PUT /api/students/:id` | Updates a student (same fields). `status: "Inactive"` frees the cabin |
| `DELETE /api/students/:id` | Deletes a student and their fees. Refused if there are payments |
| `GET /api/students/:id/fees` | `fees`, `totalPending` and `totalOverdue` of one student |
| `GET /api/fees` | `fees`, `total`, `page` and `totalPages`. Optional: `?search=ravi&status=Overdue&dueMonth=2026-01&dueSoon=true&page=1&limit=10` |
| `GET /api/fees/summary` | `totalPending`, `totalOverdue` and `collectedThisMonth` |
| `POST /api/fees/:id/payments` | Records a payment from `amount`, `date`, `method`, `requestId`, and optionally `note` |
| `POST /api/fees/:id/payments/:paymentId/cancel` | Cancels a payment, with a `reason` |
| Unknown route | Status 404 when logged in, 401 when logged out |

Only the health check and login work without logging in.

Errors look like `{ "message": "..." }`, with status 400 (invalid input), 401 (not logged in), 404 (not found) or 409 (duplicate cabin or student number, or the cabin is occupied or inactive).

## Common problems

| Problem | Fix |
| --- | --- |
| `MONGODB_URI is missing` | Create `server/.env` (step 4) |
| `JWT_SECRET is missing or shorter than 32 characters` | Do step 5, then start the app again |
| `Too many failed login attempts` | Wait 15 minutes, or restart the server while developing |
| `bad auth` or `authentication failed` | Wrong database username or password in `.env` |
| `Could not connect to any servers` | Add your current IP address under Network Access in Atlas |
| `querySrv ECONNREFUSED` or `ENOTFOUND` | Check the cluster address. If it is right, your network's DNS may be blocking it: try another network, or DNS server 8.8.8.8 |
| `EADDRINUSE` (port 5000 in use) | Change `PORT` in `server/.env` and the proxy address in `client/vite.config.js` to the same new port |
| `npm install` is slow or a file is locked | The project is in OneDrive. Pause syncing, or move the project to a folder such as `C:\projects` |
