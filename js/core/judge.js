/* Isolated code judge for the local demo.
   User code runs inside an opaque-origin sandboxed iframe and a Web Worker with a hard timeout.
   It has no access to the page, the session or localStorage. Production must replace this with a
   server-side judge; the UI labels demo evaluation accordingly. */
window.CA = window.CA || {};

CA.judge = (() => {
  const workerMain = function () {
    function stable(value) {
      if (value === undefined) return "undefined";
      try { return JSON.stringify(value); } catch { return String(value); }
    }
    self.onmessage = function (event) {
      const data = event.data || {};
      const results = [];
      const started = performance.now();
      let fn;
      try {
        // eslint-disable-next-line no-eval
        fn = (0, eval)(String(data.code) + "\n;(" + String(data.entry) + ")");
      } catch (error) {
        self.postMessage({ done: true, results: [], error: `${error.name}: ${error.message}`, runtime: 0 });
        return;
      }
      if (typeof fn !== "function") {
        self.postMessage({ done: true, results: [], error: `${data.entry} is not a function`, runtime: 0 });
        return;
      }
      (data.tests || []).forEach(function (test, index) {
        const t0 = performance.now();
        try {
          const output = fn.apply(null, test.args || []);
          const actual = output === undefined ? null : JSON.parse(JSON.stringify(output));
          results.push({ index, pass: stable(actual) === stable(test.expected), actual, expected: test.expected, ms: Math.round(performance.now() - t0) });
        } catch (error) {
          results.push({ index, pass: false, error: `${error.name}: ${error.message}`, ms: Math.round(performance.now() - t0) });
        }
      });
      self.postMessage({ done: true, results, runtime: Math.round(performance.now() - started) });
    };
  };

  const runnerDoc = `<script>
var workerMain = ${workerMain.toString()};
addEventListener("message", function (event) {
  var data = event.data || {};
  if (!data.judge) return;
  var worker, finished = false;
  try {
    worker = new Worker(URL.createObjectURL(new Blob(["(" + workerMain.toString() + ")()"], { type: "application/javascript" })));
  } catch (error) {
    parent.postMessage({ judge: data.judge, done: true, error: "Worker unavailable", results: [] }, "*");
    return;
  }
  var timer = setTimeout(function () {
    if (finished) return;
    finished = true;
    worker.terminate();
    parent.postMessage({ judge: data.judge, done: true, timedOut: true, results: [] }, "*");
  }, data.timeout || 4000);
  worker.onmessage = function (message) {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    worker.terminate();
    parent.postMessage(Object.assign({ judge: data.judge }, message.data), "*");
  };
  worker.onerror = function (error) {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    worker.terminate();
    parent.postMessage({ judge: data.judge, done: true, error: error.message || "Worker error", results: [] }, "*");
  };
  worker.postMessage({ code: data.code, entry: data.entry, tests: data.tests });
});
<\/script>`;

  let counter = 0;

  function run({ code, entry, tests, timeout = 4000 }) {
    if (!/^[A-Za-z_$][\w$]*$/.test(String(entry || ""))) {
      return Promise.reject(new Error("Invalid entry function"));
    }
    const id = `judge-${Date.now()}-${counter++}`;
    return new Promise((resolve) => {
      const frame = document.createElement("iframe");
      frame.setAttribute("sandbox", "allow-scripts");
      frame.setAttribute("aria-hidden", "true");
      frame.style.cssText = "position:fixed;inset-block-end:0;inset-inline-end:0;width:0;height:0;border:0;visibility:hidden";
      let settled = false;
      const finish = (payload) => {
        if (settled) return;
        settled = true;
        clearTimeout(hardStop);
        window.removeEventListener("message", onMessage);
        frame.remove();
        const results = payload.results || [];
        resolve({
          passed: results.filter((r) => r.pass).length,
          total: payload.timedOut ? (tests || []).length : results.length || (tests || []).length,
          results,
          runtime: payload.runtime || 0,
          error: payload.error || (payload.timedOut ? "TIME_LIMIT" : ""),
          timedOut: !!payload.timedOut
        });
      };
      const onMessage = (event) => {
        if (event.source !== frame.contentWindow) return;
        if (!event.data || event.data.judge !== id) return;
        if (event.data.done) finish(event.data);
      };
      const hardStop = setTimeout(() => finish({ done: true, timedOut: true, results: [] }), timeout + 2500);
      window.addEventListener("message", onMessage);
      frame.srcdoc = runnerDoc;
      frame.onload = () => frame.contentWindow.postMessage({ judge: id, code, entry, tests, timeout }, "*");
      document.body.append(frame);
    });
  }

  return { run };
})();
