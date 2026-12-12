# ADR-004: Hocuspocus for collaboration, y-webrtc as the serverless option

- Status: accepted, 12 December 2026. Recorded from the research recommendation of 12 Dec 2026, which the
  backlog adopted (B-034). Steff has not made a separate, explicit choice between the options below.
- Backlog: B-007 (this record), B-034 (collaboration), B-038 (the agent as a peer)

## Context

The PRD asks for real-time collaboration. With ADR-001 the song is a JSON tree with a stable ID on every
node, so collaboration means keeping one tree in sync between people (and agents) without conflicts.

1. **Yjs is a CRDT framework.** Changes to its shared types are distributed to other peers and merged
   without merge conflicts. It is MIT and at 13.6.33 [1][2].
2. **Hocuspocus is a Yjs server.** It is "a suite of tools to bring collaboration to your application",
   based on Yjs, and also supports offline-first apps that sync later [3]. It is MIT, copyright Tiptap
   GmbH [4], and `@hocuspocus/server` is at 4.10.0, published 7 December 2026 [5].
3. **y-webrtc syncs peer to peer.** It propagates Yjs updates over WebRTC, with encryption over untrusted
   signaling servers and public signaling servers available [6]. It is MIT [6][7]. Its own README says it is
   "not suited for a large amount of collaborators on a single document", because every peer connects to
   every other peer [6].
4. **Cream is self-hostable** (the research brief) and has a hosted edition at creamymusic.coachsteff.live
   (Steff, 12 Dec 2026). A service that exists only as someone else's hosted product would break
   self-hosting.

## Considered options

1. **Hocuspocus**, run by Cream for the hosted app and started by self-hosters with one command. Open
   source and server-side, so it keeps a central copy; its repo ships persistence extensions for a
   database, SQLite and S3 [8].
2. **y-webrtc only.** No sync server of our own, but it does not scale to many peers [6] and has no
   central copy of the document.
3. **A hosted-only collaboration service.** Rejected: it cannot be self-hosted.

## Decision

Collaboration runs on Yjs with Hocuspocus as the server, for the hosted app and for self-hosters. y-webrtc
is the option for users who want no server of their own. Hosted-only services are not used.

## Consequences

- **"Serverless" needs a footnote.** y-webrtc still needs a signaling server for peers to find each other.
  Public ones exist, and the package ships a small one to run yourself [6]. Only the document data goes peer
  to peer. Cream's settings and documentation say so plainly.
- **Cream runs a server** for the hosted edition. B-034 adds a one-command server for self-hosters
  (written there as `npx cream collab-server`; the rename to Creamymusic is B-062).
- **The tree maps onto Yjs types.** The schema of B-048 has to define how a node becomes a Yjs map, so that
  concurrent agent and human edits merge per node.
- **Licences stay permissive.** Yjs, Hocuspocus and y-webrtc are all MIT [1][4][7], which fits ADR-006.

## Sources

Retrieved 12 December 2026.

1. https://github.com/yjs/yjs
2. https://registry.npmjs.org/yjs/latest
3. https://tiptap.dev/docs/hocuspocus/getting-started/overview
4. https://github.com/ueberdosis/hocuspocus/blob/main/LICENSE.md
5. https://registry.npmjs.org/@hocuspocus/server
6. https://github.com/yjs/y-webrtc
7. https://registry.npmjs.org/y-webrtc/latest
8. https://github.com/ueberdosis/hocuspocus/tree/main/packages
