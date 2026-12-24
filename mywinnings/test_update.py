import unittest

from update import HEADERS, parse


def page(rows, headers=HEADERS, date="Scratch Prizes Claimed as of December 22, 2026"):
    line = lambda cells, tag: "<tr>" + "".join(f"<{tag}>{c or '&nbsp;'}</{tag}>" for c in cells) + "</tr>"
    return (f"<p>{date}</p><table id='pastresults'>" + line(headers, "th")
            + "".join(line(r, "td") for r in rows) + "</table>")


GAME = ["2782", "11/02/26", "$20", "*", "Diamond &amp; Deluxe", "$1,000,000", "4", "---"]
TIER = ["", "", "", "", "", "$1,000", "2,207", "1,034"]


class ParseTests(unittest.TestCase):
    def test_reads_game_and_its_prize_rows(self):
        data = parse(page([GAME, TIER]))
        self.assertEqual(data["asOf"], "2026-12-22")
        self.assertEqual(data["games"], [{
            "number": "2782", "name": "Diamond & Deluxe", "price": 20,
            "start": "2026-11-02", "closing": True,
            "prizes": [{"amount": 1000000, "printed": 4, "claimed": None},
                       {"amount": 1000, "printed": 2207, "claimed": 1034}]}])

    def test_rejects_pages_that_look_wrong(self):
        bad = {
            "no table": "<p>Down for maintenance</p>",
            "changed columns": page([GAME], headers=HEADERS[::-1]),
            "no games": page([]),
            "prize row first": page([TIER]),
            "duplicate game": page([GAME, GAME]),
            "too many claimed": page([GAME[:6] + ["4", "5"]]),
            "no date": page([GAME], date=""),
        }
        for reason, html in bad.items():
            with self.subTest(reason), self.assertRaises(ValueError):
                parse(html)


if __name__ == "__main__":
    unittest.main()
