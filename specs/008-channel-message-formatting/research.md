# Research & Technical Solutions: Cross-Channel Message Formatting

## 1. WhatsApp Formatting Rules & Engine Quirks

WhatsApp uses a custom formatting parser (not CommonMark or GitHub-flavored Markdown):

| Style | Standard Markdown | WhatsApp Syntax | WhatsApp Engine Parser Requirement |
| :--- | :--- | :--- | :--- |
| **Bold** | `**text**` or `__text__` | `*text*` | Must have whitespace/punctuation outside, non-whitespace inside (`*text*`). |
| *Italic* | `*text*` or `_text_` | `_text_` | `_text_` (Underscores cannot touch alphanumeric characters). |
| ~~Strike~~ | `~~text~~` | `~text~` | `~text~` |
| `Code` | `` `code` `` | ```` ```code``` ```` | Triple backticks for monospace blocks. |
| Bullet | `- item` or `* item` | `• item` or `- item` | `* item` collides with bold `*text*`, so `• ` (bullet char `\u2022`) is safest. |
| Headings | `### Header` | `*Header*` | Headings not supported natively; convert to bold + newline. |
| Links | `[Label](URL)` | `Label (URL)` | Hyperlinks not clickable; convert to inline readable URL. |

### The Bidirectional (BiDi) Asterisk Problem
In Arabic text containing English technical terms:
`**vector search**, **fine-tuning** وتكامل الـ LLM`
- Problem 1: `**` causes WhatsApp to see `*` (open bold) immediately followed by `*` (close bold), resulting in empty bold and raw characters.
- Problem 2: When an asterisk is placed between an Arabic character (RTL) and Latin character (LTR) without explicit boundary spacing, WhatsApp's tokenizer fails to recognize the delimiter boundary, causing asterisks to visually swap sides and break styling.
- **Solution**:
  1. Replace all double asterisks `**...**` with single asterisks `*...*`.
  2. Normalize spacing around bolded terms so delimiters are always cleanly bounded by whitespace or punctuation: `(?<=\s|^)\*([^\s\*].*?[^\s\*])\*(?=\s|$|[.,!?:،])`.
  3. Convert bullet lists starting with `* ` into `• ` to prevent collision with bold syntax.

---

## 2. Telegram Bot API Formatting Architecture

Telegram offers three modes:
1. `MarkdownV2`: Requires escaping 18 reserved characters (`_`, `*`, `[`, `]`, `(`, `)`, `~`, `` ` ``, `>`, `#`, `+`, `-`, `=`, `|`, `{`, `}`, `.`, `!`). A single unescaped dot `.` or dash `-` causes HTTP 400 Bad Request and drops customer messages.
2. `HTML`: Requires escaping only 3 characters (`<`, `>`, `&`). Standard tags like `<b>bold</b>`, `<i>italic</i>`, `<code>code</code>`, `<pre>code block</pre>`, `<a href="...">link</a>` work reliably.
3. `None` (Plain text): Safest fallback.

**Best Practice Decision**:
Use a two-tier Telegram delivery strategy:
1. Try sending with `parse_mode="HTML"` using safe Markdown-to-HTML conversion.
2. If Telegram returns `400 Bad Request: can't parse entities`, immediately retry sending in plain text (with formatting characters stripped/cleaned). Zero customer messages will ever be lost.

---

## 3. Frontend Web Chat Formatting (TestChatPanel & MessageBubble)

In `frontend-next`:
- `MessageBubble.tsx` in Live Conversations already uses `ReactMarkdown`.
- `TestChatPanel.tsx` in Knowledge Base testing uses `<p className="whitespace-pre-wrap">{result.answer}</p>`.
- **Solution**:
  Upgrade `TestChatPanel.tsx` to render using `ReactMarkdown` with `dir="auto"` and typography classes (`prose prose-sm max-w-none prose-slate prose-strong:text-slate-900 prose-code:bg-slate-100 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:before:content-none prose-code:after:content-none`), rendering Arabic RTL and English LTR seamlessly with full Markdown fidelity.
