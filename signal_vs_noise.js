import Database from "better-sqlite3";
const db = new Database("emails.db");

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

console.log("\n--- SIGNAL VS NOISE ANALYSIS ---\n");

// 1. PROJECTED SIGNAL: Likely Human Conversations
console.log("[SIGNALS] Likely Human Conversations (Back-and-forth):");
const conversations = db.prepare(`
  SELECT subject, sender, COUNT(*) as msgs, SUM(sizeEstimate) as size
  FROM emails
  WHERE subject LIKE 'Re:%' OR subject LIKE 'Fwd:%'
  GROUP BY threadId
  ORDER BY msgs DESC
  LIMIT 10
`).all();

conversations.forEach(c => {
  console.log(` - [${c.msgs} msgs] ${c.subject?.substring(0, 50)}... (from ${c.sender})`);
});

// 2. PROJECTED SIGNAL: Personal/Rare Contacts
console.log("\n[SIGNALS] One-off Contacts (Possible personal/important docs):");
const rare = db.prepare(`
  SELECT sender, COUNT(*) as count, MAX(subject) as sampleSubject
  FROM emails
  GROUP BY sender
  HAVING count <= 3
  ORDER BY count ASC
  LIMIT 10
`).all();

rare.forEach(r => {
  console.log(` - ${r.sender?.padEnd(40)} | Example: ${r.sampleSubject?.substring(0, 30)}`);
});

// 3. THE NOISE: Automated/Generic Senders
console.log("\n[NOISE] Likely Automated (High volume, non-conversational):");
const noise = db.prepare(`
  SELECT sender, COUNT(*) as count, SUM(sizeEstimate) as size
  FROM emails
  WHERE subject NOT LIKE 'Re:%' 
    AND (sender LIKE '%noreply%' OR sender LIKE '%no-reply%' OR sender LIKE '%notification%' OR sender LIKE '%info@%' OR sender LIKE '%alert%')
  GROUP BY sender
  ORDER BY size DESC
  LIMIT 10
`).all();

noise.forEach(n => {
  console.log(` - ${formatBytes(n.size).padEnd(10)} | ${n.count.toString().padEnd(5)} emails | ${n.sender}`);
});

console.log("\n---------------------------------");
console.log("SUGGESTION: Copy a 'Noise' sender email and search in Gmail:");
console.log("  'from:sender@example.com older_than:1y'");
console.log("to quickly delete years of automated bulk storage.");
