# Implementation Plan: Channel Message Formatting

## 1. Architecture Overview

```mermaid
flowchart TD
    LLM["LLM Response (Raw Markdown)"] --> Guard["Length & Content Guard (700 Chars)"]
    Guard --> Router{Target Channel}
    
    Router -->|WhatsApp| WAF["format_for_whatsapp()"]
    WAF --> WAPool["WhatsApp Outbox / Baileys Bridge"]
    WAPool --> WAApp["WhatsApp Client (*bold*, • bullets, BiDi safe)"]
    
    Router -->|Telegram| TAF["format_for_telegram_html()"]
    TAF --> TGPool["Telegram Outbox / Telegram API"]
    TGPool --> TGApp["Telegram Client (<b>bold</b> HTML with plain fallback)"]
    
    Router -->|Web Chat| WCF["ReactMarkdown (dir='auto', prose styling)"]
    WCF --> Browser["Browser UI (TestChatPanel & MessageBubble)"]
```

## 2. Proposed Changes by Component

### A. Backend Formatter Service (`backend/services/channel_formatter.py`)
Create a battle-tested formatting utility:
1. `format_for_whatsapp(text: str) -> str`:
   - Replace Markdown headings `# ...` with `*...*` + clean newlines.
   - Replace CommonMark `**bold**` and `__bold__` with WhatsApp `*bold*`.
   - Prevent BiDi delimiter inversion: Ensure proper spacing around `*` when touching Latin/Arabic boundaries.
   - Convert unordered list markers `* ` and `- ` at start of line to `• ` (bullet char `\u2022`).
   - Convert Markdown links `[Label](URL)` to `Label (URL)`.
   - Clean up unclosed asterisks or stray trailing symbols.
   - Compress multiple consecutive blank lines down to max 2 blank lines.
2. `format_for_telegram_html(text: str) -> str`:
   - HTML entity escape (`&` -> `&amp;`, `<` -> `&lt;`, `>` -> `&gt;`).
   - Convert `**text**` -> `<b>text</b>`.
   - Convert `_text_` -> `<i>text</i>`.
   - Convert ``` `code` ``` -> `<code>code</code>`.
   - Convert `[Label](URL)` -> `<a href="URL">Label</a>`.
3. `strip_markdown(text: str) -> str`:
   - Strip all formatting syntax cleanly for fallback transmission.

### B. WhatsApp Task & Outbox Integration
1. In `backend/tasks/whatsapp_query.py`:
   - Format `reply_text = format_for_whatsapp(reply_text)` before persisting the bot message.
2. In `backend/tasks/whatsapp_outbox.py`:
   - Ensure message payload passed to `whatsapp_bridge` `/api/sessions/{session_id}/send` is WhatsApp-formatted.

### C. Telegram API & Outbox Integration
1. In `backend/services/telegram_api_service.py`:
   - Add `parse_mode: Optional[str] = None` to `send_message()`.
   - Implement resilient sending: try `parse_mode="HTML"`, and if Telegram returns 400 (`can't parse entities`), automatically retry immediately with plain text.
2. In `backend/tasks/telegram_query.py`:
   - Save the bot message formatted for Telegram.

### D. Frontend Test Chat Rendering
1. In `frontend-next/src/components/knowledge-bases/TestChatPanel.tsx`:
   - Replace plain `<p className="whitespace-pre-wrap">{result.answer}</p>` with `ReactMarkdown` using typography classes, `dir="auto"`, and code styling.

### E. System Prompt Guidance Tuning
1. In `backend/services/answer_service.py` and `frontend-next/src/lib/constants/prompts.ts`:
   - Instruct the LLM to write clean bullet points (`• `) and avoid excessive nested markdown punctuation that can confuse instant messaging clients.
