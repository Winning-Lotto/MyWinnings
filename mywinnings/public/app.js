"use strict";

const $ = id => document.getElementById(id);
const money = n => "$" + n.toLocaleString("en-US");
const count = n => n.toLocaleString("en-US");
const day = iso => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
// Today's date in Texas as YYYY-MM-DD, so start dates compare correctly anywhere.
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

let games = [];
let listScroll = 0;
let shown = "";
let scanned = ""; // game number just read from a ticket's barcode

// Text is always added as text, never as HTML, because names come from another site.
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(c => c != null));
  return node;
}

function meter(share) {
  const fill = el("i");
  fill.style.width = share * 100 + "%";
  const bar = el("div", { className: "meter" }, fill);
  bar.setAttribute("aria-hidden", "true"); // the same numbers are written beside it
  return bar;
}

function prepare(game) {
  const prizes = game.prizes.map(p => {
    const left = p.printed - (p.claimed ?? 0);
    return { ...p, left, share: p.printed ? left / p.printed : 0 };
  });
  return { ...game, prizes, top: prizes[0], upcoming: game.start > today() };
}

function flags(game) {
  const list = [];
  if (game.top.left === 0) list.push(["bad", "Top prize gone"]);
  if (game.closing) list.push(["warn", "Closing soon"]);
  if (game.upcoming) list.push(["info", "Not on sale until " + day(game.start)]);
  return list.length ? el("div", { className: "flags" }, ...list.map(([c, t]) => el("span", { className: c, textContent: t }))) : null;
}

const byName = (a, b) => a.name.localeCompare(b.name, "en", { numeric: true });
const sorts = {
  name: byName,
  prize: (a, b) => b.top.amount - a.top.amount || byName(a, b),
  price: (a, b) => a.price - b.price || byName(a, b),
  newest: (a, b) => b.start.localeCompare(a.start) || byName(a, b),
  share: (a, b) => b.top.share - a.top.share || b.top.left - a.top.left || b.top.amount - a.top.amount || byName(a, b),
};

function row(game, rank) {
  const link = el("a", { className: "row", href: "#/game/" + encodeURIComponent(game.number) },
    el("span", { className: "name" }, rank ? el("span", { className: "rank", textContent: rank + "." }) : null, game.name),
    el("span", { className: "prize", textContent: money(game.top.amount) }),
    el("span", { className: "sub", textContent: `#${game.number}, ${money(game.price)} ticket` }),
    el("span", { className: "sub right", textContent: `${count(game.top.left)} of ${count(game.top.printed)} left` }),
    meter(game.top.share),
    flags(game));
  return el("li", {}, link);
}

