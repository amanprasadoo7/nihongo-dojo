import re
from dataclasses import asdict, dataclass
from fugashi import Tagger

_KANJI_RE = re.compile(r"[\u4e00-\u9fff々〆ヵヶ]")

_DIGRAPHS: dict[str, str] = {
    "きゃ": "kya", "きゅ": "kyu", "きょ": "kyo",
    "しゃ": "sha", "しゅ": "shu", "しょ": "sho",
    "ちゃ": "cha", "ちゅ": "chu", "ちょ": "cho",
    "にゃ": "nya", "にゅ": "nyu", "にょ": "nyo",
    "ひゃ": "hya", "ひゅ": "hyu", "ひょ": "hyo",
    "みゃ": "mya", "みゅ": "myu", "みょ": "myo",
    "りゃ": "rya", "りゅ": "ryu", "りょ": "ryo",
    "ぎゃ": "gya", "ぎゅ": "gyu", "ぎょ": "gyo",
    "じゃ": "ja",  "じゅ": "ju",  "じょ": "jo",
    "びゃ": "bya", "びゅ": "byu", "びょ": "byo",
    "ぴゃ": "pya", "ぴゅ": "pyu", "ぴょ": "pyo",
    "ふぁ": "fa",  "ふぃ": "fi",  "ふぇ": "fe",  "ふぉ": "fo",
    "てぃ": "ti",  "でぃ": "di",  "うぃ": "wi",  "うぇ": "we",
    "ちぇ": "che", "しぇ": "she", "じぇ": "je",
}

_MONOGRAPHS: dict[str, str] = {
    "あ": "a",  "い": "i",   "う": "u",   "え": "e",  "お": "o",
    "か": "ka", "き": "ki",  "く": "ku",  "け": "ke", "こ": "ko",
    "さ": "sa", "し": "shi", "す": "su",  "せ": "se", "そ": "so",
    "た": "ta", "ち": "chi", "つ": "tsu", "て": "te", "と": "to",
    "な": "na", "に": "ni",  "ぬ": "nu",  "ね": "ne", "の": "no",
    "は": "ha", "ひ": "hi",  "ふ": "fu",  "へ": "he", "ほ": "ho",
    "ま": "ma", "み": "mi",  "む": "mu",  "め": "me", "も": "mo",
    "や": "ya", "ゆ": "yu",  "よ": "yo",
    "ら": "ra", "り": "ri",  "る": "ru",  "れ": "re", "ろ": "ro",
    "わ": "wa", "を": "o",   "ん": "n",
    "が": "ga", "ぎ": "gi",  "ぐ": "gu",  "げ": "ge", "ご": "go",
    "ざ": "za", "じ": "ji",  "ず": "zu",  "ぜ": "ze", "ぞ": "zo",
    "だ": "da", "ぢ": "ji",  "づ": "zu",  "で": "de", "ど": "do",
    "ば": "ba", "び": "bi",  "ぶ": "bu",  "べ": "be", "ぼ": "bo",
    "ぱ": "pa", "ぴ": "pi",  "ぷ": "pu",  "ぺ": "pe", "ぽ": "po",
    "ぁ": "a",  "ぃ": "i",   "ぅ": "u",   "ぇ": "e",  "ぉ": "o",
    "ゃ": "ya", "ゅ": "yu",  "ょ": "yo",
    "。": ".",  "、": ",",   "！": "!",   "？": "?",
    "「": "\"", "」": "\"",  "・": " ",
}

BEGINNER_GLOSSES: dict[str, str] = {
    "はい": "yes",
    "いいえ": "no",
    "すみません": "excuse me / sorry",
    "ありがとう": "thank you",
    "ありがとうございます": "thank you very much",
    "おねがいします": "please (request)",
    "お願いします": "please (request)",
    "おはようございます": "good morning",
    "こんにちは": "hello",
    "こんばんは": "good evening",
    "はじめまして": "nice to meet you",
    "よろしく": "best regards",
    "わたし": "I / me",
    "私": "I / me",
    "です": "am / is / are (polite)",
    "ます": "polite verb ending",
    "ません": "polite negative ending",
    "ん": "negative / soft ending",
    "済む": "sorry / excuse me (in sumimasen)",
    "茶": "tea",
    "お": "polite prefix",
    "でした": "was / were (polite)",
    "だいじょうぶ": "okay / alright",
    "大丈夫": "okay / alright",
    "これ": "this one",
    "それ": "that one",
    "あれ": "that over there",
    "ください": "please give me",
    "下さい": "please give me",
    "ひとつ": "one (item)",
    "一つ": "one (item)",
    "ふたつ": "two (items)",
    "コーヒー": "coffee",
    "おちゃ": "tea",
    "お茶": "tea",
    "みず": "water",
    "水": "water",
    "パン": "bread",
    "ふくろ": "bag",
    "袋": "bag",
    "なん": "what",
    "何": "what",
    "いくら": "how much",
    "どこ": "where",
    "トイレ": "restroom",
    "えき": "station",
    "駅": "station",
    "たべる": "to eat",
    "食べる": "to eat",
    "のむ": "to drink",
    "飲む": "to drink",
    "いく": "to go",
    "行く": "to go",
    "する": "to do",
    "みる": "to see / look",
    "見る": "to see / look",
    "わかる": "to understand",
    "分かる": "to understand",
    "きょう": "today",
    "今日": "today",
    "まいあさ": "every morning",
    "毎朝": "every morning",
    "あさごはん": "breakfast",
    "朝ご飯": "breakfast",
    "おさけ": "alcohol / sake",
    "お酒": "alcohol / sake",
    "おいしい": "delicious",
    "げんき": "healthy / well",
    "元気": "healthy / well",
    "おなまえ": "name (polite)",
    "名前": "name",
    "にほんご": "Japanese language",
    "日本語": "Japanese language",
    "ゆっくり": "slowly",
    "もういちど": "once more",
    "は": "topic marker (wa)",
    "を": "object marker (o)",
    "へ": "direction marker (e)",
    "に": "time / target marker",
    "で": "location / means marker",
    "の": "possessive ('s / of)",
    "か": "question marker",
    "も": "also / too",
    "と": "and / with",
    "が": "subject marker",
}


