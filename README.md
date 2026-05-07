# SimpleOR

Surgical workflow accountability platform. SPD tray prep → case cart → in-room operative workflow → missing item reporting → extra item suggestions → approval → template standardization.

---

## How to get this onto your computer and into GitHub

### Step 1 — Install the tools you need

You need two programs. If you already have them, skip ahead.

**Git** — the program that sends code to GitHub.
- Mac: open Terminal and run `xcode-select --install`
- Windows: download from [git-scm.com](https://git-scm.com/download/win) and run the installer

**Node.js** — the engine that runs the app.
- Go to [nodejs.org](https://nodejs.org), click the big green **LTS** button, download and run the installer

To check that both installed correctly, open Terminal and run:
```
git --version
node --version
```
Both should print a version number. If they do, you're good.

---

### Step 2 — Download this project to your computer

Open Terminal and run these three commands, one at a time. Press Enter after each one.

```bash
# 1. Go to your Desktop (or wherever you want the project to live)
cd ~/Desktop

# 2. Download the project from GitHub
git clone https://github.com/clarkpoynter/SimpleOR-v1.git

# 3. Go into the project folder
cd SimpleOR-v1
```

You now have the project on your computer.

---

### Step 3 — Install the code libraries

The project needs about 30 external libraries to run (things like the Supabase client, the UI components, etc.). They aren't stored in GitHub — you install them locally with one command:

```bash
npm install
```

This takes about 1–2 minutes. You'll see a lot of text scroll by. That's normal.

---

### Step 4 — Add your Supabase credentials

The app connects to a Supabase database. You need to tell it where your database is and how to authenticate.

**4a.** Create your environment file:
```bash
cp .env.local.example .env.local
```

**4b.** Open `.env.local` in any text editor (TextEdit on Mac, Notepad on Windows) and fill in the three values:

```
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
```

To find these values: go to [supabase.com](https://supabase.com) → open your project → click **Settings** in the left sidebar → click **API**. Copy the **Project URL**, the **anon public** key, and the **service_role** key into the file.

> `.env.local` is listed in `.gitignore` — it will never be uploaded to GitHub. Your keys stay private.

---

### Step 5 — Set up the database

In your Supabase project, click **SQL Editor** in the left sidebar. Run the three files in the `database/` folder in this order — copy the contents of each file and paste it into the SQL Editor, then click **Run**:

1. `database/01_schema.sql` — creates all the tables
2. `database/02_rls_policies.sql` — sets up the security rules
3. `database/03_seed.sql` — loads demo data (optional but recommended for testing)

---

### Step 6 — Run it locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. You should see the SimpleOR login page.

---

### Step 7 — Push your changes to GitHub

When you've made changes and want to save them to GitHub:

```bash
# 1. See what files you changed
git status

# 2. Stage all the changes
git add .

# 3. Save a snapshot with a description of what changed
git commit -m "describe what you changed here"

# 4. Send it to GitHub
git push
```

**If Git asks for a username and password:**
GitHub no longer accepts your account password for this. You need a **Personal Access Token** instead. Here's how to get one:

1. Go to [github.com](https://github.com) and sign in
2. Click your profile photo (top right) → **Settings**
3. Scroll all the way down the left sidebar and click **Developer settings**
4. Click **Personal access tokens** → **Tokens (classic)**
5. Click **Generate new token (classic)**
6. Give it a name (e.g. "SimpleOR"), check the **repo** box, click **Generate token**
7. Copy the token — it looks like `ghp_xxxxxxxxxxxxxxxxxxxx`
8. When Git asks for your password, paste the token instead

You only need to do this once. After that, Git remembers it.

---

### Step 8 — Deploy to the web (optional)

The easiest way to put this on the internet for free:

1. Go to [vercel.com](https://vercel.com) and sign in with your GitHub account
2. Click **Add New Project**
3. Find **SimpleOR-v1** in the list and click **Import**
4. Before clicking Deploy, click **Environment Variables** and add the same three variables from your `.env.local` file
5. Click **Deploy**

Vercel will give you a public URL (like `simpleor-v1.vercel.app`) in about 2 minutes.

---

## Project structure

```
SimpleOR-v1/
├── database/           SQL files to set up your Supabase database
├── src/
│   ├── app/            Every page in the app (Next.js routing)
│   │   ├── (app)/      Authenticated pages (dashboard, cases, SPD, etc.)
│   │   └── (auth)/     Login page
│   ├── actions/        Server functions (form submissions, database writes)
│   ├── components/     Reusable UI pieces
│   ├── lib/            Supabase client, auth helpers, data fetchers
│   └── types/          TypeScript type definitions
├── .env.local.example  Template for your credentials (copy → .env.local)
├── package.json        List of libraries the project needs
└── tailwind.config.ts  Styling configuration
```

---

## Tech stack

- **Next.js 15** — the web framework
- **TypeScript** — typed JavaScript (catches bugs before they happen)
- **Tailwind CSS** — utility-first styling
- **Supabase** — database, authentication, and row-level security
- **Zod** — input validation on server actions
- **Lucide React** — icons
