"""
Unit tests for Channel Message Formatter (WhatsApp, Telegram HTML, and Plain Text).
"""
import unittest

from backend.services.channel_formatter import (
    format_for_whatsapp,
    format_for_telegram_html,
    strip_markdown,
)


class ChannelFormatterTests(unittest.TestCase):
    def test_whatsapp_converts_double_asterisks_to_single(self):
        text = "هذا **نص عريض** وهذا **نص آخر**"
        formatted = format_for_whatsapp(text)
        self.assertEqual(formatted, "هذا *نص عريض* وهذا *نص آخر*")

    def test_whatsapp_converts_markdown_headings(self):
        text = "### ملخص الخبرات:\nمحتوى الفقرة هنا."
        formatted = format_for_whatsapp(text)
        self.assertIn("*ملخص الخبرات:*", formatted)
        self.assertNotIn("#", formatted)

    def test_whatsapp_converts_list_bullets(self):
        text = "- خيار أول\n* خيار ثان\n- خيار ثالث"
        formatted = format_for_whatsapp(text)
        lines = formatted.split("\n")
        self.assertTrue(lines[0].startswith("• خيار أول"))
        self.assertTrue(lines[1].startswith("• خيار ثان"))
        self.assertTrue(lines[2].startswith("• خيار ثالث"))

    def test_whatsapp_converts_links(self):
        text = "قم بزيارة [موقعنا](https://ragmind.ai) للمزيد."
        formatted = format_for_whatsapp(text)
        self.assertEqual(formatted, "قم بزيارة موقعنا (https://ragmind.ai) للمزيد.")

    def test_whatsapp_handles_mixed_arabic_english_bidi(self):
        # Sample similar to user's real-world screenshot
        text = "- خبرة في **vector search** و **fine-tuning** وتكامل الـ LLM."
        formatted = format_for_whatsapp(text)
        self.assertIn("*vector search*", formatted)
        self.assertIn("*fine-tuning*", formatted)
        self.assertNotIn("**", formatted)
        self.assertTrue(formatted.startswith("• "))

    def test_whatsapp_recovers_mismatched_nested_asterisks(self):
        text = "- خبرة في *vector search, **fine-tuning* وتكامل الـ LLM."
        formatted = format_for_whatsapp(text)
        self.assertNotIn("**", formatted)
        # Should not have broken runaway asterisks
        self.assertEqual(formatted.count("*") % 2, 0)

    def test_whatsapp_real_world_cv_summary(self):
        cv_text = """### ملخص خبرتي من السيرة الذاتية:
- الذكاء الاصطناعي: خبرة في **vector search** و **fine-tuning** وتكامل الـ LLM.
- أدوات: **Python, PyTorch, scikit-learn, NumPy, Pandas**
- Backend: بناء خدمات **FastAPI** و **Flask** وتصميم **REST APIs**"""

        formatted = format_for_whatsapp(cv_text)
        self.assertNotIn("**", formatted)
        self.assertNotIn("###", formatted)
        self.assertIn("*ملخص خبرتي من السيرة الذاتية:*", formatted)
        self.assertIn("• الذكاء الاصطناعي: خبرة في *vector search* و *fine-tuning* وتكامل الـ LLM.", formatted)
        self.assertIn("• أدوات: *Python, PyTorch, scikit-learn, NumPy, Pandas*", formatted)

    def test_telegram_html_formatting(self):
        text = "مرحباً بكم في **RAGMind** & _الذكاء الاصطناعي_\n- كود: `print('hello')`"
        formatted = format_for_telegram_html(text)
        self.assertIn("<b>RAGMind</b>", formatted)
        self.assertIn("&amp;", formatted)
        self.assertIn("<i>الذكاء الاصطناعي</i>", formatted)
        self.assertIn("<code>print('hello')</code>", formatted)
        self.assertIn("• كود:", formatted)

    def test_telegram_html_code_block(self):
        text = "```python\ndef hello():\n    return 'world'\n```"
        formatted = format_for_telegram_html(text)
        self.assertIn("<pre><code>def hello():\n    return 'world'</code></pre>", formatted)

    def test_strip_markdown(self):
        text = "### عنوان رئيسي\n- هذا **نص عريض** مع [رابط](https://example.com) وكود `x = 1`"
        stripped = strip_markdown(text)
        self.assertNotIn("*", stripped)
        self.assertNotIn("#", stripped)
        self.assertNotIn("`", stripped)
        self.assertIn("عنوان رئيسي", stripped)
        self.assertIn("هذا نص عريض مع رابط (https://example.com) وكود x = 1", stripped)


if __name__ == "__main__":
    unittest.main()
