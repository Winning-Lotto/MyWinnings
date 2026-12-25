import unittest

from update import HEADERS, PRIZE_HEADERS, add_all_prizes, parse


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


def prize_file(rows, date="12/22/2026", headers=PRIZE_HEADERS):
    lines = [[f"Scratch-Off Prizes as of {date}"], headers, *rows]
    return "\r\n".join(",".join(f'"{c}"' for c in line) for line in lines)


def level(amount, printed, claimed, number="2782"):
    return [number, "Diamond & Deluxe", "", "20", amount, printed, claimed]


LEVELS = [level("20", "500", "90"), level("1000", "2207", "1034"),
          level("1000000", "4", ""), level("TOTAL", "2711", "1124")]


class AllPrizesTests(unittest.TestCase):
    def test_adds_every_level_and_keeps_games_not_in_the_file(self):
        new = ["2796"] + GAME[1:]
        data = parse(page([GAME, TIER, new]))
        add_all_prizes(data, prize_file(LEVELS))
        first, second = data["games"]
        self.assertTrue(first["complete"])
        self.assertEqual(first["prizes"], [
            {"amount": 1000000, "printed": 4, "claimed": None},
            {"amount": 1000, "printed": 2207, "claimed": 1034},
            {"amount": 20, "printed": 500, "claimed": 90}])
        self.assertFalse(second["complete"])
        self.assertEqual(len(second["prizes"]), 1)

    def test_rejects_files_that_look_wrong(self):
        bad = {
            "empty": "",
            "another date": prize_file(LEVELS, date="12/21/2026"),
            "changed columns": prize_file(LEVELS, headers=PRIZE_HEADERS[::-1]),
            "missing level": prize_file(LEVELS[1:]),
            "too many claimed": prize_file([level("20", "5", "6")]),
            "sources disagree": prize_file([level("20", "4", ""), level("TOTAL", "4", "")]),
        }
        for reason, text in bad.items():
            with self.subTest(reason), self.assertRaises(ValueError):
                add_all_prizes(parse(page([GAME, TIER])), text)


if __name__ == "__main__":
    unittest.main()
