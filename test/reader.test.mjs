import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const read = filename => readFileSync(new URL("../" + filename, import.meta.url), "utf8");
const source = read("client.js");
const name = "dsh-prompt-reader";
const slot = "conversation.user.text.node";

function setup({ api = "both", lang = "en" } = {}) {
  const ui = {
    UserTextRun: "NativeText",
    MarkdownText: "Markdown",
    MarkdownDelegateProvider: "Delegate",
    FenceCodeBlock: "Fence",
    useMarkdownDelegate: () => ({
      fileImages: { resolve() { throw Error("Unexpected preview"); } },
      renderCode: fence => ({ host: fence.lang })
    })
  };
  let cursor = 0;
  let pending = [];
  const states = new WeakMap();
  let current;
  const react = {
    Component: class { constructor(props) { this.props = props; } },
    createElement: (type, props, ...children) => ({
      type, props: { ...props, children: children.length === 1 ? children[0] : children }
    }),
    useState(initial) {
      const state = current;
      const position = cursor++;
      if (!(position in state)) state[position] = initial;
      return [state[position], value => {
        state[position] = typeof value === "function" ? value(state[position]) : value;
      }];
    },
    useRef: initial => react.useState({ current: initial })[0],
    useLayoutEffect: effect => pending.push(effect),
    useSyncExternalStore: (_, get) => get(),
    useMemo: get => get(),
    useCallback: func => func
  };
  let reader, release, sheet;
  const document = {
    documentElement: { lang },
    createElement: () => ({ remove() { sheet = null; } }),
    head: { appendChild(el) { sheet = el; } }
  };
  const registry = {
    load({ id, factory }) {
      assert.equal(id, name);
      const plugin = factory(id => {
        if (id === "react") return react;
        if (api === "missing" || (api === "new" && !id.endsWith("/client"))) throw Error(id);
        return ui;
      });
      assert.deepEqual([...plugin.inject], ["slots"]);
      plugin.apply({
        effect(effect) { release = effect(); },
        slots: {
          inject(registered, callback) { assert.equal(registered, slot); callback(); },
          register(options, component) {
            assert.equal(options.name, slot);
            assert.equal(options.key, "text");
            assert.ok(options.priority < 100);
            reader = component;
          }
        }
      });
    }
  };
  runInNewContext(source, { window: { __ModuleLoader__: registry }, document });
  function render(component) {
    if (!states.has(component)) states.set(component, []);
    current = states.get(component);
    cursor = 0;
    pending = [];
    return component.type(component.props);
  }
  function mount(message, { mixed = false, attachment = false, echo = false, preview = false, formatted = true, empty = false } = {}) {
    const bubble = {
      parentElement: { childElementCount: attachment ? 2 : 1 },
      childNodes: Array(mixed ? 2 : 1),
      closest: selector => selector.includes("data-chat-flow-kind") ? {} : echo ? {} : null
    };
    const root = { parentElement: bubble, closest: selector => selector.includes("ellipsis") ? preview : bubble };
    const markdown = {
      textContent: empty ? "" : message.props.text, children: [{}], querySelector: () => formatted && !empty
    };
    const view = { ...markdown, firstElementChild: markdown, querySelector: () => false };
    for (let step = 0; step < 3; step++) {
      const node = render(message);
      if (node.props.ref) node.props.ref.current = root;
      if (node.props.className === "dpr-reader") node.props.children[0].props.ref.current = view;
      pending.forEach(effect => effect());
    }
    return render(message);
  }
  return { reader, render, mount, release, sheet: () => sheet };
}

function owner(text, props = {}) {
  return { interactive: true, raw: text, node: { id: "text", start: 0, end: text.length, data: { text } }, ...props };
}

function message(runtime, props) {
  return runtime.reader(props)?.props.children;
}

function toggleShown(node) {
  return !!node.props.children?.[2];
}

test("the host can install one web bundle with no runtime dependencies", () => {
  const manifest = JSON.parse(read("package.json"));
  assert.equal(manifest.name, name);
  assert.equal(manifest.dsh.client.platform, "web");
  assert.match(read(manifest.dsh.bundle.patch), /- insert:\s+- id: dsh-prompt-reader\s+name: dsh-prompt-reader/);
  assert.equal(manifest.dependencies, undefined);
  assert.equal(manifest.license, "MIT");
  assert.equal(manifest.author, "zeusxx");
});

