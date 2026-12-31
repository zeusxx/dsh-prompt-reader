# Prompt Reader

**Take one table from a long conversation and keep working on it.**

Open an old conversation in [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness). Use **Contents** to find the right table, then click the row and column count to copy its original Markdown or paste the values into Excel. With Composer Live, you can bring that table into a draft and compare the changes.

![Find the schedule, edit a copy in the draft and check the changed time](https://raw.githubusercontent.com/zeusxx/dsh-prompt-reader/v0.2.1/docs/demo-en.gif)

Sent messages stay read-only. These actions never send a message or call a model.

[Plugin listing](https://awesome-dsh-plugin.com/p/zeusxx/dsh-prompt-reader/) · [简体中文](./README.zh-CN.md) · [Try a sample](#try-a-sample) · [Screenshots](https://github.com/zeusxx/dsh-prompt-reader/blob/v0.2.1/docs/screens.md) · [Testing](https://github.com/zeusxx/dsh-prompt-reader/blob/v0.2.1/docs/testing.md)

Pair with [Composer Live](https://github.com/zeusxx/dsh-composer-live) for live editing. [Model Highlight](https://awesome-dsh-plugin.com/p/zeusxx/dsh-model-highlight/) can also show the active model and provider. Each plugin works independently.

**0.2.1** keeps menus readable when the message bubble reverses the page colors. More, Contents, source previews, task lists and comparisons now use the page palette. Sticky headers keep links and bold text on the bubble palette.

## Tested environments

- Chrome on Windows with DSH Web 0.2.2-rc.5, 0.3.0-rc.1, 0.3.0-rc.4, 0.3.0-rc.5, 0.4.0-rc.1 and 0.4.0-rc.2. The narrow screenshots use a 390-pixel browser viewport.
- This release has not been tested in the macOS desktop app, Safari or a physical mobile browser.

## Install

For DSH Web, use the same DSH home and Web profile you normally start. Disable other plugins that replace the text of sent messages before enabling Prompt Reader.

```sh
dsh plugin --profile web add dsh-prompt-reader@0.2.1
```

Restart DSH Web and refresh the page. Open an existing conversation with a formatted prompt. No need to send a new message.

Reading, copying, filtering and collapsing work with Prompt Reader alone. For draft editing and comparisons, add the optional companion and restart DSH Web.

```sh
dsh plugin --profile web add dsh-composer-live@1.1.1
```

## What changes

- **Find a section.** Use line numbers to distinguish repeated headings. Jump to the final request and back. Long text without headings has a direct **Jump to end** shortcut. Short plain messages stay uncluttered.
- **Keep the original Markdown.** Click the dots beside a heading or the label above a block, then choose **Show block source** or **Copy Markdown**. A section includes its subsections. For a shorter excerpt, use **Show source**, select the exact characters, then choose **More → Copy selected source**. The DSH copy button still works.
- **Export a table.** Scroll horizontally and keep column headings in view as you scroll down. **Copy for Excel** offers an HTML table and tab-separated text. **Copy CSV** uses commas. Both use displayed values. Use Markdown to keep links, escapes and alignment markers.
- **Follow up on tasks.** Jump to each unchecked item or preview and copy the unfinished subset. Completed parent tasks remain as labels. Checkboxes reflect the moment the message was sent.
- **Collapse one block.** Hide a long transcript, a code block or a large table while keeping the request below it visible. Everything starts expanded. The last unmarked paragraph stays visible, since it may include a request. Switching to source view preserves the folds.
- **Align one block.** Unlabelled fences and `text`, `txt` or `plaintext` blocks use body text. **Mono** aligns columns or log output. **Text** switches back. Neither button changes the contents. Use the block’s copy button for just that block.
- **Keep native references.** File chips stay in the sentence and keep their DSH controls. Pending messages and queue previews keep their original layout.

## Work with Composer Live

1. Place the cursor in the draft. Open the menu for one historical section, table or code block and choose **Edit in draft**. Existing text and file references stay in place. To quote a passage with `>` markers, use the separate quote button.
2. For checklists, preview the unchecked subset first, then confirm insertion. Use Ctrl+Z or ⌘Z once to undo the whole insertion.
3. Choose **Compare with draft** on the earlier block. Compare it with the whole draft, a selected range or a particular block by line number. Tables with matching headers and unique first-column keys in the same order get cell-level changes. Ambiguous matches use line differences.

If the draft changes or an input method is composing, reopen the menu after finishing the edit. Place the cursor outside an existing table or code fence.

## Try a sample

Move the reading circle from 15:30 to 16:00 in your draft and compare it with the sent table. Or bring back just the two unchecked reminders.

```markdown
## Saturday book club
Write a **short invitation** for first-time visitors.

| Activity | Time | Location |
| --- | --- | --- |
| Book swap | 14:00 | Atrium |
| Reading circle | 15:30 | Library |

- [x] Reserve the room
- [ ] Ask everyone to bring a book
- [ ] Add directions

End with sign-up details. Keep it under 100 words.
```

## Privacy and limits

Prompt Reader works locally in the browser. It keeps no separate message history and does not upload comparisons. Inserted text becomes part of a normal DSH draft and follows its storage rules.

If the browser allows only plain text, set the destination cells to Text before pasting. The CSV and tab-separated formats prefix formula-like expressions with an apostrophe. Choose Markdown for the unmodified source.

All source-based actions require one complete, visible message. Attachments, native references, masked segments and pending messages have no whole-source or draft action. When the rendered structure cannot be matched reliably, the corresponding block actions stay hidden.

To avoid fetching images, text segments containing `![` outside supported code fences are shown literally. Empty Markdown results and unavailable rendering components also fall back to text. The plugin owns the `text` entry in `conversation.user.text.node`. Run only one plugin for that entry.

## Remove

```sh
dsh plugin --profile web remove dsh-prompt-reader
```

Restart DSH Web and refresh. Previously sent messages return to the host’s display.

## Development

The client is distributed as written. Run `npm test` in a source checkout with Node.js 24. No dependency installation is needed. When reporting a problem, include the DSH version, browser and a fictional example. Please omit private conversations and credentials.

[MIT](./LICENSE) · zeusxx
