# OWRS: website and lookup server

One small Node.js program. It serves the website in `site/` and looks up local data for a typed address. All water and cost calculations still run in the visitor's browser. It uses no AI service.

## Set it up

1. Get a free electricity price key at https://www.eia.gov/opendata/register.php
2. Get a web search key at https://brave.com/search/api. A card is needed.
3. Install Node.js 22 or newer on the machine that will host the site.
4. In this folder, copy `.env.example` to `.env` and fill in the two keys and your contact address.
5. Run `npm ci`, then `npm start`. Open http://localhost:8080
6. Point your domain at the machine, with https in front (your host's own https, Caddy or nginx). If that adds `X-Forwarded-For`, set `TRUST_PROXY=1`. On Render, also set `CLIENT_IP_HEADER=cf-connecting-ip`. **Don't skip this.** Without it every visitor looks like one person, and the whole site shares 20 lookups a day.
7. Run `npm run test:live`. It tries 50 places for real and writes `live-results.csv`.

With Docker: `docker build -t water-reuse .` then `docker run -p 8080:8080 --env-file .env water-reuse`. The same image runs at any host that takes containers, so you can move whenever you like. It has no database. The `cache` folder can be deleted at any time.

It works without either key. Electricity prices are then marked Missing, and rate pages are only looked for on .gov sites.

**Website somewhere else?** Host the files in `site/` anywhere, then change two places in `site/index.html`: put this server's address in `<meta name="lookup-server" content="https://...">`, and add the same address after `connect-src 'self'`. On the server, set `ALLOWED_ORIGIN` to the website's address.

## Services it uses

| For | Service | Cost | Limits and terms |
|---|---|---|---|
| Street addresses | US Census Geocoder | Free, no key | US only. New buildings are often missing |
| City and ZIP suggestions, spelling | Built-in list from the `zipcodes` package (BSD licence) | Free | Runs here |
| Rain and temperature | NOAA NCEI | Free, no key | Asks to be cited |
| Plant water demand | Calculated: Hargreaves equation, FAO Irrigation and Drainage Paper 56 | Free | Runs here |
| Water utility | EPA community water system service areas | Free, no key | Some areas are modeled |
| Sewer plant | EPA sewersheds, first released in 2025 | Free, no key | Open licence. Many areas are modeled |
| Electricity | US Energy Information Administration | Free key | Credit EIA. State average only |
| Finding rate pages | Brave Search API, or Serper | Brave: $5 per 1,000 searches, with $5 of free credit a month | Results may not be stored. This server keeps only the rates it reads on the utility's page |
| Official city sites | Federal .gov domain list (CISA) in `data/gov-sites.json` | Free | A copy from December 2026. Refresh it now and then |
| Map | US Census shapes from the `us-atlas` package (ISC licence) | Free | Runs in the browser |

Check each service's current terms before you launch.

## What it costs a month

- Hosting: whatever the smallest server or container costs at your host. Allow 512 MB of memory and 1 GB of disk.
- Search: 2 searches for each new utility, then none for 30 days. The free credit covers about 1,000 searches, or 500 new utilities. After that, 1 cent each.
- Everything else is free.

## How rates are read

`lib/utility.js` finds the utility's own website and follows links that look like rate pages, up to 12 pages. `lib/rates.js` reads them with fixed rules. It looks for a dollar amount beside a known unit, then reads nearby headings for building type, tier, season, date and city limits. It returns up to five, each with its line and link. The visitor always chooses.

A site counts as official if it's a .gov site for that place, or its address carries the utility's name or initials. The server obeys each site's robots.txt, waits between pages and opens nothing else.

## Privacy

Addresses arrive in the request body, not the web address, so they don't reach access logs. They're never written to disk. The cache is stored by weather station, utility, state, and map squares about 7 miles wide. Update `site/privacy.html` and `site/credits.html` if you change a service. The US Census Bureau's terms require the notice on the credits page, so keep it.

## Keeping it running

- **Odd or broken requests** get an error message and never stop the server. Pages are sent compressed, and other websites can't show yours in a frame.
- **Is it up?** `https://your-site/api/health` answers with the hours since the last restart and errors in the last day. Point any uptime service at it, or run `npm run uptime -- https://your-site.com` on a different computer. That checks every 5 minutes, beeps when the site goes down, and writes `uptime.txt`.
- **What broke?** `errors.txt` lists each error by time, file and line. Pages report theirs too. Only fixed fields are kept, so it can't hold an address, a project or anything typed. It stays under 200 KB.
- **Start again after a crash:** the program stops on a serious error. Use Docker's `--restart unless-stopped`, a Windows scheduled task or your host's own restart setting.

## Tests

- `npm run check`: tries 12 places against the real services, and writes `address-check.txt` to send to whoever maintains this

- `npm test`: runs everything, without the internet. It covers the lookup server with recorded answers, unsafe designs that must never pass, water and contaminant balances, older projects, ready-made designs and damaged files
- `node test/places.js`: 50 places against the built-in list
- `npm run test:live`: the same 50 against the real services, with rates graded against figures read by hand
- `node test/demo.js 8124 ./site`: the whole site with stand-in services
