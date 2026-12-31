# Testing Prompt Reader

## Local tests

From a GitHub checkout with Node.js 24, run `npm test`. No installation or API key is needed. The tests exercise the distributed client, slot registration and cleanup, display overrides, image safety, Markdown offsets, table export, task trees, fold boundaries, line comparisons and file fragments.

## Browser acceptance

The [tested environments](../README.md#tested-environments) list the six DSH Web versions checked in Chrome on Windows. Narrow views use browser simulation. The desktop app, Safari and physical phones require separate checks.

For integration work, use a disposable DSH home and a fresh browser profile. Configure only a local mock model for sample submissions. Never put real credentials or private conversations in test cases. Reuse the same browser profile when testing draft persistence.

1. Create a sample conversation before installing the plugin. Keep an unsent draft. Install the packed archive with `dsh plugin --profile web add ./dsh-prompt-reader-0.2.1.tgz`. Restart the test service and reopen the conversation.
2. Use the [sample](../README.md#try-a-sample) twice. Add two plain fenced blocks to one copy. Switch only the first to **Mono**. Both fonts must copy the same spaces and line breaks. The second message must stay unchanged.
3. Use Tab to focus **Show source**. Press Enter, then Space. Check the label, focus, visible Markdown, the second message, the selected block font and the draft. Verify DSH’s message copy action matches the original in both views.
4. Try a plain sentence, a manual line break, nested lists, task boxes, a wide table, a long URL, labelled code and a prompt of more than 100 paragraphs. Check the last line and the position of the source control after toggling. Test light and dark colors at desktop and phone widths.
5. Check an attachment, a native quote and an artificial masked value. Each must retain its DSH component without a partial source switch. Check a normal image and a reference-style image using an invalid test hostname. Neither should load.
6. Hold the mock reply. Inspect an immediate echo, a one-line queued message, a multiline queued message and an interruption. Queued rows must stay single-line. There must be no source switch on a pending item.
7. Disable and re-enable the plugin. Upgrade a local test build and then remove it. Verify the original message, DSH’s copy action and draft after each restart. Repeat separately with a live Markdown composer or a skin.

## Acceptance checklist for 0.2.1

- **Contrast.** In light and dark themes, open More, Contents, a source preview and a comparison. Switch theme with a menu open. Check hovered and focused text, copy notices, and links and bold text in sticky headers. Check for at least 4.5∶1 contrast against each rendered surface.
- **Source fidelity.** Copy an entire message, a section, a table, a code fence and a selected source range. Compare code units, including literal pipes, escapes, language tags, trailing spaces and blank lines. An ambiguous rendered selection must lead back to the source.
- **Navigation and folding.** Use repeated headings. Visit the second table, jump to the end and go back. Collapse only one long block. Check the last request, source and folded block copy separately. Verify keyboard focus after Escape and reopen.
- **Spreadsheets.** Scroll a wide, tall table in a narrow window and check the header. Inspect HTML and tab-separated clipboard data, quoted CSV, the text-only fallback, leading zeroes, empty cells, formula-like text and punctuation. The Windows clipboard test used an empty workbook in desktop Excel. All 32 rows and 8 columns landed in the right place. The values `007` and `08.50` stayed intact, and `=1+2` stayed literal. Other spreadsheet programs may handle clipboard formats differently.
- **Tasks.** Preview unchecked items under a completed parent. Confirm its label remains, completed siblings are absent and the count is correct. Cancel, copy, insert and undo. The old boxes are read-only.
- **Keyboard and resizing.** Focus a block control, press Space or Enter, tab between actions and press Escape. Check that focus returns to the trigger. Resize between portrait and landscape while the menu is open. All four menu edges must remain visible even if the trigger scrolls off screen.
- **Mixed content.** Pick a file through DSH’s own @ menu in a list. Confirm the native file stays inline, focusable and clickable. Whole-message actions must be absent. Repeat on a narrow screen.
- **With Composer Live 1.1.1.** Start with text on both sides of the caret and an existing file chip. Insert one table. Undo once. Repeat with a heading, code or selected source. Check the original draft and file identity. Try an empty draft, an invalid target and a draft edited while the menu is open.
- **Comparison.** Edit a single time in a table with unique first-column keys. Check the row, column, old value and new value. Test repeated keys and changed headers, which require a line comparison. Compare against a selected range and a specific draft block. Opening and closing the comparison must leave both texts intact.
- **Compatibility.** Try Reader alone and with an older Composer Live. Only actions supported by both sides should appear. Inspect the mock request count before and after each operation to detect accidental submissions.

## Reporting a bug

Include the expected result, the DSH and browser versions, the theme, the screen width and a fictional example. Mention other plugins that render sent messages. Please leave out session files, access links, keys and real screenshots containing personal data.
