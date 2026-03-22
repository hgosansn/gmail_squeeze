import { google } from "googleapis";
import Database from "better-sqlite3";
import readline from "readline";
import fs from "fs";
import path from "path";

const TOKEN_PATH = path.join(process.cwd(), "token.json");
const db = new Database("emails.db");
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

async function authorize() {
  if (!fs.existsSync(TOKEN_PATH)) {
    throw new Error("Missing token.json. Please run ingest.js first.");
  }
  const credentials = JSON.parse(fs.readFileSync(TOKEN_PATH));
  const auth = google.auth.fromJSON(credentials);
  return auth;
}

const question = (query) => new Promise((resolve) => rl.question(query, resolve));

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

async function cleanup() {
  try {
    const auth = await authorize();
    const gmail = google.gmail({ version: "v1", auth });

    console.log("\n====================================================");
    console.log("   GMAIL NOISE REDUCTION: INTERACTIVE CLEANUP");
    console.log("====================================================\n");
    
    // Get Top 30 Noise Senders
    const candidates = db.prepare(`
      SELECT sender, COUNT(*) as count, SUM(sizeEstimate) as totalSize 
      FROM emails 
      GROUP BY sender 
      ORDER BY count DESC 
      LIMIT 30
    `).all();

    if (candidates.length === 0) {
      console.log("No data found in database. Run ingest.js first.");
      rl.close();
      return;
    }

    console.log("TOP 30 NOISE SENDERS (By Email Count):");
    console.log("ID  | Emails | Storage    | Sender");
    console.log("----|--------|------------|-------");
    candidates.forEach((c, i) => {
      const id = (i + 1).toString().padEnd(3);
      const count = c.count.toString().padEnd(6);
      const size = formatBytes(c.totalSize).padEnd(10);
      console.log(`${id} | ${count} | ${size} | ${c.sender}`);
    });

    const input = await question("\nSelect IDs to delete (e.g. '1', '1,3,5', or '10-15') or 'q' to quit: ");
    
    if (input.toLowerCase() === 'q' || !input.trim()) {
      rl.close();
      return;
    }

    // Parse selection (handles 1, 2, 3 and 5-10)
    const selectedIndices = new Set();
    const parts = input.split(',');
    parts.forEach(part => {
      const trimmed = part.trim();
      if (trimmed.includes('-')) {
        const [start, end] = trimmed.split('-').map(n => parseInt(n.trim()));
        for (let i = start; i <= end; i++) {
          if (candidates[i - 1]) selectedIndices.add(i - 1);
        }
      } else {
        const idx = parseInt(trimmed) - 1;
        if (candidates[idx]) selectedIndices.add(idx);
      }
    });

    if (selectedIndices.size === 0) {
      console.log("No valid selections made.");
      rl.close();
      return;
    }

    const targets = Array.from(selectedIndices).map(idx => candidates[idx]);
    const totalEmails = targets.reduce((sum, t) => sum + t.count, 0);
    const totalSize = targets.reduce((sum, t) => sum + t.totalSize, 0);

    console.log("\n--- DELETION SUMMARY ---");
    targets.forEach(t => console.log(` - ${t.sender} (${t.count} emails)`));
    console.log(`\nTOTAL IMPACT: ${totalEmails} emails | ${formatBytes(totalSize)} will be moved to Trash.`);

    const confirm = await question(`\nAre you absolutely sure you want to trash these ${totalEmails} emails? (yes/no): `);

    if (confirm.toLowerCase() === 'yes') {
      for (const target of targets) {
        const messages = db.prepare("SELECT id FROM emails WHERE sender = ?").all(target.sender);
        const ids = messages.map(m => m.id);

        console.log(`\nTrashing ${ids.length} emails from ${target.sender}...`);

        // Batch size for Gmail API is 1000
        const batchSize = 1000;
        for (let i = 0; i < ids.length; i += batchSize) {
          const chunk = ids.slice(i, i + batchSize);
          await gmail.users.messages.batchModify({
            userId: 'me',
            requestBody: {
              ids: chunk,
              addLabelIds: ['TRASH'],
              removeLabelIds: ['INBOX', 'UNREAD', 'SPAM']
            }
          });
          process.stdout.write(`  Syncing with Google: ${Math.min(i + batchSize, ids.length)}/${ids.length}...\r`);
        }

        // Remove from local DB
        const deleteStmt = db.prepare("DELETE FROM emails WHERE sender = ?");
        deleteStmt.run(target.sender);
      }

      console.log(`\n\nSUCCESS: All selected emails have been trashed and removed from emails.db.`);
    } else {
      console.log("Cleanup cancelled.");
    }

  } catch (error) {
    console.error("\nCleanup failed:", error.message);
  } finally {
    rl.close();
  }
}

cleanup();
