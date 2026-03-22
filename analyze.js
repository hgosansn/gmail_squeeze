import Database from "better-sqlite3";
const db = new Database("emails.db");

function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

console.log("\n--- Gmail Storage Insights ---\n");

// 1. Total Storage Estimated
const totalStorage = db.prepare("SELECT SUM(sizeEstimate) as total FROM emails").get();
console.log(`Estimated Total Storage: ${formatBytes(totalStorage.total || 0)}`);

// 2. Top 10 Senders by Size
console.log("\nTop 10 Senders (by total storage used):");
const topSendersBySize = db.prepare(`
  SELECT sender, SUM(sizeEstimate) as totalSize, COUNT(*) as count
  FROM emails
  GROUP BY sender
  ORDER BY totalSize DESC
  LIMIT 10
`).all();

topSendersBySize.forEach((row, i) => {
  console.log(`${i + 1}. ${row.sender}: ${formatBytes(row.totalSize)} (${row.count} emails)`);
});

// 3. Largest Emails
console.log("\nTop 10 Largest Individual Emails:");
const largestEmails = db.prepare(`
  SELECT subject, sender, sizeEstimate, DATE(date/1000,'unixepoch') as day
  FROM emails
  ORDER BY sizeEstimate DESC
  LIMIT 10
`).all();

largestEmails.forEach((row, i) => {
  console.log(`${i + 1}. [${formatBytes(row.sizeEstimate)}] ${row.subject} (from ${row.sender} on ${row.day})`);
});

// 4. Oldest Emails (possible candidates for deletion)
console.log("\nOldest 5 Emails (check for legacy data):");
const oldestEmails = db.prepare(`
  SELECT subject, sender, DATE(date/1000,'unixepoch') as day
  FROM emails
  WHERE date IS NOT NULL
  ORDER BY date ASC
  LIMIT 5
`).all();

oldestEmails.forEach((row, i) => {
  console.log(`${i + 1}. ${row.day}: ${row.subject} (from ${row.sender})`);
});

console.log("\n----------------------------\n");
console.log("Tip: Use these sender names in Gmail search (e.g., 'from:sender@example.com') to bulk delete.");
