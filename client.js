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
        footnotes: "Footnotes", message: "Message", more: "More", actions: "Actions",
        table: "Table", section: "Section", tasks: "Checklist", codeBlock: "Code", line: "line", lines: "lines",
        copyMd: "Copy Markdown", copySelection: "Copy selected source", error: "Copy failed. Use the source view.",
        selectSource: "Select the exact range in source view", unavailable: "The message has changed. Open it again.",
        edit: "Edit in draft", changed: "Draft changed or busy. Open this menu again.",
        contents: "Contents", back: "Back", end: "Jump to end", preview: "Show block source",
        pending: "Preview {n} unchecked", nextTask: "Next unchecked", confirm: "Insert {n} unchecked",
        collapse: "Collapse", expand: "Expand", material: "Material",
        compare: "Compare with draft", empty: "Your draft is empty.", scope: "Compare with",
        allDraft: "Entire draft", draftSelection: "Selected draft text", identical: "No changes",
        hasFile: "Select text without file references in the draft.", blank: "(blank)", showMore: "Show more changes",
        old: "Sent", new: "Draft", cellCount: "Cells changed: {n} · data rows", coarse: "Changed range",
        history: "Based on the boxes when sent. Completed parents remain as labels.", copyPending: "Copy unchecked",
        excel: "Copy for Excel", csv: "Copy CSV", scroll: "Scroll sideways",
        tsvOnly: "Copied tab-separated values. Set spreadsheet cells to Text before pasting.",
        blocked: "Place the cursor outside tables or code. File references cannot be inserted as text."
      },
      zh: {
        original: "原文", mono: "等宽", body: "正文",
        toMono: "切换为等宽字体", toBody: "切换为正文字体",
        source: "查看源码", formatted: "查看排版",
        copy: "复制", copied: "已复制", wrap: "自动换行", unwrap: "取消换行",
        footnotes: "脚注", message: "整条消息", more: "更多", actions: "操作",
        table: "表格", section: "章节", tasks: "清单", codeBlock: "代码", lines: "行",
        copyMd: "复制 Markdown", copySelection: "复制选中源码", error: "复制失败，请切换到源码手动复制",
        selectSource: "请在源码中选取准确范围", unavailable: "消息已变化，请重新打开",
        edit: "带回编辑", changed: "草稿已变化或正在输入，请重新打开菜单",
        contents: "目录", back: "返回原处", end: "跳到末尾", preview: "查看这块源码",
        pending: "预览未完成的 {n} 项", nextTask: "定位未完成", confirm: "仅带回未完成的 {n} 项",
        collapse: "收起", expand: "展开", material: "材料",
        compare: "与草稿对比", empty: "当前草稿为空", scope: "对比范围",
        allDraft: "整个草稿", draftSelection: "草稿选区", identical: "内容相同",
        hasFile: "请在草稿中选择不含文件引用的文字", blank: "（空）", showMore: "显示更多变化",
        old: "已发送", new: "草稿", cellCount: "{n} 个单元格有变化 · 行号不含表头", coarse: "显示变化区间",
        history: "按发送时的勾选状态筛选。已完成的上级任务只保留名称。", copyPending: "复制未完成项",
        excel: "复制到 Excel", csv: "复制 CSV", scroll: "可左右滑动",
        tsvOnly: "已复制制表符分隔的文本，粘贴前请把单元格格式设为文本",
        blocked: "请把光标移到表格和代码块之外。文件引用不能当作文字插入。"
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

    function nativeText({ text, simple }) {
      const { UserTextRun } = primitives();
      const run = UserTextRun ? element(UserTextRun, { text }) : element("span", null, text);
      return simple && UserTextRun ? element("span", { className: "dpr-plain", style: { display: "contents" } }, run) : run;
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

    // Work with offsets into the exact, visible source. Rendered text is never
    // used to reconstruct a block or to find its first matching occurrence.
    function sourceLines(text) {
      let start = 0;
      const lines = [];
      for (const { index, 0: eol } of text.matchAll(/\r\n?|\n/g)) {
        lines.push({ value: text.slice(start, index), start, end: index });
        start = index + eol.length;
      }
      lines.push({ value: text.slice(start), start, end: text.length });
      return lines;
    }

    function cellsOf(line) {
      if (!line.includes("|")) return null;
      const cells = [];
      let start = 0, escaped = false;
      for (let i = 0; i < line.length; i++) {
        if (line[i] === "|" && !escaped) {
          if (start || line.slice(0, i).trim()) cells.push(line.slice(start, i).trim());
          start = i + 1;
        }
        escaped = line[i] === "\\" && !escaped;
      }
      if (!start) return null;
      if (line.slice(start).trim()) cells.push(line.slice(start).trim());
      return cells;
    }

    const headingPattern = /^ {0,3}(#{1,6})(?:[ \t]+(.*)|$)/;
    const listPattern = /^( *)([-+*]|\d{1,9}[.)])[ \t]+(?:\[([ xX])\](?:[ \t]+|$))?/;
    const openingFence = /^ {0,3}(`{3,}|~{3,})(.*)$/;
    function sourceBlocks(text) {
      const lines = sourceLines(text);
      const lastLine = lines.findLastIndex(line => line.value.trim());
      const blocks = [], sections = [];
      const value = i => lines[i]?.value ?? "";
      const add = (kind, first, last, data) => {
        const item = { kind, line: first + 1, start: lines[first].start, end: lines[last].end, ...data };
        blocks.push(item);
        return item;
      };
      function closeSections(i, level) {
        if (!sections.length || sections.at(-1).level < level) return;
        let last = i - 1;
        while (last > 0 && !value(last).trim()) last--;
        while (sections.length && sections.at(-1).level >= level) sections.pop().end = lines[last].end;
      }
      for (let i = 0; i < lines.length; i++) {
        const line = value(i);
        if (!line.trim()) continue;
        const open = openingFence.exec(line);
        if (open && !(open[1][0] === "`" && open[2].includes("`"))) {
          let j = i + 1;
          for (; j < lines.length; j++) {
            const marker = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(value(j));
            if (marker?.[1].startsWith(open[1])) break;
          }
          if (j === lines.length) break; // Never guess an incomplete fence's extent.
          const language = open[2].trim().split(/\s/)[0];
          add("code", i, j, { language, rows: j - i - 1 });
          i = j;
          continue;
        }
        const heading = headingPattern.exec(line);
        if (heading) {
          const level = heading[1].length;
          closeSections(i, level);
          sections.push(add("section", i, i, { level, title: (heading[2] || "").replace(/(?:^|[ \t]+)#+[ \t]*$/, "").trim() }));
          continue;
        }
        const header = cellsOf(line);
        const rule = header?.length && cellsOf(value(i + 1));
        if (rule && header.length === rule.length && rule.every(c => /^:?-+:?$/.test(c))) {
          let j = i + 2;
          for (; j < lines.length; j++) {
            const next = value(j);
            if (!next.trim() || headingPattern.test(next) || openingFence.test(next) ||
                listPattern.test(next) || /^ {0,3}>/.test(next) || !cellsOf(next)?.length) break;
          }
          add("table", i, j - 1, { rows: j - i - 2, columns: header.length });
          i = j - 1;
          continue;
        }
        const first = listPattern.exec(line);
        if (first && first[1].length < 4) {
          let j = i, last = i, tasks = 0, open = 0;
          const family = first[2].at(-1);
          for (; j < lines.length; j++) {
            const current = value(j);
            if (!current.trim()) continue;
            const m = listPattern.exec(current);
            if (m) {
              if (m[1].length <= first[1].length && m[2].at(-1) !== family) break;
              if (m[3]) { tasks++; if (m[3] === " ") open++; }
            } else if (!/^[ \t]+/.test(current) || openingFence.test(current) || headingPattern.test(current)) break;
            last = j;
          }
          if (tasks) add("tasks", i, last, { tasks, open });
          i = last;
          continue;
        }
        const quoted = /^ {0,3}>/.test(line);
        let end = i;
        while (end + 1 < lines.length) {
          const next = value(end + 1);
          if (!next.trim() || quoted !== /^ {0,3}>/.test(next) || headingPattern.test(next) ||
              openingFence.test(next) || listPattern.test(next) || (next.includes("|") && value(end + 2).includes("---"))) break;
          end++;
        }
        const size = lines[end].end - lines[i].start;
        // The final unmarked paragraph may contain the last request.
        if ((end - i >= 7 || size >= 640) && end < lastLine) {
          add("material", i, end, { rows: end - i + 1, quoted });
        }
        i = end;
      }
      closeSections(lines.length, 0);
      return blocks;
    }

    // Only pair top-level semantic elements, and only when the entire group
    // agrees. Nested lists, custom delegates and ambiguous renders fail closed.
    function locateBlocks(view, blocks, text) {
      const rows = [...view.children].flatMap(wrapper => wrapper.classList.contains("dpr-literal")
        ? [wrapper] : [...wrapper.children]);
      const grouped = {
        section: rows.filter(el => /^H[1-6]$/.test(el.tagName)),
        table: rows.filter(el => el.matches("table") || el.querySelector(":scope > table")),
        tasks: rows.filter(el => el.matches("ul,ol") && el.querySelector('input[type="checkbox"]')),
        material: rows.filter(el => el !== rows.at(-1) && el.matches("p,blockquote") &&
          (el.textContent.length >= 640 || el.textContent.split("\n",8).length >= 8 || el.querySelectorAll("br").length >= 7)),
        code: rows.filter(el => el.matches("pre,.md-code-block,.dpr-literal,[class*='_fenceSeat']") ||
          (!el.matches("ul,ol,blockquote") && el.querySelector(".md-code-block")))
      };
      const anchors = new Map();
      for (const [kind, targets] of Object.entries(grouped)) {
        const group = blocks.filter(block => block.kind === kind);
        if (group.length !== targets.length) continue;
        if (!group.every((block, i) => {
          const el = targets[i];
          if (kind === "section") return el.tagName === "H" + block.level;
          if (kind === "table") return el.querySelectorAll("tr").length === block.rows + 1 &&
            el.querySelectorAll("thead th").length === block.columns;
          if (kind === "tasks") return el.querySelectorAll('input[type="checkbox"]').length === block.tasks;
          if (kind === "material") {
            const original = text.slice(block.start,block.end);
            const visible = block.quoted ? original.replace(/^ {0,3}> ?/gm,"") : original;
            return el.textContent.replace(/\s/g,"") === visible.replace(/\s/g,"");
          }
          return true;
        })) continue;
        group.forEach((block, i) => anchors.set(block, targets[i]));
      }
      return anchors;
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

    function node(tag, name, text) {
      const el = document.createElement(tag);
      el.className = name;
      if (text !== undefined) el.textContent = text;
      el.setAttribute("data-text-interaction-exclude", "");
      return el;
    }

    function button(name, label, run, description) {
      const el = node("button", name, label);
      el.type = "button";
      if (description) {
        el.title = description;
        el.setAttribute("aria-label", description);
      }
      el.addEventListener("click", event => {
        event.stopPropagation();
        run(el);
      });
      return el;
    }

    // The floating panel belongs to this message. No global history index,
    // clipboard hooks or raw prompt text in attributes.
    // Reflow can move the trigger outside the viewport while its menu is open.
    function panelPosition(rect, w, h, width, height) {
      const gap = 8;
      const pin = (value, max) => Math.max(gap, Math.min(value, max - gap));
      const below = rect.bottom + gap;
      const preferred = below + h + gap <= height ? below : rect.top - h - gap;
      return { x: pin(rect.right - w, width - w), y: pin(preferred, height - h) };
    }

    function openPanel(root, trigger, title, fill) {
      const panel = node("div", "dpr-panel");
      panel.tabIndex = -1;
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-label", title);
      const events = new AbortController();
      const options = { capture: true, signal: events.signal };
      function close(focus = false) {
        if (events.signal.aborted) return;
        events.abort();
        trigger.setAttribute("aria-expanded", "false");
        panel.remove();
        panel.replaceChildren();
        if (focus && trigger.isConnected) trigger.focus({ preventScroll: true });
      }
      const heading = node("div", "dpr-panel-title", title);
      heading.append(button("dpr-close", "×", () => close(true), language() === translations.zh ? "关闭" : "Close"));
      const content = node("div", "dpr-options");
      const note = node("div", "dpr-note");
      note.setAttribute("role", "status");
      note.setAttribute("aria-live", "polite");
      panel.append(heading, content, note);
      root.append(panel);
      trigger.setAttribute("aria-expanded", "true");
      if (panel.showPopover) {
        panel.setAttribute("popover", "manual");
        panel.showPopover();
      }
      function position() {
        if (!trigger.isConnected || !panel.isConnected) return close();
        const { x, y } = panelPosition(trigger.getBoundingClientRect(),
          panel.offsetWidth, panel.offsetHeight, innerWidth, innerHeight);
        panel.style.left = x + "px";
        panel.style.top = y + "px";
      }
      const resize = new ResizeObserver(position);
      resize.observe(panel);
      events.signal.addEventListener("abort", () => resize.disconnect());
      document.addEventListener("pointerdown", e => {
        if (!panel.contains(e.target)) close();
      }, options);
      document.addEventListener("focusin", e => {
        if (!panel.contains(e.target) && !trigger.contains(e.target)) close();
      }, options);
      document.addEventListener("keydown", e => {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); }
      }, options);
      document.addEventListener("scroll", e => {
        if (!panel.contains(e.target) && (e.target === document || e.target.contains?.(trigger))) position();
      }, options);
      window.addEventListener("resize", position, options);
      fill({ panel, content, close, tell: msg => { note.textContent = msg; }, signal: events.signal });
      position();
      (content.querySelector("button") || panel).focus({ preventScroll: true });
      return close;
    }

    // Diff only an explicit pair. Bound the dynamic-programming matrix and
    // retain the common prefix and suffix even for very large log files.
    function lineChanges(before, after) {
      const a = before ? before.split(/\r\n?|\n/) : [];
      const b = after ? after.split(/\r\n?|\n/) : [];
      let first = 0, lastA = a.length, lastB = b.length;
      while (first < lastA && first < lastB && a[first] === b[first]) first++;
      while (lastA > first && lastB > first && a[lastA-1] === b[lastB-1]) { lastA--; lastB--; }
      const rows = lastA - first, cols = lastB - first, width = cols + 1;
      const coarse = rows * cols > 250000;
      const matrix = !coarse && rows && cols ? new Uint32Array((rows + 1) * width) : null;
      if (matrix) {
        for (let i = rows - 1; i >= 0; i--) for (let j = cols - 1; j >= 0; j--) {
          const k = i * width + j;
          matrix[k] = a[first+i] === b[first+j] ? matrix[k+width+1] + 1 : Math.max(matrix[k+1], matrix[k+width]);
        }
      }
      const changes = [];
      let i = 0, j = 0;
      while (i < rows || j < cols) {
        const k = i * width + j;
        if (matrix && i < rows && j < cols && a[first+i] === b[first+j]) { i++; j++; }
        else if (i < rows && (!matrix || j === cols || matrix[k+width] >= matrix[k+1])) {
          changes.push({ oldLine: first+i+1, before: a[first+i++] });
        } else changes.push({ newLine: first+j+1, after: b[first+j++] });
      }
      return { changes, coarse };
    }

    function comparableGrid(source) {
      const text = source.trim(), blocks = sourceBlocks(text);
      if (blocks.length !== 1 || blocks[0].kind !== "table" || blocks[0].end !== text.length) return null;
      const grid = text.split(/\r\n?|\n/).map(cellsOf);
      if (grid.some(row => row?.length !== grid[0].length)) return null;
      const keys = grid.slice(2).map(row => row[0]);
      if (keys.some(key => !key) || new Set(keys).size !== keys.length) return null;
      return grid;
    }

    function compareSources(before, after) {
      if (before.includes("|") && after.includes("|")) {
        const a = comparableGrid(before), b = comparableGrid(after);
        if (a && b && a.length === b.length && a[0].length === b[0].length &&
            a.every((row,i) => i < 2 ? row.every((value,j) => value === b[i][j]) : row[0] === b[i][0])) {
          const changes = [];
          for (let i = 2; i < a.length; i++) for (let j = 1; j < a[i].length; j++) {
            if (a[i][j] !== b[i][j]) changes.push({ row: i-1, col: j+1, id: a[i][0], header: a[0][j],
              before: a[i][j], after: b[i][j] });
          }
          if (changes.length) return { cells: true, changes };
        }
      }
      return lineChanges(before, after);
    }

    function comparison({ value, block, draft, words, panel, content, tell, read }) {
      const state = draft.read();
      if (!state) return tell(words.changed);
      const { text, start, end } = state;
      if (!text) return tell(words.empty);
      const options = [{ label: words.allDraft, start: 0, end: text.length }];
      if (start !== end) options.unshift({ label: words.draftSelection, start, end });
      const matching = block.kind ? sourceBlocks(text).filter(item => item.kind === block.kind) : [];
      for (const item of matching) options.push({ label: item.line + " · " + blockName(item, words), start: item.start, end: item.end });
      const chooser = node("select", "dpr-scope");
      chooser.setAttribute("aria-label", words.scope);
      for (const { label } of options) chooser.append(node("option", "", label));
      if (start === end && matching.length === 1) chooser.selectedIndex = 1;
      const results = node("div", "dpr-changes");
      const summary = node("div", "dpr-explain");
      panel.classList.add("dpr-comparison");
      content.replaceChildren(node("div", "dpr-explain", words.scope), chooser, summary, results);
      function render() {
        results.replaceChildren();
        summary.textContent = "";
        tell("");
        if (read() !== value || !draft.read()) return tell(words.changed);
        const range = options[chooser.selectedIndex];
        const selected = text.slice(range.start, range.end);
        if (selected.includes("\uFFFC")) return tell(words.hasFile);
        const { changes, cells, coarse } = compareSources(value, selected);
        if (!changes.length) { summary.textContent = words.identical; return; }
        const added = changes.filter(row => row.after !== undefined).length;
        summary.textContent = cells ? words.cellCount.replace("{n}", changes.length)
          : words.old + " −" + (changes.length-added) + "   ·   " + words.new + " +" + added + (coarse ? " · " + words.coarse : "");
        let index = 0;
        function batch() {
          more.remove();
          const last = Math.min(index + 80, changes.length);
          for (; index < last; index++) {
            const change = changes[index];
            if (cells) results.append(node("div", "dpr-cell-id",
              "R" + change.row + " C" + change.col + " · " + change.id + " / " + change.header));
            for (const side of ["before", "after"]) {
              if (change[side] === undefined) continue;
              const old = side === "before";
              const line = node("div", "dpr-change dpr-" + side);
              const number = old ? change.oldLine : change.newLine;
              line.append(node("span", "dpr-sign", (old ? "−" : "+") + (number || "")),
                node("span", "dpr-value", change[side] || words.blank));
              results.append(line);
            }
          }
          if (index < changes.length) results.append(more);
        }
        const more = button("dpr-option dpr-next-page", words.showMore, batch);
        batch();
      }
      chooser.addEventListener("change", render);
      render();
      chooser.focus({ preventScroll: true });
    }
    function unfinishedTasks(raw) {
      const items = [], stack = [];
      let current;
      for (const { value } of sourceLines(raw)) {
        const marker = listPattern.exec(value);
        if (!marker) {
          if (!current && value.trim()) return null;
          current?.lines.push(value);
          continue;
        }
        const indent = marker[1].length;
        while (stack.length && stack.at(-1).indent >= indent) stack.pop();
        const parent = stack.at(-1);
        const open = marker[3] === " ";
        const checked = !!marker[3] && !open;
        const detail = !marker[3] && (parent?.open || parent?.detail);
        current = { lines: [value], indent, parent, open, checked, detail, keep: open || detail };
        items.push(current);
        stack.push(current);
      }
      // A checked parent remains as a plain label if a child is still open.
      // Never turn its own completed task back into a pending one.
      for (let i = items.length - 1; i >= 0; i--) {
        const item = items[i];
        if (item.keep && item.parent) item.parent.keep = true;
      }
      const lines = [];
      for (const item of items) {
        if (!item.keep) continue;
        if (item.checked) item.lines = [item.lines[0].replace(/\[[xX]\][ \t]*/, "")];
        while (item.lines.length > 1 && !item.lines.at(-1).trim()) item.lines.pop();
        for (const line of item.lines) lines.push(line);
      }
      return { count: items.filter(it => it.open).length, text: lines.join(raw.includes("\r\n") ? "\r\n" : "\n") };
    }

    function taskPreview({ block, draft, content, action, edit, read, tell, words, panel, copy }) {
      const count = words.pending.replace("{n}", block.open);
      action("dpr-pending", count, value => {
        const pending = unfinishedTasks(value);
        if (!pending?.text || pending.count !== block.open) return tell(words.unavailable);
        const preview = node("pre", "dpr-preview", pending.text);
        preview.tabIndex = 0;
        content.replaceChildren(node("div", "dpr-explain", words.history), preview);
        panel.classList.add("dpr-wide");
        tell("");
        const selected = callback => original => {
          if (read() === value && original === value) callback(pending.text);
          else tell(words.unavailable);
        };
        action("dpr-copy-pending", words.copyPending, selected(text => copy(() => navigator.clipboard.writeText(text))));
        if (draft) action("dpr-confirm", words.confirm.replace("{n}", block.open), selected(edit));
        preview.focus({ preventScroll: true });
      });
    }

    function taskLocator(target, bar, words) {
      const open = [...target.querySelectorAll('input[type="checkbox"]:not(:checked)')];
      let current = -1;
      if (open.length) bar.append(button("dpr-action dpr-next-task", words.nextTask, control => {
        open[current]?.closest("li")?.classList.remove("dpr-current-task");
        current = (current + 1) % open.length;
        const row = open[current].closest("li");
        if (!row) return;
        row.classList.add("dpr-current-task");
        control.textContent = words.nextTask + " " + (current + 1) + "/" + open.length;
        open[current].scrollIntoView({ block: "center", inline: "nearest" });
      }));
      return { remove() { open[current]?.closest("li")?.classList.remove("dpr-current-task"); } };
    }
    function visibleGrid(table) {
      return Array.from(table.rows, tr => Array.from(tr.cells, cell => {
        const copy = cell.cloneNode(true);
        copy.querySelectorAll("button,[hidden],[aria-hidden=true],[data-text-interaction-exclude]").forEach(el => el.remove());
        copy.querySelectorAll("br").forEach(el => el.replaceWith("\n"));
        return copy.textContent.replace(/\r\n?/g, "\n");
      }));
    }

    function delimitedText(rows, separator) {
      return rows.map(row => row.map(value => {
        // Plain-text spreadsheet pastes can interpret arbitrary expressions.
        if (/^\s*[=+@-]/.test(value) && !/^\s*[+-]\d+(?:\.\d+)?\s*$/.test(value)) value = "'" + value;
        return /["\t\r\n]/.test(value) || value.includes(separator) ? '"' + value.replaceAll('"', '""') + '"' : value;
      }).join(separator)).join("\r\n");
    }

    function sheetHtml(rows) {
      const table = document.createElement("table");
      for (const row of rows) {
        const tr = table.insertRow();
        for (const value of row) {
          const cell = tr.insertCell();
          cell.setAttribute("style", "mso-number-format:'\\@';white-space:pre-wrap");
          value.split("\n").forEach((line, i) => {
            if (i) {
              const br = document.createElement("br");
              br.setAttribute("style", "mso-data-placement:same-cell");
              cell.append(br);
            }
            for (const part of line.split(/( +)/)) {
              if (part.startsWith(" ")) {
                const spaces = document.createElement("span");
                spaces.setAttribute("style", "mso-spacerun:yes");
                spaces.textContent = "\u00a0".repeat(part.length);
                cell.append(spaces);
              } else cell.append(part);
            }
          });
        }
      }
      return table.outerHTML;
    }

    async function copyExcel(rows, words) {
      const text = delimitedText(rows, "\t");
      if (navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
        try {
          await navigator.clipboard.write([new ClipboardItem({
            "text/plain": new Blob([text], { type: "text/plain" }),
            "text/html": new Blob([sheetHtml(rows)], { type: "text/html" })
          })]);
          return words.copied;
        } catch { /* An older WebView may only accept text. */ }
      }
      await navigator.clipboard.writeText(text);
      return words.tsvOnly;
    }

    function enhanceTable(target, bar, words, widgets) {
      const table = target.matches("table") ? target : target.querySelector("table");
      if (table === target) return;
      const hint = node("span", "dpr-scroll-hint", words.scroll);
      bar.append(hint);
      target.classList.add("dpr-sheet");
      const original = ["tabindex", "role", "aria-label"].map(name => [name, target.getAttribute(name)]);
      const update = () => {
        hint.hidden = target.scrollWidth <= target.clientWidth + 1;
        target.tabIndex = hint.hidden && target.scrollHeight <= target.clientHeight + 1 ? -1 : 0;
      };
      target.setAttribute("role", "region");
      target.setAttribute("aria-label", words.table);
      const resize = new ResizeObserver(update);
      resize.observe(target);
      resize.observe(table);
      widgets.push({ remove() {
        resize.disconnect();
        target.classList.remove("dpr-sheet");
        for (const [name, value] of original) {
          if (value === null) target.removeAttribute(name);
          else target.setAttribute(name, value);
        }
      } });
    }
    function blockName(block, words) {
      switch (block.kind) {
        case "section": return block.title || words.section;
        case "tasks": return words.tasks + " · " + (block.tasks - block.open) + "/" + block.tasks;
        case "material": return words.material + " · " + block.rows + " " + (block.rows === 1 && words.line || words.lines);
        case "table": return words.table + " · " + block.rows + " × " + block.columns;
        case "code": return (block.language || words.original) + " · " + block.rows + " " + (block.rows === 1 && words.line || words.lines);
        default: return words.message;
      }
    }

    function selectedSource(root) {
      const sel = window.getSelection();
      if (!sel?.rangeCount || sel.isCollapsed) return null;
      const range = sel.getRangeAt(0);
      if (!root.contains(range.commonAncestorContainer)) {
        return range.intersectsNode(root) ? false : null;
      }
      const source = root.querySelector(":scope > .dpr-source");
      if (!source?.contains(range.commonAncestorContainer)) return false;
      return range.toString() || false;
    }

    // Decorations are siblings of host blocks. Keep the host Markdown tree
    // intact, including cross-block references, footnotes and code controls.
    const longMessage = text => text.length >= 640 || text.split(/\r\n?|\n/,16).length >= 16;

    // Unstructured prompts have no reliable anchors. Offer a direct round
    // trip without creating a second copy of the message or a block menu.
    function installEnd(view, words) {
      const start = node("div", "dpr-nav");
      const end = node("div", "dpr-bottom");
      let parent, previous;
      const back = button("dpr-action dpr-return", words.back, () => {
        end.hidden = true;
        trigger.focus({ preventScroll: true });
        if (parent) parent.scrollTop = previous;
        else trigger.scrollIntoView({ block: "center" });
      });
      const trigger = button("dpr-action dpr-end", words.end, () => {
        parent = scrollParent(start);
        previous = parent?.scrollTop;
        end.hidden = false;
        back.focus({ preventScroll: true });
        back.scrollIntoView({ block: "center" });
      });
      start.append(trigger);
      end.append(back);
      end.hidden = true;
      view.before(start);
      view.after(end);
      return () => { start.remove(); end.remove(); };
    }

    function installNavigation(root, view, footer, blocks, anchors, words, show, widgets, long) {
      const items = blocks.filter(b => anchors.has(b));
      if (!items.length) return;
      const header = node("div", "dpr-nav");
      const list = () => {
        const title = words.contents + " · " + items.length;
        const control = button("dpr-action dpr-contents", title, trigger => {
          show(trigger, words.contents, ({ content, close }) => {
            const jump = (el, end = false) => {
              if (!el.isConnected) return close();
              close();
              const parent = scrollParent(trigger);
              const previous = parent?.scrollTop;
              const target = el;
              const returnButton = button("dpr-action dpr-return", words.back, () => {
                returnButton.remove();
                trigger.focus({ preventScroll: true });
                if (parent) parent.scrollTop = previous;
              });
              root.querySelector(".dpr-return")?.remove();
              target.parentElement.append(returnButton);

              if (parent) {
                const box = parent.getBoundingClientRect();
                const rect = target.getBoundingClientRect();
                // Inline controls wrap on small screens. Keep the whole last
                // row above the composer, including its focused Back button.
                const top = end
                  ? Math.max(0, (box.height - (returnButton.getBoundingClientRect().bottom - rect.top)) / 3)
                  : Math.min(80, box.height / 4);
                parent.scrollTop += rect.top - box.top - top;
              } else target.scrollIntoView({ block: "center" });
              returnButton.focus({ preventScroll: true });
              const marked = end ? view.lastElementChild : el;
              if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
                marked.animate?.([{ opacity: .58 }, { opacity: 1 }], { duration: 360 });
              }
            };
            for (const block of items) {
              const desc = blockName(block, words);
              const item = button("dpr-option dpr-location", "", () => {
                const target = anchors.get(block);
                jump(target);
              });
              item.style.paddingInlineStart = 8 + (block.level ? (block.level - 1) * 9 : 12) + "px";
              item.append(node("span", "dpr-line", String(block.line)), node("span", "dpr-caption", desc));
              content.append(item);
            }
            content.append(button("dpr-option dpr-end", words.end, () => jump(footer.querySelector(".dpr-toggle"), true)));
          });
        });
        control.setAttribute("aria-haspopup", "dialog");
        return control;
      };
      header.append(list());
      view.before(header);
      if (long) {
        const bottom = list();
        footer.querySelector(".dpr-commands").prepend(bottom);
        widgets.push(bottom);
      }
      widgets.push(header, { remove: () => root.querySelector(".dpr-return")?.remove() });
    }
    function installActions(root, view, owner, text, words, source, folded) {
      const footer = root.querySelector(":scope > .dpr-tools");
      if (!footer) return;
      const blocks = source ? [] : sourceBlocks(text);
      const anchors = locateBlocks(view, blocks, text);
      const controls = new Map();
      const widgets = [];
      let dismiss;
      const valid = () => root.isConnected && footer.isConnected && wholeMessage(root, owner, text);
      const sourceKey = Symbol.for("dsh-prompt-reader.source.v1");
      footer[sourceKey] = () => valid() ? text : null;
      function show(trigger, title, fill) {
        dismiss?.();
        dismiss = openPanel(root, trigger, title, fill);
      }
      function actions(trigger, block, selection) {
        show(trigger, blockName(block, words), ({ content, tell, close, panel, signal }) => {
          const read = () => valid() && (!block.kind || anchors.get(block)?.isConnected)
            ? selection || text.slice(block.start, block.end) : "";
          if (selection === false || (selection && block.kind)) {
            tell(words.selectSource);
            return;
          }
          const action = (cls, label, run) => {
            const item = button("dpr-option " + cls, label, () => {
              const value = read();
              if (value) run(value);
              else tell(words.unavailable);
            });
            content.append(item);
            return item;
          };
          async function copy(write) {
            try { tell(await write() || words.copied); }
            catch { tell(words.error); }
          }
          action("dpr-copy-md", selection ? words.copySelection : words.copyMd,
            value => copy(() => navigator.clipboard.writeText(value)));
          const draft = footer[Symbol.for("dsh-composer-live.draft.v1")]?.();
          function edit(value) {
            const status = draft.edit(value);
            if (status === "ok") close();
            else tell(status === "blocked" ? words.blocked : words.changed);
          }
          if (draft) action("dpr-edit", words.edit, edit);
          if (draft?.read) action("dpr-compare", words.compare, value =>
            comparison({ value, block, draft, words, panel, content, tell, read }));
          if (block.kind === "tasks" && block.open) {
            taskPreview({ block, draft, content, action, edit, read, tell, words, panel, copy });
          }
          if (block.kind === "table") {
            const readGrid = () => {
              const el = anchors.get(block);
              return visibleGrid(el.matches("table") ? el : el.querySelector("table"));
            };
            action("dpr-excel", words.excel, () => copy(() => copyExcel(readGrid(), words)));
            action("dpr-csv", words.csv, () => copy(() => navigator.clipboard.writeText(delimitedText(readGrid(), ","))));
          }
          if (block.kind) {
            const preview = action("dpr-raw-block", words.preview, value => {
              const shown = content.querySelector(".dpr-block-source");
              preview.setAttribute("aria-expanded", String(!shown));
              if (shown) return shown.remove();
              const code = node("pre", "dpr-preview dpr-block-source", value);
              code.tabIndex = 0;
              code.setAttribute("aria-label", words.source);
              content.append(code);
              code.focus({ preventScroll: true });
              content.scrollTop = content.scrollHeight;
            });
            preview.setAttribute("aria-expanded", "false");
          }
        });
      }
      function menu(name, label, block, desc) {
        let before;
        const el = button(name, label, trigger => {
          const selection = before === undefined ? selectedSource(root) : before;
          before = undefined;
          actions(trigger, block, selection);
        }, desc);
        el.setAttribute("aria-haspopup", "dialog");
        el.setAttribute("aria-expanded", "false");
        el.addEventListener("pointerdown", () => { before = selectedSource(root); });
        el.addEventListener("pointercancel", () => { before = undefined; });
        return el;
      }
      const more = menu("dpr-action dpr-more", words.more, {}, words.more + " · " + words.message);
      const commands = node("span", "dpr-commands");
      commands.append(more);
      footer.prepend(commands);
      widgets.push(commands);
      for (const block of blocks) {
        const target = anchors.get(block);
        if (!target) continue;
        const heading = block.kind === "section";
        const title = blockName(block, words);
        const bar = node("span", "dpr-bar dpr-" + block.kind);
        const trigger = menu("dpr-action dpr-block", heading ? "" : title, block, title + " · " + words.actions);
        bar.append(trigger);
        controls.set(block, trigger);
        if (heading) target.append(bar);
        else target.before(bar);
        widgets.push(bar);
        if (block.kind === "table") enhanceTable(target, bar, words, widgets);
        if (block.kind === "tasks" && block.open) widgets.push(taskLocator(target, bar, words));
        if (block.kind === "code" || block.kind === "material" || (block.kind === "table" && block.rows >= 8)) {
          const fold = button("dpr-action dpr-fold", "", () => {
            const parent = scrollParent(fold);
            const before = fold.getBoundingClientRect().top;
            if (folded.has(block.start)) folded.delete(block.start);
            else folded.add(block.start);
            syncFold();
            if (parent) parent.scrollTop += fold.getBoundingClientRect().top - before;
          });
          const syncFold = () => {
            const hidden = folded.has(block.start);
            target.toggleAttribute("data-dpr-folded", hidden);
            bar.classList.toggle("dpr-collapsed", hidden);
            fold.setAttribute("aria-expanded", String(!hidden));
            fold.textContent = hidden ? words.expand : words.collapse;
            fold.setAttribute("aria-label", fold.textContent + " · " + title);
          };
          bar.append(fold);
          syncFold();
          widgets.push({ remove: () => target.removeAttribute("data-dpr-folded") });
        }
      }
      const long = longMessage(text);
      if (controls.size && !(controls.size === 1 && blocks[0].kind === "table") && (controls.size >= 3 || long)) {
        installNavigation(root, view, footer, blocks, controls, words, show, widgets, long);
      } else if (long && !source && (!controls.size || blocks[0].end < text.trimEnd().length)) {
        widgets.push({ remove: installEnd(view, words) });
      }
      return () => {
        dismiss?.();
        delete footer[sourceKey];
        widgets.forEach(el => el.remove());
      };
    }
    // Keep native reference chips in their original host slots. Only the
    // immediately adjoining line is inline. Interior blocks stay delegated.
    function referenceEdges(root) {
      const slot = root.closest?.('[data-slot="conversation.user.text.node"]');
      if (!slot?.matches?.('[data-slot="conversation.user.text.node"]')) return "";
      const chip = sibling => sibling?.matches('[data-slot="conversation.user.text.node"]') &&
        sibling.querySelector("[data-ref-chip]");
      return (chip(slot.previousElementSibling) ? "left" : "") + (chip(slot.nextElementSibling) ? "right" : "");
    }

    function splitAroundChips(text, edges) {
      const lines = text.split(/\r\n?|\n/);
      const left = edges.includes("left") ? lines.shift() : undefined;
      const right = edges.includes("right") ? lines.pop() : undefined;
      return { left, right, body: lines.join("\n") };
    }

    function InlineEdge({ text, start }) {
      if (!text) return null;
      const item = start && listPattern.exec(text);
      const rest = item ? text.slice(item[0].length) : text;
      const body = rest.trim();
      const leading = rest.slice(0, rest.length - rest.trimStart().length);
      const trailing = body ? rest.slice(rest.trimEnd().length) : "";
      const raw = openingFence.test(body) || (!start && (listPattern.test(body) || headingPattern.test(body)));
      const marker = !item ? null : item[3]
        ? element("input", { type: "checkbox", disabled: true, checked: item[3] !== " ", readOnly: true })
        : element("span", { className: "dpr-bullet" }, /^\d/.test(item[2]) ? item[2] : "•");
      return element("span", { className: "dpr-edge" },
        item && element("span", { className: "dpr-marker", style: { marginInlineStart: Math.min(item[1].length, 10) * .5 + "em" } }, marker),
        leading, body && (raw ? body : element(BlockMarkdown, { parts: [body] })), trailing);
    }

    function MixedText({ text, edges }) {
      const { left, right, body } = splitAroundChips(text, edges);
      const parts = body.trim() && safeParts(body);
      return element("span", { className: "dpr-flow" },
        left !== undefined && element(InlineEdge, { text: left, start: false }),
        parts && element("div", { className: "dpr-interior" }, element(BlockMarkdown, { parts })),
        !parts && left !== undefined && right !== undefined && element("br"),
        right !== undefined && element(InlineEdge, { text: right, start: true }));
    }
    function Message({ owner, text, parts }) {
      const root = useRef(null);
      const view = useRef(null);
      const anchor = useRef(null);
      const folded = useRef(new Set());
      const words = React.useSyncExternalStore(subscribe, language);
      const [mode, setMode] = useState("plain");
      const [formatted, setFormatted] = useState(false);
      const [showSource, setShowSource] = useState(false);
      const canToggle = mode === "message" && formatted;
      const source = canToggle && showSource;
      useLayoutEffect(() => {
        if (canToggle && root.current?.querySelector && wholeMessage(root.current, owner, text)) {
          return installActions(root.current, view.current, owner, text, words, source, folded.current);
        }
        if (mode === "message" && longMessage(text) && wholeMessage(root.current, owner, text)) {
          return installEnd(view.current, words);
        }
      }, [mode, canToggle, source, text, words, owner.interactive, owner.raw, owner.node]);
      useLayoutEffect(() => {
        if (mode === "literal") return;
        const node = root.current;
        if (view.current && !view.current.textContent.trim() && !view.current.querySelector("hr, input, math")) {
          setMode("literal");
          return;
        }
        const bubble = node.closest("[data-message-bubble]");
        const edges = bubble && owner.interactive && !text.includes("![") && referenceEdges(node);
        const next = !bubble || node.closest('[class*="_ellipsis"]') ? "plain"
          : wholeMessage(node, owner, text) ? "message" : edges || "segment";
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
      const mixed = mode.includes("left") || mode.includes("right");
      return element("div", { ref: root, className: mixed ? "dpr-reader dpr-mixed" : "dpr-reader" },
        element("div", { ref: view, className: "dpr-formatted", hidden: source },
          mixed ? element(MixedText, { text, edges: mode }) : element(BlockMarkdown, { parts })),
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
        (!/[\n\r*~_+`#<>[\\|$:&@.-]/.test(text) && !longMessage(text));
      const parts = plain ? null : safeParts(text);
      return element(Guard, { text },
        parts ? element(Message, { owner, text, parts, key: text }) : element(nativeText, {
          text, simple: owner.node?.data?.display === undefined && text === owner.raw &&
            owner.node?.start === 0 && owner.node?.end === text.length && !text.includes("![")
        }));
    }

    const styles = `
/* Popovers keep their DOM ancestors. Capture a matched pair before a skin
   reverses the message bubble's text without changing the page background. */
body {
  --dpr-page-ink: var(--dsw-alias-label-primary, CanvasText);
  --dpr-page-bg: var(--dsw-alias-bg-base, Canvas);
}
[data-message-bubble]:has(.dpr-reader) { min-width: 0; box-sizing: border-box; }
.dpr-reader { min-width: 0; max-width: 100%; white-space: normal; overflow-wrap: anywhere; }
.dpr-formatted > * + * { margin-top: .8em; }
.dpr-formatted[hidden] { display: none !important; }
.dpr-reader .dpr-formatted [data-dpr-folded] { display: none !important; }
.dpr-bar.dpr-collapsed {
  padding: 5px 7px; border-radius: 9px; background: color-mix(in srgb,currentColor 6%,transparent);
  justify-content: space-between; flex-wrap: wrap;
}
.dpr-bar.dpr-collapsed .dpr-scroll-hint { display: none; }
.dpr-commands .dpr-action { max-width: 100%; }
.dpr-bar .dpr-block { max-width: 100%; overflow-wrap: anywhere; }
.dpr-bar .dpr-fold { flex: none; margin-inline-start: auto; }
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
.dpr-reader.dpr-mixed, .dpr-mixed > .dpr-formatted, .dpr-flow { display: contents; }
.dpr-mixed .dpr-interior { display: block; white-space: normal; }
.dpr-mixed .dpr-interior > div > :first-child { margin-top: .35em; }
.dpr-mixed .dpr-interior > div > :last-child { margin-bottom: .35em; }
.dpr-mixed .dpr-edge, .dpr-mixed .dpr-edge > div, .dpr-mixed .dpr-edge > div > :is(p,h1,h2,h3,h4,h5,h6) {
  display: inline; white-space: pre-wrap; margin: 0; padding: 0; overflow-wrap: anywhere;
}
.dpr-marker { display: inline-flex; align-items: center; gap: .2em; margin-inline-end: .4em; }
.dpr-marker > input { margin: 0; accent-color: currentColor; }
.dpr-bullet { min-width: 1.05em; text-align: end; opacity: .7; }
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
.dpr-scroll-hint { font-size: 12px; opacity: .72; }
.dpr-reader .dpr-wide { width: min(360px, 100vw - 16px); }
.dpr-explain { margin: 5px 10px 8px; opacity: .76; font-size: 13px; }
.dpr-reader .dpr-preview {
  white-space: pre-wrap; overflow-wrap: anywhere; overflow: auto; max-height: 36dvh;
  padding: 10px; margin: 4px; background: color-mix(in srgb,currentColor 6%, transparent);
  color: inherit; border-radius: 7px; font: 13px/1.65 var(--ds-font-family-code, monospace);
}
.dpr-panel .dpr-confirm { font-weight: 600; }
.dpr-reader .dpr-comparison { width: min(510px, 100vw - 16px); max-width: calc(100vw - 16px); max-height: min(78dvh, 640px); }
.dpr-scope {
  display: block; width: calc(100% - 16px); padding: 7px 9px; margin: 0 8px 9px; min-height: 34px;
  font: inherit; border: 1px solid color-mix(in srgb,currentColor 25%,transparent);
  border-radius: 7px;
}
.dpr-panel :is(.dpr-scope, .dpr-scope option) { background: var(--dpr-page-bg); color: var(--dpr-page-ink); }
.dpr-change { display: flex; gap: 8px; align-items: flex-start; padding: 5px 8px; font-size: 13px; }
.dpr-change.dpr-before { background: color-mix(in srgb,#db635b 14%, transparent); border-inline-start: 3px solid #c65b53; }
.dpr-change.dpr-after { background: color-mix(in srgb,#36ac82 15%, transparent); border-inline-start: 3px solid #31936d; }
.dpr-cell-id { margin: 10px 8px 5px; font-weight: 600; }
.dpr-sign { font: 600 12px/1.6 var(--ds-font-family-code,monospace); font-variant-numeric: tabular-nums; min-width: 3ch; }
.dpr-value { white-space: pre-wrap; overflow-wrap: anywhere; }
.dpr-formatted li.dpr-current-task { outline: 2px solid currentColor; outline-offset: 2px; border-radius: 4px; }
.dpr-bar.dpr-tasks { flex-wrap: wrap; }
.dpr-reader .dpr-formatted .dpr-sheet {
  max-height: min(52dvh, 34em); max-width: 100%; overflow: auto; position: relative;
  padding: 0 0 4px; scroll-padding-top: 3.2em; overscroll-behavior-x: contain;
}
.dpr-sheet:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
.dpr-sheet table { border-collapse: separate; border-spacing: 0; margin: 0; }
.dpr-sheet :is(th,td) { min-width: 7em; max-width: 38ch; white-space: pre-wrap; overflow-wrap: anywhere; }
.dpr-reader .dpr-sheet thead th {
  position: sticky; top: 0; z-index: 1;
  /* Keep the opaque sticky row on the same palette as its nested links and bold labels. */
  --dpr-table-bg: var(--op-bubble-bg, var(--ic-bubble-bg, var(--cf-bubble-bg, var(--dpr-page-bg))));
  color: var(--op-bubble-fg, var(--ic-bubble-fg, var(--cf-bubble-fg, var(--dpr-page-ink))));
  background: color-mix(in srgb, currentColor 5%, var(--dpr-table-bg));
  box-shadow: 0 1px 0 color-mix(in srgb, currentColor 13%, transparent);
}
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
  display: flex; justify-content: flex-end; flex-wrap: wrap; align-items: center; margin: 5px -5px -4px 0; user-select: none;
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
.dpr-reader :is(.dpr-bar, .dpr-action, .dpr-panel) {
  font: 13px/1.45 var(--dsw-font-family, system-ui, sans-serif);
  letter-spacing: normal; text-align: start; text-transform: none;
}
.dpr-bar { display: flex; align-items: center; gap: 5px; margin: .42em 0 .25em; color: inherit; user-select: none; }
.dpr-formatted .dpr-section { display: inline-flex; margin: 0 0 0 .42em; vertical-align: middle; }
.dpr-reader :is(.dpr-action,.dpr-option,.dpr-close) {
  display: inline-flex; align-items: center; gap: 6px; min-height: 30px; min-width: 28px;
  box-sizing: border-box; border: 0; background: transparent; border-radius: 6px;
  color: inherit; font: inherit; cursor: pointer; padding: 4px 8px; user-select: none;
}
.dpr-reader .dpr-action { opacity: .79; font-weight: 500; }
.dpr-tools .dpr-action { opacity: 1; }
.dpr-bar:not(.dpr-section) .dpr-action:first-child { background: color-mix(in srgb,currentColor 5%, transparent); }
.dpr-action[aria-haspopup]::after {
  content: ""; flex: none; width: 5px; height: 5px; border: solid currentColor; border-width: 0 1.4px 1.4px 0;
  transform: translateY(-1px) rotate(45deg); margin-inline: 1px 2px;
}
.dpr-section .dpr-action[aria-haspopup]::after { display: none; }
.dpr-section .dpr-block::before {
  content: ""; display: block; width: 3px; height: 3px; border-radius: 50%;
  background: currentColor; box-shadow: -5px 0 currentColor, 5px 0 currentColor;
}
.dpr-section .dpr-action { font-size: 16px; line-height: 1; opacity: .62; padding: 0 5px; justify-content: center; }
.dpr-reader :is(.dpr-action,.dpr-option,.dpr-close):is(:hover,:focus-visible,[aria-expanded=true]) {
  opacity: 1; background: color-mix(in srgb,currentColor 10%, transparent);
}
.dpr-reader :is(.dpr-action,.dpr-option,.dpr-close):focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
.dpr-reader .dpr-panel {
  position: fixed; z-index: 2147483000; inset: auto; width: max-content; min-width: min(225px,90vw);
  max-width: min(410px,100vw - 16px); max-height: calc(100dvh - 16px); margin: 0; padding: 6px;
  display: flex; flex-direction: column; box-sizing: border-box; border-radius: 13px; white-space: normal;
  color: var(--dpr-page-ink); background: var(--dpr-page-bg);
  border: 1px solid color-mix(in srgb,currentColor 15%, transparent); box-shadow: 0 9px 32px #0002, 0 2px 4px #0001;
}
.dpr-panel-title { display: flex; justify-content: space-between; align-items: center; gap: 10px; font-weight: 600;
  padding-inline-start: 9px; padding-bottom: 4px; overflow-wrap: anywhere; border-bottom: 1px solid color-mix(in srgb,currentColor 10%,transparent); }
.dpr-reader .dpr-close { font-size: 19px; opacity: .85; flex: none; }
.dpr-options { padding-top: 4px; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.dpr-panel .dpr-option { display: flex; width: 100%; min-height: 35px; text-align: start; padding-inline: 10px; }
.dpr-note:not(:empty) { padding: 6px 10px; font-size: 12px; }
.dpr-nav { display: flex; align-items: center; margin: -2px 0 8px; font-size: 13px; }
.dpr-commands { display: inline-flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; max-width: 100%; }
.dpr-nav :is(.dpr-contents,.dpr-end) { border: 1px solid color-mix(in srgb,currentColor 17%,transparent); font-size: 13px; }
.dpr-bottom { text-align: right; }
.dpr-panel .dpr-block-source { white-space: pre; tab-size: 4; }
.dpr-panel .dpr-line { min-width: 3ch; text-align: end; font-variant-numeric: tabular-nums; opacity: .8; font-size: 12px; }
.dpr-panel .dpr-caption { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.dpr-panel .dpr-end { margin-top: 4px; border-top: 1px solid color-mix(in srgb,currentColor 10%,transparent); }
.dpr-reader .dpr-return { font-size: 13px; opacity: 1; text-decoration: underline; text-underline-offset: 3px; }
@media (max-width: 600px), (pointer: coarse) {
  .dpr-reader :is(.dpr-action,.dpr-option,.dpr-close) { min-height: 40px; min-width: 38px; }
}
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
