const fs = require("fs");
["tmp-units.js", "patch-index.js", "patch-playground.js", "patch-router.js", "patch-router2.js"].forEach(function (f) {
  try { fs.unlinkSync(f); } catch (e) { /* ignore */ }
});
console.log("cleaned");
