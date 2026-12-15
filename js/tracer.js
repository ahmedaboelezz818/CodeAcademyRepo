/* Interprets a small JavaScript subset from the acorn AST (no eval) and records every step. */
(root => {
  const ALLOWED = new Set("Program VariableDeclaration VariableDeclarator Identifier Literal ArrayExpression BinaryExpression LogicalExpression UnaryExpression UpdateExpression AssignmentExpression MemberExpression CallExpression ExpressionStatement BlockStatement IfStatement ForStatement ForOfStatement WhileStatement FunctionDeclaration ReturnStatement BreakStatement ContinueStatement TemplateLiteral TemplateElement".split(" "));
  const OPS = { "+":(a,b)=>a+b, "-":(a,b)=>a-b, "*":(a,b)=>a*b, "/":(a,b)=>a/b, "%":(a,b)=>a%b, "**":(a,b)=>a**b,
    "<":(a,b)=>a<b, ">":(a,b)=>a>b, "<=":(a,b)=>a<=b, ">=":(a,b)=>a>=b, "===":(a,b)=>a===b, "!==":(a,b)=>a!==b, "==":(a,b)=>a==b, "!=":(a,b)=>a!=b };
  const BREAK = {}, CONTINUE = {};
  const show = v => Array.isArray(v) ? `[${v.map(show).join(", ")}]` : v?.node ? "function" : typeof v === "string" ? JSON.stringify(v) : String(v);

  function check(node) {
    if (Array.isArray(node)) return node.forEach(check);
    if (!node || typeof node.type !== "string") return;
    if (!ALLOWED.has(node.type) || node.async || node.generator) throw { line: node.loc.start.line, unsupported: node.type };
    Object.values(node).forEach(v => v && typeof v === "object" && check(v));
  }

  function trace(code, parser, limit = 500) {
    const steps = [], output = [], stack = [];
    let line = 1, work = 0;
    const fail = message => { throw { line, message }; };
    const scope = parent => ({ vars: new Map(), parent });
    const find = (s, name) => { while (s) { if (s.vars.has(name)) return s; s = s.parent; } fail(`${name} is not defined`); };
    const collect = s => { const out = {}; for (; s?.parent !== undefined; s = s.parent) for (const [k, b] of s.vars) if (!(k in out)) out[k] = show(b.value); return out; };
    const snap = (node, note) => {
      line = node.loc.start.line;
      if (steps.length >= limit) fail("step limit");
      steps.push({ line, note, output: [...output], frames: stack.map(f => ({ name: f.name, vars: collect(f.scope) })) });
    };
    const size = v => { if ((typeof v === "string" || Array.isArray(v)) && v.length > 1000) fail("value too large"); return v; };
    const key = (n, s) => {
      const o = ev(n.object, s), k = n.computed ? ev(n.property, s) : n.property.name;
      if (!(Array.isArray(o) || typeof o === "string") || !(k === "length" || (Number.isInteger(k) && k >= 0 && k < 1000))) fail("unsupported property");
      return [o, k];
    };
    const assign = (target, s, make) => {
      if (target.type === "Identifier") {
        const b = find(s, target.name).vars.get(target.name);
        if (b.constant) fail(`cannot reassign const ${target.name}`);
        const old = b.value; b.value = size(make(old)); return [old, b.value];
      }
      const [o, k] = key(target, s);
      if (!Array.isArray(o) || k === "length") fail("unsupported assignment");
      const old = o[k]; o[k] = make(old); return [old, o[k]];
    };
    function ev(n, s) {
      if (++work > 20000) fail("step limit");
      switch (n.type) {
        case "Literal": if (n.regex || n.bigint) fail("unsupported literal"); return n.value;
        case "Identifier": return n.name === "undefined" ? undefined : find(s, n.name).vars.get(n.name).value;
        case "ArrayExpression": return n.elements.map(e => e && ev(e, s));
        case "TemplateLiteral": return size(n.quasis.map((q, i) => q.value.cooked + (i < n.expressions.length ? String(ev(n.expressions[i], s)) : "")).join(""));
        case "BinaryExpression": return OPS[n.operator] ? size(OPS[n.operator](ev(n.left, s), ev(n.right, s))) : fail("unsupported operator");
        case "LogicalExpression": { const a = ev(n.left, s); return n.operator === "&&" ? a && ev(n.right, s) : n.operator === "||" ? a || ev(n.right, s) : a ?? ev(n.right, s); }
        case "UnaryExpression": { const a = ev(n.argument, s); return n.operator === "!" ? !a : n.operator === "-" ? -a : n.operator === "+" ? +a : n.operator === "typeof" ? typeof a : fail("unsupported operator"); }
        case "UpdateExpression": { const [old, now] = assign(n.argument, s, v => n.operator === "++" ? v + 1 : v - 1); return n.prefix ? now : old; }
        case "AssignmentExpression": { const value = ev(n.right, s), op = n.operator.slice(0, -1); return assign(n.left, s, v => !op ? value : OPS[op] ? OPS[op](v, value) : fail("unsupported operator"))[1]; }
        case "MemberExpression": { const [o, k] = key(n, s); return o[k]; }
        case "CallExpression": return call(n, s);
        default: return fail("unsupported " + n.type);
      }
    }
    function call(n, s) {
      const c = n.callee, args = () => n.arguments.map(a => ev(a, s));
      if (c.type === "MemberExpression" && !c.computed) {
        if (c.object.name === "console" && c.property.name === "log") { output.push(args().map(v => typeof v === "string" ? v : show(v)).join(" ")); return; }
        const list = ev(c.object, s);
        if (Array.isArray(list) && c.property.name === "push") { list.push(...args()); return size(list).length; }
        if (Array.isArray(list) && c.property.name === "pop") return list.pop();
        fail("unsupported method");
      }
      const fn = ev(c, s), values = args();
      if (!fn?.node) fail("not a function");
      if (stack.length > 30) fail("call stack too deep");
      const inner = scope(fn.scope);
      fn.node.params.forEach((p, i) => p.type === "Identifier" ? inner.vars.set(p.name, { value: values[i] }) : fail("unsupported parameter"));
      stack.push({ name: fn.node.id.name, scope: inner });
      snap(fn.node, { call: `${fn.node.id.name}(${values.map(show).join(", ")})` });
      const result = block(fn.node.body.body, inner);
      stack.pop();
      return result?.value;
    }
    function declare(n, s) {
      for (const d of n.declarations) {
        if (d.id.type !== "Identifier") fail("unsupported declaration");
        const value = d.init ? ev(d.init, s) : undefined;
        s.vars.set(d.id.name, { value, constant: n.kind === "const" });
        snap(n, { set: `${d.id.name} = ${show(value)}`, type: Array.isArray(value) ? "array" : typeof value });
      }
    }
    function test(n, node, s, turn) {
      const result = !!ev(node, s);
      snap(n, { condition: code.slice(node.start, node.end), result, turn });
      return result;
    }
    function run(n, s) {
      const frame = stack.at(-1), outer = frame.scope;
      switch (n.type) {
        case "VariableDeclaration": return declare(n, s);
        case "FunctionDeclaration": return;
        case "ExpressionStatement": ev(n.expression, s); return snap(n, { run: code.slice(n.start, n.end) });
        case "BlockStatement": { const inner = scope(s); frame.scope = inner; const r = block(n.body, inner); frame.scope = outer; return r; }
        case "IfStatement": return test(n, n.test, s) ? run(n.consequent, s) : n.alternate && run(n.alternate, s);
        case "ReturnStatement": { const value = n.argument ? ev(n.argument, s) : undefined; snap(n, { returns: show(value) }); return { value }; }
        case "BreakStatement": return BREAK;
        case "ContinueStatement": return CONTINUE;
        case "WhileStatement": case "ForStatement": case "ForOfStatement": {
          const inner = scope(s); frame.scope = inner;
          let result;
          const items = n.type === "ForOfStatement" ? ev(n.right, s) : null;
          if (n.init) n.init.type === "VariableDeclaration" ? declare(n.init, inner) : ev(n.init, inner);
          for (let turn = 1; ; turn++) {
            if (items) {
              if (turn > items.length) break;
              const name = n.left.declarations?.[0].id.name ?? fail("unsupported loop");
              inner.vars.set(name, { value: items[turn - 1] });
              snap(n, { set: `${name} = ${show(items[turn - 1])}`, turn });
            } else if (n.test && !test(n, n.test, inner, turn)) break;
            const r = run(n.body, inner);
            if (r === BREAK) break;
            if (r && r !== CONTINUE) { result = r; break; }
            if (n.update) ev(n.update, inner);
          }
          frame.scope = outer;
          return result;
        }
        default: fail("unsupported " + n.type);
      }
    }
    function block(body, s) {
      for (const n of body) if (n.type === "FunctionDeclaration") s.vars.set(n.id.name, { value: { node: n, scope: s } });
      for (const n of body) { const r = run(n, s); if (r) return r; }
    }
    try {
      const tree = parser.parse(code, { ecmaVersion: 2022, locations: true });
      check(tree);
      const globals = { vars: new Map(), parent: null };
      stack.push({ name: "global", scope: globals });
      block(tree.body, globals);
      snap({ loc: { start: { line } } }, { end: true });
      return { steps };
    } catch (e) {
      return { steps, error: { line: e.loc?.line ?? e.line ?? line, message: e.unsupported ? "unsupported " + e.unsupported : e.message } };
    }
  }
  root.trace = trace;
  if (typeof module !== "undefined") module.exports = trace;
})(globalThis);
