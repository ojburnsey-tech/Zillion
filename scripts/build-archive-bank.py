import csv
import gzip
import hashlib
import json
import os
import re
import sys
from collections import OrderedDict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC_OUT = os.path.join(ROOT, "src", "data", "archive.json")
PLAN_OUT = os.path.join(ROOT, "server", "question-bank", "shards.json")
SHARD_DIR = os.path.join(ROOT, "question-bank-data")
MAX_SHARD_SIZE = 6 * 1024 * 1024
VALID_SCORES = {10, 15, 30, 60, 85, 100}

GROUPS = [
    ("music", r"\b(song|songs|album|band|bands|artist|artists|musician|rapper|singer|composer|music|spotify|beatles|drake|taylor swift|queen song|boy band|girl group|instrument|instruments)\b"),
    ("screen", r"\b(movie|movies|film|films|tv|show|series|sitcom|character|characters|villain|villains|pixar|disney|dreamworks|ghibli|anime|netflix|hbo|actor|actors|director|simpsons|star wars|star trek|marvel|harry potter|lord of the rings|game of thrones|seinfeld|friends|office|cartoon|superhero|superheroes|protagonist|princess|princesses|talk show|youtuber|streamer|podcast)\b"),
    ("sport", r"\b(sport|sports|olympic|olympics|nba|nfl|mlb|nhl|premier league|golf|golfer|tennis|boxing|formula 1|soccer|football|athlete|player|players|team|teams|chess|stadium|league|gym|exercise|yoga|martial)\b"),
    ("games", r"\b(game|games|video game|pok[eé]mon|minecraft|nintendo|mario|fortnite|playstation|console|app|apps|website|websites|platform|software|browser|programming|operating system|google|microsoft|amazon|apple|instagram|tiktok|youtube|smartphone|phone|computer|laptop|email|internet)\b"),
    ("food", r"\b(food|foods|dish|dishes|fruit|fruits|vegetable|vegetables|cheese|pasta|drink|drinks|cocktail|candy|chocolate|sauce|sauces|bread|cake|pie|soup|tea|coffee|spice|herb|nut|berry|cereal|dessert|ingredient|cookie|cookies|pizza|sandwich|salad|dumpling|curry|condiment|dip|juice|soda|milk|rice|pastry|doughnut|ice cream|sausage|cuisine|potatoes|eggs|beef|chicken|legume|grain|mushroom|pepper|snack|crisps|chips|restaurant|fast food|menu|apple variety|leafy green)\b"),
    ("nature", r"\b(animal|animals|bird|birds|fish|mammal|mammals|reptile|reptiles|amphibian|insect|insects|dog|cat|shark|whale|whales|snake|snakes|lizard|tree|trees|flower|flowers|dinosaur|dinosaurs|species|primate|rodent|marsupial|owl|parrot|penguin|horse|beetle|spider|crab|crustacean|mollusk|waterfowl|songbird|turtle|creature|creatures|habitat|plant)\b"),
    ("science", r"\b(element|elements|chemical|bone|bones|muscle|organ|body|brain|eye|planet|planets|moon|space|astronaut|physicist|scientist|science|math|particle|hormone|vitamin|matter|energy|geologic|metal|alloy|mineral|gas|medical|disease|vaccine|injury|symptom|unit|measurement|-ology|astronomical)\b"),
    ("geography", r"\b(country|countries|capital|capitals|city|cities|town|towns|state|states|river|rivers|lake|lakes|island|islands|mountain|peak|desert|deserts|sea|seas|gulf|bay|strait|ocean|continent|territory|airport|national park|region|landmark|europe|european|africa|african|asia|asian|americas|flag|flags|language|languages|nationality|currency|currencies)\b"),
]
COMPILED = [(name, re.compile(pattern, re.IGNORECASE)) for name, pattern in GROUPS]
LEAD = re.compile(r"^name (?:a |an |the |any |one of the |someone |something )?", re.IGNORECASE)


def group_for(prompt):
    for name, pattern in COMPILED:
        if pattern.search(prompt):
            return name
    return "general"


