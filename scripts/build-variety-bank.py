import argparse
import csv
import html
import json
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("sources", type=Path)
parser.add_argument("countries", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
banks = []


def read(name):
    return (args.sources / name).read_text(encoding="utf-8-sig")


def csv_rows(name):
    return list(csv.DictReader(read(name).splitlines()))


def clean(value):
    return " ".join(html.unescape(re.sub(r"<[^>]*>", "", value)).split())


def normal(value):
    value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode().lower()
    value = re.sub(r"[^a-z0-9\s]", "", value)
    return re.sub(r"^(the|a|an) ", "", " ".join(value.split()))


def add(short, group, prompt, source, candidates, note=""):
    names = {}
    for item in candidates:
        name, *aliases = item.split("|")
        if normal(name) not in names:
            names[normal(name)] = (name, list(dict.fromkeys(aliases)))
    alias_counts = Counter(normal(alias) for _, aliases in names.values() for alias in aliases)
    rows = []
    for index, (key, (name, aliases)) in enumerate(names.items()):
        rarity = 100 if index == len(names) - 1 else round(index * 94 / (len(names) - 1))
        kept = [
            alias for alias in aliases
            if normal(alias) and normal(alias) not in names and alias_counts[normal(alias)] == 1
        ]
        rows.append([name, rarity, *kept])
    if len(rows) < 30:
        raise ValueError(f"{short}: only {len(rows)} answers")
    banks.append(dict(short=short, group=group, prompt=prompt, source=source, note=note, rows=rows))


geonames = "https://download.geonames.org/export/dump/"
countries = [
    line.split("\t") for line in args.countries.read_text(encoding="utf-8-sig").splitlines()
    if line and not line.startswith("#")
]
countries.sort(key=lambda row: int(row[7]), reverse=True)
capital_aliases = {
    "Beijing": "Peking", "Kyiv": "Kiev", "Washington": "Washington DC",
    "New Delhi": "Delhi", "Mexico City": "Ciudad de Mexico", "Hanoi": "Ha Noi",
    "Brasilia": "Brasília", "Ulaanbaatar": "Ulan Bator", "Nay Pyi Taw": "Naypyidaw",
    "Prague": "Praha", "Rome": "Roma", "Vienna": "Wien", "Athens": "Athina",
    "Copenhagen": "Kobenhavn", "Lisbon": "Lisboa", "Bogota": "Bogotá",
    "Abu Dhabi": "Abudhabi", "Saint George's": "St Georges",
}


def capital(row):
    name = row[5]
    return f"{name}|{capital_aliases[name]}" if name in capital_aliases else name


for title, label, continents in [
    ("European capitals", "Europe", {"EU"}),
    ("African capitals", "Africa", {"AF"}),
    ("Asian capitals", "Asia", {"AS"}),
    ("Capitals in the Americas", "the Americas", {"NA", "SA"}),
]:
    add(title, "geography", f"Give a capital of a country or territory in {label}.", geonames,
        (capital(row) for row in countries if row[8] in continents and row[5]),
        "Uses the locations and listed capitals in GeoNames.")

for letters in ("A–F", "G–M", "N–Z"):
    add(f"World capitals {letters}", "geography",
        f"Think of a country or territory worldwide. Can you name its capital beginning with {letters}?",
        geonames, (capital(row) for row in countries if row[5] and letters[0] <= row[5][0].upper() <= letters[-1]))

country_aliases = {
    "United States": "USA|US|United States of America", "United Kingdom": "UK|Britain",
    "Myanmar": "Burma", "Czechia": "Czech Republic", "East Timor": "Timor-Leste",
    "Ivory Coast": "Cote d'Ivoire", "South Korea": "Republic of Korea", "North Korea": "DPRK",
    "Turkey": "Türkiye", "Vietnam": "Viet Nam", "Vatican": "Vatican City|Holy See",
}
for low, high, title in [(4, 6, "Short country names"), (7, 9, "Medium country names"), (10, 40, "Long country names")]:
    def letter_count(text):
        return sum(letter.isalpha() for letter in text)
    label = f"{low} to {high} letters" if high < 40 else f"at least {low} letters"
    add(title, "geography",
        f"Give a country or territory whose English short name has {label}. Ignore spaces and punctuation.",
        geonames, (row[4] for row in countries if low <= letter_count(row[4]) <= high),
        "The name length applies to the English short name listed in GeoNames.")

for region, labels, short in [("AS", "Asia", "Asian countries and territories"),
                              ("NA,SA", "the Americas", "Countries and territories of the Americas")]:
    add(short, "geography", f"Give a country or territory found in {labels}.",
        geonames, (row[4] + ("|" + country_aliases[row[4]] if row[4] in country_aliases else "")
                  for row in countries if row[8] in region.split(",")))

# Independent football records. Own goals do not qualify a team's opponent as a scorer.
goals = csv_rows("goals.csv")
teams = csv_rows("qualified_teams.csv")
world_cup = "https://github.com/jfjelstul/worldcup"
familiar_teams = ["England", "Brazil", "Argentina", "France", "Germany", "Spain", "Italy", "Portugal",
                  "Netherlands", "United States", "Mexico", "Japan", "Croatia", "Belgium", "Uruguay"]
football_aliases = {
    "Korea Republic": "South Korea|Republic of Korea", "Korea DPR": "North Korea|DPRK",
    "IR Iran": "Iran", "United States": "USA|US|United States of America",
    "Côte d'Ivoire": "Ivory Coast", "Türkiye": "Turkey", "Czech Republic": "Czechia",
    "China PR": "China", "Trinidad and Tobago": "Trinidad & Tobago",
    "Bosnia and Herzegovina": "Bosnia|Bosnia & Herzegovina",
}


def team_order(name):
    return familiar_teams.index(name) if name in familiar_teams else len(familiar_teams)


for years in [(1998, 2002), (2006, 2010), (2014, 2018)]:
    subset = [row for row in teams if int(row["tournament_id"].split("-")[-1]) in years]
    both = Counter(row["team_name"] for row in subset)
    names = sorted(both, key=lambda name: (team_order(name), -both[name], name))
    add(f"World Cup teams {years[0]}–{years[1]}", "football",
        f"Name a national team that played at the {years[0]} or {years[1]} men's FIFA World Cup.",
        world_cup, (name + ("|" + football_aliases[name] if name in football_aliases else "") for name in names))

for year in (1998, 2002, 2006, 2010, 2014, 2018, 2022):
    scored = [row for row in goals if row["tournament_id"] == f"WC-{year}" and row["own_goal"] == "0"]
    totals = Counter(row["player_id"] for row in scored)
    players = {row["player_id"]: row for row in scored}
    names = []
    for player_id in sorted(players, key=lambda key: (-totals[key], team_order(players[key]["player_team_name"]), key)):
        row = players[player_id]
        family = row["family_name"].strip()
        given = row["given_name"].strip()
        if family == "not applicable":
            name = given
        elif given == "not applicable":
            name = family
        else:
            name = f"{given} {family}|{family}"
        if name and not name.startswith("not applicable"):
            names.append(name)
    add(f"{year} World Cup goalscorers", "football",
        f"Who scored at least one goal at the {year} men's FIFA World Cup? Own goals are excluded.",
        world_cup, names)

akc = "https://www.akc.org/public-education/resources/general-tips-information/dog-breeds-sorted-groups/"
dog_groups = {}
dogs = {}
for group, body in re.findall(r'(/dog-breeds/groups/[^"/]+/).*?<ol>(.*?)</ol>', read("breeds.html"), re.S):
    key = group.split("/")[-2]
    if key in {"miscellaneous-class", "foundation-stock-service"}:
        continue
    dog_groups[key] = [clean(name) for name in re.findall(r'<a[^>]+href="[^"]+/dog-breeds/[^"]+"[^>]*>(.*?)</a>', body, re.S)]
    for name in dog_groups[key]:
        dogs[name] = key
popular_dogs = [
    "Labrador Retriever", "Golden Retriever", "German Shepherd Dog", "French Bulldog", "Poodle", "Beagle",
    "Bulldog", "Dachshund", "Rottweiler", "Border Collie", "Chihuahua", "Yorkshire Terrier",
    "Boxer", "Australian Shepherd", "Cavalier King Charles Spaniel", "Great Dane",
    "Siberian Husky", "Shih Tzu", "Pomeranian", "English Cocker Spaniel",
]
dog_aliases = {"German Shepherd Dog": "German Shepherd|Alsatian", "French Bulldog": "Frenchie",
               "Bulldog": "English Bulldog|British Bulldog", "Yorkshire Terrier": "Yorkie",
               "Labrador Retriever": "Labrador", "Siberian Husky": "Husky",
               "Cavalier King Charles Spaniel": "Cavalier", "English Cocker Spaniel": "Cocker Spaniel"}


def breed_names(names):
    names = sorted(names, key=lambda name: popular_dogs.index(name) if name in popular_dogs else len(popular_dogs))
    return (name + ("|" + dog_aliases[name] if name in dog_aliases else "") for name in names)


for group in ("herding", "hound", "sporting", "terrier", "working"):
    add(f"{group.title()} dog breeds", "nature",
        f"Give a dog breed in the American Kennel Club’s {group.title()} Group.", akc,
        breed_names(dog_groups[group]))

for start, end in [("A", "D"), ("E", "M"), ("N", "Z")]:
    add(f"Dog breeds {start}–{end}", "nature",
        f"Name a recognised dog breed whose full breed name begins with {start}–{end}.", akc,
        breed_names(name for name in dogs if start <= name[0] <= end),
        "Uses the American Kennel Club’s full breed names.")

fruits = json.loads(read("us-food.json"))
fruit_source = "https://www.fruityvice.com/api/fruit/all"
familiar_fruit = ["Apple", "Banana", "Orange", "Strawberry", "Mango", "Pineapple", "Watermelon",
                  "Pear", "Lemon", "Blueberry", "Raspberry", "Peach", "Grape", "Avocado"]
fruits.sort(key=lambda fruit: familiar_fruit.index(fruit["name"]) if fruit["name"] in familiar_fruit else len(familiar_fruit))
fruit_rows = {"Dragonfruit": "Dragon fruit|Dragonfruit|Pitahaya", "Kiwi": "Kiwi|Kiwifruit",
              "Apple": "Apple|Green apple", "Persimmon": "Persimmon|Japanese persimmon",
              "Morus": "Mulberry", "Passionfruit": "Passion fruit|Passionfruit"}
add("Edible fruit", "nature", "Name a fruit in the Fruityvice fruit catalogue.",
    fruit_source, (fruit_rows.get(fruit["name"], fruit["name"]) for fruit in fruits
                   if fruit["name"] not in {"GreenApple", "Pitahaya", "Japanese Persimmon", "Kiwifruit"}))

disney = [(clean(title), int(year)) for title, year in re.findall(
    r"<h4><em>([^<>]+)</em></h4>\s*<p>\s*(\d{4})\s*</p>", read("disney.html"))]
dreamworks = [(clean(title), int(year)) for title, year in re.findall(
    r'"name":"([^"]+)","url":"https:\\/\\/www\.dreamworks\.com\\/movies\\/[^"]+".{0,550}?"subhead":"[A-Za-z]+ (\d{4})"',
    html.unescape(read("dreamworks.html")))]
pixar = [
    ("Toy Story", 1995), ("A Bug's Life", 1998), ("Toy Story 2", 1999), ("Monsters, Inc.", 2001),
    ("Finding Nemo", 2003), ("The Incredibles", 2004), ("Cars", 2006), ("Ratatouille", 2007),
    ("WALL-E", 2008), ("Up", 2009), ("Toy Story 3", 2010), ("Cars 2", 2011), ("Brave", 2012),
    ("Monsters University", 2013), ("Inside Out", 2015), ("The Good Dinosaur", 2015),
    ("Finding Dory", 2016), ("Cars 3", 2017), ("Coco", 2017), ("Incredibles 2", 2018), ("Toy Story 4", 2019),
    ("Onward", 2020), ("Soul", 2020), ("Luca", 2021), ("Turning Red", 2022), ("Lightyear", 2022),
    ("Elemental", 2023), ("Inside Out 2", 2024), ("Elio", 2025),
]
film_sources = "https://www.disneyanimation.com/films/"
familiar_films = ["The Lion King", "Toy Story", "Shrek", "Finding Nemo", "Frozen", "Moana", "Aladdin",
                  "Beauty and the Beast", "Monsters, Inc.", "Zootopia", "Kung Fu Panda", "Madagascar",
                  "How to Train Your Dragon", "Cars", "WALL-E", "Coco", "Inside Out", "Bambi", "Dumbo"]
film_aliases = {"Zootopia": "Zootropolis", "Zootopia 2": "Zootropolis 2", "Toy Story": "Toy Story 1",
                "Shrek": "Shrek 1", "WALL-E": "Wall E|Walle", "The Incredibles": "Incredibles 1",
                "Monsters, Inc.": "Monsters Inc|Monsters Incorporated", "The Road to El Dorado": "Road to El Dorado"}
familiar_films.extend(["Snow White and the Seven Dwarfs", "The Incredibles", "Lilo & Stitch", "Tangled", "Encanto",
                       "Toy Story 2", "Toy Story 3", "Toy Story 4", "Inside Out 2", "Finding Dory", "Antz", "Mulan"])


def film_names(films):
    names = sorted(dict.fromkeys(name for name, _ in films),
                   key=lambda name: familiar_films.index(name) if name in familiar_films else len(familiar_films))
    return [name + ("|" + film_aliases[name] if name in film_aliases else "") for name in names]


disney = [(name, year) for name, year in disney if year <= 2025]
dreamworks = [(name, year) for name, year in dreamworks
              if year <= 2025 and name not in {"How to Train Your Dragon (Live Action)", "How to Train Your Dragon (2025)"}]
dreamworks = [(name, year) for name, year in dreamworks if (name, year) != ("How to Train Your Dragon", 2025)]
assert len(disney) >= 60 and len(dreamworks) >= 35
for first, last in [(1995, 2005), (2006, 2015), (2016, 2025)]:
    combined = [(name, year) for name, year in disney + dreamworks + pixar if first <= year <= last]
    add(f"Animated films {first}–{last}", "film",
        f"Name an animated feature from Pixar, Walt Disney Animation or DreamWorks Animation released in {first}–{last}.",
        film_sources, film_names(combined), "Includes films from all three studio catalogues.")

for studio, films, source in [("Walt Disney Animation", disney, film_sources),
                               ("DreamWorks Animation", dreamworks, "https://www.dreamworks.com/movies")]:
    add(f"{studio} films", "film", f"Name an animated feature in the {studio} catalogue through 2025.",
        source, film_names(films))
combined = disney + dreamworks + pixar
for start, end in [("A", "F"), ("G", "P"), ("Q", "Z")]:
    chosen = [(name, year) for name, year in combined if start <= normal(name)[0].upper() <= end]
    add(f"Animated film titles {start}–{end}", "film",
        f"Name a feature from Pixar, Walt Disney Animation or DreamWorks Animation whose title starts with {start}–{end}. Ignore leading articles.",
        film_sources, film_names(chosen), "Includes releases through 2025.")

enable = {word for word in read("english.txt").splitlines() if re.fullmatch("[a-z]+", word)}
frequency = {line.split()[0]: index for index, line in enumerate(read("frequency.txt").splitlines()) if line}
word_source = "https://github.com/dolph/dictionary"
word_specs = [
    ("Double O", "Give a five-letter English word containing two consecutive O’s.", lambda w: len(w) == 5 and "oo" in w),
    ("Double E", "Give a five-letter English word containing two consecutive E’s.", lambda w: len(w) == 5 and "ee" in w),
    ("Double L", "Give a five-letter English word containing two consecutive L’s.", lambda w: len(w) == 5 and "ll" in w),
    ("Double S", "Give a five-letter English word containing two consecutive S’s.", lambda w: len(w) == 5 and "ss" in w),
    ("Starts with CH", "Give a five-letter English word beginning with CH.", lambda w: len(w) == 5 and w.startswith("ch")),
    ("Starts with SH", "Give a five-letter English word beginning with SH.", lambda w: len(w) == 5 and w.startswith("sh")),
    ("Starts with ST", "Give a five-letter English word beginning with ST.", lambda w: len(w) == 5 and w.startswith("st")),
    ("Starts with TR", "Give a five-letter English word beginning with TR.", lambda w: len(w) == 5 and w.startswith("tr")),
    ("Ends with ER", "Give a five-letter English word ending in ER.", lambda w: len(w) == 5 and w.endswith("er")),
    ("Ends with LE", "Give a five-letter English word ending in LE.", lambda w: len(w) == 5 and w.endswith("le")),
    ("Ends with TION", "Give an English word of eight letters ending in TION.", lambda w: len(w) == 8 and w.endswith("tion")),
    ("Ends with ING", "Give a six-letter English word with ING as its final three letters.", lambda w: len(w) == 6 and w.endswith("ing")),
    ("Ends with Y", "Give a four-letter English word ending in Y.", lambda w: len(w) == 4 and w.endswith("y")),
    ("Starts with B", "Give a four-letter English word beginning with B.", lambda w: len(w) == 4 and w.startswith("b")),
    ("Starts with P", "Give a four-letter English word beginning with P.", lambda w: len(w) == 4 and w.startswith("p")),
]
for short, prompt, rule in word_specs:
    valid = sorted((w for w in enable if rule(w)), key=lambda w: (frequency.get(w, 10**9), w))
    add(short, "words", prompt, word_source, valid)

bank_lines = [json.dumps(bank, ensure_ascii=False, separators=(",", ":")) for bank in banks]
args.output.write_text("[\n  " + ",\n  ".join(bank_lines) + "\n]\n", encoding="utf-8")
print("Total:", len(banks), "questions and", sum(len(bank["rows"]) for bank in banks), "answers")
for bank in banks:
    print(f'{bank["short"]}: {len(bank["rows"])}')
