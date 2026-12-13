# Prompt Reader

[简体中文](./README.zh-CN.md) · [Try a sample](#try-a-sample) · [Testing](./docs/testing.md)

Read your **sent messages** as Markdown in [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) Web. Check a prompt’s original spelling, line breaks and indentation without leaving the conversation.

<img src="https://raw.githubusercontent.com/zeusxx/dsh-prompt-reader/main/docs/demo-en.gif" width="760" alt="A sent book club invitation. The schedule switches to monospace, its text is copied and Show source reveals the original Markdown.">

[Still images](./docs/screens.md) show the same example in light and dark mode and on a narrow screen.

## Install

Use the same DSH home and Web profile you normally start. Disable other plugins that replace the text of sent messages before enabling Prompt Reader.

```sh
dsh plugin --profile web add dsh-prompt-reader@0.1.0
```

Restart DSH Web and refresh the page. Open an existing conversation with a formatted prompt. No need to send a new message.

Tested on **DSH Web 0.2.2-rc.5 and 0.3.0-rc.1** in Chrome on Windows. The package declares these two versions. Desktop and other releases are unverified. No extra fonts, skins, editor plugins or build steps are required.

## What changes

- **Read the full prompt.** Headings, tables, lists, read-only tasks, inline code and syntax highlighting use DSH’s Markdown renderer. Long messages stay expanded. A plain reply like “Looks good” gets no extra button.
- **Check one message.** Choose **Show source** below a formatted message to see its visible text, including Markdown markers. **Show formatted** takes you back. DSH’s message copy button still copies the original text.
- **Align one block.** Unlabelled fences and `text`, `txt` or `plaintext` blocks use body text. **Mono** aligns columns or log output. **Text** switches back. Neither button changes the contents. Use the block’s copy button for just that block.
- **Keep working.** The editor and assistant replies are untouched. Font choices survive a round trip through source view while the message stays mounted. They reset on reload. Controls follow the DSH language in Chinese and English, with English as the fallback.

## Try a sample

Here is the message from the demo. The second block is easier to scan in **Mono**. The asterisks in the first block should stay visible.

````markdown
### Saturday book club
Turn these notes into a **short invitation** for our readers.

```
We’re reading *Paper Gardens*. Keep the asterisks.
Meet upstairs in the reading room. Bring a book to swap.
```

```text
Welcome    14:30    Check in
Reading    15:00    Read together
Q&A        15:45    Share ideas
```

- [x] Include the time and place
- [ ] End with “Friends are welcome.”
````

## Privacy and limits

Prompt Reader runs in the browser. It adds no telemetry, model calls, network requests or saved preferences. Normal DSH sending, storage, masking, link handling and copy actions still apply.

Source view uses only the visible text supplied by DSH. It does not expose model context or reconstruct hidden content. If DSH splits a message into native quotes, references or masked segments, or attaches a file, the whole-message switch is withheld. Pending and queued items have no source button.

To avoid fetching images, text segments containing `![` outside supported code fences are shown literally. Empty Markdown results and unavailable rendering components also fall back to text. The plugin owns the `text` entry in `conversation.user.text.node`. Run only one plugin for that entry. Composer Live can be used separately for the input box.

## Remove

```sh
dsh plugin --profile web remove dsh-prompt-reader
```

Restart DSH Web and refresh. Previously sent messages return to the host’s display.

## Development

The client is distributed as written. Run `npm test` in a source checkout with Node.js 24. No dependency installation is needed. When reporting a problem, include the DSH version, browser and a fictional example. Please omit private conversations and credentials.

[MIT](./LICENSE) · zeusxx
