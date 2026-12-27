# Songs Away

**Meet in the middle, with music all the way.**

Meeting a friend usually means sharing your live location, and one of you always walks further. In Songs Away, each person has an agent that keeps their location to itself. The two agents agree on a café that's a short walk for both, your songs end as you arrive, and the café can have your coffee ready.

**[Try it](https://songs-away.vercel.app)** · [Watch the demo](https://youtu.be/YUdDK1CeCbg) · [Visit the café](https://tinleaf-cafe.vercel.app)

Built for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/).

## What it does

1. You tell your guide who you're meeting, and send your friend one link.
2. Your agent and theirs compare which cafés are a short walk. Neither says where its person is, and nobody is asked to walk more than 20 minutes.
3. You get a route with a song for each stretch. The last song ends as you arrive.
4. The café's own agent, on its own website, can take your order. It learns how many minutes away you are, and only after you say yes.
5. If your friend is running late, you're offered a longer way. The songs and the coffee move with it.

## The agents

| Agent                     | Where it runs                        | What it does                                | What it never shares                         |
| ------------------------- | ------------------------------------ | ------------------------------------------- | -------------------------------------------- |
| Guide, with a DJ          | Songs Away, in your browser          | Plans the trip and the songs                | Your location                                |
| Companion, one per person | Songs Away, in each person's browser | Agrees on a place with the other companion  | Where its person is                          |
| Barista                   | Tinleaf Café, a separate website     | Answers questions about the menu and orders | It never receives a name, a place or a route |

The agents run on the visitor's own AI key. Without a key, simple rules follow the same steps, and the screen says so. Walking times always come from real routes, never from the AI.

Tinleaf Café is a demo. The café, its prices and its orders are made up.

## Run it

You need Node.js 22.18 or newer.

```bash
npm install
cp .env.example .env.local   # then add your openrouteservice key
npm run dev                  # Songs Away, at http://localhost:3000
npm run cafe                 # Tinleaf Café, at http://127.0.0.1:3100
```

Run the last two in separate terminals. Without an openrouteservice key, the app uses a sample route around Colombo.

| Command             | What it does                                                                 |
| ------------------- | ---------------------------------------------------------------------------- |
| `npm test`          | Checks the song picker, the route splitter, directions and the guide's rules |
| `npm run typecheck` | Checks the types                                                             |
| `npm run format`    | Formats the code                                                             |

## Find your way around

| Path                                          | What's there                                                                 |
| --------------------------------------------- | ---------------------------------------------------------------------------- |
| `app`                                         | The screens and the API                                                      |
| `components`                                  | The map, the song list and other shared parts                                |
| `lib/talk.ts`                                 | How two companions agree on a place                                          |
| `lib/guide.ts`                                | The guide's tools, and its connection to the AI                              |
| `lib/basic.ts`                                | Understanding everyday requests without an AI                                |
| `lib/picker.ts`, `lib/split.ts`               | Choosing songs that fit the walk, and giving each one a stretch of the route |
| `lib/ors.ts`                                  | Place search and routes                                                      |
| `lib/store.ts`                                | Shared trips and invites                                                     |
| `public/songs_away.hocon`, `public/companion` | The guide's and companion's agent networks                                   |
| `cafe/site`                                   | Tinleaf Café's website and its barista                                       |
| `public/demo`                                 | Plays the whole story by itself, for filming                                 |

After changing a `.hocon` file, rebuild its network with `build_network.mjs` from the [Open Agentic Web tools](https://github.com/cognizant-ai-labs/agentic-web):

```bash
node build_network.mjs public/songs_away.hocon --manifest public/agent-manifest.json
```

## Privacy

- Each person's walks are worked out for their own browser. They aren't saved or sent to the other person.
- For an invite between agents, the database holds first names, the area, the places being considered and the agents' messages. It doesn't hold where anyone starts.
- Every stored row is encrypted with a secret that exists only in its own link. Invites expire after an hour, and trips within a day of arriving.
- A café gets a code that answers one question: how many minutes away are you?

## Put it online

Songs Away and the café need two different https addresses.

1. Create a [Supabase](https://supabase.com) project and run `database/setup.sql` in its SQL editor.
2. Set `ORS_API_KEY`, `SUPABASE_URL` and `SUPABASE_SECRET_KEY` where you host the app.
3. Put the two addresses in the build commands in `vercel.json` and `cafe/site/vercel.json`. Each build then runs `scripts/set-sites.mjs`, which points the sites at each other. Your own copy keeps using this computer.

Apple Music works only when the app runs on your own Mac. Everywhere else it plays the built-in songs or your own files.

## Credits

- Music by [Tanner Helland](https://tannerhelland.com/music.html), CC BY 4.0
- Portraits in the demo: ToonHead by Johan Melin, CC BY 4.0
- Routes by [openrouteservice](https://openrouteservice.org)
- Map data by [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, with maps by [OpenFreeMap](https://openfreemap.org) and [OpenMapTiles](https://openmaptiles.org)
- Agent runtime in `public/runtime` and `cafe/site/runtime` by [Cognizant AI Labs](https://github.com/cognizant-ai-labs/agentic-web), Apache 2.0
- [MapLibre GL JS](https://maplibre.org) in `public/maplibre`, BSD 3-Clause

## Licence

[MIT](LICENSE), except for the music, portraits and third-party code above, which keep their own licences.
