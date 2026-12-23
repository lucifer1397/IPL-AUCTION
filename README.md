# IPL Auction War Room

An online IPL auction game for friends. One person creates a room and shares a
5-letter code; 2–8 friends join from their own phones, bid live on cricketers,
build a Playing XI, pick a captain, and simulated knockouts decide the champion.

No database, no build step, no dependencies — just Node.js 18 or newer.

## Deploy on Render (free)

1. Unzip this project and put the files in a GitHub repository
   (create a free account at github.com if you don't have one, make a new
   repository, and upload these files to it).
2. Go to render.com and sign up (you can sign in with GitHub).
3. Click **New +** → **Web Service**.
4. Connect the GitHub repository you just created.
5. Fill in:
   - **Name:** anything you like, e.g. `ipl-auction` (this becomes part of your link)
   - **Runtime:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** Free
6. Click **Create Web Service** and wait for the deploy to finish.
7. Your game link will look like `https://ipl-auction.onrender.com` — open it,
   create a room, and share the link + room code with your friends.

Notes for the free tier: the service sleeps when nobody uses it for a while, so
the first open after a break can take up to a minute. Rooms are stored in
server memory, so if the service sleeps or restarts, open rooms are lost —
finish your game in one sitting, and don't leave a room idle mid-auction.

## Other Node hosts

Any host that runs a Node web service works (Railway, Fly.io, a VPS, etc.):

- Build command: `npm install` (there are no dependencies, so this is instant)
- Start command: `npm start`
- The server listens on `process.env.PORT` (set automatically by most hosts)
  and `0.0.0.0`. Don't hard-code a port.

## Run it on your own computer

```sh
npm start
```

Then open http://localhost:3000. Friends on the same Wi-Fi can join using your
computer's local IP address, e.g. `http://192.168.1.5:3000`.

Optional settings (environment variables):

- `PORT` — port to listen on (default 3000)
- `LOT_MS` — bidding time per player in milliseconds (default 25000)
- `RTM_MS` — RTM steal window in milliseconds (default 6000)

## How to play

1. Host taps **Create room**, enters name + team name, picks a budget
   (₹80 / ₹100 / ₹120 crore), and gets a 5-letter room code.
2. Host shares the game link + code (the **Share invite** button prepares a
   ready-to-send message). Friends open the link, tap **Join room**, enter the
   code, their name and team name. 2–8 players.
3. Host taps **Start auction** when everyone is in.
4. Players come up one by one in rounds: marquee stars, batters,
   wicket-keepers, all-rounders, bowlers, young/uncapped — plus a few mystery
   wildcard lots whose name and rating stay hidden until sold.
5. Bid or pass before the timer ends. A late bid extends the clock a little.
   The lot sells when the timer ends or everyone else passes.
6. Squad rules: XI of 11, max 4 overseas players, at least 1 wicket-keeper
   and 5 bowling options (the game warns you if you're short). You must keep
   ₹0.2 crore aside for each empty squad spot, so nobody gets stuck. If a team
   still can't complete its XI, remaining spots are auto-filled cheaply.
7. **RTM card:** everyone has one. After a player sells for ₹3 crore or more,
   a 6-second RTM window opens — any other player can tap the RTM button to
   steal him by matching the price. The original winner gets their money back.
   First tap wins; each card works only once.
8. After the auction, everyone picks a captain (rating counts double).
   The host starts the knockouts: team ratings + a bit of luck simulate
   quarter-finals / semi-finals / final with commentary, and a champion is crowned.
9. Host can tap **Play again** to restart in the same room.

If your phone refreshes or you close the tab, just open the link again — the
game remembers your seat and puts you back in the room. (If you cleared your
browser data, you can't reclaim a seat after the auction has started.)

## Good to know

- Rooms live in server memory and expire after 6 hours. A host restart or
  free-tier sleep clears them.
- Player ratings are made-up game ratings for fun, not official statistics.
- There are no team logos or player photos — just names, roles and ratings.
- Run the built-in check anytime with `npm test`.
