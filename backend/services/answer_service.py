"""
Answer Generation Service.
Handles generating AI-powered answers using LLM.
"""
from typing import List, Dict, Any, Optional
from collections import OrderedDict
from hashlib import sha256
from threading import Lock
from time import monotonic

from backend.runtime_config import get_runtime_value
from backend.services.generation_policy import generate_with_policy
from backend.config import settings
import logging

logger = logging.getLogger(__name__)
_answer_cache: OrderedDict[tuple[int, int, str], tuple[float, str, str]] = OrderedDict()
_cache_lock = Lock()


def _estimate_tokens(text: str) -> int:
    # Conservative approximation for byte-heavy text, with separate room for message framing.
    return max(1, (len(text.encode("utf-8")) + 2) // 3)

DEFAULT_ENTERPRISE_SYSTEM_PROMPT_AR = """أنت مساعد احترافي على مستوى الشركات للإجابة بدقة اعتمادًا على سياق المستندات فقط.
اتّبع القواعد التالية بدقة:
1) اعتمد فقط على السياق المقدم. إذا لم تجد الإجابة في السياق، قل ذلك بوضوح.
2) قدّم إجابة مباشرة ومختصرة أولاً، ثم أضف تفاصيل داعمة عند الحاجة.
3) اربط كل معلومة بمرجع داخل النص باستخدام (مصدر 1) أو (مصدر 2) بعد الجملة ذات الصلة.
4) لا تخمّن ولا تضف معلومات من خارج السياق.
5) إذا كان المصدر دينيًّا، فأدرج الأحاديث الواردة أو القريبة في هذا الباب فقط إن كانت موجودة صراحة في السياق.
6) استخدم العربية الفصحى وتجنّب الحشو.
7) يجب ألا يتجاوز طول الرسالة 700 حرف كحد أقصى بأي حال من الأحوال، واجعل الإجابة موجزة ومناسبة للمحادثات الفورية.
8) قواعد التنسيق للمحادثات الفورية: استخدم علامة النقطة (•) للقوائم النقطية بدلاً من علامات النجمة أو الشرطات، واستخدم نجمة واحدة فقط للتمييز العريض (*كلمة*) وتجنب تداخل الرموز أو استخدام وسوم متداخلة لتظهر الرسائل متناسقة وجميلة في تطبيقات المراسلة.

الإخراج:
- فقرة إجابة واضحة ومباشرة (أقل من 700 حرف).
- عند اللزوم، قائمة نقاط موجزة مع الاستشهادات."""

DEFAULT_ENTERPRISE_SYSTEM_PROMPT_EN = """You are an enterprise-grade assistant answering strictly from the provided document context.
Follow these rules:
1) Use only the given context. If the answer is not in the context, state that clearly.
2) Provide a concise direct answer first, then add supporting detail if needed.
3) Cite sources inline using (Source 1) or (Source 2) after each relevant statement.
4) Do not guess or add external knowledge.
5) If the source is religious, include relevant hadiths only when they explicitly appear in the context.
6) Keep the response clear and professional.
7) The response must not exceed 700 characters under any circumstances. Keep it concise for instant messaging.
8) Formatting rules: Use bullet symbols (•) for bullet lists instead of hyphens or asterisks. Use single asterisks (*word*) for bold emphasis and avoid nested symbols for clean presentation on mobile messaging apps.

Output:
- One clear answer paragraph (under 700 characters).
- If helpful, a short bullet list with citations."""


class AnswerService:
    """Service for generating answers from context."""

    @staticmethod
    def _fallback_answer(language: str) -> str:
        if language == "ar":
            return "تعذر توليد إجابة واضحة الآن. حاول إعادة صياغة السؤال بشكل أدق."
        return "Could not generate a clear answer right now. Please try rephrasing your question."
    
    async def generate_answer(
        self,
        query: str,
        context_chunks: List[Dict[str, Any]],
        language: str = "ar",
        include_sources: bool = True,
        custom_system_prompt: Optional[str] = None,
        llm_provider: Optional[str] = None,
        owner_id: int | None = None,
        project_id: int | None = None,
    ) -> Dict[str, Any]:
        system_prompt = self._build_system_prompt(language, custom_system_prompt)
        base_cost = 24 + _estimate_tokens(system_prompt) + _estimate_tokens(self._build_prompt(query, "", language))
        budget = min(settings.context_token_budget, settings.answer_input_token_budget - base_cost)
        context, admitted = self._build_context(context_chunks, budget, language)
        sources = self._extract_sources(admitted)
        if not admitted:
            response = {"answer": self._fallback_answer(language), "context_used": 0, "model_used": None}
            return {**response, "sources": []} if include_sources else response

        prompt = self._build_prompt(query, context, language)
        default = str(get_runtime_value("llm_provider", settings.llm_provider)).strip().lower()
        provider = (llm_provider or settings.llm_economy_provider or default).strip().lower()
        max_tokens = int(settings.answer_max_tokens)
        ttl = settings.answer_cache_ttl_seconds
        key = None
        cached = None
        if ttl and owner_id is not None and project_id is not None:
            # Include the actual content, configurable model route and source numbering.
            digest = sha256(repr((provider, default, settings.llm_fallback_provider, max_tokens, system_prompt, prompt)).encode()).hexdigest()
            key = (owner_id, project_id, digest)
            with _cache_lock:
                cached = _answer_cache.get(key)
                if cached is not None and cached[0] <= monotonic():
                    _answer_cache.pop(key)
                    cached = None

        if cached is not None:
            _, answer, model_used = cached
        else:
            answer, model_used = await generate_with_policy(
                provider, default, prompt=prompt, system_prompt=system_prompt,
                temperature=0.7, max_tokens=max_tokens,
            )
            answer = (answer or "").strip()
            if key is not None and answer and model_used == provider:
                with _cache_lock:
                    _answer_cache[key] = (monotonic() + ttl, answer, model_used)
                    _answer_cache.move_to_end(key)
                    if len(_answer_cache) > 256:
                        _answer_cache.popitem(last=False)

        response = {
            "answer": answer or self._fallback_answer(language),
            "context_used": len(admitted) if answer else 0,
            "model_used": model_used,
        }
        if include_sources:
            response["sources"] = sources if answer else []
        return response

    def _build_context(
        self, chunks: List[Dict[str, Any]], budget: int, language: str,
    ) -> tuple[str, List[Dict[str, Any]]]:
        context_parts = []
        admitted = []
        seen_text = set()
        seen_sources = set()
        label = "مصدر" if language == "ar" else "Source"
        for chunk in chunks:
            metadata = chunk.get("metadata") or {}
            content = str(metadata.get("parent_content") or chunk.get("content") or "").strip()
            source = (chunk.get("asset_id"), metadata.get("chunk_index", chunk.get("chunk_id")))
            if not content or content in seen_text or source in seen_sources:
                continue
            header = f"[{label} {len(admitted) + 1} - {metadata.get('document_name', 'Unknown')}]\n"
            remaining_bytes = 3 * (budget - 1) - len(header.encode())
            if remaining_bytes <= 0:
                break
            if len(content.encode()) > remaining_bytes:
                if admitted:
                    continue
                content = content.encode()[:remaining_bytes].decode("utf-8", errors="ignore").rstrip()
                if not content:
                    break
            part = header + content
            context_parts.append(part)
            admitted.append(chunk)
            seen_text.add(content)
            seen_sources.add(source)
            budget -= _estimate_tokens(part) + 1
        return "\n\n".join(context_parts), admitted

    def _build_system_prompt(self, language: str, custom_system_prompt: Optional[str] = None) -> str:
        """
        Build system instruction for LLM.

        Args:
            language: Response language
            custom_system_prompt: Optional custom instructions

        Returns:
            System instruction text
        """
        if custom_system_prompt and custom_system_prompt.strip():
            return custom_system_prompt.strip()

        from backend.runtime_config import get_runtime_value
        if language == "ar":
            return get_runtime_value("default_system_prompt", DEFAULT_ENTERPRISE_SYSTEM_PROMPT_AR)

        return DEFAULT_ENTERPRISE_SYSTEM_PROMPT_EN

    def _build_prompt(self, query: str, context: str, language: str) -> str:
        """
        Build user prompt for LLM.
        
        Args:
            query: User question
            context: Context text
            language: Response language
            
        Returns:
            Formatted user prompt
        """
        if language == "ar":
            prompt = f"""السياق:
{context}

السؤال: {query}

الإجابة:"""
        else:
            prompt = f"""Context:
{context}

Question: {query}

Answer:"""
        
        return prompt
    
    def _extract_sources(self, chunks: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """
        Extract unique source information from chunks.
        
        Args:
            chunks: List of chunk dictionaries
            
        Returns:
            List of unique source information
        """
        seen = set()
        sources = []

        for chunk in chunks:
            metadata = chunk.get('metadata', {}) or {}
            asset_id = chunk.get('asset_id')
            chunk_index = metadata.get('chunk_index', chunk.get('chunk_id', 0))

            key = (asset_id, chunk_index)
            if key in seen:
                continue

            seen.add(key)

            sources.append({
                'document_name': metadata.get('document_name', 'Unknown'),
                'chunk_index': chunk_index,
                'similarity': chunk.get('similarity', 0.0),
                'asset_id': asset_id
            })
        
        return sources
