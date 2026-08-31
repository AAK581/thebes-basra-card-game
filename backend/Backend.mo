// thebes-basra-card-game backend — leaderboard + multiplayer rooms.
//
// Leaderboard:
//  * submit_score(name, score) — an update: records a player's best
//    victory margin (only improvements overwrite) and returns the
//    refreshed top list as JSON text.
//  * get_high_scores()         — a query: the top list as JSON text.
//
// Multiplayer (host-authoritative relay):
//  The HOST's browser runs the real game engine. This canister is the
//  rendezvous and mailbox: rooms with 6-char codes, ready flags, one
//  slot for the host-posted "guest view" (a redacted game state that
//  never includes the host's hand) and one slot for the guest's
//  pending move. Both sides poll room_status (a query). The backend
//  does not referee moves — the host validates them; this is a
//  friendly-game relay, not a trustless arbiter.
//
// Replies are JSON-in-text because the frontend's hand-rolled Candid
// client (frontend/src/thebes.ts) decodes primitives only; text is
// plenty and keeps the client dependency-free.
//
// UPGRADES KEEP YOUR STATE — because of one flag in thebes.toml.
// This canister is built with `moc --legacy-persistence`, which
// serialises the stable fields below into stable memory across
// `thebes-deploy deploy --upgrade`. Leave the flag in place; without it
// the deploy refuses rather than wiping the leaderboard quietly.

import Map "mo:core/Map";
import Text "mo:core/Text";
import Nat "mo:core/Nat";
import Int "mo:core/Int";
import Char "mo:core/Char";
import Iter "mo:core/Iter";
import Array "mo:core/Array";
import List "mo:core/List";
import Order "mo:core/Order";
import Runtime "mo:core/Runtime";
import Time "mo:core/Time";

