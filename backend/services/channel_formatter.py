"""
Channel Message Formatter.
Provides channel-optimized formatting for WhatsApp, Telegram, and Web Chat,
resolving Markdown dialect mismatches, Unicode BiDi punctuation inversion,
and entity parsing errors.
"""
from __future__ import annotations

import html
import re
from typing import Tuple


def format_for_whatsapp(text: str) -> str:
    """
    Format standard Markdown text for optimal display in WhatsApp.
    
    WhatsApp formatting rules:
    - Bold: *text* (single asterisk, NOT CommonMark **text**)
    - Italic: _text_ (single underscore)
    - Strikethrough: ~text~
    - Monospace: ```text```
    - Headings (#, ##, ###) -> *Heading*
    - Bullet points (*, -) -> • (bullet character to avoid bold collisions)
    - Links [text](url) -> text (url)
    - BiDi protection: Ensure asterisks touching Latin/Arabic words are properly padded.
    """
    if not text:
        return ""

    raw = str(text).replace("\r\n", "\n")

    # 1. Convert code blocks: ```lang\ncode\n``` -> ```\ncode\n```
    raw = re.sub(r"```[a-zA-Z0-9_\-]*\n", "```\n", raw)

    # 2. Convert Markdown links: [label](url) -> label (url)
    def _link_repl(match: re.Match) -> str:
        label = match.group(1).strip()
        url = match.group(2).strip()
        if label.lower() == url.lower() or not label:
            return url
        return f"{label} ({url})"

    raw = re.sub(r"\[([^\]]+)\]\((https?://[^\s\)]+)\)", _link_repl, raw)

    # 3. Convert Markdown headings (# Header, ## Header, ### Header) -> *Header*\n
    raw = re.sub(r"(?m)^#{1,6}\s*(.+?)\s*#*$", r"*\1*", raw)

    # 4. Normalize lists: Convert `* item` or `- item` at start of line to bullet `• item`
    # This prevents WhatsApp from mistaking bullet asterisks for unclosed bold tags.
    raw = re.sub(r"(?m)^[ \t]*[\*\-][ \t]+", "• ", raw)

    # 5. Fix double bold markers: **bold** or __bold__ -> *bold*
    # Handle triple asterisks (bold italic ***text***) -> *_text_*
    raw = re.sub(r"\*\*\*([^\*\n]+?)\*\*\*", r"*_\1_*", raw)
    raw = re.sub(r"\*\*([^\*\n]+?)\*\*", r"*\1*", raw)
    raw = re.sub(r"__([^_\n]+?)__", r"*\1*", raw)

    # 6. Clean up accidental nested / mismatched asterisks: e.g. `*term, **other*` or `**term*`
    # Replace stray double asterisks with single
    raw = re.sub(r"\*{2,}", "*", raw)

    # 7. BiDi & Punctuation boundary protection:
    # Ensure opening asterisk has preceding whitespace or start of line,
    # and closing asterisk has following whitespace, punctuation, or end of line.
    # If colon or comma is trapped at the very end inside the asterisk like `*Header:*`,
    # keep it as `*Header:*` or `*Header*:`. WhatsApp supports `*Header:*` if followed by newline/space.
    # Fix Arabic-to-Latin boundary where asterisk touches letter without space: e.g., `في*word*` -> `في *word*`
    raw = re.sub(r"([\u0600-\u06FF])\*([a-zA-Z0-9])", r"\1 *\2", raw)
    raw = re.sub(r"([a-zA-Z0-9])\*([\u0600-\u06FF])", r"\1* \2", raw)

    # 8. Clean up unmatched single asterisks per line to prevent runaway bolding
    cleaned_lines = []
    for line in raw.split("\n"):
        # Count non-escaped asterisks
        asterisk_count = line.count("*")
        if asterisk_count % 2 != 0:
            # Odd number of asterisks in this line!
            # If line starts with a bullet like `• *header`, close it at end of line
            if line.strip().startswith("• *") or line.strip().startswith("*"):
                line = line.rstrip() + "*"
            else:
                # Remove the lone trailing/leading asterisk
                line = re.sub(r"(?<!\*)\*(?!\*)", "", line)
        cleaned_lines.append(line)

    result = "\n".join(cleaned_lines)

    # 9. Normalize excessive newlines (max 2 consecutive newlines)
    result = re.sub(r"\n{3,}", "\n\n", result).strip()

    return result


