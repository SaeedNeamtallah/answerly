"""
LLM Provider Factory.
Creates LLM and embedding provider instances using a registry-based Factory Pattern.
Only fully verified, operational models are registered.
"""
import logging
from typing import Callable, Dict, List

from backend.config import settings
from backend.providers.llm.enums import EmbeddingProvider, LLMProvider
from backend.providers.llm.interface import LLMInterface
from backend.providers.llm.openai_compat_provider import OpenAICompatProvider
from backend.runtime_config import get_runtime_value

logger = logging.getLogger(__name__)


class LLMProviderFactory:
    """Factory for creating LLM and embedding provider instances."""

    _llm_registry: Dict[str, Callable[[], LLMInterface]] = {}
    _embedding_registry: Dict[str, Callable[[], LLMInterface]] = {}
    _initialized = False

    @classmethod
    def _ensure_initialized(cls) -> None:
        if cls._initialized:
            return

        # Groq Ultra-Fast Models
        cls.register_provider(LLMProvider.GROQ_GPT_OSS_120B.value, cls._build_groq_gpt_oss_120b_provider)
        cls.register_provider(LLMProvider.GROQ_QWEN_3_8_27B.value, cls._build_groq_qwen_3_8_27b_provider)
        cls.register_provider(LLMProvider.GROQ_ALLAM_2_7B.value, cls._build_groq_allam_2_7b_provider)
        cls.register_provider(LLMProvider.GROQ_GPT_OSS_20B.value, cls._build_groq_gpt_oss_20b_provider)

        # Cohere Enterprise & Multilingual Models
        cls.register_provider(LLMProvider.COHERE_COMMAND_R.value, cls._build_cohere_command_r_provider)
        cls.register_provider(LLMProvider.COHERE_AYA_EXPANSE.value, cls._build_cohere_aya_expanse_provider)
        cls.register_provider(LLMProvider.COHERE_COMMAND_R7B.value, cls._build_cohere_command_r7b_provider)

        # OpenRouter Free High-Quota Models
        cls.register_provider(LLMProvider.OPENROUTER_FREE.value, cls._build_openrouter_free_provider)
        cls.register_provider(LLMProvider.OPENROUTER_MINIMAX_M3_1.value, cls._build_openrouter_minimax_m3_1_provider)
        cls.register_provider(LLMProvider.OPENROUTER_NEMOTRON_3_5.value, cls._build_openrouter_nemotron_3_5_provider)

        # Embedding Providers (Cohere Multilingual v3.0, 1024 dims)
        cls.register_embedding_provider(EmbeddingProvider.COHERE.value, cls._build_cohere_provider)

        cls._initialized = True

    @classmethod
    def register_provider(cls, provider_name: str, builder: Callable[[], LLMInterface]) -> None:
        """Register or override an LLM provider builder."""
        key = provider_name.lower()
        cls._llm_registry[key] = builder

    @classmethod
    def register_embedding_provider(cls, provider_name: str, builder: Callable[[], LLMInterface]) -> None:
        """Register or override an embedding provider builder."""
        key = provider_name.lower()
        cls._embedding_registry[key] = builder

    @staticmethod
    def _build_openrouter_headers() -> Dict[str, str]:
        headers: Dict[str, str] = {}
        if settings.openrouter_site_url:
            headers["HTTP-Referer"] = settings.openrouter_site_url
        if settings.openrouter_app_name:
            headers["X-Title"] = settings.openrouter_app_name
        return headers

    @classmethod
    def _build_openrouter_free_provider(cls) -> LLMInterface:
        api_key = get_runtime_value("openrouter_api_key", settings.openrouter_api_key)
        return OpenAICompatProvider(
            api_key=api_key,
            base_url=settings.openrouter_base_url,
            model_name=settings.openrouter_free_model,
            provider_label="OpenRouter",
            extra_headers=cls._build_openrouter_headers(),
        )

    @classmethod
    def _build_openrouter_minimax_m3_1_provider(cls) -> LLMInterface:
        api_key = get_runtime_value("openrouter_api_key", settings.openrouter_api_key)
        return OpenAICompatProvider(
            api_key=api_key,
            base_url=settings.openrouter_base_url,
            model_name=settings.openrouter_minimax_m3_1_model,
            provider_label="OpenRouter",
            extra_headers=cls._build_openrouter_headers(),
        )

    @classmethod
    def _build_openrouter_nemotron_3_5_provider(cls) -> LLMInterface:
        api_key = get_runtime_value("openrouter_api_key", settings.openrouter_api_key)
        return OpenAICompatProvider(
            api_key=api_key,
            base_url=settings.openrouter_base_url,
            model_name=settings.openrouter_nemotron_3_5_model,
            provider_label="OpenRouter",
            extra_headers=cls._build_openrouter_headers(),
        )

    @staticmethod
    def _build_groq_gpt_oss_120b_provider() -> LLMInterface:
        api_key = get_runtime_value("groq_api_key", settings.groq_api_key)
        return OpenAICompatProvider(
            api_key=api_key,
            base_url=settings.groq_base_url,
            model_name=settings.groq_gpt_oss_120b_model,
            provider_label="Groq",
        )

    @staticmethod
    def _build_groq_qwen_3_8_27b_provider() -> LLMInterface:
        api_key = get_runtime_value("groq_api_key", settings.groq_api_key)
        return OpenAICompatProvider(
            api_key=api_key,
            base_url=settings.groq_base_url,
            model_name=settings.groq_qwen_3_8_27b_model,
            provider_label="Groq",
        )

    @staticmethod
    def _build_groq_allam_2_7b_provider() -> LLMInterface:
        api_key = get_runtime_value("groq_api_key", settings.groq_api_key)
        return OpenAICompatProvider(
            api_key=api_key,
            base_url=settings.groq_base_url,
            model_name=settings.groq_allam_2_7b_model,
            provider_label="Groq",
        )

    @staticmethod
    def _build_groq_gpt_oss_20b_provider() -> LLMInterface:
        api_key = get_runtime_value("groq_api_key", settings.groq_api_key)
        return OpenAICompatProvider(
            api_key=api_key,
            base_url=settings.groq_base_url,
            model_name=settings.groq_gpt_oss_20b_model,
            provider_label="Groq",
        )

    @staticmethod
    def _build_cohere_command_r_provider() -> LLMInterface:
        from backend.providers.llm.cohere_provider import CohereProvider
        api_key = get_runtime_value("cohere_api_key", settings.cohere_api_key)
        return CohereProvider(api_key=api_key, chat_model=settings.cohere_chat_model)

    @staticmethod
    def _build_cohere_aya_expanse_provider() -> LLMInterface:
        from backend.providers.llm.cohere_provider import CohereProvider
        api_key = get_runtime_value("cohere_api_key", settings.cohere_api_key)
        return CohereProvider(api_key=api_key, chat_model=settings.cohere_aya_model)

    @staticmethod
    def _build_cohere_command_r7b_provider() -> LLMInterface:
        from backend.providers.llm.cohere_provider import CohereProvider
        api_key = get_runtime_value("cohere_api_key", settings.cohere_api_key)
        return CohereProvider(api_key=api_key, chat_model=settings.cohere_command_r7b_model)

    @staticmethod
    def _build_cohere_provider() -> LLMInterface:
        from backend.providers.llm.cohere_provider import CohereProvider
        api_key = get_runtime_value("cohere_api_key", settings.cohere_api_key)
        return CohereProvider(api_key=api_key)

    @classmethod
    def create_provider(cls, provider_name: str = None) -> LLMInterface:
        """
        Create LLM provider instance.
        
        Args:
            provider_name: Name of provider ('groq-gpt-oss-120b', 'cohere-command-r', etc.)
                          Defaults to settings.llm_provider
        
        Returns:
            LLM provider instance
            
        Raises:
            ValueError: If provider name is not supported
        """
        cls._ensure_initialized()

        provider_name = provider_name or get_runtime_value("llm_provider", settings.llm_provider)
        provider_name = provider_name.lower()

        builder = cls._llm_registry.get(provider_name)
        if not builder:
            available = ", ".join(cls.get_available_providers())
            raise ValueError(f"Unsupported LLM provider: {provider_name}. Available: {available}")

        logger.info("Creating LLM provider: %s", provider_name)
        return builder()

    @classmethod
    def create_embedding_provider(cls, provider_name: str = None) -> LLMInterface:
        """
        Create embedding provider instance.

        Args:
            provider_name: Name of provider ('cohere', etc.)
                          Defaults to settings.embedding_provider

        Returns:
            LLM provider instance
        """
        cls._ensure_initialized()

        provider_name = provider_name or get_runtime_value("embedding_provider", settings.embedding_provider)
        provider_name = provider_name.lower()

        builder = cls._embedding_registry.get(provider_name)
        if not builder:
            available = ", ".join(cls.get_available_embedding_providers())
            raise ValueError(f"Unsupported embedding provider: {provider_name}. Available: {available}")

        logger.info("Creating embedding provider: %s", provider_name)
        return builder()

    @classmethod
    def get_available_providers(cls) -> List[str]:
        """Get list of available provider names."""
        cls._ensure_initialized()
        return list(cls._llm_registry.keys())

    @classmethod
    def get_available_embedding_providers(cls) -> List[str]:
        """Get list of available embedding provider names."""
        cls._ensure_initialized()
        return list(cls._embedding_registry.keys())
