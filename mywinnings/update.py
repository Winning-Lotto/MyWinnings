"""Download the Texas Lottery scratch ticket table and save it as public/data/games.json.

Uses only the Python standard library. If the page cannot be read or looks wrong,
the previously saved data is left alone.
"""
import json
import os
import re
import urllib.request
from datetime import datetime
from html.parser import HTMLParser
from pathlib import Path

SOURCE = "https://www.texaslottery.com/export/sites/lottery/Games/Scratch_Offs/print.html"
OUTPUT = Path(__file__).resolve().parent / "public" / "data" / "games.json"
HEADERS = ["Game Number", "Start Date", "Ticket Price", "", "Game Name",
           "Prize Amount", "Prizes Printed", "Prizes Claimed"]


class PageParser(HTMLParser):
    """Collects the rows of the results table and all of the page's text."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.rows, self.text = [], []
        self.in_table = False
        self.cell = None

    def handle_starttag(self, tag, attrs):
        if tag == "table" and dict(attrs).get("id") == "pastresults":
            self.in_table = True
        elif self.in_table and tag == "tr":
            self.rows.append([])
        elif self.in_table and tag in ("td", "th"):
            self.cell = []

    def handle_endtag(self, tag):
        if tag == "table":
            self.in_table = False
        elif tag in ("td", "th") and self.cell is not None:
            self.rows[-1].append(" ".join("".join(self.cell).split()))
            self.cell = None

    def handle_data(self, data):
        self.text.append(data)
        if self.cell is not None:
            self.cell.append(data)


def to_int(text):
    return int(re.sub(r"[$,]", "", text))


def parse(html):
    page = PageParser()
    page.feed(html)
    page.close()
    if not page.rows or page.rows[0] != HEADERS:
        raise ValueError("The lottery table is missing or its columns have changed")

    games = []
    for row in page.rows[1:]:
        if len(row) != len(HEADERS):
            raise ValueError(f"Unexpected row in the lottery table: {row}")
        number, start, price, flag, name, amount, printed, claimed = row
        if number:
            games.append({
                "number": number,
                "name": name,
                "price": to_int(price),
                "start": datetime.strptime(start, "%m/%d/%y").date().isoformat(),
                "closing": "*" in flag,
                "prizes": [],
            })
        elif not games:
            raise ValueError("The lottery table starts without a game number")
        printed = to_int(printed)
        # The lottery prints "---" when it reports no claims.
        claimed = None if set(claimed) == {"-"} else to_int(claimed)
        if (claimed or 0) > printed:
            raise ValueError(f"More prizes claimed than printed: {row}")
        games[-1]["prizes"].append(
            {"amount": to_int(amount), "printed": printed, "claimed": claimed})

    if not games:
        raise ValueError("The lottery table has no games")
    if len({g["number"] for g in games}) != len(games):
        raise ValueError("The lottery table lists a game twice")

    match = re.search(r"Claimed as of\s+(\w+ \d{1,2}, \d{4})", " ".join("".join(page.text).split()))
    if not match:
        raise ValueError("The claims date is missing from the lottery page")
    as_of = datetime.strptime(match.group(1), "%B %d, %Y").date().isoformat()
    return {"asOf": as_of, "source": SOURCE, "games": games}


def update():
    request = urllib.request.Request(SOURCE, headers={"User-Agent": "Mozilla/5.0 (compatible; ScratchTicketChecker/1.0)"})
    with urllib.request.urlopen(request, timeout=30) as response:
        data = parse(response.read().decode("utf-8"))
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    temporary = OUTPUT.with_suffix(".tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    os.replace(temporary, OUTPUT)
    return data


if __name__ == "__main__":
    result = update()
    print(f"Saved {len(result['games'])} games, claims as of {result['asOf']}")