test("the stylesheet is disposed with the plugin", () => {
  const runtime = setup();
  assert.equal(runtime.sheet().id, name + "-style");
  runtime.release();
  assert.equal(runtime.sheet(), null);
});

test("empty and replaced display values take precedence over the original", () => {
  const runtime = setup();
  const props = owner("**hidden**");
  for (const display of ["", null, 0]) {
    props.node.data.display = display;
    assert.equal(runtime.reader(props), null);
  }
  props.node.data.display = "••••";
  const shown = message(runtime, props);
  assert.equal(shown.props.text, "••••");
  assert.equal(runtime.render(shown).type, "NativeText");
  assert.ok(!JSON.stringify(shown).includes("hidden"));
});

test("the client module path and the plain fallback both work", () => {
  const modern = setup({ api: "new" });
  const props = owner("**example**");
  assert.ok(toggleShown(modern.mount(message(modern, props))));
  const missing = setup({ api: "missing" });
  const fallback = missing.render(message(missing, props));
  assert.equal(fallback.type, "span");
  assert.equal(fallback.props.children, props.raw);
});

test("a failed renderer gives the user the exact visible characters", () => {
  const guarded = setup().reader(owner("**what**\n\nnext"));
  const guard = new guarded.type(guarded.props);
  guard.state = guarded.type.getDerivedStateFromError(new Error());
  assert.equal(guard.render().props.children, "**what**\n\nnext");
});

test("source is available only for one whole, changed, durable message", () => {
  const text = "**line**\n  two";
  for (const context of [{}, { mixed: true }, { attachment: true }, { echo: true }, { preview: true }, { formatted: false }, { empty: true }]) {
    const runtime = setup();
    const view = runtime.mount(message(runtime, owner(text)), context);
    assert.equal(toggleShown(view), !Object.keys(context).length, JSON.stringify(context));
  }
  for (const prop of [{ interactive: false }, { node: { ...owner(text).node, start: 4 } },
    { node: { ...owner(text).node, end: text.length - 1 } }]) {
    const runtime = setup();
    assert.equal(toggleShown(runtime.mount(message(runtime, owner(text, prop)))), false);
  }
});

test("plain text and images never start an image-capable Markdown pass", () => {
  for (const text of ["继续", "![map](https://example.invalid/p.png)", "![map][ref]\n\n[ref]: ./p.png",
    "![local](file:///demo.png)", "~~~\n![no closing fence](x)", "```\n![test](x)\n```\n![out](x)"]) {
    const runtime = setup();
    const result = runtime.render(message(runtime, owner(text)));
    if (text === "继续") assert.equal(result.props.className, "dpr-plain");
    const output = text === "继续" ? result.props.children : result;
    assert.equal(output.type, "NativeText");
    assert.equal(output.props.text, text);
  }
});

test("image syntax inside a complete literal fence stays in the block", () => {
  const text = "**Read**\n\n```txt\n![map](./p.png)\n\n  end\n```\n\n**Done**";
  const runtime = setup();
  const parts = message(runtime, owner(text)).props.parts;
  assert.equal(parts.length, 3);
  assert.equal(parts[1].lang, "txt");
  assert.equal(parts[1].code, "![map](./p.png)\n\n  end");
  assert.equal(parts.some(part => typeof part === "string" && part.includes("![")), false);
});

test("text aliases get body controls, languages stay delegated, local previews stay off", () => {
  for (const [lang, next] of [["en", "Mono"], ["zh-CN", "等宽"]]) {
    const runtime = setup({ lang });
    const view = runtime.mount(message(runtime, owner("```\nHello\n```")));
    const provider = runtime.render(view.props.children[0].props.children);
    assert.equal(provider.props.fileImages, undefined);
    for (const language of ["txt", "Text", "plaintext", ""]) {
      const code = "  alpha\n\n  beta";
      const block = provider.props.renderCode({ lang: language, code });
      assert.equal(block.type, "Fence");
      assert.equal(block.props.code, code);
      const label = block.props.labels.toolbarLabels.codeLabel;
      const action = runtime.render(label).props.children[1];
      assert.equal(action.props.children, next);
      action.props.onClick();
      assert.equal(runtime.render(label).props.children[1].props["data-mono"], true);
      action.props.onClick();
    }
    assert.equal(provider.props.renderCode({ lang: "js", code: "42" }).host, "js");
  }
});

