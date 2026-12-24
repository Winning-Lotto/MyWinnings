# MyWinnings

Shows how many top prizes are left in each Texas Lottery scratch ticket game.

- `mywinnings/public` is the website.
- `mywinnings/update.py` downloads the lottery's prize table into `public/data/games.json`.
- `.github/workflows/publish.yml` updates the data every 4 hours and publishes the site.

To run it on a Windows computer with Python, double-click `mywinnings/Start MyWinnings.bat`.

Prize counts come from the [Texas Lottery](https://www.texaslottery.com/). This project is not affiliated with it.
