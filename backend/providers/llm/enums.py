"""
Enumerations for supported LLM and embedding providers.
Only fully verified, operational models are included.
"""
from enum import Enum


class LLMProvider(str, Enum):
    # Groq Ultra-Fast Models
    GROQ_GPT_OSS_120B = "groq-gpt-oss-120b"
    GROQ_QWEN_3_8_27B = "groq-qwen-3.8-27b"
    GROQ_ALLAM_2_7B = "groq-allam-2-7b"
    GROQ_GPT_OSS_20B = "groq-gpt-oss-20b"

    # Cohere Enterprise & Multilingual Models
    COHERE_COMMAND_R = "cohere-command-r"
    COHERE_AYA_EXPANSE = "cohere-aya-expanse"
    COHERE_COMMAND_R7B = "cohere-command-r7b"

    # OpenRouter Free High-Quota Models
    OPENROUTER_FREE = "openrouter-free"
    OPENROUTER_MINIMAX_M3_1 = "openrouter-minimax-m3-1"
    OPENROUTER_NEMOTRON_3_5 = "openrouter-nemotron-3-5"


class EmbeddingProvider(str, Enum):
    COHERE = "cohere"