function logic() {
  let api;
  const registry = { load({ factory }) { api = factory(() => ({ Component: class {} })); } };
  runInNewContext(source.replace('return { inject: ["slots"], apply };',
    'return { panelPosition, sourceLines, cellsOf, sourceBlocks, delimitedText, unfinishedTasks, splitAroundChips, compareSources };'),
    { window: { __ModuleLoader__: registry } });
  return api;
}

test("reflow keeps menus fully on screen when the trigger scrolls out of view", () => {
  const { panelPosition } = logic();
  for (const [width, height] of [[320,568],[844,390],[390,844],[1280,800]]) {
    for (const top of [-600, -10, 0, 120, height-4, height+800]) {
      for (const right of [-130, 50, width+240]) {
        const { x, y } = panelPosition({top,right,bottom:top+24},225,228,width,height);
        assert.ok(x>=8 && x+225<=width-8);
        assert.ok(y>=8 && y+228<=height-8);
      }
    }
  }
  assert.equal(panelPosition({top:10,bottom:38,right:308},225,228,390,844).y,46);
  assert.equal(panelPosition({top:700,bottom:728,right:308},225,228,390,844).y,464);
});

test("block offsets preserve each occurrence, CRLF, trailing spaces, fences and escapes", () => {
  const { sourceBlocks } = logic();
  const table = " | 名称 | 号 | 空 |  \r\n | :-- | --: | --- |\r\n | a\\|b | 001 |   |   ";
  const code = "  ~~~~js meta\r\n   # fake  \r\n  ~~~\r\n  ~~~~  ";
  const first = "# 📚\r\n" + table + "\r\n\r\n## 📚\r\n" + code;
  const msg = first + "\r\n\r\n# 📚\r\n" + table;
  const parts = sourceBlocks(msg);
  assert.deepEqual(Array.from(parts, b => msg.slice(b.start, b.end)), [first, table, "## 📚\r\n"+code, code, "# 📚\r\n"+table, table]);
  assert.deepEqual(Array.from(parts, b => b.kind), ["section","table","section","code","section","table"]);
  assert.equal(parts.at(-1).start, msg.lastIndexOf(table));
});

test("source ranges fail closed on incomplete fences, quotes and non-tables", () => {
  const { sourceBlocks } = logic();
  for (const msg of ["a|b\n---|---|---\nx|y", "> # quoted\n> - [ ] item", "```js\n# title\n- [ ] item\n~", "a\\|b\n---", "#no space"]) {
    assert.equal(sourceBlocks(msg).length, 0, msg);
  }
});

test("tables recognize empty cells and a literal pipe after an even number of backslashes", () => {
  const { cellsOf } = logic();
  assert.deepEqual([...cellsOf("| | A\\|B | 001 | |")], ["","A\\|B","001",""]);
  assert.deepEqual([...cellsOf("a\\\\|b|c")], ["a\\\\","b","c"]);
  assert.deepEqual([...cellsOf("||x||")], ["","x",""]);
  assert.equal(cellsOf("a\\|b"), null);
});

test("spreadsheet export keeps empty cells, quotes and identifiers without activating formulas", () => {
  const { delimitedText } = logic();
  const rows = [["007","","A,B","x\ny",'He said "yes"'],["=1+1","-2.00"," +SUM(A1:A2)","@cmd",""]];
  assert.equal(delimitedText(rows,","),'007,,"A,B","x\ny","He said ""yes"""\r\n\'=1+1,-2.00,\' +SUM(A1:A2),\'@cmd,');
  assert.equal(delimitedText([["01","a\tb",""]],"\t"), '01\t"a\tb"\t');
});

