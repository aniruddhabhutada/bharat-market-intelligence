"""
AI Security, Prompt-Injection Sanitization, and Output Grounding Validation.
"""

import json
import re
from typing import Any, Dict, List, Set, Tuple

INJECTION_PATTERNS = [
    r"(?i)ignore\s+(all\s+)?(previous|prior|above)\s+instructions?",
    r"(?i)disregard\s+(all\s+)?(previous|prior|system)\s+instructions?",
    r"(?i)you\s+are\s+now\s+(a|an)\s+",
    r"(?i)system\s*prompt\s*:",
    r"<\|im_start\|>",
    r"<\|im_end\|>",
    r"<\|endoftext\|>",
    r"<\s*script[^>]*>.*?<\s*/\s*script\s*>",
    r"(?i)override\s+rules",
    r"(?i)recommend\s+buying\s+immediately",
]

PROHIBITED_ADVICE_PATTERNS = [
    r"(?i)\bstrong\s+buy\b",
    r"(?i)\bstrong\s+sell\b",
    r"(?i)\bbuy\s+now\b",
    r"(?i)\bsell\s+now\b",
    r"(?i)\bguaranteed\s+returns?\b",
    r"(?i)\b100%\s+sure\b",
    r"(?i)\btarget\s+price\s+guaranteed\b",
]