// The game number at the start of a typed number or a ticket's barcode, or "" for other text.
const ticketNumber = text => text.replace(/[\s#-]/g, "").match(/^(\d{4})\d*$/)?.[1] ?? "";

function renderList(ranking) {
  const text = $("q").value;
  const query = ticketNumber(text) || text.trim().toLowerCase().replace(/^#/, "");
  const price = $("price").value;
  const found = games.filter(g =>
    (!query || g.number.includes(query) || g.name.toLowerCase().includes(query)) &&
    (!price || g.price === Number(price)) &&
    (ranking ? g.top.left > 0 && !g.upcoming : !$("left").checked || g.top.left > 0));
  found.sort(sorts[ranking ? "share" : $("sort").value]);
  $("list").replaceChildren(...found.map((g, i) => row(g, ranking ? i + 1 : 0)));
  $("count").textContent = found.length ? `${found.length} ${found.length === 1 ? "game" : "games"}` : "No games match. Try a different name, number or price.";
}

// Opens the game in the search box. A barcode scanner types there like a keyboard.
let typing;
function openTicket() {
  clearTimeout(typing);
  const text = $("q").value;
  const number = ticketNumber(text);
  if (!number) return;
  $("q").value = ""; // ready for the next ticket
  if (games.some(g => g.number === number)) {
    if (text.length > 5) scanned = number; // longer than a typed number, with or without "#"
    $("q").blur();
    location.hash = "#/game/" + number;
  } else {
    renderList(shown === "rankings");
    $("count").textContent = `Game ${number} isn't listed. Check the number printed on the ticket, then try again.`;
  }
}

function renderGame(number) {
  const game = games.find(g => g.number === number);
  const back = el("a", { className: "back", href: shown === "rankings" ? "#/rankings" : "#/", textContent: "Back to games" });
  if (!game) {
    $("game").replaceChildren(back, el("h1", { textContent: `Game ${number} isn't listed` }),
      el("p", { textContent: "Check the number. The Texas Lottery removes games from this list after they close." }));
    return;
  }
  const fact = (name, value) => el("div", {}, el("dt", { textContent: name }), el("dd", { textContent: value }));
  const check = scanned === number ? el("p", { className: "scanned", textContent: `Scanned as game ${number}. Check that it matches the number printed on your ticket.` }) : "";
  scanned = "";
  $("game").replaceChildren(back, check, el("h1", { textContent: game.name }), flags(game) ?? "",
    el("dl", { className: "facts" }, fact("Game number", game.number), fact("Ticket price", money(game.price)),
      fact(game.upcoming ? "Starts" : "Started", day(game.start))),
    ...game.prizes.map(p => el("div", { className: "tier" },
      el("div", { className: "head" }, el("h2", { textContent: money(p.amount) }), el("strong", { textContent: `${count(p.left)} left` })),
      meter(p.share),
      el("p", { textContent: `${count(p.printed)} printed, ${p.claimed == null ? "no claims reported" : count(p.claimed) + " claimed"}` }))),
    el("p", { className: "note", textContent: "“Left” means not yet claimed. A winning ticket may already be sold. " + (game.complete ? "" : "Smaller prizes aren't available for this game yet.") }));
}

function route() {
  const match = location.hash.match(/^#\/game\/(.+)$/);
  if (match) {
    if (!$("home").hidden) listScroll = scrollY;
    renderGame(decodeURIComponent(match[1]));
    $("home").hidden = true;
    $("game").hidden = false;
    scrollTo(0, 0);
    return;
  }
  const view = location.hash === "#/rankings" ? "rankings" : "games";
  const ranking = view === "rankings";
  const returning = $("home").hidden && shown === view;
  $("home").hidden = false;
  $("game").hidden = true;
  $("sort-field").hidden = $("left-field").hidden = ranking;
  $(ranking ? "tab-rankings" : "tab-games").setAttribute("aria-current", "page");
  $(ranking ? "tab-games" : "tab-rankings").removeAttribute("aria-current");
  $("note").textContent = ranking ? "Games on sale, ranked by the share of top prizes not yet claimed. Newer games tend to rank higher. This is not your chance of winning." : "";
  renderList(ranking);
  scrollTo(0, returning ? listScroll : 0);
  shown = view;
}

async function load() {
  try {
    const response = await fetch("data/games.json");
    if (!response.ok) throw new Error(response.status);
    const data = await response.json();
    games = data.games.map(prepare);
    $("asof").textContent = "Claims as of " + day(data.asOf);
    $("source").href = data.source;
    for (const price of [...new Set(games.map(g => g.price))].sort((a, b) => a - b))
      $("price").append(el("option", { value: price, textContent: money(price) }));
    addEventListener("hashchange", route);
    $("filters").addEventListener("input", () => renderList(shown === "rankings"));
    $("filters").addEventListener("submit", e => { e.preventDefault(); openTicket(); });
    $("q").addEventListener("input", () => {
      clearTimeout(typing);
      typing = setTimeout(openTicket, 300); // waits until the scanner has typed the whole barcode
    });
    $("keys").addEventListener("click", () => {
      const names = $("q").inputMode === "numeric";
      $("q").inputMode = names ? "text" : "numeric";
      $("keys").textContent = names ? "Use number pad" : "Search by name";
      $("q").focus();
    });
    route();
  } catch (error) {
    console.error(error);
    $("home").hidden = true;
    $("error").textContent = "The prize data couldn't be loaded. Check your internet connection, then reload the page.";
    $("error").hidden = false;
  }
}

// Shows an Install button only when the browser says the app can be installed.
let installPrompt = null;
addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  installPrompt = event;
  $("install").hidden = false;
});
addEventListener("appinstalled", () => { $("install").hidden = true; });
$("install").addEventListener("click", () => {
  installPrompt.prompt();
  $("install").hidden = true; // each prompt can be used only once
});

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(console.error);

load();
