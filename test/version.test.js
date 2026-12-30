const test = require("node:test");
const assert = require("node:assert/strict");
const { read, versioned } = require("../scripts/version.js");

test("index.html loads the current version of every script and stylesheet", () => {
  const html = read("index.html");
  for (const file of ["calc.js", "script.js", "styles.css"]) assert.match(html, new RegExp(`"${file}\\?v=\\w{8}"`));
  assert.equal(html, versioned(html), "Run: node scripts/version.js");
});