// (2026-08-30: the one-shot migration that dropped the old stable
// `rooms` field has run on both networks and was removed — `rooms`
// is transient now.)
persistent actor Basra {

  // Best score per player name. Mutable mo:core Map, stable by default
  // inside a persistent actor — survives upgrades.
  let scores = Map.empty<Text, Nat>();

  // Bounds (constants — no need to persist them). Names are Memphis
  // identities: a 3–32 char stem plus the ".thebes" suffix.
  transient let maxNameLength : Nat = 40;
  transient let maxScore : Nat = 100_000;
  transient let maxEntries : Nat = 1_000;
  transient let topCount : Nat = 10;

  public func submit_score(name : Text, score : Nat) : async Text {
    let trimmed = Text.trim(name, #char ' ');
    if (Text.size(trimmed) == 0) {
      Runtime.trap("name must not be empty");
    };
    if (Text.size(trimmed) > maxNameLength) {
      Runtime.trap("name too long (max " # Nat.toText(maxNameLength) # " chars)");
    };
    if (score > maxScore) {
      Runtime.trap("score out of range");
    };

    switch (Map.get(scores, Text.compare, trimmed)) {
      case (?existing) {
        // Only improvements overwrite.
        if (score > existing) {
          Map.add(scores, Text.compare, trimmed, score);
        };
      };
      case null {
        if (Map.size(scores) >= maxEntries) {
          evictLowestBelow(score);
        };
        Map.add(scores, Text.compare, trimmed, score);
      };
    };

    topJson();
  };

  public query func get_high_scores() : async Text {
    topJson();
  };

  // Keep storage bounded: drop the lowest entry to make room, but only
  // if the incoming score actually beats it.
  func evictLowestBelow(incoming : Nat) {
    var minKey : ?Text = null;
    var minVal : Nat = 0;
    for ((k, v) in Map.entries(scores)) {
      switch (minKey) {
        case null { minKey := ?k; minVal := v };
        case (?_) { if (v < minVal) { minKey := ?k; minVal := v } };
      };
    };
    switch (minKey) {
      case (?k) {
        if (incoming <= minVal) {
          Runtime.trap("leaderboard is full and this score does not beat the lowest entry");
        };
        ignore Map.delete(scores, Text.compare, k);
      };
      case null {};
    };
  };

  func topJson() : Text {
    let all = Iter.toArray(Map.entries(scores));
    let sorted = Array.sort<(Text, Nat)>(
      all,
      func(a : (Text, Nat), b : (Text, Nat)) : Order.Order {
        // Descending by score; ties alphabetical for determinism.
        switch (Nat.compare(b.1, a.1)) {
          case (#equal) { Text.compare(a.0, b.0) };
          case (other) { other };
        };
      },
    );

    var out = "[";
    var i = 0;
    label build for ((name, score) in sorted.values()) {
      if (i >= topCount) { break build };
      if (i > 0) { out #= "," };
      out #= "{\"name\":\"" # escapeJson(displayNameFor(name)) # "\",\"score\":" # Nat.toText(score) # "}";
      i += 1;
    };
    out # "]";
  };

  func escapeJson(t : Text) : Text {
    var out = "";
    for (c in t.chars()) {
      if (c == '\"') { out #= "\\\"" } else if (c == '\\') { out #= "\\\\" } else if (Char.toNat32(c) < 32) {
        out #= " ";
      } else { out #= Text.fromChar(c) };
    };
    out;
  };

  // ─── Player profiles (usernames) ───────────────────────────────────
  //
  // A signed-in player (Memphis name, e.g. "kareem.thebes") may pick a
  // public username shown on the leaderboard and at the table. Stored
  // by Memphis name so scores stay keyed by the stable identity and a
  // rename updates every display at once.

  let profiles = Map.empty<Text, Text>(); // memphis name -> username
  let usernameIndex = Map.empty<Text, Text>(); // lower(username) -> memphis name

  transient let minUsername : Nat = 3;
  transient let maxUsername : Nat = 24;

  func lowerAscii(t : Text) : Text {
    Text.map(
      t,
      func(c : Char) : Char {
        let n = Char.toNat32(c);
        if (n >= 65 and n <= 90) { Char.fromNat32(n + 32) } else { c };
      },
    );
  };

  func validateUsername(u : Text) {
    let size = Text.size(u);
    if (size < minUsername or size > maxUsername) {
      Runtime.trap("username must be 3-24 characters");
    };
    for (c in u.chars()) {
      let n = Char.toNat32(c);
      if (n < 32) { Runtime.trap("username has invalid characters") };
      if (c == '\"' or c == '\\') { Runtime.trap("username has invalid characters") };
    };
    if (Text.endsWith(u, #text ".thebes")) {
      Runtime.trap("usernames may not end in .thebes");
    };
  };

  public func set_username(memphisName : Text, username : Text) : async Text {
    if (Text.size(memphisName) == 0 or Text.size(memphisName) > maxNameLength) {
      Runtime.trap("bad identity name");
    };
    let trimmed = Text.trim(username, #char ' ');
    validateUsername(trimmed);
    let key = lowerAscii(trimmed);
    switch (Map.get(usernameIndex, Text.compare, key)) {
      case (?owner) {
        if (owner != memphisName) {
          Runtime.trap("that username is already taken");
        };
      };
      case null {};
    };
    // Release any previous username this identity held.
    switch (Map.get(profiles, Text.compare, memphisName)) {
      case (?old) { ignore Map.delete(usernameIndex, Text.compare, lowerAscii(old)) };
      case null {};
    };
    Map.add(profiles, Text.compare, memphisName, trimmed);
    Map.add(usernameIndex, Text.compare, key, memphisName);
    trimmed;
  };

  public query func get_username(memphisName : Text) : async Text {
    switch (Map.get(profiles, Text.compare, memphisName)) {
      case (?u) { u };
      case null { "" };
    };
  };

  /// Fast availability probe so the UI can say "taken" without waiting
  /// for an update's consensus round-trip. The authoritative check
  /// still happens in set_username.
  public query func username_available(memphisName : Text, username : Text) : async Text {
    let key = lowerAscii(Text.trim(username, #char ' '));
    switch (Map.get(usernameIndex, Text.compare, key)) {
      case (?owner) { if (owner == memphisName) { "yes" } else { "no" } };
      case null { "yes" };
    };
  };

  // The public face of a leaderboard key: the chosen username, or the
  // raw identity name for players who haven't picked one.
  func displayNameFor(key : Text) : Text {
    switch (Map.get(profiles, Text.compare, key)) {
      case (?u) { u };
      case null { key };
    };
  };

  // ─── Multiplayer rooms ─────────────────────────────────────────────

  type Room = {
    hostSender : Text;
    hostName : Text;
    hostReady : Bool;
    isPublic : Bool; // listed in list_public_rooms while waiting for a guest
    guestSender : ?Text;
    guestName : Text;
    guestReady : Bool;
    phase : Text; // "lobby" | "playing" | "dead"
    seq : Nat; // bumps on every state post — pollers watch it
    view : Text; // host-posted guest view JSON ("" = none yet)
    pendingMove : Text; // guest-posted move JSON ("" = none)
    lastTouch : Int; // Time.now() ns, for GC
    hostSeen : Int; // presence heartbeats (ping) — a vanished tab
    guestSeen : Int; // stops pinging and the other side notices
  };

  // Rooms are 2-hour throwaways: transient on purpose, so the Room
  // shape can evolve without stable migrations. An upgrade ends any
  // in-flight game; clients see "gone" and offer the way home.
  transient let rooms = Map.empty<Text, Room>();

  transient let maxRooms : Nat = 200;
  transient let maxViewBytes : Nat = 16_000;
  transient let maxMoveBytes : Nat = 1_000;
  transient let roomIdleNs : Int = 2 * 60 * 60 * 1_000_000_000; // 2h
  transient let deadIdleNs : Int = 5 * 60 * 1_000_000_000; // 5min
  transient var idNonce : Nat = 0;

  // No 0/O/1/I/L — room codes get read aloud.
  transient let idAlphabet : [Char] = Text.toArray("ABCDEFGHJKMNPQRSTUVWXYZ23456789");

  func genRoomId() : Text {
    // Pseudo-random is fine here: codes only need to be unguessable-ish
    // and collision-free, and we retry on collision.
    var s = Int.abs(Time.now()) + idNonce * 7919;
    idNonce += 1;
    var id = "";
    var i = 0;
    while (i < 6) {
      s := (s * 6364136223846793005 + 1442695040888963407) % 9_223_372_036_854_775_808;
      id #= Text.fromChar(idAlphabet[s % idAlphabet.size()]);
      i += 1;
    };
    id;
  };

  func gcRooms() {
    let now = Time.now();
    let stale = List.empty<Text>();
    for ((id, r) in Map.entries(rooms)) {
      let idle = now - r.lastTouch;
      if (idle > roomIdleNs or (r.phase == "dead" and idle > deadIdleNs)) {
        List.add(stale, id);
      };
    };
    for (id in List.values(stale)) {
      ignore Map.delete(rooms, Text.compare, id);
    };
  };

  func getRoom(id : Text) : Room {
    switch (Map.get(rooms, Text.compare, id)) {
      case (?r) { r };
      case null { Runtime.trap("room not found (it may have expired)") };
    };
  };

  func requireSender(sender : Text) {
    if (Text.size(sender) == 0 or Text.size(sender) > 64) {
      Runtime.trap("bad sender");
    };
  };

  public func create_room(sender : Text, name : Text, visibility : Text) : async Text {
    requireSender(sender);
    if (Text.size(name) == 0 or Text.size(name) > maxNameLength) {
      Runtime.trap("bad player name");
    };
    let isPublic = switch (visibility) {
      case ("public") { true };
      case ("private") { false };
      case (_) { Runtime.trap("visibility must be \"public\" or \"private\"") };
    };
    gcRooms();
    if (Map.size(rooms) >= maxRooms) {
      Runtime.trap("all rooms are busy — try again in a few minutes");
    };
    var id = genRoomId();
    while (Map.get(rooms, Text.compare, id) != null) { id := genRoomId() };
    Map.add(
      rooms,
      Text.compare,
      id,
      {
        hostSender = sender;
        hostName = name;
        hostReady = false;
        isPublic = isPublic;
        guestSender = null;
        guestName = "";
        guestReady = false;
        phase = "lobby";
        seq = 0;
        view = "";
        pendingMove = "";
        lastTouch = Time.now();
        hostSeen = Time.now();
        guestSeen = Time.now();
      },
    );
    id;
  };

  /// Open public rooms, freshest activity first, as JSON
  /// [{"roomId":…,"hostName":…}]. A room is listed while it is a public
  /// lobby with no guest and a host whose heartbeat is still fresh —
  /// abandoned tabs drop off the list within half a minute, well before GC.
  transient let listHostFreshNs : Int = 25 * 1_000_000_000; // ~2 missed pings
  transient let listMax : Nat = 50;

  public query func list_public_rooms() : async Text {
    let now = Time.now();
    let open = List.empty<(Text, Room)>();
    for ((id, r) in Map.entries(rooms)) {
      if (r.isPublic and r.phase == "lobby" and r.guestSender == null and now - r.hostSeen <= listHostFreshNs) {
        List.add(open, (id, r));
      };
    };
    let sorted = Array.sort<(Text, Room)>(
      Iter.toArray(List.values(open)),
      func(a : (Text, Room), b : (Text, Room)) : Order.Order {
        Int.compare(b.1.lastTouch, a.1.lastTouch);
      },
    );
    var out = "[";
    var i = 0;
    label build for ((id, r) in sorted.values()) {
      if (i >= listMax) { break build };
      if (i > 0) { out #= "," };
      out #= "{\"roomId\":\"" # escapeJson(id) # "\",\"hostName\":\"" # escapeJson(r.hostName) # "\"}";
      i += 1;
    };
    out # "]";
  };

  public func join_room(id : Text, sender : Text, name : Text) : async Text {
    requireSender(sender);
    if (Text.size(name) == 0 or Text.size(name) > maxNameLength) {
      Runtime.trap("bad player name");
    };
    let r = getRoom(id);
    if (r.phase != "lobby") { Runtime.trap("this game has already started") };
    if (r.hostSender == sender) { Runtime.trap("you are the host of this room") };
    switch (r.guestSender) {
      case (?g) {
        if (g != sender) { Runtime.trap("room is full") };
      };
      case null {};
    };
    Map.add(
      rooms,
      Text.compare,
      id,
      { r with guestSender = ?sender; guestName = name; lastTouch = Time.now(); guestSeen = Time.now() },
    );
    "ok";
  };

  /// Presence heartbeat — each player calls this every few seconds
  /// while in a room. room_status exposes how long ago each side was
  /// seen, so a closed tab is noticed without any explicit leave.
  public func ping(id : Text, sender : Text) : async Text {
    requireSender(sender);
    switch (Map.get(rooms, Text.compare, id)) {
      case null { "gone" };
      case (?r) {
        let now = Time.now();
        if (r.hostSender == sender) {
          Map.add(rooms, Text.compare, id, { r with hostSeen = now; lastTouch = now });
        } else if (r.guestSender == ?sender) {
          Map.add(rooms, Text.compare, id, { r with guestSeen = now; lastTouch = now });
        };
        "ok";
      };
    };
  };

  public func set_ready(id : Text, sender : Text, ready : Text) : async Text {
    requireSender(sender);
    let r = getRoom(id);
    if (r.phase != "lobby") { Runtime.trap("game already started") };
    let flag = ready == "1";
    if (r.hostSender == sender) {
      Map.add(rooms, Text.compare, id, { r with hostReady = flag; lastTouch = Time.now() });
    } else if (r.guestSender == ?sender) {
      Map.add(rooms, Text.compare, id, { r with guestReady = flag; lastTouch = Time.now() });
    } else {
      Runtime.trap("you are not in this room");
    };
    "ok";
  };

  public func start_game(id : Text, sender : Text) : async Text {
    requireSender(sender);
    let r = getRoom(id);
    if (r.hostSender != sender) { Runtime.trap("only the host can start the game") };
    if (r.phase != "lobby") { Runtime.trap("game already started") };
    if (r.guestSender == null) { Runtime.trap("waiting for a second player") };
    if (not (r.hostReady and r.guestReady)) { Runtime.trap("both players must be ready") };
    Map.add(rooms, Text.compare, id, { r with phase = "playing"; lastTouch = Time.now() });
    "ok";
  };

  /// Host publishes the redacted guest view; also acknowledges (clears)
  /// any pending guest move.
  public func post_state(id : Text, sender : Text, view : Text) : async Text {
    requireSender(sender);
    if (Text.size(view) == 0 or Text.size(view) > maxViewBytes) {
      Runtime.trap("bad view payload");
    };
    let r = getRoom(id);
    if (r.hostSender != sender) { Runtime.trap("only the host posts game state") };
    if (r.phase != "playing") { Runtime.trap("game is not running") };
    Map.add(
      rooms,
      Text.compare,
      id,
      { r with view; pendingMove = ""; seq = r.seq + 1; lastTouch = Time.now() },
    );
    "ok";
  };

  /// Guest submits a move for the host to validate and apply.
  public func post_move(id : Text, sender : Text, move : Text) : async Text {
    requireSender(sender);
    if (Text.size(move) == 0 or Text.size(move) > maxMoveBytes) {
      Runtime.trap("bad move payload");
    };
    let r = getRoom(id);
    if (r.guestSender != ?sender) { Runtime.trap("only the guest posts moves") };
    if (r.phase != "playing") { Runtime.trap("game is not running") };
    if (r.pendingMove != "") { Runtime.trap("previous move not processed yet") };
    Map.add(rooms, Text.compare, id, { r with pendingMove = move; lastTouch = Time.now() });
    "ok";
  };

  /// Either player abandons the room; the other side's poll sees "dead".
  public func leave_room(id : Text, sender : Text) : async Text {
    requireSender(sender);
    switch (Map.get(rooms, Text.compare, id)) {
      case null { "ok" }; // already gone — leaving is idempotent
      case (?r) {
        if (r.hostSender == sender or r.guestSender == ?sender) {
          Map.add(rooms, Text.compare, id, { r with phase = "dead"; lastTouch = Time.now() });
        };
        "ok";
      };
    };
  };

  public query func room_status(id : Text, sender : Text) : async Text {
    switch (Map.get(rooms, Text.compare, id)) {
      case null { "{\"phase\":\"gone\"}" };
      case (?r) {
        let youAre = if (r.hostSender == sender) { "host" } else if (r.guestSender == ?sender) {
          "guest";
        } else { "spectator" };
        var out = "{\"phase\":\"" # escapeJson(r.phase) # "\"";
        out #= ",\"roomId\":\"" # escapeJson(id) # "\"";
        out #= ",\"hostName\":\"" # escapeJson(r.hostName) # "\"";
        out #= ",\"hostReady\":" # (if (r.hostReady) { "true" } else { "false" });
        out #= ",\"isPublic\":" # (if (r.isPublic) { "true" } else { "false" });
        out #= ",\"guestName\":" # (
          switch (r.guestSender) {
            case null { "null" };
            case (?_) { "\"" # escapeJson(r.guestName) # "\"" };
          }
        );
        out #= ",\"guestReady\":" # (if (r.guestReady) { "true" } else { "false" });
        out #= ",\"youAre\":\"" # youAre # "\"";
        out #= ",\"seq\":" # Nat.toText(r.seq);
        // Raw heartbeat stamps (ms), NOT server-computed ages: this is a
        // query, and each validator's query-time clock can differ — the
        // stamps are consensus state and identical everywhere. The client
        // watches whether the opponent's stamp keeps advancing.
        out #= ",\"hostSeenMs\":" # Nat.toText(Int.abs(r.hostSeen) / 1_000_000);
        out #= ",\"guestSeenMs\":" # (
          switch (r.guestSender) {
            case null { "null" };
            case (?_) { Nat.toText(Int.abs(r.guestSeen) / 1_000_000) };
          }
        );
        // The view is the guest's window into the game; the pending move
        // is only interesting (and only shown) to the host.
        out #= ",\"view\":" # (if (r.view == "") { "null" } else { r.view });
        out #= ",\"pendingMove\":" # (
          if (youAre == "host" and r.pendingMove != "") { r.pendingMove } else { "null" }
        );
        out # "}";
      };
    };
  };
};