def short_label(prompt):
    text = prompt.strip().rstrip(".")
    lowered = text.lower()
    if lowered.startswith("name someone"):
        text = "Someone" + text[len("name someone"):]
    elif lowered.startswith("name something"):
        text = "Something" + text[len("name something"):]
    else:
        text = LEAD.sub("", text)
    text = text[:1].upper() + text[1:]
    if len(text) > 48:
        cut = text[:47].rsplit(" ", 1)[0].rstrip(",;:—-– ")
        text = cut + "…"
    return text


def read_rows(path):
    questions = OrderedDict()
    with open(path, encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle):
            dive = int(row["dive"])
            number = int(row["prompt_num"])
            key = (dive, number)
            entry = questions.get(key)
            if entry is None:
                entry = {"date": row["date"], "dive": dive, "num": number, "prompt": row["question"].strip(), "answers": []}
                questions[key] = entry
            answer = row["answer"].strip()
            score = int(row["points"])
            if not answer:
                continue
            if score not in VALID_SCORES:
                raise ValueError("Unexpected points value %r for %r" % (row["points"], answer))
            fact = row.get("fact", "").strip()
            entry["answers"].append((answer, score, fact))
    return questions


def main():
    if len(sys.argv) != 2:
        sys.exit("Usage: python scripts/build-archive-bank.py <zillion_all.csv>")
    questions = read_rows(sys.argv[1])
    ordered = sorted(questions.values(), key=lambda q: (q["dive"], q["num"]))

    os.makedirs(SHARD_DIR, exist_ok=True)
    for name in os.listdir(SHARD_DIR):
        if name.startswith("shard-") and name.endswith(".bin"):
            os.remove(os.path.join(SHARD_DIR, name))

    public_rows = []
    offsets = []
    shards = []
    buffer = []
    size = 0

    def flush():
        nonlocal buffer, size
        if not buffer:
            return
        data = b"".join(buffer)
        digest = hashlib.sha256(data).hexdigest()
        with open(os.path.join(SHARD_DIR, "shard-%d.bin" % len(shards)), "wb") as out:
            out.write(data)
        shards.append({"sha256": digest, "size": size, "key": "questions/" + digest})
        buffer = []
        size = 0

    seen_dates = {}
    for q in ordered:
        if seen_dates.setdefault(q["date"], q["dive"]) != q["dive"]:
            raise ValueError("Two dives share the date %s" % q["date"])
        unique = OrderedDict()
        for answer, score, fact in q["answers"]:
            key = answer.casefold()
            if key not in unique or score < unique[key][1]:
                unique[key] = (answer, score, fact)
        answers = sorted(unique.values(), key=lambda a: (a[1], a[0].casefold()))
        tiers = {}
        for _, score, _ in answers:
            tiers[score] = tiers.get(score, 0) + 1
        puzzle_id = 100000 + q["dive"] * 100 + q["num"]
        public_rows.append([
            puzzle_id, q["date"], q["dive"], q["num"], q["prompt"], short_label(q["prompt"]),
            group_for(q["prompt"]), len(answers), sorted(tiers.items()),
        ])
        payload = [[a, s, f] if f else [a, s] for a, s, f in answers]
        content = gzip.compress(json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8"), 6, mtime=0)
        if size + len(content) > MAX_SHARD_SIZE:
            flush()
        offsets.append([len(shards), size, len(content)])
        buffer.append(content)
        size += len(content)
    flush()

    published = hashlib.sha256("".join(s["sha256"] for s in shards).encode()).hexdigest()
    with open(PLAN_OUT, "w", encoding="utf-8") as out:
        json.dump({"offsets": offsets, "shards": shards, "readyKey": "questions/ready/" + published}, out, separators=(",", ":"))
        out.write("\n")

    dates = [row[1] for row in public_rows]
    public = {
        "version": published[:12],
        "firstDate": min(dates),
        "lastDate": max(dates),
        "answers": sum(row[7] for row in public_rows),
        "questions": public_rows,
    }
    with open(PUBLIC_OUT, "w", encoding="utf-8") as out:
        json.dump(public, out, ensure_ascii=False, separators=(",", ":"))
        out.write("\n")

    print("Built %d prompts from %d dives with %d answers into %d data files." % (
        len(public_rows), len(seen_dates), public["answers"], len(shards)))


if __name__ == "__main__":
    main()
