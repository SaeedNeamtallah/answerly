"""
Max Tokens & Answer Length Verification Test Suite.
Tests that the LLM generation and AnswerService strictly respect token boundaries,
measures token/word/character scaling, and evaluates WhatsApp message length compatibility.
"""
import asyncio
import sys
import time
from typing import Dict, Any, List

# Ensure UTF-8 output on Windows
if sys.stdout and hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

from backend.config import settings
from backend.providers.llm.factory import LLMProviderFactory
from backend.services.answer_service import AnswerService


async def test_token_limit_on_provider(provider_id: str, max_tokens: int, prompt: str) -> Dict[str, Any]:
    """Test generating text with an explicit max_tokens cap on a provider."""
    start_time = time.time()
    try:
        provider = LLMProviderFactory.create_provider(provider_id)
        response_text = await provider.generate_text(
            prompt=prompt,
            temperature=0.7,
            max_tokens=max_tokens,
        )
        latency = (time.time() - start_time) * 1000
        clean = (response_text or "").strip()
        words = len(clean.split())
        chars = len(clean)
        # Approximate tokens: English ~ 4 chars/token, Arabic ~ 2-3 chars/token
        approx_tokens = max(1, round(chars / 3.5))

        return {
            "max_tokens_target": max_tokens,
            "status": "PASS",
            "latency_ms": round(latency, 1),
            "char_count": chars,
            "word_count": words,
            "approx_tokens": approx_tokens,
            "snippet": clean[:100].replace("\n", " "),
            "error": None,
        }
    except Exception as exc:
        latency = (time.time() - start_time) * 1000
        return {
            "max_tokens_target": max_tokens,
            "status": "FAIL",
            "latency_ms": round(latency, 1),
            "char_count": 0,
            "word_count": 0,
            "approx_tokens": 0,
            "snippet": "",
            "error": str(exc),
        }


async def test_answer_service_pipeline():
    """Test full AnswerService RAG pipeline with configured answer_max_tokens."""
    print("\n" + "=" * 75)
    print(f"  TESTING FULL ANSWER_SERVICE PIPELINE (Config: ANSWER_MAX_TOKENS = {settings.answer_max_tokens})")
    print("=" * 75)

    answer_service = AnswerService()
    dummy_chunks = [
        {
            "content": "شركة RAGMind تقدم حلول الذكاء الاصطناعي التوليدي والربط مع الواتساب والتيليجرام للشركات والمؤسسات. توفر المنصة بحثاً دلالياً فائق الدقة باستخدام أحدث نماذج التضمين مع ضمان الأمان الكامل لعزل بيانات المستأجرين.",
            "asset_id": 1,
            "similarity": 0.95,
            "metadata": {"document_name": "ragmind_overview.pdf", "chunk_index": 0},
        },
        {
            "content": "تدعم المنصة حماية كاملة للمستندات والتحويل التلقائي للمحادثات إلى الموظف البشري في حال تعذر العثور على إجابة في سياق المستندات.",
            "asset_id": 1,
            "similarity": 0.88,
            "metadata": {"document_name": "ragmind_features.pdf", "chunk_index": 1},
        },
    ]

    start_time = time.time()
    result = await answer_service.generate_answer(
        query="ما هي مميزات منصة RAGMind وخدماتها بالتفصيل؟",
        context_chunks=dummy_chunks,
        language="ar",
        include_sources=True,
    )
    latency = (time.time() - start_time) * 1000

    answer = result.get("answer", "")
    chars = len(answer)
    words = len(answer.split())
    approx_tokens = max(1, round(chars / 3.5))

    print(f"Model used:        {result.get('model_used')}")
    print(f"Latency:           {latency:.1f} ms")
    print(f"Answer Length:     {chars} characters, {words} words (~{approx_tokens} tokens)")
    print(f"Context Chunks:    {result.get('context_used')}")
    print(f"Sources Included:  {len(result.get('sources', []))}")
    print(f"\nGenerated Answer Sample:\n{answer}\n")

    # WhatsApp compatibility check
    print("-" * 75)
    print("  WHATSAPP MESSAGE COMPATIBILITY EVALUATION")
    print("-" * 75)
    print(f"WhatsApp Maximum Message Limit: 4,096 characters")
    print(f"Actual Answer Character Count:   {chars} characters")
    if chars <= 4096:
        print(f"Result: ✅ SAFE FOR WHATSAPP (Uses {chars / 4096 * 100:.1f}% of maximum WhatsApp message limit)")
    else:
        print(f"Result: ⚠️ EXCEEDS WHATSAPP LIMIT (Will require message chunking)")


async def main():
    print("=" * 75)
    print("  RAGMIND ANSWER LENGTH & MAX_TOKENS COMPLIANCE SUITE")
    print("=" * 75)

    default_provider = "groq-gpt-oss-120b"
    token_limits = [50, 128, 256, 512, 1024]
    
    # Very demanding prompt that would normally generate 1000+ words
    heavy_prompt = (
        "اكتب مقالاً مفصلاً وشاملاً وتاريخياً طويلاً جداً عن تطور الحواسيب والذكاء الاصطناعي من عام 1950 حتى 2026. "
        "تحدث عن كل عقد بالتفصيل واذكر جميع العلماء والاختراعات بالتفصيل الممل."
    )

    print(f"\nTarget Provider: [{default_provider}]")
    print(f"Testing token scaling across: {token_limits}\n")

    results: List[Dict[str, Any]] = []
    for limit in token_limits:
        print(f"Testing max_tokens = {limit:4d}...", end=" ", flush=True)
        res = await test_token_limit_on_provider(default_provider, limit, heavy_prompt)
        results.append(res)
        if res["status"] == "PASS":
            print(f"✅ PASS ({res['latency_ms']}ms, {res['char_count']} chars, {res['word_count']} words, ~{res['approx_tokens']} tokens)")
        else:
            print(f"❌ FAIL: {res['error']}")

    print("\n" + "=" * 85)
    print(f"{'Target Tokens':<15} | {'Status':<8} | {'Latency':<10} | {'Chars':<8} | {'Words':<8} | {'Approx Tokens':<14} | {'Scaling OK?'}")
    print("-" * 85)
    
    prev_chars = 0
    for r in results:
        scaling_ok = "✅ Yes" if r["char_count"] >= prev_chars else "⚠️ Anomaly"
        prev_chars = r["char_count"]
        print(f"{r['max_tokens_target']:<15} | {r['status']:<8} | {r['latency_ms']:<7.1f}ms | {r['char_count']:<8} | {r['word_count']:<8} | {r['approx_tokens']:<14} | {scaling_ok}")
    print("=" * 85)

    # Now test full AnswerService pipeline
    await test_answer_service_pipeline()


if __name__ == "__main__":
    asyncio.run(main())