test("unfinished tasks preserve hierarchy without reviving completed parents or unrelated siblings", () => {
  const { unfinishedTasks } = logic();
  const checklist = "- [x] a\r\n- [X] b\r\n  - [x] c\r\n  - [ ] d\r\n    more  \r\n- [ ] e\r\n  - f\r\n  - [x] g\r\n- h";
  const result = unfinishedTasks(checklist);
  assert.equal(result.count, 2);
  assert.equal(result.text, "- b\r\n  - [ ] d\r\n    more  \r\n- [ ] e\r\n  - f");
  assert.equal(unfinishedTasks("- [x] a\n- [X] b").text, "");
  assert.equal(unfinishedTasks("1. [X] a\n2. [ ] b").text, "2. [ ] b");
  assert.equal(unfinishedTasks("a\n- [ ] b"), null);
  assert.equal(unfinishedTasks("- [ ] a\n  - [x] b\n    - [ ] c").text, "- [ ] a\n  - b\n    - [ ] c");
});

test("standalone log ranges stop before the request and never hide the whole message", () => {
  const { sourceBlocks } = logic();
  const log = Array.from({length:300},(_,i)=>i+" INFO done").join("\n");
  const text = log + "\n\n最后请解释第 30 行";
  const range = sourceBlocks(text)[0];
  assert.equal(range.kind,"material");
  assert.equal(range.rows,300);
  assert.equal(text.slice(range.start,range.end),log);
  assert.equal(sourceBlocks(log).length,0);
  assert.equal(sourceBlocks("导言\n\n"+log+"\n请只看最后一行。").length,0);
  assert.equal(sourceBlocks("# 标题\n\n"+log+"\n请回信。").some(b=>b.kind==="material"),false);
  const msg = "开头\n\n" + log + "\n# 总结";
  assert.deepEqual(Array.from(sourceBlocks(msg), b => b.kind),["material","section"]);
});

test("adjacent text fragments keep boundaries around native file chips", () => {
  const { splitAroundChips } = logic();
  assert.deepEqual({...splitAroundChips("## 题\n\n- 核对 ", "right")}, { left: undefined, body:"## 题\n", right:"- 核对 " });
  assert.deepEqual({...splitAroundChips(" 和 **清单**。\n\n正文", "left")}, { left:" 和 **清单**。", body:"\n正文", right:undefined });
  assert.deepEqual({...splitAroundChips(" 与 ", "leftright")}, { left:" 与 ", body:"", right:undefined });
  assert.deepEqual({...splitAroundChips("\n- [ ] ", "leftright")}, { left:"", body:"", right:"- [ ] " });
});

test("review aligns unambiguous table cells and refuses to guess when row keys move or repeat", () => {
  const { compareSources } = logic();
  const a = "| Item | Price |\n| --- | --- |\n| 001 | 3 |\n| 002 | 4 |";
  const b = a.replace("4 |","7 |");
  const result = compareSources(a,b);
  assert.ok(result.cells);
  assert.deepEqual({...result.changes[0]}, {row:2,col:2,id:"002",header:"Price",before:"4",after:"7"});
  for (const value of [b.replace("002","001"),b.replace("002","003"),b.replace("Price","Note"),b+"\n| 003 | 2 |"]) {
    const diff = compareSources(a,value);
    assert.ok(!diff.cells && diff.changes.length);
  }
  const duplicate = a.replace("002","001");
  assert.ok(!compareSources(duplicate,duplicate.replace("4 |","5 |")).cells);
  assert.ok(!compareSources("","").changes.length);
});

test("checklists show inserted and deleted lines with stable line numbers, including repeated lines", () => {
  const { compareSources } = logic();
  const { changes } = compareSources("- [ ] one\n- [ ] two\n- [ ] one","- [ ] one\n- [x] two\n- [ ] one\n- [ ] new");
  assert.deepEqual(changes.map(x=>({...x})).reduce((out,x)=>[...out,x],[]), [
    {oldLine:2,before:"- [ ] two"}, {newLine:2,after:"- [x] two"}, {newLine:4,after:"- [ ] new"}
  ]);
  assert.equal(compareSources("a\r\n  b","a\n  b").changes.length,0);
  assert.equal(compareSources("a\n  b","a\n b").changes.length,2);
});

test("large comparisons retain common edges with bounded matrix size", () => {
  const { compareSources } = logic();
  const result = compareSources("head\n"+"a\n".repeat(2000)+"end","head\n"+"b\n".repeat(2000)+"end");
  assert.equal(result.coarse,true);
  assert.equal(result.changes.length,4000);
  assert.equal(result.changes.at(-1).newLine,2001);
});
