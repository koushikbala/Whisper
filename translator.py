import torch
from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

NLLB_MODEL = "facebook/nllb-200-distilled-600M"

LANG_CODES = {
    "bn": "ben_Beng",
    "hi": "hin_Deva",
    "ar": "arb_Arab",
}

_tokenizer = None
_model = None


def get_translator():
    global _tokenizer, _model
    if _tokenizer is None:
        _tokenizer = AutoTokenizer.from_pretrained(NLLB_MODEL)
        _model = AutoModelForSeq2SeqLM.from_pretrained(NLLB_MODEL)
        _model.eval()
    return _tokenizer, _model


def translate(text: str, target_lang: str) -> str:
    if not text.strip():
        return ""

    if target_lang not in LANG_CODES:
        raise ValueError(
            f"Unsupported language: {target_lang}. Choose from {list(LANG_CODES.keys())}"
        )

    tokenizer, model = get_translator()

    # Set source language
    tokenizer.src_lang = "eng_Latn"
    inputs = tokenizer(
        text, return_tensors="pt", padding=True, truncation=True, max_length=512
    )

    target_lang_id = tokenizer.convert_tokens_to_ids(LANG_CODES[target_lang])

    with torch.no_grad():
        output = model.generate(
            **inputs,
            forced_bos_token_id=target_lang_id,
            max_length=512,
        )

    return tokenizer.decode(output[0], skip_special_tokens=True)
