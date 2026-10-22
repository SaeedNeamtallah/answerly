# Tasks: Channel Message Formatting

## Phase 1: Formatter Engine & Unit Tests
- [x] **Task 1.1**: Create `backend/services/channel_formatter.py` with `format_for_whatsapp`, `format_for_telegram_html`, and `strip_markdown`.
- [x] **Task 1.2**: Write unit tests `backend/tests/test_channel_formatter.py` covering:
  - Conversion of `**bold**` to `*bold*`
  - Conversion of `# Headings` to `*Headings*`
  - Preservation and spacing of mixed Arabic and English BiDi text (e.g. `vector search`, `fine-tuning`)
  - Conversion of bullets (`- `, `* `) to `• `
  - Conversion of Markdown links to inline URLs
  - Telegram HTML escaping and formatting
  - Strip markdown fallback

## Phase 2: WhatsApp Channel Integration
- [x] **Task 2.1**: Update `backend/tasks/whatsapp_query.py` to format reply text via `format_for_whatsapp` before saving.
- [x] **Task 2.2**: Update `backend/tasks/whatsapp_outbox.py` to ensure outgoing message text is formatted for WhatsApp.

## Phase 3: Telegram Channel Integration
- [x] **Task 3.1**: Update `TelegramAPIService.send_message` in `backend/services/telegram_api_service.py` to accept `parse_mode="HTML"` with automatic plain-text fallback on parse errors.
- [x] **Task 3.2**: Update `backend/tasks/telegram_query.py` to format telegram replies cleanly.

## Phase 4: Frontend Web Chat Upgrade
- [x] **Task 4.1**: Upgrade `frontend-next/src/components/knowledge-bases/TestChatPanel.tsx` to render markdown using `ReactMarkdown`, `dir="auto"`, and typography styling.

## Phase 5: System Prompt Guidance & Prompt Constants
- [x] **Task 5.1**: Update default enterprise prompt in `backend/services/answer_service.py` and `frontend-next/src/lib/constants/prompts.ts` to instruct the model to produce clean, mobile-first bullet points (`•`) and avoid nested markdown symbols.

## Phase 6: Verification & Test Execution
- [x] **Task 6.1**: Run `pytest backend/tests` to verify 100% test pass (151/151 passed).
- [x] **Task 6.2**: Run `pnpm run typecheck` in `frontend-next` to verify zero frontend errors.
- [x] **Task 6.3**: Run simulation test with the exact Arabic/English text from user's screenshot.
