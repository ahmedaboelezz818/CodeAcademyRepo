/* Minimal static file server for local visual checks. */
const http = require("http");
const fs = require("fs");
const path = require("path");

const root = __dirname;
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon"
};

http.createServer(function (req, res) {
  let urlPath = decodeURIComponent(req.url.split("?")[0]);
  if (urlPath.endsWith("/")) urlPath += "index.html";
  const filePath = path.join(root, urlPath);
  fs.readFile(filePath, function (err, data) {
    if (err) {
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        return fs.readFile(path.join(filePath, "index.html"), function (e2, d2) {
          if (e2) { res.writeHead(404); res.end("not found"); return; }
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
          res.end(d2);
          return;
        });
      }
      res.writeHead(404);
      res.end("not found: " + urlPath);
      return;
    }
    res.writeHead(200, { "Content-Type": types[path.extname(filePath)] || "application/octet-stream" });
    res.end(data);
  });
}).listen(8931, function () {
  console.log("serving on 8931");
});
