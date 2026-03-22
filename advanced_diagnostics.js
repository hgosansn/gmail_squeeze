import Database from "better-sqlite3";
const db = new Database("emails.db", { readonly: true }); // Open in readonly to avoid lock issues

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// Check for unread column dynamically
let hasUnread = false;
try {
  db.prepare("SELECT unread FROM emails LIMIT 1").get();
  hasUnread = true;
} catch (e) {
  // unread column doesn't exist yet
}

console.log("\n============================================================");
console.log("   GMAIL SQUEEZE: EXTENSIVE STORAGE DIAGNOSTIC");
console.log("============================================================\n");

// 1. OVERALL STATS
const stats = db.prepare("SELECT COUNT(*) as count, SUM(sizeEstimate) as totalSize FROM emails").get();
console.log(`TOTAL EMAILS ANALYZED: ${stats.count.toLocaleString()}`);
console.log(`TOTAL STORAGE ESTIMATE: ${formatBytes(stats.totalSize)}`);

if (hasUnread) {
  const unreadStats = db.prepare("SELECT COUNT(*) as count, SUM(sizeEstimate) as totalSize FROM emails WHERE unread = 1").get();
  console.log(`TOTAL UNREAD: ${unreadStats.count.toLocaleString()} (${formatBytes(unreadStats.totalSize)})`);
}

// 2. TOP STORAGE SENDERS (Newly Requested Category)
console.log("\n[1] HEAVY HITTERS: TOP 30 SENDERS BY STORAGE");
console.log("Total Size | Emails | Sender");
console.log("-----------|--------|-------");
const topStorage = db.prepare(`
  SELECT sender, SUM(sizeEstimate) as totalSize, COUNT(*) as count
  FROM emails
  GROUP BY sender
  ORDER BY totalSize DESC
  LIMIT 30
`).all();
topStorage.forEach(n => console.log(`${formatBytes(n.totalSize).padEnd(10)} | ${n.count.toString().padEnd(6)} | ${n.sender}`));

// 3. FREQUENCY TARGETS (High volume)
console.log("\n[2] NOISE TARGETS: TOP 30 SENDERS BY FREQUENCY");
console.log("Emails | Total Size | Sender");
console.log("-------|------------|-------");
const highFreq = db.prepare(`
  SELECT sender, COUNT(*) as count, SUM(sizeEstimate) as totalSize
  FROM emails
  GROUP BY sender
  ORDER BY count DESC
  LIMIT 30
`).all();
highFreq.forEach(n => console.log(`${n.count.toString().padEnd(6)} | ${formatBytes(n.totalSize).padEnd(10)} | ${n.sender}`));

// 4. TOPIC ANALYSIS (Keyword Grouping)
console.log("\n[3] TOPIC BREAKDOWN (By Subject Keywords)");
const topics = [
  { name: "Financial/Billing", keywords: ["invoice", "bill", "receipt", "payment", "statement", "order", "purchase", "stripe", "bank", "credit"] },
  { name: "Social/Alerts", keywords: ["linkedin", "facebook", "twitter", "comment", "mention", "reply", "follow", "connect", "invite"] },
  { name: "Newsletters/Updates", keywords: ["newsletter", "weekly", "daily", "digest", "update", "marketing", "promotion", "subscribe", "exclusive"] },
  { name: "Work/Tools", keywords: ["jira", "github", "gitlab", "slack", "notion", "trello", "zoom", "teams", "asana", "confluence"] },
  { name: "Travel/Bookings", keywords: ["booking", "flight", "hotel", "reservation", "airbnb", "trip", "confirm", "ticket"] },
];

topics.forEach(topic => {
  const query = topic.keywords.map(k => `subject LIKE '%${k}%'`).join(" OR ");
  const res = db.prepare(`SELECT COUNT(*) as count, SUM(sizeEstimate) as size FROM emails WHERE ${query}`).get();
  if (res.count > 0) {
    console.log(` - ${topic.name.padEnd(20)}: ${res.count.toString().padEnd(5)} emails (${formatBytes(res.size)})`);
  }
});

// 5. THREAD INTENSITY
console.log("\n[4] LARGE CONVERSATION THREADS (Top 30)");
console.log("Emails | Total Size | Thread ID / Subject");
console.log("-------|------------|-------");
const threads = db.prepare(`
  SELECT threadId, COUNT(*) as count, SUM(sizeEstimate) as size, subject
  FROM emails
  GROUP BY threadId
  ORDER BY size DESC
  LIMIT 30
`).all();
threads.forEach(t => console.log(` - ${t.count.toString().padEnd(6)} | ${formatBytes(t.size).padEnd(10)} | ${t.subject?.substring(0, 60)}...`));

// 6. STORAGE BY YEAR
console.log("\n[5] STORAGE BY YEAR");
const yearly = db.prepare(`
  SELECT strftime('%Y', date/1000, 'unixepoch') as year, COUNT(*) as count, SUM(sizeEstimate) as size
  FROM emails
  WHERE year IS NOT NULL
  GROUP BY year
  ORDER BY year DESC
`).all();
yearly.forEach(y => console.log(` - ${y.year}: ${y.count.toString().padEnd(6)} emails (${formatBytes(y.size)})`));

// 7. LARGEST INDIVIDUAL EMAILS
console.log("\n[6] TOP 20 LARGEST INDIVIDUAL EMAILS");
console.log("Size       | Date       | Subject");
const largest = db.prepare(`
  SELECT sizeEstimate, date, subject, sender
  FROM emails
  ORDER BY sizeEstimate DESC
  LIMIT 20
`).all();
largest.forEach(e => {
  const day = e.date ? new Date(e.date).toISOString().split('T')[0] : 'N/A';
  console.log(` - ${formatBytes(e.sizeEstimate).padEnd(10)} | ${day} | ${e.subject?.substring(0, 60)}...`);
});

// 8. UNREAD STORAGE (If available)
if (hasUnread) {
  console.log("\n[7] TOP 10 UNREAD SENDERS (By Storage)");
  const topUnread = db.prepare(`
    SELECT sender, SUM(sizeEstimate) as totalSize, COUNT(*) as count
    FROM emails
    WHERE unread = 1
    GROUP BY sender
    ORDER BY totalSize DESC
    LIMIT 10
  `).all();
  topUnread.forEach(n => console.log(` - ${formatBytes(n.totalSize).padEnd(10)} | ${n.count.toString().padEnd(6)} | ${n.sender}`));
}

// 9. ACTIONABLE INSIGHTS
console.log("\n============================================================");
console.log("            ACTIONABLE SUMMARY");
console.log("============================================================");
const largeAttach = db.prepare("SELECT COUNT(*) as count FROM emails WHERE sizeEstimate > 5242880").get(); // > 5MB
console.log(`> ${largeAttach.count} emails are larger than 5MB (Potential major space wins).`);
if (topStorage.length > 0) {
  console.log(`> Top storage sender '${topStorage[0].sender}' accounts for ${((topStorage[0].totalSize / stats.totalSize) * 100).toFixed(1)}% of analyzed storage.`);
}
console.log("============================================================\n");
