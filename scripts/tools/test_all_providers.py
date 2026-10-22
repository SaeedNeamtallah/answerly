"""
Comprehensive Test Suite for all RAGMind LLM & Embedding Providers.
Tests every registered provider and model, measures latency, verifies text generation,
and generates a diagnostic health matrix.
"""
import asyncio
import sys
import time
from typing import Dict, Any, List

# Ensure UTF-8 output on Windows
if sys.stdout and hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

from backend.providers.llm.factory import LLMProviderFactory
from backend.providers.llm.enums import LLMProvider, EmbeddingProvider


async def test_single_provider(provider_id: str, prompt: str = "Say hello in 3 words") -> Dict[str, Any]:
    """Test a single LLM provider instance."""
    start_time = time.time()
    try:
        provider = LLMProviderFactory.create_provider(provider_id)
        response_text = await provider.generate_text(
            prompt=prompt,
            temperature=0.2,
            max_tokens=150,
        )
        latency = (time.time() - start_time) * 1000
        clean_resp = (response_text or "").strip().replace("\n", " ")
        return {
            "id": provider_id,
            "status": "OPERATIONAL",
            "latency_ms": round(latency, 1),
            "response": clean_resp[:60],
            "error": None,
        }
    except Exception as exc:
        latency = (time.time() - start_time) * 1000
        err_msg = str(exc)
        
        # Classify failure
        if "403" in err_msg or "PERMISSION_DENIED" in err_msg:
            status = "PERMISSION_DENIED (GCP)"
        elif "401" in err_msg or "User not found" in err_msg:
            status = "AUTH_EXPIRED (Revoked Key)"
        elif "402" in err_msg or "Payment required" in err_msg:
            status = "BILLING_REQUIRED"
        elif "404" in err_msg or "not found" in err_msg.lower() or "does not exist" in err_msg.lower():
            status = "MODEL_DEPRECATED"
        else:
            status = "ERROR"

        return {
            "id": provider_id,
            "status": status,
            "latency_ms": round(latency, 1),
            "response": None,
            "error": err_msg[:90],
        }


async def test_embedding_provider(provider_id: str) -> Dict[str, Any]:
    """Test embedding provider."""
    start_time = time.time()
    try:
        provider = LLMProviderFactory.create_embedding_provider(provider_id)
        vectors = await provider.generate_embeddings(["RAGMind embeddings test document."])
        latency = (time.time() - start_time) * 1000
        dim = len(vectors[0]) if vectors and len(vectors) > 0 else 0
        return {
            "id": provider_id,
            "status": "OPERATIONAL",
            "latency_ms": round(latency, 1),
            "dimension": dim,
            "error": None,
        }
    except Exception as exc:
        latency = (time.time() - start_time) * 1000
        return {
            "id": provider_id,
            "status": "ERROR",
            "latency_ms": round(latency, 1),
            "dimension": 0,
            "error": str(exc)[:90],
        }


async def main():
    print("=" * 75)
    print("  RAGMIND MULTI-PROVIDER & AGENT HEALTH VALIDATION SUITE")
    print("=" * 75)

    all_providers = LLMProviderFactory.get_available_providers()
    print(f"\nDiscovered {len(all_providers)} registered LLM providers.\nExecuting live text generation test...\n")

    results: List[Dict[str, Any]] = []
    for pid in all_providers:
        print(f"Testing [{pid}]...", end=" ", flush=True)
        res = await test_single_provider(pid)
        results.append(res)
        if res["status"] == "OPERATIONAL":
            print(f"✅ OK ({res['latency_ms']}ms) -> \"{res['response']}\"")
        else:
            print(f"❌ {res['status']} ({res['latency_ms']}ms)")

    # Test Embeddings
    print("\n" + "-" * 75)
    print("  EMBEDDING PROVIDERS VALIDATION")
    print("-" * 75)
    embed_providers = LLMProviderFactory.get_available_embedding_providers()
    embed_results: List[Dict[str, Any]] = []
    for epid in embed_providers:
        print(f"Testing Embedding [{epid}]...", end=" ", flush=True)
        res = await test_embedding_provider(epid)
        embed_results.append(res)
        if res["status"] == "OPERATIONAL":
            print(f"✅ OK ({res['latency_ms']}ms, Dim: {res['dimension']})")
        else:
            print(f"❌ {res['status']}: {res['error']}")

    # Print Summary Table
    print("\n" + "=" * 85)
    print(f"{'Provider / Model ID':<32} | {'Status':<25} | {'Latency':<8} | {'Sample Output'}")
    print("-" * 85)
    for r in results:
        status_icon = "🟢" if r["status"] == "OPERATIONAL" else "🔴"
        out_or_err = r["response"] if r["response"] else (r["error"] or "")
        print(f"{r['id']:<32} | {status_icon} {r['status']:<23} | {str(r['latency_ms']) + 'ms':<8} | {out_or_err[:35]}")
    print("=" * 85)

    operational_count = sum(1 for r in results if r["status"] == "OPERATIONAL")
    print(f"\nSummary: {operational_count} of {len(results)} LLM providers are fully OPERATIONAL and ready for live production queries.")

if __name__ == "__main__":
    asyncio.run(main())