def kata_to_hira(text: str | None) -> str:
    if not text or text == "*":
        return ""
    return "".join(
        chr(ord(ch) - 0x60) if "\u30a1" <= ch <= "\u30f6" else ch
        for ch in text
    )


def hira_to_romaji(text: str, pos: str = "", surface: str = "") -> str:
    """Convert hiragana/katakana text to clean Hepburn romaji."""
    if not text:
        return ""
    if pos == "助詞":
        if surface == "は":
            return "wa"
        if surface == "へ":
            return "e"
        if surface == "を":
            return "o"

    hira = kata_to_hira(text)
    out: list[str] = []
    i = 0
    n = len(hira)
    while i < n:
        ch = hira[i]

        # Geminate consonant (small tsu)
        if ch in ("っ", "ッ") and i + 1 < n:
            nxt = hira[i + 1 : i + 3]
            nxt_romaji = _DIGRAPHS.get(nxt) or _MONOGRAPHS.get(hira[i + 1], "")
            if nxt_romaji and nxt_romaji[0].isalpha():
                out.append("t" if nxt_romaji.startswith("ch") else nxt_romaji[0])
            i += 1
            continue

        # Prolonged vowel mark ー
        if ch == "ー":
            if out and out[-1] and out[-1][-1] in "aeiou":
                out.append(out[-1][-1])
            i += 1
            continue

        # 2-char digraphs
        if i + 1 < n and hira[i : i + 2] in _DIGRAPHS:
            out.append(_DIGRAPHS[hira[i : i + 2]])
            i += 2
            continue

        # ん before vowel/y gets apostrophe if mid-word
        if ch == "ん":
            if i + 1 < n:
                nxt_r = _MONOGRAPHS.get(hira[i + 1], "")
                if nxt_r and nxt_r[0] in "aiueoy":
                    out.append("n'")
                    i += 1
                    continue
            out.append("n")
            i += 1
            continue

        out.append(_MONOGRAPHS.get(ch, ch))
        i += 1

    return "".join(out)


def lookup_gloss(surface: str, lemma: str, reading_hira: str) -> str | None:
    return (
        BEGINNER_GLOSSES.get(surface)
        or BEGINNER_GLOSSES.get(lemma)
        or BEGINNER_GLOSSES.get(reading_hira)
    )


@dataclass
class JapaneseToken:
    surface: str
    reading_hira: str
    romaji: str
    lemma: str
    pos: str
    accent_type: str | None
    needs_furigana: bool
    meaning_en: str | None = None


class JapaneseNLP:
    def __init__(self) -> None:
        self._tagger = Tagger()

    def enrich_token(self, token: dict) -> dict:
        """Backfill romaji/meaning_en on legacy cached token dictionaries."""
        if not token.get("romaji"):
            token["romaji"] = hira_to_romaji(
                token.get("reading_hira") or token.get("surface", ""),
                pos=token.get("pos", ""),
                surface=token.get("surface", ""),
            )
        if token.get("meaning_en") is None:
            token["meaning_en"] = lookup_gloss(
                token.get("surface", ""),
                token.get("lemma", ""),
                token.get("reading_hira", ""),
            )
        return token

    def analyze(self, text: str) -> list[dict]:
        tokens: list[JapaneseToken] = []
        for node in self._tagger(text):
            feat = node.feature
            surface = node.surface
            reading_hira = kata_to_hira(getattr(feat, "kana", None)) or kata_to_hira(surface)
            lemma = getattr(feat, "orthBase", None) or getattr(feat, "lemma", None) or surface
            pos = getattr(feat, "pos1", "") or ""
            raw_accent = getattr(feat, "aType", None)
            accent_type = (
                None
                if raw_accent in (None, "", "*")
                else str(raw_accent).split(",")[0]
            )
            romaji = hira_to_romaji(reading_hira, pos=pos, surface=surface)
            meaning_en = lookup_gloss(surface, lemma, reading_hira)

            tokens.append(
                JapaneseToken(
                    surface=surface,
                    reading_hira=reading_hira,
                    romaji=romaji,
                    lemma=lemma,
                    pos=pos,
                    accent_type=accent_type,
                    needs_furigana=bool(_KANJI_RE.search(surface)),
                    meaning_en=meaning_en,
                )
            )
        return [asdict(t) for t in tokens]