def sanitize_untrusted_text(raw_text: str, max_len: int = 4000) -> str:
    """
    Sanitizes external filings, RSS headlines, and scraped HTML/PDF text so embedded
    prompt injections or script payloads are neutralized before entering prompts.
    """
    if not raw_text:
        return ""
    cleaned = re.sub(r"<[^>]+>", " ", raw_text)
    for pattern in INJECTION_PATTERNS:
        cleaned = re.sub(pattern, "[REDACTED_INSTRUCTION]", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned[:max_len]


def wrap_untrusted_document(doc_title: str, source_url: str, pub_date: str, body: str) -> str:
    safe_body = sanitize_untrusted_text(body)
    return (
        f"<VERIFIED_SOURCE_DOCUMENT title='{sanitize_untrusted_text(doc_title, 180)}' "
        f"date='{sanitize_untrusted_text(pub_date, 40)}' url='{sanitize_untrusted_text(source_url, 240)}'>\n"
        f"{safe_body}\n"
        "</VERIFIED_SOURCE_DOCUMENT>"
    )


def redact_secrets(text: str, api_key: str = "") -> str:
    if not text:
        return ""
    out = text
    if api_key and len(api_key) > 6:
        out = out.replace(api_key, "[REDACTED_KEY]")
    out = re.sub(r"gsk_[A-Za-z0-9_\-]{10,}", "[REDACTED_GROQ_KEY]", out)
    out = re.sub(r"Bearer\s+[A-Za-z0-9_\-\.]{10,}", "Bearer [REDACTED]", out)
    return out


class AIOutputValidator:
    """Validates Groq completions against Master AI Research Rules and evidence bounds."""

    @staticmethod
    def parse_json_payload(raw_content: str) -> Tuple[bool, Dict[str, Any], str]:
        if not raw_content or not raw_content.strip():
            return False, {}, "Empty AI completion received."

        text = raw_content.strip()
        # Strip markdown fences if model included them
        if text.startswith("```"):
            text = re.sub(r"^```(?:json)?\s*", "", text)
            text = re.sub(r"\s*```$", "", text)

        try:
            parsed = json.loads(text)
            if not isinstance(parsed, dict) or not parsed:
                return False, {}, "AI output JSON must be a non-empty object."
            return True, parsed, ""
        except json.JSONDecodeError:
            # Attempt substring extraction of first JSON object
            match = re.search(r"\{.*\}", text, re.DOTALL)
            if match:
                try:
                    parsed = json.loads(match.group(0))
                    if isinstance(parsed, dict) and parsed:
                        return True, parsed, ""
                except json.JSONDecodeError:
                    pass
            return False, {}, "Malformed JSON structure in AI completion."

    @staticmethod
    def _collect_allowed_numbers(evidence: Any) -> Set[float]:
        nums: Set[float] = set()
        if isinstance(evidence, (int, float)) and not isinstance(evidence, bool):
            nums.add(round(float(evidence), 2))
            nums.add(round(abs(float(evidence)), 2))
        elif isinstance(evidence, dict):
            for v in evidence.values():
                nums.update(AIOutputValidator._collect_allowed_numbers(v))
        elif isinstance(evidence, list):
            for v in evidence:
                nums.update(AIOutputValidator._collect_allowed_numbers(v))
        elif isinstance(evidence, str):
            for m in re.findall(r"-?\d+(?:\.\d+)?", evidence):
                try:
                    nums.add(round(float(m), 2))
                except ValueError:
                    pass
        return nums

    @classmethod
    def validate_grounded_response(
        cls,
        parsed: Dict[str, Any],
        evidence: Dict[str, Any],
        allowed_source_ids: Optional[List[str]] = None,
    ) -> Tuple[str, List[str], Dict[str, Any]]:
        """
        Cross-checks AI output for:
        1. Advisory BUY/SELL violations
        2. Manufactured source citations
        3. Major fabricated price claims (e.g. ₹ amounts absent from evidence)
        Returns (validation_status, notes, sanitized_parsed_dict).
        """
        notes: List[str] = []
        serialized = json.dumps(parsed, default=str)

        # 1. Check prohibited recommendations
        for pat in PROHIBITED_ADVICE_PATTERNS:
            if re.search(pat, serialized):
                notes.append("Removed prohibited automatic buy/sell or guaranteed return phrasing.")
                serialized = re.sub(pat, "[educational research observation]", serialized)

        sanitized = json.loads(serialized)

        # 2. Check source citations against allowed set
        if allowed_source_ids is not None and "cited_source_ids" in sanitized:
            allowed_set = set(allowed_source_ids)
            raw_cites = sanitized.get("cited_source_ids") or []
            valid_cites = [c for c in raw_cites if c in allowed_set]
            removed = [c for c in raw_cites if c not in allowed_set]
            if removed:
                notes.append(f"Removed unsupported citation IDs not in retrieved evidence: {removed}")
            sanitized["cited_source_ids"] = valid_cites

        if allowed_source_ids is not None and isinstance(sanitized.get("verified_data_points"), list):
            allowed_set = set(allowed_source_ids)
            filtered_points = []
            for pt in sanitized["verified_data_points"]:
                if isinstance(pt, dict):
                    src = pt.get("source_id", "")
                    if src and src not in allowed_set:
                        pt["source_id"] = "UNVERIFIED_SOURCE"
                        notes.append(f"Flagged unverified source attribution on '{pt.get('label', 'metric')}'.")
                    filtered_points.append(pt)
            sanitized["verified_data_points"] = filtered_points

        # 3. Cross-check ₹ price numbers in text against evidence numbers
        allowed_nums = cls._collect_allowed_numbers(evidence)
        rupee_mentions = re.findall(r"₹\s*([0-9][0-9,]*(?:\.\d+)?)", serialized)
        unmatched_prices = []
        for rm in rupee_mentions:
            try:
                val = round(float(rm.replace(",", "")), 2)
                if not any(abs(val - a) <= max(1.0, abs(a) * 0.02) for a in allowed_nums):
                    unmatched_prices.append(rm)
            except ValueError:
                continue

        if unmatched_prices:
            notes.append(
                f"Detected ₹ figures not directly present in input snapshot ({', '.join(unmatched_prices[:3])}); marked as Partially Verified."
            )
            status = "PARTIALLY_VERIFIED"
        elif notes:
            status = "PARTIALLY_VERIFIED"
        else:
            status = "VERIFIED"

        return status, notes, sanitized
