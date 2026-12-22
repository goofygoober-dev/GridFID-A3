# Idea Vault (Cloudflare edition)

The Idea Vault in the Goofy Goober look (the same palette and type as Off Script), hosted on
Cloudflare Pages. Only your Google account can open it.

**How it's locked down, in two layers:**

1. **Cloudflare Access** sits in front of the whole site. Anyone who visits gets a Google sign-in
   screen, and only the email addresses in your Access policy get through.
2. **The site checks again.** Every page and API request has to carry Access's signed token, and the
   email inside it must be on `ALLOWED_EMAILS`. A request that gets around Access (for example through
   the `*.pages.dev` address) is refused. Until Access is set up, the site shows "Locked" to everyone.

Your ideas live in a Cloudflare D1 database. Nothing personal is committed to this public repo: the
seed data stays in `seed/`, which is gitignored.

## One-time setup (about 20 minutes)

You need a free Cloudflare account and a Google account.

### 1. Make a Google sign-in client (Google Cloud Console)

1. Go to console.cloud.google.com, create a project (e.g. "idea-vault").
2. **APIs & Services → OAuth consent screen**: choose External, fill in the app name and your email,
   and add yourself as a test user.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**, type **Web application**.
   - Authorized JavaScript origin: `https://<your-team>.cloudflareaccess.com`
   - Authorized redirect URI: `https://<your-team>.cloudflareaccess.com/cdn-cgi/access/callback`
4. Keep the Client ID and Client secret open for step 2. Don't paste them anywhere else.

`<your-team>` is the Zero Trust team name you pick in step 2.

### 2. Turn on Google login in Cloudflare Zero Trust

1. Cloudflare dashboard → **Zero Trust**. Pick a team name (this is `<your-team>`); the free plan is fine.
2. **Settings → Authentication → Login methods → Add new → Google**. Paste the Client ID and secret,
   then press **Test**. You should see your Google account come back.

### 3. Create the database and deploy

```bash
cd vault-site
npm install
npx wrangler login
npx wrangler d1 create idea-vault        # copy the database_id into wrangler.toml
npm run db:init                          # creates the table
npm run db:seed                          # loads your ideas from seed/export (if present)
npm run deploy                           # first deploy creates the Pages project "idea-vault"
```

### 4. Put Access in front of the site

Zero Trust → **Access → Applications → Add an application → Self-hosted**.

- Domain: `idea-vault.pages.dev`. Add a second entry for `*.idea-vault.pages.dev` so preview links
  are covered, plus your custom domain if you add one (e.g. `vault.goofygoober.tech`).
- Identity providers: **Google only**. Turn on "Instant auth" so you skip the chooser.
- Policy: Action **Allow**, Include → **Emails** → your Google address.
- Save, then copy the **Application Audience (AUD) Tag** from the application's overview.

### 5. Tell the site about Access

In `wrangler.toml` set `ACCESS_TEAM_DOMAIN = "<your-team>.cloudflareaccess.com"` and
`ACCESS_AUD = "<the AUD tag>"`. Then add your email as a secret and redeploy:

```bash
npx wrangler pages secret put ALLOWED_EMAILS --project-name idea-vault   # your Google address
npm run deploy
```

Open `https://idea-vault.pages.dev`. You should land on Google sign-in, then the vault.

### Optional: "Ask Claude" and star feedback

These need an Anthropic API key (create one in the Claude Console), stored as a secret:

```bash
npx wrangler pages secret put ANTHROPIC_API_KEY --project-name idea-vault
```

Without it the site works fully and the Ask Claude box stays hidden. The default model is Claude
Opus 5.6 at low effort, and it needs 30-day data retention on your Anthropic org.

## Local development

```bash
printf 'DEV_NO_AUTH=true\n' > .dev.vars     # skips Access, but only on localhost
npm run dev                                 # http://localhost:8788
npx wrangler d1 execute idea-vault --local --file=seed/seed.sql   # optional: local copy of your ideas
npm test                                    # sign-in check tests
```

## Moving data from the claude.ai vault

Export the `ideas` and `goals` collections as JSON files into `seed/export/ideas/*.json` and
`seed/export/goals/*.json` (Claude can do this for you), then run `npm run db:seed`.