def format_for_telegram_html(text: str) -> str:
    """
    Format standard Markdown text into safe, robust Telegram HTML.
    
    Telegram HTML tags supported:
    - <b>bold</b>
    - <i>italic</i>
    - <code>inline code</code>
    - <pre><code>code block</code></pre>
    - <a href="url">link</a>
    """
    if not text:
        return ""

    raw = str(text).replace("\r\n", "\n")

    # 1. Protect code blocks by extracting them before HTML escaping
    code_blocks: list[str] = []
    def _code_block_store(match: re.Match) -> str:
        idx = len(code_blocks)
        content = html.escape(match.group(1).strip(), quote=False)
        code_blocks.append(f"<pre><code>{content}</code></pre>")
        return f"__TG_CODE_BLOCK_{idx}__"

    raw = re.sub(r"```(?:[a-zA-Z0-9_\-]+)?\n([\s\S]*?)```", _code_block_store, raw)

    # 2. Protect inline code
    inline_codes: list[str] = []
    def _inline_code_store(match: re.Match) -> str:
        idx = len(inline_codes)
        content = html.escape(match.group(1), quote=False)
        inline_codes.append(f"<code>{content}</code>")
        return f"__TG_INLINE_CODE_{idx}__"

    raw = re.sub(r"`([^`\n]+)`", _inline_code_store, raw)

    # 3. HTML escape remaining text
    raw = html.escape(raw, quote=False)

    # 4. Convert Links: [label](url) -> <a href="url">label</a>
    def _link_repl(match: re.Match) -> str:
        label = match.group(1)
        url = match.group(2)
        return f'<a href="{url}">{label}</a>'

    raw = re.sub(r"\[([^\]]+)\]\((https?://[^\s\)]+)\)", _link_repl, raw)

    # 5. Convert Headings: # Header -> <b>Header</b>
    raw = re.sub(r"(?m)^#{1,6}\s*(.+?)\s*#*$", r"<b>\1</b>", raw)

    # 6. Convert Lists: `* item` or `- item` at line start -> `• item`
    raw = re.sub(r"(?m)^[ \t]*[\*\-][ \t]+", "• ", raw)

    # 7. Convert Bold: **text** or __text__ -> <b>text</b>
    raw = re.sub(r"\*\*([^\*\n]+?)\*\*", r"<b>\1</b>", raw)
    raw = re.sub(r"__([^_\n]+?)__", r"<b>\1</b>", raw)

    # 8. Convert Italic: _text_ -> <i>text</i>
    raw = re.sub(r"(?<!\w)_([^_\n]+?)_(?!\w)", r"<i>\1</i>", raw)

    # 9. Restore protected code blocks and inline code
    for idx, block in enumerate(code_blocks):
        raw = raw.replace(f"__TG_CODE_BLOCK_{idx}__", block)
    for idx, code in enumerate(inline_codes):
        raw = raw.replace(f"__TG_INLINE_CODE_{idx}__", code)

    # 10. Normalize newlines
    result = re.sub(r"\n{3,}", "\n\n", raw).strip()
    return result


def strip_markdown(text: str) -> str:
    """
    Completely strip markdown formatting characters to produce safe plain text.
    Used as an emergency fallback when Telegram or other channels reject entity parsing.
    """
    if not text:
        return ""

    raw = str(text).replace("\r\n", "\n")

    # Links: [text](url) -> text (url)
    raw = re.sub(r"\[([^\]]+)\]\((https?://[^\s\)]+)\)", r"\1 (\2)", raw)

    # Code blocks: ```code``` -> code
    raw = re.sub(r"```[a-zA-Z0-9_\-]*\n([\s\S]*?)```", r"\1", raw)

    # Inline code: `code` -> code
    raw = re.sub(r"`([^`\n]+)`", r"\1", raw)

    # Headings: # Header -> Header
    raw = re.sub(r"(?m)^#{1,6}\s*(.+?)\s*#*$", r"\1", raw)

    # Bullets: `* ` or `- ` -> `• `
    raw = re.sub(r"(?m)^[ \t]*[\*\-][ \t]+", "• ", raw)

    # Bold and Italic: **text**, *text*, __text__, _text_
    raw = re.sub(r"\*\*([^\*\n]+?)\*\*", r"\1", raw)
    raw = re.sub(r"\*([^\*\n]+?)\*", r"\1", raw)
    raw = re.sub(r"__([^_\n]+?)__", r"\1", raw)
    raw = re.sub(r"_([^_\n]+?)_", r"\1", raw)
    raw = re.sub(r"~([^~\n]+?)~", r"\1", raw)

    # Remove any lingering asterisks
    raw = raw.replace("*", "")

    # Normalize whitespace
    return re.sub(r"\n{3,}", "\n\n", raw).strip()
