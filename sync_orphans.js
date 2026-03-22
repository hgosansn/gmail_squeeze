import { google } from "googleapis";
import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import pLimit from "p-limit";

const TOKEN_PATH = path.join(process.cwd(), "token.json");
const db = new Database("emails.db");

async function authorize() {
  if (!fs.existsSync(TOKEN_PATH)) {
    throw new Error("Missing token.json. Please run ingest.js first.");
  }
  const credentials = JSON.parse(fs.readFileSync(TOKEN_PATH));
  const auth = google.auth.fromJSON(credentials);
  return auth;
}

async function syncOrphans() {
  try {
    const auth = await authorize();
    const gmail = google.gmail({ version: "v1", auth });
    
    // Get all IDs from local DB
    const localEmails = db.prepare("SELECT id FROM emails").all();
    if (localEmails.length === 0) {
      console.log("No local emails to sync.");
      return;
    }

    console.log(`Checking ${localEmails.length} local emails for orphans (deleted on Google)...`);

    const limit = pLimit(50); 
    let orphansFound = 0;
    let processed = 0;

    const tasks = localEmails.map(email => limit(async () => {
      try {
        // We use 'minimal' format to save bandwidth/quota
        await gmail.users.messages.get({
          userId: 'me',
          id: email.id,
          format: 'minimal' 
        });
      } catch (err) {
        // 404 means the message is gone or in trash (which we want to treat as gone for analysis)
        if (err.code === 404) {
          db.prepare("DELETE FROM emails WHERE id = ?").run(email.id);
          orphansFound++;
        }
      } finally {
        processed++;
        if (processed % 500 === 0) {
          process.stdout.write(`  Processed ${processed}/${localEmails.length}...\r`);
        }
      }
    }));

    await Promise.all(tasks);
    console.log(`\n\nSync complete!`);
    console.log(` - Total Scanned: ${localEmails.length}`);
    console.log(` - Removed: ${orphansFound} emails that no longer exist on Google.`);

  } catch (error) {
    console.error("\nSync failed:", error.message);
  }
}

syncOrphans();
