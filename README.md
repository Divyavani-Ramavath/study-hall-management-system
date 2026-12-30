# Smart Study Hall Management System

A web app for managing a study hall: students, cabins, monthly fees, due dates, reports and WhatsApp fee reminders.

**Current state: Phase 1 of 8 (project setup).** The pages other than the Dashboard are placeholders.

Built with React (Vite), Node.js, Express and MongoDB (Mongoose).

## Setup on Windows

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

### 5. Start the app

```powershell
npm run dev
```

Open <http://localhost:5173>. The Dashboard should show **Server connected** and **Database connected**.

Press `Ctrl+C` to stop. After changing `.env`, stop and start the app again.

## What each main file does

| File | Purpose |
| --- | --- |
| `package.json` | Holds the `npm run dev` command that starts client and server together |
| `server/server.js` | Starts the server and connects to the database |
| `server/app.js` | Sets up Express: routes first, then error handling |
| `server/config/db.js` | Connects to MongoDB and prints a clear error if it fails |
| `server/routes/` | Match a URL to a controller |
| `server/controllers/` | Do the work and send the answer |
| `server/middleware/errorMiddleware.js` | 404 response and central error handling |
| `server/models/` | Empty for now: Mongoose data models |
| `server/services/` | Empty for now: shared logic, such as sending WhatsApp messages |
| `client/vite.config.js` | Vite settings, including the proxy to the server |
| `client/src/main.jsx` | Starts React |
| `client/src/App.jsx` | Matches a URL to a page |
| `client/src/components/Layout.jsx` | Sidebar and page frame |
| `client/src/pages/` | One file per page |

How the health check travels:

```
Dashboard.jsx -> /api/health -> Vite proxy -> app.js -> healthRoutes.js -> healthController.js
```

## API

| Request | Answer |
| --- | --- |
| `GET /api/health` | `{ "server": "running", "database": "connected" }` (or `"disconnected"`) |
| Unknown route | Status 404 and `{ "message": "Route not found: ..." }` |

## Common problems

| Problem | Fix |
| --- | --- |
| `MONGODB_URI is missing` | Create `server/.env` (step 4) |
| `bad auth` or `authentication failed` | Wrong database username or password in `.env` |
| `Could not connect to any servers` | Add your current IP address under Network Access in Atlas |
| `querySrv ECONNREFUSED` or `ENOTFOUND` | Check the cluster address. If it is right, your network's DNS may be blocking it: try another network, or DNS server 8.8.8.8 |
| `EADDRINUSE` (port 5000 in use) | Change `PORT` in `server/.env` and the proxy address in `client/vite.config.js` to the same new port |
| `npm install` is slow or a file is locked | The project is in OneDrive. Pause syncing, or move the project to a folder such as `C:\projects` |
