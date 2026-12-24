# Moontether

A chained climbing game for one to four fallen stars. It runs in the browser with nothing to install.

**Play: https://rhiyn.github.io/moontether/**

Climb from the sea floor to the moon through five worlds while a dark tide rises behind you. The chain is a tool: grip so friends can hang from you, reel them in, toss them up, sweep it through stardust, slice shades with it, or close a circuit with it. Alone, you are chained to Pip, a small star you throw at ledges.

One lost star waits on a side ledge in every world. Touch it and it follows you; get it to the next lantern and it is saved for good. Every so often the sky changes: falling stars, a golden comet to catch, or a surge of the tide. Collecting without a pause builds a streak that multiplies stardust, and three wishes at a time give you something to aim for.

Every climb is a new tower. There is also a daily tower shared by everyone, an endless mode, ten difficulties and a practice mode.

## Controls

| Key | Does |
| --- | --- |
| W A S D, mouse | Move, look |
| Space | Jump, hold for higher |
| Right mouse or Shift | Grip a wall, or plant your feet |
| Left mouse | Reel the chain in. Alone, throw Pip, then hold to reel |
| E | Toss a friend, or throw Pip and call him back |
| F | Dash in the air, once you own the Comet Dash relic |
| 1 2 3 4 | Quick chat |
| Esc | Pause |

## Run it yourself

No build step. Serve the folder and open it:

    python -m http.server 8766

`npm test` checks the physics, the tower generator and rooms over a laggy network. `sh test/report.sh` has a bot climb 24 towers. `node test/fuzz.js 0 20` plays randomly on 20 towers and reports anything that should never happen.

## How online play works

Players connect directly to each other over WebRTC. The host's browser runs the shared rules. [PeerJS](https://peerjs.com)'s free public server is only used to introduce players, so there is no server to pay for, but some networks (schools, offices, mobile) block direct connections. Then the room falls back to a free public relay (HiveMQ or Mosquitto). It is slower and not private: only player names, looks and game state pass through it.

Uses three.js and PeerJS (MIT) and the Jost typeface (OFL). Licences are in `vendor/`.
