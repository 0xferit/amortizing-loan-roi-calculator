// Gives each script and stylesheet in index.html a version taken from its contents, so that
// browsers never pair a new page with files cached from an older one.
// Run "node scripts/version.js" after changing any of them.
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");

const root = path.join(__dirname, "..");
const read = (name) => fs.readFileSync(path.join(root, name), "utf8").replace(/\r\n/g, "\n");

function versioned(html) {
  return html.replace(/(src|href)="([\w-]+\.(?:js|css))(?:\?v=\w*)?"/g, (_, attribute, file) =>
    `${attribute}="${file}?v=${createHash("sha256").update(read(file)).digest("hex").slice(0, 8)}"`);
}

module.exports = { read, versioned };

if (require.main === module) fs.writeFileSync(path.join(root, "index.html"), versioned(read("index.html")));
