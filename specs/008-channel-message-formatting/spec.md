# Feature Specification: Channel Message Formatting (WhatsApp, Telegram, and Web Chat)

**Feature Branch**: `008-channel-message-formatting`  
**Created**: 2026-10-21  
**Status**: Ready for Implementation  
**Input**: User description: "استخدم SpecKit لحل مشكلة تنسيق الرسالة في الرد على الواتساب، لأن الرسالة غير منسقة. ابحث عن المشكلة، وباستخدام SpecKit، قم بعمل الـ specs الخاصة بها، وابحث عن أحسن الحلول، ثم قم بحل المشكلة وعمل implementation من خلال الـ SpecKit flow. قم بالتحقيق في حل المشكلة وكيفية ظهور تنسيق الرسالة بأحسن شكل ممكن في خلال رسائل الواتساب والتليجرام وحتى الشات، المهم أن التنسيق يظهر بأحسن شكل ممكن."

---

## 1. Problem Statement & Root Cause Analysis

Based on real-world production evidence (observed in user's WhatsApp conversation screenshot):
1. **WhatsApp Markdown Dialect Incompatibility**:
   - Standard LLM output produces CommonMark markdown: `**bold**`, `### headings`, `* list`, `[text](url)`.
   - WhatsApp does **NOT** support CommonMark `**bold**`. WhatsApp only supports single asterisks `*bold*`, single underscores `_italic_`, tildes `~strike~`, and triple backticks ```` ```monospace``` ````.
   - When `**text**` is sent to WhatsApp, the parser treats the first `*` as an opening tag and the second `*` as a closing tag, resulting in empty bold tags and stray asterisks.
2. **Bidirectional (BiDi) Text & Punctuation Inversion**:
   - In mixed Arabic (Right-to-Left) and English (Left-to-Right) sentences (e.g., `- خبرة في **vector search**, **fine-tuning** وتكامل الـ LLM`), punctuation characters like `*` touching Latin words inside an Arabic sentence get visually flipped and scrambled by the Unicode BiDi algorithm into broken strings like `*vector search, **fine-tuning*`.
3. **Markdown Headings & Links**:
   - `### Heading` renders as literal raw text `#` characters in WhatsApp.
   - Markdown hyperlinks `[Title](https://...)` do not create clickable text in WhatsApp; they appear as raw bracketed text.
4. **Telegram Formatting Inconsistency**:
   - Telegram requires either HTML (`<b>bold</b>`) or MarkdownV2 (which crashes with HTTP 400 if characters like `.`, `-`, `!`, `(`, `)` are unescaped). Currently, raw markdown is sent without a parser mode.
5. **Web Chat / TestChatPanel Rendering**:
   - `TestChatPanel.tsx` in `frontend-next` renders answers via plain `<p className="whitespace-pre-wrap">`, which displays raw markdown asterisks and hash symbols without rich text rendering.

---

## 2. User Scenarios & Testing (Prioritized User Stories)

### User Story 1 - Flawless WhatsApp Message Formatting (Priority: P1)
**User Goal**: When a WhatsApp customer asks a question in Arabic or English, the bot reply must arrive perfectly formatted using native WhatsApp styling (`*bold*`, `• bullets`, proper spacing, without broken asterisks or inverted BiDi text).

**Acceptance Scenarios**:
1. **Given** an LLM answer with Markdown bold `**نص عريض**` and headings `### عنوان القسم:`,  
   **When** the message is dispatched to WhatsApp,  
   **Then** it is transformed to `*نص عريض*` and `*عنوان القسم:*` with clean spacing, rendering bold in the WhatsApp mobile and desktop apps.
2. **Given** a mixed Arabic-English sentence such as `- خبرة في **vector search** و **fine-tuning**:`,  
   **When** it is converted for WhatsApp,  
   **Then** boundary spaces and single asterisks are placed so the Unicode BiDi engine does not flip or merge asterisks (`• خبرة في *vector search* و *fine-tuning*:`).
3. **Given** Markdown links `[منصة رغمايند](https://ragmind.com)`,  
   **When** sent to WhatsApp,  
   **Then** it renders as `منصة رغمايند (https://ragmind.com)` so the link is directly clickable.

---

### User Story 2 - Resilient Telegram Bot Formatting (Priority: P2)
**User Goal**: When a customer interacts via Telegram, the bot reply should be cleanly formatted using valid Telegram HTML entities (`<b>`, `<i>`, `<code>`, `<pre>`), with automatic fallback to plain text if parsing fails, avoiding HTTP 400 Bad Request errors.

**Acceptance Scenarios**:
1. **Given** an LLM answer with bold and lists,  
   **When** delivered to Telegram via `TelegramAPIService`,  
   **Then** it sends with `parse_mode="HTML"` using properly escaped HTML tags.
2. **Given** any invalid HTML or malformed syntax in the generated answer,  
   **When** Telegram rejects the payload with an entity error,  
   **Then** the service catches the error and immediately resends as clean sanitized plain text.

---

### User Story 3 - Rich Markdown Rendering in Web Test Chat (Priority: P3)
**User Goal**: In the company dashboard (`smart-chat` and `TestChatPanel`), knowledge base administrators should see beautiful rich Markdown formatting with syntax highlighting, clean bullet points, bold headings, and automatic RTL/LTR directionality.

**Acceptance Scenarios**:
1. **Given** the user submits a test question in `TestChatPanel.tsx`,  
   **When** the answer is returned,  
   **Then** it renders using `ReactMarkdown` with Tailwind typography (`prose prose-slate`) and `dir="auto"`.

---

## 3. Functional Requirements

- **FR-001**: System MUST provide a dedicated formatting engine `backend/services/channel_formatter.py` with channel-specific adapters: `format_for_whatsapp(text: str) -> str` and `format_for_telegram(text: str) -> tuple[str, str]`.
- **FR-002**: `format_for_whatsapp` MUST convert Markdown bold `**text**` and `__text__` to WhatsApp bold `*text*`.
- **FR-003**: `format_for_whatsapp` MUST clean up BiDi boundary collisions between Arabic script and Latin characters, preventing punctuation inversion around asterisks.
- **FR-004**: `format_for_whatsapp` MUST convert Markdown headers (`#`, `##`, `###`) to bold headers `*Header Text*` followed by a single blank line.
- **FR-005**: `format_for_whatsapp` MUST convert Markdown list items (`* item`, `- item`) to clean bullet points (`• item`).
- **FR-006**: `format_for_whatsapp` MUST convert inline hyperlinks `[label](url)` to `label (url)`.
- **FR-007**: `TelegramAPIService` MUST support `parse_mode="HTML"` with robust entity escaping (`&`, `<`, `>`) and automatic plain-text fallback on error.
- **FR-008**: `frontend-next/src/components/knowledge-bases/TestChatPanel.tsx` MUST use `ReactMarkdown` with `dir="auto"` and typography styling matching `MessageBubble.tsx`.
- **FR-009**: The default enterprise system prompt MUST instruct the model to produce clean, mobile-first formatting avoiding complex nested markdown.
