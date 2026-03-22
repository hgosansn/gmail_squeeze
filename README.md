# Gmail Squeeze 🍋

**Gmail Squeeze** is a powerful CLI toolkit designed to help you reclaim your inbox and storage by identifying and "squeezing" out the noise. It syncs your email metadata to a local SQLite database, allowing for lightning-fast analysis and bulk deletion of thousands of emails in seconds.

## 🚀 The Value: Signal vs. Noise

Most of your Gmail storage is likely occupied by "noise"—automated notifications, newsletters, and alerts you'll never read again. Gmail Squeeze helps you:
- **Identify the bloat:** See exactly which senders are eating up your gigabytes.
- **Find the signals:** Protect human conversations and rare personal contacts.
- **Bulk Delete with Satisfaction:** Nuking 5,000+ "noreply" emails in one go is incredibly satisfying.

---

## 🛠 Script Examples

### 1. Ingest: Sync Your Data
First, pull your email metadata into a local database for fast querying.
```bash
node ingest.js
```
*Tip: This uses aggressive rate limiting to safely sync thousands of records without hitting API quotas.*

### 2. Analyze: Storage Insights
Find out where your space went.
```bash
node analyze.js
```
**Example Output:**
```text
--- Gmail Storage Insights ---

Estimated Total Storage: 4.2 GB

Top 10 Senders (by total storage used):
1. promos@big-store.com: 850 MB (1,240 emails)
2. alerts@cloud-service.com: 420 MB (5,300 emails)
...
```

### 3. Signal vs. Noise: Intelligence
Separate human "Signals" from automated "Noise".
```bash
node signal_vs_noise.js
```
- **Signals:** Human-to-human threads (Re: / Fwd:) and rare one-off contacts.
- **Noise:** Senders like `noreply@`, `notifications@`, or `alert@`.

### 4. Interactive Cleanup: The Squeeze 🍋
The core tool. Interactively review top offenders and delete their emails in bulk.
```bash
node interactive_cleanup.js
```
**The Satisfaction:**
```text
[?] Delete all 4,521 emails from 'no-reply@social-media.com'? (y/n)
> y
[SUCCESS] 4,521 emails moved to Trash. Storage reclaimed: ~240 MB.
```

### 🔧 Advanced Tools
- **Advanced Diagnostics:** Detailed checks for unread emails and metadata health.
  ```bash
  node advanced_diagnostics.js
  ```
- **Sync Orphans:** Re-sync or clean up email records that might have been partially processed.
  ```bash
  node sync_orphans.js
  ```

---

## 🔌 Setup & Connection

### 1. Google Cloud Project
1. Go to the [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project.
3. Enable the **Gmail API**.
4. Configure the **OAuth Consent Screen** (Internal/Test).
5. Create **OAuth 2.0 Client IDs** (Desktop Application).
6. Download the JSON file and rename it to `credentials.json` in this directory.

### 2. Install Dependencies
```bash
npm install
```

### 3. Authenticate
Run the ingest script for the first time:
```bash
node ingest.js
```
A browser window will open asking for permissions. Once authorized, a `token.json` file will be created, and your emails will begin syncing.

---

## 📝 Notes
- **Safety First:** `interactive_cleanup.js` moves emails to the **Trash**, not permanent deletion. You can still recover them from your Gmail Trash for 30 days.
- **Local DB:** All data is stored in `emails.db`. You can query it directly using any SQLite client for custom analysis.
