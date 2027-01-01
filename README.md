# Room Booking Demo

The office page of a small company: its meeting rooms and the equipment that people can borrow, and a small JSON API. Node.js without npm dependencies.

It is the example project of Jira Companion, a Claude Code plugin that goes from an idea to a specification, a planned backlog in Jira, a pull request and tests. The company is made up.

## Run it

```bash
npm start     # http://localhost:3000 (PORT changes the port, HOST the address it listens on)
npm test      # node:test, Node.js 22+
```

## What is where

| Path | What it holds |
| --- | --- |
| `data/rooms.json` | the rooms: name, floor, seats, features |
| `data/equipment.json` | the equipment: name and how many there are |
| `src/office.mjs` | reading the data and grouping the rooms |
| `src/page.mjs` | the HTML of the page |
| `src/server.mjs` | the web server: `/`, `GET /api/rooms`, `GET /api/equipment` |
| `test/` | the tests |

## License

[MIT](LICENSE)
