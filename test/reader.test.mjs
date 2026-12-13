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
    const output = runtime.render(message(runtime, owner(text)));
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
