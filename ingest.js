import fs from "fs";
import path from "path";
import { google } from "googleapis";
import { authenticate } from "@google-cloud/local-auth";
import pLimit from "p-limit";
import Database from "better-sqlite3";

const SCOPES = ["https://www.googleapis.com/auth/gmail.modify"];
const TOKEN_PATH = path.join(process.cwd(), "token.json");
const CREDENTIALS_PATH = path.join(process.cwd(), "credentials.json");

// AGGRESSIVE Rate Limiting (Targeting ~50-60 req/sec)
const CONCURRENT_REQUESTS = 25;       
const INDIVIDUAL_REQUEST_DELAY = 100; 
const BATCH_COOLDOWN = 500;           

const db = new Database("emails.db");

db.exec(`
CREATE TABLE IF NOT EXISTS emails (
  id TEXT PRIMARY KEY,
  threadId TEXT,
  sender TEXT,
  subject TEXT,
  date INTEGER,
  sizeEstimate INTEGER,
  unread INTEGER
)
`);

async function loadSavedCredentialsIfExist() {
  try {
    if (fs.existsSync(TOKEN_PATH)) {
      const content = fs.readFileSync(TOKEN_PATH);
      const credentials = JSON.parse(content);
      return google.auth.fromJSON(credentials);
    }
  } catch (err) {
    return null;
  }
}

async function saveCredentials(client) {
  const content = fs.readFileSync(CREDENTIALS_PATH);
  const keys = JSON.parse(content);
  const key = keys.installed || keys.web;
  const payload = JSON.stringify({
    type: "authorized_user",
    client_id: key.client_id,
    client_secret: key.client_secret,
    refresh_token: client.credentials.refresh_token,
  });
  fs.writeFileSync(TOKEN_PATH, payload);
}

async function authorize() {
  let client = await loadSavedCredentialsIfExist();
  if (client) return client;
  
  const authClient = await authenticate({
    scopes: SCOPES,
    keyfilePath: CREDENTIALS_PATH,
  });
  
  if (authClient.credentials) {
    await saveCredentials(authClient);
  }
  return authClient;
}

function extractHeader(headers, name) {
  const h = headers.find(h => h.name.toLowerCase() === name.toLowerCase());
  return h ? h.value : null;
}

async function ingestMailbox(auth) {
  const gmail = google.gmail({ version: "v1", auth });
  const limit = pLimit(CONCURRENT_REQUESTS);

  const insert = db.prepare(`
    INSERT OR IGNORE INTO emails
    (id, threadId, sender, subject, date, sizeEstimate, unread)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const exists = db.prepare("SELECT 1 FROM emails WHERE id = ?");

  console.log("Verifying connection...");
  const profile = await gmail.users.getProfile({ userId: "me" });
  console.log(`Connected to: ${profile.data.emailAddress}`);

  let nextPageToken = null;
  let totalProcessed = 0;

  do {
    const res = await gmail.users.messages.list({
      userId: "me",
      maxResults: 500,
      pageToken: nextPageToken
    });

    const messages = res.data.messages || [];
    
    // Filter out messages we already have in the DB before fetching
    const newMessages = messages.filter(msg => !exists.get(msg.id));
    const skipped = messages.length - newMessages.length;

    console.log(`Batch: ${messages.length} total. New: ${newMessages.length}. Skipped: ${skipped}.`);

    const tasks = newMessages.map(msg =>
      limit(async () => {
        try {
          const m = await gmail.users.messages.get({
            userId: "me",
            id: msg.id,
            format: "metadata",
            metadataHeaders: ["From", "Subject", "Date"]
          });

          const headers = m.data.payload.headers;
          const sender = extractHeader(headers, "From");
          const subject = extractHeader(headers, "Subject");
          const dateStr = extractHeader(headers, "Date");
          const date = dateStr ? new Date(dateStr).getTime() : null;
          const unread = m.data.labelIds?.includes("UNREAD") ? 1 : 0;

          insert.run(
            msg.id,
            m.data.threadId,
            sender,
            subject,
            date,
            m.data.sizeEstimate,
            unread
          );

          await new Promise(r => setTimeout(r, INDIVIDUAL_REQUEST_DELAY));
        } catch (err) {
          if (err.code === 429) {
            console.warn("Rate limit hit, cooling down...");
            await new Promise(r => setTimeout(r, 5000));
          } else {
            console.error(`Error fetching ${msg.id}:`, err.message);
          }
        }
      })
    );

    await Promise.all(tasks);
    
    totalProcessed += messages.length;
    const count = db.prepare("SELECT COUNT(*) as total FROM emails").get();
    console.log(`Total Progress: ~${totalProcessed} scanned. DB Size: ${count.total} emails.`);
    
    nextPageToken = res.data.nextPageToken;
    if (nextPageToken && newMessages.length > 0) {
      await new Promise(r => setTimeout(r, BATCH_COOLDOWN));
    }

  } while (nextPageToken);
}

(async () => {
  try {
    const auth = await authorize();
    await ingestMailbox(auth);
    console.log("\nIngestion complete!");
  } catch (error) {
    console.error("Failed:", error.message);
    process.exit(1);
  }
})();
