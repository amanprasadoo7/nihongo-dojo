import re
from dataclasses import asdict, dataclass
from fugashi import Tagger

_KANJI_RE = re.compile(r"[\u4e00-\u9fff々〆ヵヶ]")


def kata_to_hira(text: str | None) -> str:
    if not text or text == "*":
        return ""
    return "".join(
        chr(ord(ch) - 0x60) if "\u30a1" <= ch <= "\u30f6" else ch
        for ch in text
    )


@dataclass
class JapaneseToken:
    surface: str
    reading_hira: str
    lemma: str
    pos: str
    accent_type: str | None
    needs_furigana: bool


class JapaneseNLP:
    def __init__(self) -> None:
        self._tagger = Tagger()

    def analyze(self, text: str) -> list[dict]:
        tokens: list[JapaneseToken] = []
        for node in self._tagger(text):
            feat = node.feature
            surface = node.surface
            reading_hira = kata_to_hira(getattr(feat, "kana", None)) or surface
            lemma = getattr(feat, "orthBase", None) or getattr(feat, "lemma", None) or surface
            pos = getattr(feat, "pos1", "") or ""
            raw_accent = getattr(feat, "aType", None)
            accent_type = (
                None
                if raw_accent in (None, "", "*")
                else str(raw_accent).split(",")[0]
            )

            tokens.append(
                JapaneseToken(
                    surface=surface,
                    reading_hira=reading_hira,
                    lemma=lemma,
                    pos=pos,
                    accent_type=accent_type,
                    needs_furigana=bool(_KANJI_RE.search(surface)),
                )
            )
        return [asdict(t) for t in tokens]
