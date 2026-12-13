# Testing Prompt Reader

## Local tests

From a source checkout with Node.js 24, run `npm test`. No installation or API key is needed. The tests run the distributed client against a small mock of the DSH text slot. They cover registration and cleanup, fallback text, display overrides, whole-message eligibility, image syntax, language aliases and labelled blocks. They do not start a browser.

## Browser acceptance

The release target is DeepSeek Harness Web, tested in Chrome on Windows with DSH 0.2.2-rc.5 and 0.3.0-rc.1. Screen widths of 320 and 390 pixels are browser simulations. The desktop app and physical phones were not part of this check.

For integration work, use a disposable DSH home and a fresh browser profile. Configure only a local mock model for sample submissions. Never put real credentials or private conversations in test cases. Reuse the same browser profile when testing draft persistence.

1. Create a sample conversation before installing the plugin. Keep an unsent draft. Install the locally packed archive with `dsh plugin --profile web add ./dsh-prompt-reader-0.1.0.tgz`. Restart the test service and reopen the conversation.
2. Check the [sample](../README.md#try-a-sample) in two messages. Change one schedule to **Mono**. The first block and the second message must not change. Both fonts must copy the same spaces and line breaks.
3. Use Tab to focus **Show source**. Press Enter, then Space. Check the label, focus, visible Markdown, the second message, the selected block font and the draft. Verify DSH’s message copy action matches the original in both views.
4. Try a plain sentence, a manual line break, nested lists, task boxes, a wide table, a long URL, labelled code and a prompt of more than 100 paragraphs. Check the last line and the position of the source control after toggling. Test light and dark colors at desktop and phone widths.
5. Check an attachment, a native quote and an artificial masked value. Each must retain its DSH component without a partial source switch. Check a normal image and a reference-style image using an invalid test hostname. Neither should load.
6. Hold the mock reply. Inspect an immediate echo, a one-line queued message, a multiline queued message and an interruption. Queued rows must stay single-line. There must be no source switch on a pending item.
7. Disable and re-enable the plugin. Upgrade a local test build and then remove it. Verify the original message, DSH’s copy action and draft after each restart. Repeat separately with a live Markdown composer or a skin.

## Reporting a bug

Include the expected result, the DSH and browser versions, the theme, the screen width and a fictional example. Mention other plugins that render sent messages. Please leave out session files, access links, keys and real screenshots containing personal data.
