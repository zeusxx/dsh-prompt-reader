window.__ModuleLoader__.load({
  id: "dsh-prompt-reader",
  factory(require) {
    "use strict";
    const React = require("react");
    const { createElement: element, useLayoutEffect, useRef, useState } = React;
    const slot = "conversation.user.text.node";
    const translations = {
      en: {
        original: "Original text", mono: "Mono", body: "Text",
        toMono: "Switch this block to monospace", toBody: "Switch this block to body text",
        source: "Show source", formatted: "Show formatted",
        copy: "Copy", copied: "Copied", wrap: "Wrap lines", unwrap: "Turn off line wrap",
        footnotes: "Footnotes"
      },
      zh: {
        original: "原文", mono: "等宽", body: "正文",
        toMono: "切换为等宽字体", toBody: "切换为正文字体",
        source: "查看源码", formatted: "查看排版",
        copy: "复制", copied: "已复制", wrap: "自动换行", unwrap: "取消换行",
        footnotes: "脚注"
      }
    };

    let ui;
    function primitives() {
      if (ui) return ui;
      for (const id of ["@deepseek-ai/dsh-client-ui-primitives", "@deepseek-ai/dsh-client-ui-primitives/client"]) {
        try {
          const candidate = require(id);
          if (candidate?.UserTextRun) return ui = candidate;
        } catch {}
      }
      return {};
    }

    function language() {
      return /^zh\b/i.test(document.documentElement.lang || navigator.language) ? translations.zh : translations.en;
    }

    const subscribers = new Set();
    let observer;
    function subscribe(notify) {
      subscribers.add(notify);
      if (!observer) {
        observer = new MutationObserver(() => subscribers.forEach(update => update()));
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
      }
      return () => {
        subscribers.delete(notify);
        if (!subscribers.size) {
          observer.disconnect();
          observer = undefined;
        }
      };
    }

    function visibleText({ node, raw }) {
      const display = node?.data?.display;
      const value = display === undefined ? node?.data?.text ?? raw : display;
      return typeof value === "string" ? value : "";
    }

    function wholeMessage(root, { node, raw, interactive }, text) {
      if (!interactive || node?.id !== "text" || node.start !== 0 || node.end !== text.length ||
          raw !== text || node.data?.display !== undefined) return false;
      const bubble = root.closest("[data-message-bubble]");
      if (!bubble || !bubble.closest('[data-chat-flow-kind="user"],[data-chat-flow-kind="steering"]') ||
          bubble.closest('[data-submission-echo],[data-pending-steering],[contenteditable="true"]') ||
          bubble.parentElement?.childElementCount !== 1) return false;
      for (let part = root; part !== bubble; part = part.parentElement) {
        if (!part.parentElement || part.parentElement.childNodes.length !== 1) return false;
      }
      return true;
    }

    function nativeText({ text }) {
      const { UserTextRun } = primitives();
      return UserTextRun ? element(UserTextRun, { text }) : element("span", null, text);
    }

    class Guard extends React.Component {
      state = { failed: false };
      static getDerivedStateFromError() {
        return { failed: true };
      }
      render() {
        return this.state.failed ? element("span", null, this.props.text) : this.props.children;
      }
    }

    function TextLabel({ words }) {
      const [mono, setMono] = useState(false);
      const action = mono ? words.toBody : words.toMono;
      return element("span", { className: "dpr-label", "data-text-interaction-exclude": "" },
        element("span", null, words.original),
        element("button", {
          className: "dpr-font", type: "button", "aria-label": action, title: action,
          "data-mono": mono, onClick: () => setMono(value => !value)
        }, mono ? words.body : words.mono)
      );
    }

    function safeParts(text) {
      if (!text.includes("![")) return [text];
      const lines = text.split(/\r?\n/);
      const parts = [];
      let start = 0;
      for (let index = 0; index < lines.length; index++) {
        const open = /^(`{3,}|~{3,})[ \t]*([\w.+-]*)[ \t]*$/.exec(lines[index]);
        if (!open) continue;
        let close = index + 1;
        for (; close < lines.length; close++) {
          const end = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(lines[close]);
          if (end && end[1].startsWith(open[1])) break;
        }
        if (close === lines.length) return null;
        const code = lines.slice(index + 1, close).join("\n");
        if (code.includes("![")) {
          const before = lines.slice(start, index).join("\n");
          if (before.includes("![")) return null;
          if (before.trim()) parts.push(before);
          parts.push({ code, lang: open[2].toLowerCase(), streaming: false });
          start = close + 1;
        }
        index = close;
      }
      const after = lines.slice(start).join("\n");
      if (after.includes("![")) return null;
      if (after.trim()) parts.push(after);
      return parts;
    }

    function BlockMarkdown({ parts }) {
      const { MarkdownText, MarkdownDelegateProvider, useMarkdownDelegate, FenceCodeBlock } = primitives();
      const delegate = useMarkdownDelegate();
      const words = React.useSyncExternalStore(subscribe, language);
      const labels = React.useMemo(() => ({
        code: {
          copyLabel: words.copy, copiedLabel: words.copied,
          toolbarLabels: {
            codeLabel: element(TextLabel, { words }), wrapLabel: words.wrap, unwrapLabel: words.unwrap
          }
        },
        footnotes: words.footnotes
      }), [words]);
      const renderCode = React.useCallback(fence => {
        if (!fence.lang || /^(text|txt|plaintext)$/i.test(fence.lang)) {
          return element(FenceCodeBlock, { code: fence.code, labels: labels.code });
        }
        return delegate.renderCode
          ? delegate.renderCode(fence)
          : element(FenceCodeBlock, { ...fence, labels: labels.code });
      }, [delegate, labels]);
      return element(MarkdownDelegateProvider, { ...delegate, fileImages: undefined, renderCode },
        parts.map((part, index) => typeof part === "string"
          ? element(MarkdownText, { key: index, text: part, labels })
          : element("div", { key: index, className: "dpr-literal" }, renderCode(part))));
    }

    function hasFormatting(container, text) {
      const markdown = container?.firstElementChild;
      if (!markdown) return false;
      return container.children.length > 1 || markdown.children.length > 1 ||
        !!markdown.querySelector("strong,em,del,a,code,pre,ul,ol,blockquote,h1,h2,h3,h4,h5,h6,table,hr,br,math,sup,input") ||
        markdown.textContent.trim() !== text.trim();
    }

    function scrollParent(button) {
      for (let parent = button.parentElement; parent; parent = parent.parentElement) {
        if (/^(auto|scroll)$/.test(getComputedStyle(parent).overflowY) && parent.scrollHeight > parent.clientHeight) return parent;
      }
      return null;
    }

    function SourceIcon({ source }) {
      return element("svg", {
        width: 16, height: 16, viewBox: "0 0 20 20", fill: "none",
        stroke: "currentColor", strokeWidth: 1.55, strokeLinecap: "round", strokeLinejoin: "round",
        "aria-hidden": true
      }, element("path", { d: source ? "M3 4h14M3 8h9M3 12h14M3 16h7" : "M5.5 6 1.5 10l4 4m9-8 4 4-4 4M12 3 8 17" }));
    }

    function Message({ owner, text, parts }) {
      const root = useRef(null);
      const view = useRef(null);
      const anchor = useRef(null);
      const words = React.useSyncExternalStore(subscribe, language);
      const [mode, setMode] = useState("plain");
      const [formatted, setFormatted] = useState(false);
      const [showSource, setShowSource] = useState(false);
      const canToggle = mode === "message" && formatted;
      const source = canToggle && showSource;
      useLayoutEffect(() => {
        if (mode === "literal") return;
        const node = root.current;
        if (view.current && !view.current.textContent.trim() && !view.current.querySelector("hr, input, math")) {
          setMode("literal");
          return;
        }
        const bubble = node.closest("[data-message-bubble]");
        const next = !bubble || node.closest('[class*="_ellipsis"]') ? "plain"
          : wholeMessage(node, owner, text) ? "message" : "segment";
        if (next !== mode) setMode(next);
        if (next === "message" && view.current) {
          const changed = hasFormatting(view.current, text);
          if (changed !== formatted) setFormatted(changed);
        } else if (showSource) {
          setShowSource(false);
        }
      });
      useLayoutEffect(() => {
        if (!anchor.current) return;
        const { button, top, parent } = anchor.current;
        anchor.current = null;
        if (button.isConnected && parent) parent.scrollTop += button.getBoundingClientRect().top - top;
      }, [source]);
      function toggle(event) {
        const button = event.currentTarget;
        anchor.current = { button, top: button.getBoundingClientRect().top, parent: scrollParent(button) };
        setShowSource(open => !open);
      }
      if (mode === "literal") return element(nativeText, { text });
      if (mode === "plain") {
        return element("span", { ref: root, style: { display: "contents" } }, element(nativeText, { text }));
      }
      return element("div", { ref: root, className: "dpr-reader" },
        element("div", { ref: view, className: "dpr-formatted", hidden: source }, element(BlockMarkdown, { parts })),
        source && element("pre", { className: "dpr-source" }, text),
        canToggle && element("div", { className: "dpr-tools", "data-text-interaction-exclude": "" },
          element("button", { className: "dpr-toggle", type: "button", onClick: toggle },
            element(SourceIcon, { source }), source ? words.formatted : words.source))
      );
    }

    function Reader(owner) {
      const text = visibleText(owner);
      if (!text) return null;
      const { MarkdownText, MarkdownDelegateProvider, useMarkdownDelegate, FenceCodeBlock } = primitives();
      const plain = owner.node?.data?.display !== undefined || text !== owner.raw ||
        !MarkdownText || !MarkdownDelegateProvider || !useMarkdownDelegate || !FenceCodeBlock ||
        !/[\n\r*~_+`#<>[\\|$:&@.-]/.test(text);
      const parts = plain ? null : safeParts(text);
      return element(Guard, { text },
        parts ? element(Message, { owner, text, parts, key: text }) : element(nativeText, { text }));
    }

    const styles = `
[data-message-bubble]:has(.dpr-reader) { min-width: 0; box-sizing: border-box; }
.dpr-reader { min-width: 0; max-width: 100%; white-space: normal; overflow-wrap: anywhere; }
.dpr-formatted > * + * { margin-top: .8em; }
.dpr-formatted[hidden] { display: none !important; }
.dpr-formatted > * > :first-child { margin-top: 0; }
.dpr-formatted > * > :last-child { margin-bottom: 0; }
.dpr-formatted :is(p, li, h1, h2, h3, h4, h5, h6) { white-space: pre-wrap; }
.dpr-formatted p { margin: 0 0 .55em; }
.dpr-formatted :last-child > p:last-child { margin-bottom: 0; }
.dpr-formatted li:has(> ul, > ol, > p) { white-space: normal; }
.dpr-formatted blockquote { margin: .8em 0; padding-left: .8em; }
.dpr-formatted hr { margin: 1em 0; }
.dpr-formatted .contains-task-list > .task-list-item { list-style: none; }
.dpr-formatted .contains-task-list:not(:has(>li:not(.task-list-item))) { padding-left: 0; }
.dpr-formatted .task-list-item > input[type="checkbox"]:disabled {
  appearance: none; width: 1em; height: 1em; margin: 0 .25em 0 0; vertical-align: -.12em;
  border: 1.4px solid currentColor; border-radius: .24em; color: inherit; opacity: .8; background: transparent;
}
.dpr-formatted .task-list-item > input:checked::after {
  content: ""; display: block; width: .28em; height: .52em; margin: .03em auto 0;
  border: solid currentColor; border-width: 0 .13em .13em 0; transform: rotate(45deg);
}
.dpr-formatted [class*="_tableScroll"] { max-width: 100%; overflow-x: auto; padding-bottom: 4px; }
.dpr-formatted :is(th,td) { box-sizing: border-box; min-width: 86px; padding: 8px 12px; }
.dpr-formatted th { background: color-mix(in srgb, currentColor 8%, transparent); }
.dpr-formatted :not(pre) > code { display: inline; overflow-wrap: anywhere; white-space: pre-wrap;
  box-decoration-break: clone; -webkit-box-decoration-break: clone; padding: 1px 5px; }
.dpr-reader .dpr-formatted a { color: color-mix(in srgb, var(--dsw-alias-link) 80%, currentColor); text-decoration: underline; text-underline-offset: .16em; text-decoration-thickness: 1px; }
.dpr-reader .md-code-block { --dsl-code-block-border-radius: 10px; }
.dpr-reader .md-code-block [data-code-block-banner] {
  box-sizing: border-box; min-height: 40px; padding: 6px 10px 3px 16px; gap: 4px;
  font: 13px/18px var(--dsw-font-family, sans-serif); color: var(--dsw-alias-label-secondary);
}
.dpr-reader [data-code-block-banner] [class*="_language"] { font: inherit; color: inherit; }
.dpr-reader [data-code-block-banner] button { min-width: 32px; min-height: 32px; color: inherit; }
.dpr-reader [data-code-block-banner] button svg { width: 16px; height: 16px; }
.dpr-reader .md-code-block pre { padding: 4px 16px 15px; }
.dpr-reader [data-code-block-banner]:has(.dpr-label) > :first-child,
.dpr-reader [data-code-block-banner] [class*="_language"]:has(.dpr-label) { flex: 1; min-width: 0; }
.dpr-label { display: flex; align-items: center; justify-content: space-between; gap: 4px; }
.dpr-label > span { overflow: hidden; white-space: normal; text-overflow: ellipsis; }
.dpr-label .dpr-font, .dpr-tools .dpr-toggle {
  appearance: none; display: inline-flex; align-items: center; justify-content: center;
  gap: 5px; flex: none; font: inherit; cursor: pointer; padding: 0 7px; background: transparent;
  color: inherit; border: none; border-radius: 6px; white-space: nowrap;
}
.dpr-reader :is(.dpr-toggle,.dpr-font):hover { background: color-mix(in srgb, currentColor 10%, transparent); }
.dpr-reader :is(.dpr-toggle,.dpr-font):focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
.dpr-reader .md-code-block:has(.dpr-font[data-mono="false"]) pre {
  font-family: inherit; font-size: max(14px, calc(var(--dsh-content-font-size, 16px) - 2px)); line-height: 1.625;
}
.dpr-reader .dpr-source {
  margin: 0; padding: 0; max-width: 100%; white-space: pre-wrap; overflow-wrap: anywhere; word-break: normal;
  background: transparent; border: none; color: inherit; font: .91em/1.58 var(--ds-font-family-code, monospace);
}
.dpr-tools {
  display: flex; justify-content: flex-end; margin: 5px -5px -4px 0; user-select: none;
  color: color-mix(in srgb, currentColor 78%, transparent); font: 13px/18px var(--dsw-font-family,sans-serif);
}
.dpr-tools .dpr-toggle { min-height: 30px; }
:is([data-dsh-skin="onepage"],[data-dsh-skin="ink-celadon"]) .dpr-reader .md-code-block {
  --dsw-alias-markdown-code-block: var(--op-bubble-block-bg, var(--ic-bubble-block-bg, #262320));
  --dsw-alias-markdown-code-block-banner: var(--dsw-alias-markdown-code-block);
  --dsw-alias-bg-base: var(--dsw-alias-markdown-code-block);
  --dsw-alias-label-primary: #f1eadd; --dsw-alias-label-secondary: #bfb7ab;
  --dsw-alias-label-tertiary: var(--dsw-alias-label-secondary);
}
:is([data-dsh-skin="onepage"],[data-dsh-skin="ink-celadon"]) .dpr-reader .md-code-block:has(.dpr-label) {
  --dsw-alias-markdown-code-block: var(--op-bubble-original-bg, var(--ic-bubble-original-bg, #302b26));
  --dsw-alias-label-primary: var(--op-bubble-original-fg, var(--ic-bubble-original-fg, #f5ebdc));
  --dsw-alias-label-secondary: var(--op-bubble-original-muted, var(--ic-bubble-original-muted, #c3b9ad));
}
:is([data-dsh-skin="onepage"],[data-dsh-skin="ink-celadon"]) .dpr-reader .md-code-block pre.shiki {
  --shiki-background: var(--dsw-alias-markdown-code-block); --shiki-foreground: #e3deda;
  --shiki-token-keyword: #faa2c1; --shiki-token-constant: #79bff8; --shiki-token-string: #9bdfac;
  --shiki-token-string-expression: #9bdfac; --shiki-token-function: #c1adff; --shiki-token-comment: #adb5bd;
  --shiki-token-parameter: #f1d099; --shiki-token-punctuation: #e3deda; --shiki-token-link: #94d5c4;
}
:is([data-dsh-skin="onepage"],[data-dsh-skin="ink-celadon"]) .dpr-formatted blockquote { border-color: var(--op-bubble-link, var(--ic-bubble-link)); }
@media (max-width: 600px), (pointer: coarse) {
  [data-message-bubble]:has(.dpr-reader) { padding-inline: 11px; }
  .dpr-reader .md-code-block [data-code-block-banner] { padding: 4px 4px 2px 11px; gap: 2px; }
  .dpr-label .dpr-font { padding: 0 3px; }
  .dpr-reader .md-code-block pre { padding: 3px 12px 13px; }
  .dpr-reader [data-code-block-banner] button, .dpr-tools .dpr-toggle { min-height: 36px; min-width: 36px; }
}
@media (max-width: 410px) {
  [class*="_userStack"]:has(.dpr-reader .md-code-block) { max-width: 94%; }
}
`;

    function apply(ctx) {
      ctx.effect(() => {
        const sheet = document.createElement("style");
        sheet.id = "dsh-prompt-reader-style";
        sheet.textContent = styles;
        document.head.appendChild(sheet);
        return () => sheet.remove();
      });
      ctx.slots.inject(slot, () => ctx.slots.register({ name: slot, key: "text", priority: 10 }, Reader));
    }

    return { inject: ["slots"], apply };
  }
});
