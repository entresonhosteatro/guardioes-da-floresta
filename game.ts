// Guardiões da Floresta Online — servidor standalone (Node >= 22.18 ou Bun),
// sem Muse, sem banco de dados e sem dependências.
//
// Salas em memória: vários grupos jogam ao mesmo tempo, cada sala isolada
// pelo código (5 letras/números) + senha do anfitrião, de 2 a 6 jogadores.
// Reiniciar o servidor apaga as salas. A lógica do jogo é a mesma do
// actions.ts original; só a persistência (DB) virou um Map em memória e a
// validação (zod) virou checagem manual equivalente.
// Mímica e Missão presenciais viram pergunta com 4 opções (A-D).
import {
  BONUSES,
  CHARACTER_IDS,
  EVENTS,
  HELPS,
  MIMICS,
  MISSIONS,
  SQUARES,
  characterName,
} from "./game-data.ts";

// ---------- estado interno (nunca vai inteiro para o cliente) ----------

interface PlayerState {
  id: number;
  name: string;
  character: string;
  isHost: boolean;
  position: number;
  seeds: number;
  initialRoll: number | null;
  tieRolls: number[];
  bonus: string[];
  help: number[];
  finished: boolean;
  shield: boolean;
  doubleMission: boolean;
  luckyDice: boolean;
  vento: number;
  skipOne: boolean;
  rerollBanked: boolean;
  plantador: boolean;
}

type PendingResult = { correct: boolean; chosen: number; text: string };

type Pending =
  | {
      kind: "mission";
      origin: "square" | "help" | "bonus";
      playerId: number;
      title: string;
      character: string;
      question: string;
      options: string[];
      correct: number;
      reward: number;
      deadline: number;
      result: PendingResult | null;
    }
  | {
      kind: "mimic";
      origin: "square";
      playerId: number; // quem faz a mímica
      animal: string;
      character: string;
      hint: string;
      anim: string;
      options: string[];
      correct: number;
      deadline: number;
      answers: Record<string, number>;
      result: PendingResult | null;
    }
  | {
      kind: "info";
      origin: "square";
      playerId: number;
      cardType: "acontecimento" | "ajuda" | "bonus" | "arvore" | "casa";
      title: string;
      text: string;
      character: string;
      result: PendingResult | null;
    };

interface MissionCardRef {
  t: "mission" | "mimic";
  i: number;
}

interface GameState {
  phase: "lobby" | "initial" | "tiebreak" | "playing" | "finished";
  players: PlayerState[];
  turnOrder: number[];
  currentIdx: number;
  consecutiveOnes: number;
  extraRoll: boolean;
  hasRolled: boolean;
  bonusUsedThisTurn: boolean;
  decks: {
    mission: MissionCardRef[];
    event: number[];
    help: number[];
    bonus: number[];
  };
  discards: {
    mission: MissionCardRef[];
    event: number[];
    help: number[];
    bonus: number[];
  };
  pending: Pending | null;
  lastRoll: {
    id: number;
    playerId: number;
    value: number;
    values: number[];
    from: number;
    to: number;
    path: number[];
    at: number;
  } | null;
  log: { at: number; text: string; kind: string }[];
  tieNeeded: number[];
  tieRoundRolls: Record<string, number>;
  plantadorId: number | null;
  finalRemaining: number[] | null;
  finishedInfo: {
    totalSeeds: number;
    tier: string;
    guardianIds: number[];
  } | null;
  rollSeq: number;
}

interface AuthPlayer {
  id: number;
  name: string;
  nameKey: string;
  character: string;
  tokenHash: string;
  reconnectHash: string;
  isHost: boolean;
}

interface Room {
  id: number;
  code: string;
  passwordHash: string;
  salt: string;
  status: string;
  mode: string;
  version: number;
  state: GameState;
  auth: AuthPlayer[];
  createdAt: number;
  updatedAt: number;
  lastAccessAt: number;
}

// ---------- utilidades ----------

const enc = new TextEncoder();
async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
const newToken = () => `${crypto.randomUUID()}.${crypto.randomUUID()}`;
const newSalt = () => crypto.randomUUID();
const rollDie = () => 1 + Math.floor(Math.random() * 6);

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = a[i] as T;
    a[i] = a[j] as T;
    a[j] = tmp;
  }
  return a;
}

const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function newReconnectCode(): string {
  let s = "";
  for (let i = 0; i < 6; i++)
    s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return s;
}

function newCode(): string {
  let s = "";
  for (let i = 0; i < 5; i++)
    s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return s;
}

function freshPlayer(
  id: number,
  name: string,
  character: string,
  isHost: boolean,
  startPos: number,
): PlayerState {
  return {
    id,
    name,
    character,
    isHost,
    position: startPos,
    seeds: 0,
    initialRoll: null,
    tieRolls: [],
    bonus: [],
    help: [],
    finished: false,
    shield: false,
    doubleMission: false,
    luckyDice: false,
    vento: 0,
    skipOne: false,
    rerollBanked: false,
    plantador: false,
  };
}

function freshState(players: PlayerState[]): GameState {
  return {
    phase: "lobby",
    players,
    turnOrder: [],
    currentIdx: 0,
    consecutiveOnes: 0,
    extraRoll: false,
    hasRolled: false,
    bonusUsedThisTurn: false,
    decks: { mission: [], event: [], help: [], bonus: [] },
    discards: { mission: [], event: [], help: [], bonus: [] },
    pending: null,
    lastRoll: null,
    log: [],
    tieNeeded: [],
    tieRoundRolls: {},
    plantadorId: null,
    finalRemaining: null,
    finishedInfo: null,
    rollSeq: 0,
  };
}

function log(state: GameState, text: string, kind = "info") {
  state.log.push({ at: Date.now(), text, kind });
  if (state.log.length > 80) state.log = state.log.slice(-80);
}

const playerById = (state: GameState, id: number) =>
  state.players.find((p) => p.id === id);
const currentPlayer = (state: GameState): PlayerState | undefined =>
  playerById(state, state.turnOrder[state.currentIdx] ?? -1);
const startPos = (mode: string) => (mode === "rapido" ? 50 : 1);

// ---------- baralhos ----------

function buildDecks(state: GameState) {
  state.decks.mission = shuffle([
    ...MISSIONS.map((_, i) => ({ t: "mission" as const, i })),
    ...MIMICS.map((_, i) => ({ t: "mimic" as const, i })),
  ]);
  state.decks.event = shuffle(EVENTS.map((_, i) => i));
  state.decks.help = shuffle(HELPS.map((_, i) => i));
  state.decks.bonus = shuffle(
    Array.from({ length: 27 }, (_, i) => i % BONUSES.length),
  );
  state.discards = { mission: [], event: [], help: [], bonus: [] };
}

function draw<T>(deck: T[], discard: T[]): T {
  if (deck.length === 0) {
    deck.push(...shuffle(discard.splice(0, discard.length)));
  }
  const card = deck.pop();
  if (card === undefined) throw new Error("Baralho vazio");
  return card;
}

function drawBonus(state: GameState, player: PlayerState): string {
  const idx = draw(state.decks.bonus, state.discards.bonus);
  const bonus = BONUSES[idx] ?? BONUSES[0];
  if (!bonus) throw new Error("Bônus inválido");
  if (player.bonus.length >= 2) {
    const dropped = player.bonus.shift();
    const droppedName = BONUSES.find((b) => b.id === dropped)?.name ?? dropped;
    log(
      state,
      `${player.name} já tinha 2 bônus e descartou ${droppedName} para guardar o novo.`,
      "bonus",
    );
  }
  player.bonus.push(bonus.id);
  return bonus.id;
}

// ---------- movimento e casas ----------

/** Move por efeito de carta/casa: nunca entra na Árvore (máx. 97), mín. 1. */
function moveByEffect(
  _state: GameState,
  player: PlayerState,
  delta: number,
): number {
  const from = player.position;
  player.position = Math.max(1, Math.min(97, from + delta));
  return player.position - from;
}

function encounterCheck(state: GameState, player: PlayerState) {
  if (player.finished) return;
  const here = state.players.filter(
    (p) => p.position === player.position && !p.finished,
  );
  if (here.length >= 2) {
    for (const p of here) p.seeds += 1;
    log(
      state,
      `Encontro na casa ${player.position}! ${here.map((p) => p.name).join(" e ")} ganham 1 semente cada pela amizade.`,
      "seed",
    );
  }
}

function makeMissionPending(
  state: GameState,
  player: PlayerState,
  origin: "square" | "help" | "bonus",
) {
  const ref = draw(state.decks.mission, state.discards.mission);
  state.discards.mission.push(ref);
  if (ref.t === "mimic") {
    const mimic = MIMICS[ref.i] ?? MIMICS[0];
    if (!mimic) throw new Error("Mímica inválida");
    const others = shuffle(
      MIMICS.filter((m) => m.animal !== mimic.animal).map((m) => m.animal),
    ).slice(0, 3);
    const options = shuffle([mimic.animal, ...others]);
    state.pending = {
      kind: "mimic",
      origin: "square",
      playerId: player.id,
      animal: mimic.animal,
      character: mimic.character,
      hint: mimic.hint,
      anim: mimic.anim,
      options,
      correct: options.indexOf(mimic.animal),
      deadline: Date.now() + 30_000,
      answers: {},
      result: null,
    };
    log(
      state,
      `Mímica Animal! ${characterName(mimic.character)} está imitando um animal. Os outros jogadores têm 30 segundos para adivinhar entre as opções A-D.`,
      "card",
    );
  } else {
    const mission = MISSIONS[ref.i] ?? MISSIONS[0];
    if (!mission) throw new Error("Missão inválida");
    const correctText = mission.options[0];
    const options = shuffle([...mission.options]);
    state.pending = {
      kind: "mission",
      origin,
      playerId: player.id,
      title: mission.title,
      character: mission.character,
      question: mission.question,
      options,
      correct: options.indexOf(correctText),
      reward: mission.reward,
      deadline: Date.now() + 60_000,
      result: null,
    };
    log(state, `${player.name} comprou a Missão “${mission.title}”.`, "card");
  }
}

function applyEvent(state: GameState, player: PlayerState, idx: number) {
  const ev = EVENTS[idx] ?? EVENTS[0];
  if (!ev) throw new Error("Acontecimento inválido");
  state.discards.event.push(idx);
  if (ev.seeds) player.seeds = Math.max(0, player.seeds + ev.seeds);
  if (ev.seedsAll)
    for (const p of state.players)
      p.seeds = Math.max(0, p.seeds + ev.seedsAll);
  if (ev.move) moveByEffect(state, player, ev.move);
  if (ev.moveAll)
    for (const p of state.players) if (!p.finished) moveByEffect(state, p, ev.moveAll);
  if (ev.skipOne || ev.skipSix) player.skipOne = true;
  if (ev.drawHelp) {
    const h = draw(state.decks.help, state.discards.help);
    player.help.push(h);
  }
  state.pending = {
    kind: "info",
    origin: "square",
    playerId: player.id,
    cardType: "acontecimento",
    title: ev.title,
    text: ev.text,
    character: ev.character,
    result: null,
  };
  log(state, `Acontecimento: ${ev.title} — ${ev.text}`, "card");
}

function applySquare(state: GameState, player: PlayerState, chained: boolean) {
  const square = SQUARES[player.position - 1];
  if (!square) return;
  switch (square.type) {
    case "boa":
    case "ruim": {
      const bad = square.type === "ruim";
      if (
        bad &&
        player.shield &&
        ((square.seeds ?? 0) < 0 || (square.move ?? 0) < 0)
      ) {
        player.shield = false;
        log(
          state,
          `Escudo de Folha! ${player.name} anulou o retrocesso de “${square.label}”.`,
          "bonus",
        );
        return;
      }
      const parts: string[] = [];
      if (square.seeds) {
        player.seeds = Math.max(0, player.seeds + square.seeds);
        parts.push(
          square.seeds > 0
            ? `+${square.seeds} sementes`
            : `${square.seeds} sementes`,
        );
      }
      if (square.giveFriend) {
        const friend = state.players
          .filter((p) => p.id !== player.id)
          .sort((a, b) => a.seeds - b.seeds)[0];
        if (friend && player.seeds > 0) {
          player.seeds -= 1;
          friend.seeds += 1;
          parts.push(`deu 1 semente para ${friend.name}`);
        }
      }
      log(
        state,
        `Casa ${player.position} — ${square.label}${parts.length ? `: ${parts.join(", ")}` : ""}.`,
        bad ? "bad" : "seed",
      );
      if (square.move && !chained) {
        const moved = moveByEffect(state, player, square.move);
        if (moved !== 0) {
          log(
            state,
            `${player.name} ${moved > 0 ? "avançou" : "voltou"} para a casa ${player.position}.`,
            "move",
          );
          applySquare(state, player, true);
        }
      } else if (square.move && chained) {
        log(state, "O efeito de andar não se repete nesta vez.", "info");
      }
      return;
    }
    case "missao":
      makeMissionPending(state, player, "square");
      return;
    case "acontecimento": {
      const idx = draw(state.decks.event, state.discards.event);
      applyEvent(state, player, idx);
      return;
    }
    case "ajuda": {
      const idx = draw(state.decks.help, state.discards.help);
      player.help.push(idx);
      const help = HELPS[idx];
      state.pending = {
        kind: "info",
        origin: "square",
        playerId: player.id,
        cardType: "ajuda",
        title: `Ajuda de ${characterName(help?.character ?? "")}`,
        text: `${help?.text ?? ""} Guarde e use na sua vez, antes de rolar o dado.`,
        character: help?.character ?? "sofia",
        result: null,
      };
      log(
        state,
        `${player.name} guardou uma carta Ajuda de ${characterName(help?.character ?? "")}.`,
        "card",
      );
      return;
    }
    case "descanso": {
      const id = drawBonus(state, player);
      const bonus = BONUSES.find((b) => b.id === id);
      state.pending = {
        kind: "info",
        origin: "square",
        playerId: player.id,
        cardType: "bonus",
        title: `Bônus dourado: ${bonus?.name ?? ""}`,
        text: `${square.label}. ${bonus?.text ?? ""} Guarde em segredo e use na sua vez (no máximo 1 bônus por turno).`,
        character: bonus?.character ?? "fada-luna",
        result: null,
      };
      log(
        state,
        `${player.name} descansou e comprou 1 carta Bônus dourada.`,
        "bonus",
      );
      return;
    }
    default:
      return;
  }
}

// ---------- fluxo de turnos e final ----------

function finishGame(state: GameState, mode: string) {
  state.phase = "finished";
  state.pending = null;
  const total = state.players.reduce((s, p) => s + p.seeds, 0);
  const golden = mode === "rapido" ? 35 : 60;
  const happy = mode === "rapido" ? 25 : 40;
  const tier =
    total >= golden
      ? "Final dourado — a Árvore Mágica floresce inteira, com vagalumes!"
      : total >= happy
        ? "Final feliz — a Árvore floresce e a floresta se recupera."
        : "A Árvore brota devagarinho. Na próxima partida, juntem mais sementes — a floresta acredita em vocês.";
  const max = Math.max(...state.players.map((p) => p.seeds));
  const guardianIds = state.players.filter((p) => p.seeds === max).map((p) => p.id);
  state.finishedInfo = { totalSeeds: total, tier, guardianIds };
  log(
    state,
    `Todos plantaram juntos: ${total} Sementes de Cristal! ${tier} Guardião-Mor: ${guardianIds
      .map((id) => playerById(state, id)?.name)
      .join(" e ")}.`,
    "final",
  );
}

function endTurn(state: GameState, mode: string) {
  state.extraRoll = false;
  state.hasRolled = false;
  state.bonusUsedThisTurn = false;
  state.consecutiveOnes = 0;
  const cur = currentPlayer(state);
  if (state.finalRemaining && cur) {
    state.finalRemaining = state.finalRemaining.filter((id) => id !== cur.id);
  }
  const everyoneFinished = state.players.every((p) => p.finished);
  if (
    everyoneFinished ||
    (state.finalRemaining !== null && state.finalRemaining.length === 0)
  ) {
    finishGame(state, mode);
    return;
  }
  // próximo jogador que ainda não chegou à Árvore
  for (let step = 1; step <= state.turnOrder.length; step++) {
    const idx = (state.currentIdx + step) % state.turnOrder.length;
    const next = playerById(state, state.turnOrder[idx] ?? -1);
    if (next && !next.finished) {
      state.currentIdx = idx;
      break;
    }
  }
  const next = currentPlayer(state);
  if (next) log(state, `Vez de ${next.name} (${characterName(next.character)}).`, "turn");
}

/** Depois que uma carta é resolvida e confirmada: joga de novo ou passa a vez. */
function proceedAfterPending(state: GameState, mode: string) {
  const cur = currentPlayer(state);
  if (!state.hasRolled) return; // carta de Ajuda/Bônus antes do dado
  if (state.extraRoll && cur && !cur.finished) {
    state.extraRoll = false;
    state.hasRolled = false;
    log(state, `${cur.name} joga de novo!`, "turn");
    return;
  }
  endTurn(state, mode);
}

function arriveAtTree(state: GameState, player: PlayerState) {
  player.finished = true;
  state.extraRoll = false;
  let text: string;
  if (state.plantadorId === null) {
    state.plantadorId = player.id;
    player.plantador = true;
    player.seeds += 5;
    state.finalRemaining = state.players
      .filter((p) => p.id !== player.id && !p.finished)
      .map((p) => p.id);
    text = `${player.name} chegou à Árvore Mágica, ganhou 5 sementes e virou o Plantador da Semente! Os outros têm mais uma rodada para tentar chegar também.`;
  } else {
    player.seeds += 2;
    text = `${player.name} também chegou à Árvore Mágica e ganhou 2 sementes de bônus!`;
  }
  log(state, text, "final");
  state.pending = {
    kind: "info",
    origin: "square",
    playerId: player.id,
    cardType: "arvore",
    title: "Árvore Mágica!",
    text,
    character: player.character,
    result: null,
  };
}

function resolveMimicFail(state: GameState) {
  const pending = state.pending;
  if (!pending || pending.kind !== "mimic" || pending.result) return;
  const mime = playerById(state, pending.playerId);
  if (!mime) return;
  const moved = moveByEffect(state, mime, 5);
  pending.result = {
    correct: false,
    chosen: -1,
    text: `Ninguém acertou! Era ${pending.animal}. Como no jogo impresso, ${mime.name} avança ${moved} casas (até no máximo a 97), sem ganhar sementes pela carta.`,
  };
  log(
    state,
    `Mímica: ninguém acertou ${pending.animal}. ${mime.name} avançou para a casa ${mime.position}.`,
    "card",
  );
  encounterCheck(state, mime);
}

// ---------- salas em memória / autenticação ----------

const rooms = new Map<string, Room>();
let nextRoomId = 1;
let nextPlayerId = 1;

export const roomCount = () => rooms.size;

/** Apaga salas sem acesso há mais de maxAgeMs. Retorna quantas saíram. */
export function cleanupRooms(maxAgeMs: number): number {
  const cutoff = Date.now() - maxAgeMs;
  let removed = 0;
  for (const [code, room] of rooms) {
    if (room.lastAccessAt < cutoff) {
      rooms.delete(code);
      removed++;
    }
  }
  return removed;
}

function loadRoom(code: string): Room | null {
  return rooms.get(code.toUpperCase()) ?? null;
}

function saveRoom(room: Room, state: GameState) {
  room.state = state;
  room.status =
    state.phase === "lobby"
      ? "lobby"
      : state.phase === "finished"
        ? "finished"
        : "playing";
  room.version += 1;
  room.updatedAt = Date.now();
  room.lastAccessAt = room.updatedAt;
}

const ROOM_NOT_FOUND =
  "Sala não encontrada. Confira o código (letras maiúsculas, sem espaços) e a senha, igualzinha à que o anfitrião passou. As salas ficam na memória do servidor: se ele reiniciou ou a sala ficou muito tempo parada, é preciso criar uma nova.";

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function authPlayer(code: string, token: string) {
  const room = loadRoom(code);
  if (!room) throw new Error(ROOM_NOT_FOUND);
  const tokenHash = await sha256(token);
  const me = room.auth.find((p) => safeEqual(p.tokenHash, tokenHash));
  if (!me)
    throw new Error(
      "Você não está nesta sala neste aparelho. Entre de novo com código, senha, o mesmo nome e seu código pessoal de reconexão.",
    );
  room.lastAccessAt = Date.now();
  return { room, state: room.state, me };
}

// ---------- visão pública (sem segredos) ----------

function publicRoom(room: Room, state: GameState, viewerId: number) {
  const cur = currentPlayer(state);
  const me = playerById(state, viewerId);
  const pending = state.pending;
  return {
    code: room.code,
    status: room.status,
    mode: room.mode,
    phase: state.phase,
    version: room.version,
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      character: p.character,
      isHost: p.isHost,
      position: p.position,
      seeds: p.seeds,
      initialRoll: p.initialRoll,
      tieRolls: p.tieRolls,
      finished: p.finished,
      plantador: p.plantador,
      shield: p.shield,
      doubleMission: p.doubleMission,
      bonusCount: p.bonus.length,
      helpCount: p.help.length,
      isCurrent: state.phase === "playing" && cur?.id === p.id,
    })),
    currentPlayerId: state.phase === "playing" ? (cur?.id ?? null) : null,
    turnOrder: state.turnOrder,
    tieNeeded: state.tieNeeded,
    hasRolled: state.hasRolled,
    bonusUsedThisTurn: state.bonusUsedThisTurn,
    finalRemaining: state.finalRemaining,
    plantadorId: state.plantadorId,
    deckCounts: {
      mission: state.decks.mission.length,
      event: state.decks.event.length,
      help: state.decks.help.length,
      bonus: state.decks.bonus.length,
    },
    myBonus: (me?.bonus ?? []).map((id, index) => {
      const b = BONUSES.find((x) => x.id === id);
      return {
        index,
        id,
        name: b?.name ?? id,
        text: b?.text ?? "",
        character: b?.character ?? "fada-luna",
      };
    }),
    myHelp: (me?.help ?? []).map((idx, index) => {
      const h = HELPS[idx];
      return {
        index,
        character: h?.character ?? "sofia",
        text: h?.text ?? "",
      };
    }),
    pending: pending
      ? {
          kind: pending.kind,
          playerId: pending.playerId,
          title:
            pending.kind === "mimic"
              ? "Mímica Animal"
              : pending.title,
          character: pending.character,
          cardType: pending.kind === "info" ? pending.cardType : null,
          text: pending.kind === "info" ? pending.text : null,
          question: pending.kind === "mission" ? pending.question : null,
          hint: pending.kind === "mimic" ? pending.hint : null,
          anim: pending.kind === "mimic" ? pending.anim : null,
          options: pending.kind === "info" ? [] : pending.options,
          reward: pending.kind === "mission" ? pending.reward : null,
          deadline: pending.kind === "info" ? null : pending.deadline,
          answeredBy:
            pending.kind === "mimic"
              ? Object.keys(pending.answers).map(Number)
              : [],
          result: pending.result
            ? {
                correct: pending.result.correct,
                chosen: pending.result.chosen,
                correctOption:
                  pending.kind === "info" ? -1 : pending.correct,
                text: pending.result.text,
              }
            : null,
        }
      : null,
    lastRoll: state.lastRoll,
    log: state.log.slice(-40),
    finishedInfo: state.finishedInfo,
  };
}


type RoomResponse = {
  room: ReturnType<typeof publicRoom>;
  playerId: number;
  token: string | null;
  // Código pessoal de reconexão: só é devolvido uma vez, para o próprio
  // jogador, ao criar/entrar. Nunca aparece para os outros.
  reconnectCode: string | null;
};

// ---------- validação dos argumentos (equivalente aos schemas zod) ----------

function asObject(args: unknown): Record<string, unknown> {
  if (!args || typeof args !== "object" || Array.isArray(args))
    throw new Error("Argumentos inválidos: esperado um objeto.");
  return args as Record<string, unknown>;
}

function strField(
  args: Record<string, unknown>,
  field: string,
  opts: { min?: number; max?: number; trim?: boolean; message?: string; fallback?: string } = {},
): string {
  let value = args[field];
  if (value === undefined && opts.fallback !== undefined) value = opts.fallback;
  if (typeof value !== "string")
    throw new Error(opts.message ?? `Campo "${field}" inválido.`);
  if (opts.trim) value = value.trim();
  if (opts.min !== undefined && value.length < opts.min)
    throw new Error(opts.message ?? `Campo "${field}" muito curto.`);
  if (opts.max !== undefined && value.length > opts.max)
    throw new Error(opts.message ?? `Campo "${field}" muito longo.`);
  return value;
}

function intField(
  args: Record<string, unknown>,
  field: string,
  min: number,
  max: number,
): number {
  const value = args[field];
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max)
    throw new Error(`Campo "${field}" inválido.`);
  return value;
}

const nameArg = (a: Record<string, unknown>) =>
  strField(a, "name", { trim: true, min: 1, max: 24, message: "Escreva seu nome." });
// Senha normalizada (sem espaços nas pontas, minúsculas): teclado de
// celular capitaliza a primeira letra e trancava o convidado fora.
const passwordArg = (a: Record<string, unknown>) =>
  strField(a, "password", {
    trim: true,
    min: 3,
    max: 30,
    message: "A senha precisa de pelo menos 3 caracteres.",
  }).toLowerCase();
const codeArg = (a: Record<string, unknown>) =>
  strField(a, "code", { trim: true, min: 4, max: 8 }).toUpperCase();
const tokenArg = (a: Record<string, unknown>) =>
  strField(a, "token", { min: 10, max: 200 });
function characterArg(a: Record<string, unknown>): string {
  const value = strField(a, "character", {});
  if (!(CHARACTER_IDS as readonly string[]).includes(value))
    throw new Error("Personagem inválido.");
  return value;
}
function modeArg(a: Record<string, unknown>, fallback?: string): string {
  const value = strField(a, "mode", { fallback });
  if (value !== "completo" && value !== "rapido")
    throw new Error('Modo inválido: use "completo" ou "rapido".');
  return value;
}
const authArgs = (raw: unknown) => {
  const a = asObject(raw);
  return { code: codeArg(a), token: tokenArg(a) };
};

// ---------- actions ----------

export const actions: Record<string, (raw: unknown) => Promise<unknown>> = {
  // Cria uma sala com código curto e senha do anfitrião (2 a 6 jogadores).
  async createRoom(raw: unknown) {
    const a = asObject(raw);
    const args = {
      name: nameArg(a),
      character: characterArg(a),
      password: passwordArg(a),
      mode: modeArg(a, "completo"),
    };
    let code = newCode();
    while (rooms.has(code)) code = newCode();
    const salt = newSalt();
    const token = newToken();
    const reconnectCode = newReconnectCode();
    const state = freshState([]);
    const room: Room = {
      id: nextRoomId++,
      code,
      passwordHash: "",
      salt,
      status: "lobby",
      mode: args.mode,
      version: 1,
      state,
      auth: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      lastAccessAt: Date.now(),
    };
    // Reserva o código já, antes dos hashes assíncronos, para duas criações
    // simultâneas nunca caírem na mesma sala.
    rooms.set(code, room);
    try {
      room.passwordHash = await sha256(`${salt}:${args.password}`);
      const host: AuthPlayer = {
        id: nextPlayerId++,
        name: args.name,
        nameKey: args.name.toLowerCase(),
        character: args.character,
        tokenHash: await sha256(token),
        reconnectHash: await sha256(`${code}:${reconnectCode}`),
        isHost: true,
      };
      room.auth.push(host);
      state.players = [
        freshPlayer(host.id, args.name, args.character, true, startPos(args.mode)),
      ];
      log(
        state,
        `${args.name} criou a sala ${code}. Compartilhe o código e a senha com os amigos!`,
        "room",
      );
      saveRoom(room, state);
      return { room: publicRoom(room, state, host.id), playerId: host.id, token, reconnectCode };
    } catch (err) {
      rooms.delete(code);
      throw err;
    }
  },

  // Prévia para quem vai entrar: quais personagens já foram escolhidos.
  // Exige código + senha (a mesma da sala): sem a senha, ninguém descobre
  // se a sala existe nem quem está nela só chutando códigos. Código errado
  // e senha errada recebem a MESMA resposta genérica, sem vazar ocupados.
  // Devolve só personagem + nome de quem escolheu (o que o convidado veria
  // no lobby ao entrar) — nunca token, código pessoal ou estado do jogo.
  async previewRoom(raw: unknown) {
    const a = asObject(raw);
    const args = { code: codeArg(a), password: passwordArg(a) };
    const generic =
      "Código ou senha não conferem. Confira os dois como o anfitrião passou para ver os personagens livres.";
    const room = loadRoom(args.code);
    if (!room) {
      // Hash descartável para a resposta demorar parecido com a de senha
      // errada numa sala existente (não vira oráculo de existência).
      await sha256(`${args.code}:${args.password}`);
      throw new Error(generic);
    }
    const hash = await sha256(`${room.salt}:${args.password}`);
    if (!safeEqual(hash, room.passwordHash)) throw new Error(generic);
    room.lastAccessAt = Date.now();
    return {
      code: room.code,
      phase: room.state.phase,
      playerCount: room.state.players.length,
      maxPlayers: 6,
      taken: room.state.players.map((p) => ({
        character: p.character,
        name: p.name,
        isHost: p.isHost,
      })),
      takenCharacters: room.state.players.map((p) => p.character),
    };
  },

  // Entra numa sala com código + senha + nome + personagem; mesmo nome + código pessoal reconecta.
  async joinRoom(raw: unknown) {
    const a = asObject(raw);
    const args = {
      code: codeArg(a),
      password: passwordArg(a),
      name: nameArg(a),
      character: characterArg(a),
      reconnectCode: strField(a, "reconnectCode", { trim: true, max: 12, fallback: "" }),
    };
    const room = loadRoom(args.code);
    if (!room) throw new Error(ROOM_NOT_FOUND);
    const hash = await sha256(`${room.salt}:${args.password}`);
    if (!safeEqual(hash, room.passwordHash))
      throw new Error(
        "Senha incorreta para esta sala. Confira a senha como o anfitrião passou (maiúsculas e minúsculas não importam).",
      );
    const state = room.state;
    const nameKey = args.name.toLowerCase();
    const existing = room.auth.find((p) => p.nameKey === nameKey);
    const token = newToken();
    if (existing) {
      // Reconexão exige o código pessoal do jogador: a senha compartilhada
      // da sala + o nome (visível para todos) NÃO bastam para assumir o
      // lugar de outra pessoa.
      const provided = args.reconnectCode.toUpperCase();
      const providedHash = provided
        ? await sha256(`${room.code}:${provided}`)
        : "";
      if (!existing.reconnectHash || !safeEqual(providedHash, existing.reconnectHash))
        throw new Error(
          "Este nome já está na sala. Para voltar ao seu lugar, informe seu código pessoal de reconexão (aquele mostrado só para você ao entrar). Se perdeu, peça ao anfitrião para gerar um novo.",
        );
      existing.tokenHash = await sha256(token);
      log(state, `${existing.name} reconectou à sala.`, "room");
      saveRoom(room, state);
      return {
        room: publicRoom(room, state, existing.id),
        playerId: existing.id,
        token,
        reconnectCode: provided,
      };
    }
    if (state.phase !== "lobby")
      throw new Error(
        "A partida já começou. Para voltar ao seu lugar, entre com o mesmo nome e seu código pessoal de reconexão.",
      );
    if (state.players.length >= 6)
      throw new Error("Esta sala já tem 6 jogadores (o máximo).");
    if (state.players.some((p) => p.character === args.character))
      throw new Error(
        `${characterName(args.character)} já foi escolhido nesta sala. Escolha outro personagem.`,
      );
    const reconnectCode = newReconnectCode();
    const player: AuthPlayer = {
      id: nextPlayerId++,
      name: args.name,
      nameKey,
      character: args.character,
      tokenHash: await sha256(token),
      reconnectHash: await sha256(`${room.code}:${reconnectCode}`),
      isHost: false,
    };
    room.auth.push(player);
    state.players.push(
      freshPlayer(player.id, args.name, args.character, false, startPos(room.mode)),
    );
    log(
      state,
      `${args.name} entrou na sala como ${characterName(args.character)}.`,
      "room",
    );
    saveRoom(room, state);
    return { room: publicRoom(room, state, player.id), playerId: player.id, token, reconnectCode };
  },

  // Lê o estado atual da sala para sincronizar todos os jogadores.
  async getRoom(raw: unknown) {
    const args = authArgs(raw);
    const { room, state, me } = await authPlayer(args.code, args.token);
    return { room: publicRoom(room, state, me.id), playerId: me.id, token: null, reconnectCode: null };
    
  },

  // Anfitrião troca entre partida completa (casa 1) e rápida (casa 50) no lobby.
  async setMode(raw: unknown) {
    const a = asObject(raw);
    const args = { ...authArgs(a), mode: modeArg(a) };
    const { room, state, me } = await authPlayer(args.code, args.token);
    if (!me.isHost) throw new Error("Só o anfitrião muda o modo.");
    if (state.phase !== "lobby")
      throw new Error("O modo só muda antes de começar.");
    room.mode = args.mode;
    for (const p of state.players) p.position = startPos(args.mode);
    log(
      state,
      args.mode === "rapido"
        ? "Modo rápido: todos começam na casa 50, no Vale das Sementes."
        : "Modo completo: a trilha inteira, da casa 1 à Árvore Mágica.",
      "room",
    );
    saveRoom(room, state);
    return { room: publicRoom(room, state, me.id), playerId: me.id, token: null, reconnectCode: null };
  },

  // Anfitrião remove um jogador ainda no lobby.
  async kickPlayer(raw: unknown) {
    const a = asObject(raw);
    const args = { ...authArgs(a), playerId: intField(a, "playerId", 1, Number.MAX_SAFE_INTEGER) };
    const { room, state, me } = await authPlayer(args.code, args.token);
    if (!me.isHost) throw new Error("Só o anfitrião remove jogadores.");
    if (state.phase !== "lobby")
      throw new Error("Só dá para remover antes de começar.");
    if (args.playerId === me.id) throw new Error("Você é o anfitrião.");
    const target = playerById(state, args.playerId);
    if (!target) throw new Error("Jogador não encontrado nesta sala.");
    room.auth = room.auth.filter((p) => p.id !== args.playerId);
    state.players = state.players.filter((p) => p.id !== args.playerId);
    log(state, `${target.name} saiu da sala.`, "room");
    saveRoom(room, state);
    return { room: publicRoom(room, state, me.id), playerId: me.id, token: null, reconnectCode: null };
  },

  // Sai da sala no lobby; se o anfitrião sair, o próximo assume.
  async leaveRoom(raw: unknown) {
    const args = authArgs(raw);
    const { room, state, me } = await authPlayer(args.code, args.token);
    if (state.phase !== "lobby")
      throw new Error("A partida já começou; peça ao anfitrião para reiniciar a sala.");
    room.auth = room.auth.filter((p) => p.id !== me.id);
    state.players = state.players.filter((p) => p.id !== me.id);
    if (state.players.length === 0) {
      rooms.delete(room.code);
      return { ok: true };
    }
    if (me.isHost) {
      const next = state.players[0];
      if (next) {
        next.isHost = true;
        const nextAuth = room.auth.find((p) => p.id === next.id);
        if (nextAuth) nextAuth.isHost = true;
        log(state, `${next.name} virou o anfitrião da sala.`, "room");
      }
    }
    log(state, `${me.name} saiu da sala.`, "room");
    saveRoom(room, state);
    return { ok: true };
  },

  // Anfitrião inicia a partida com 2 a 6 jogadores.
  async startGame(raw: unknown) {
    const args = authArgs(raw);
    const { room, state, me } = await authPlayer(args.code, args.token);
    if (!me.isHost) throw new Error("Só o anfitrião inicia a partida.");
    if (state.phase !== "lobby") throw new Error("A partida já começou.");
    if (state.players.length < 2)
      throw new Error("Precisa de pelo menos 2 jogadores para começar.");
    buildDecks(state);
    for (const p of state.players) {
      const fresh = freshPlayer(p.id, p.name, p.character, p.isHost, startPos(room.mode));
      Object.assign(p, fresh);
      drawBonus(state, p);
    }
    state.phase = "initial";
    state.pending = null;
    state.lastRoll = null;
    state.turnOrder = [];
    state.plantadorId = null;
    state.finalRemaining = null;
    state.finishedInfo = null;
    log(
      state,
      "A partida começou! Cada jogador comprou 1 carta Bônus dourada secreta. Agora cada um rola o dado: começa com aquele número de Sementes de Cristal, e quem tiver menos sementes joga primeiro.",
      "room",
    );
    saveRoom(room, state);
    return { room: publicRoom(room, state, me.id), playerId: me.id, token: null, reconnectCode: null };
    
  },

  // Rolagem inicial e desempate para definir a ordem.
  async rollInitial(raw: unknown) {
    const args = authArgs(raw);
    const { room, state, me } = await authPlayer(args.code, args.token);
    const player = playerById(state, me.id);
    if (!player) throw new Error("Jogador não encontrado na sala.");
    if (state.phase === "initial") {
      if (player.initialRoll !== null)
        throw new Error("Você já rolou o dado inicial.");
      const value = rollDie();
      player.initialRoll = value;
      player.seeds = value;
      log(
        state,
        `${player.name} tirou ${value} e começa com ${value} Sementes de Cristal.`,
        "dice",
      );
      if (state.players.every((p) => p.initialRoll !== null)) {
        resolveOrder(state);
      }
    } else if (state.phase === "tiebreak") {
      if (!state.tieNeeded.includes(me.id))
        throw new Error("Você não está no desempate.");
      if (state.tieRoundRolls[String(me.id)] !== undefined)
        throw new Error("Você já rolou neste desempate.");
      const value = rollDie();
      state.tieRoundRolls[String(me.id)] = value;
      log(
        state,
        `Desempate: ${player.name} tirou ${value} (sem ganhar sementes).`,
        "dice",
      );
      if (state.tieNeeded.every((id) => state.tieRoundRolls[String(id)] !== undefined)) {
        for (const id of state.tieNeeded) {
          const p = playerById(state, id);
          const v = state.tieRoundRolls[String(id)];
          if (p && v !== undefined) p.tieRolls.push(v);
        }
        state.tieRoundRolls = {};
        resolveOrder(state);
      }
    } else {
      throw new Error("Não é hora da rolagem inicial.");
    }
    saveRoom(room, state);
    return { room: publicRoom(room, state, me.id), playerId: me.id, token: null, reconnectCode: null };
    
  },

  // Jogador da vez rola o dado, anda pela trilha e resolve a casa.
  async rollDice(raw: unknown) {
    const args = authArgs(raw);
    const { room, state, me } = await authPlayer(args.code, args.token);
    if (state.phase !== "playing") throw new Error("A partida não está em jogo.");
    if (state.pending) throw new Error("Resolva a carta aberta primeiro.");
    const player = currentPlayer(state);
    if (!player || player.id !== me.id)
      throw new Error(`Agora é a vez de ${player?.name ?? "outro jogador"}.`);
    if (player.finished) throw new Error("Você já chegou à Árvore Mágica.");

    const values = player.luckyDice ? [rollDie(), rollDie()] : [rollDie()];
    player.luckyDice = false;
    const base = Math.max(...values);
    const vento = player.vento;
    player.vento = 0;
    const total = base + vento;
    state.hasRolled = true;
    state.rollSeq += 1;

    // Terceiro 1 seguido: o Tico se empolgou, para onde está e passa a vez.
    if (base === 1 && state.consecutiveOnes >= 2) {
      state.lastRoll = {
        id: state.rollSeq,
        playerId: player.id,
        value: base,
        values,
        from: player.position,
        to: player.position,
        path: [player.position],
        at: Date.now(),
      };
      log(
        state,
        `${player.name} tirou 1 pela terceira vez seguida! O Tico se empolgou: para onde está e passa a vez.`,
        "dice",
      );
      state.extraRoll = false;
      endTurn(state, room.mode);
      saveRoom(room, state);
      return { room: publicRoom(room, state, me.id), playerId: me.id, token: null, reconnectCode: null };
    }

    const from = player.position;
    const path: number[] = [];
    let pos = from;
    let dir = 1;
    for (let step = 0; step < total; step++) {
      if (pos === 98) dir = -1;
      pos += dir;
      if (pos > 98) pos = 97;
      path.push(pos);
    }
    player.position = pos;
    state.lastRoll = {
      id: state.rollSeq,
      playerId: player.id,
      value: total,
      values,
      from,
      to: pos,
      path,
      at: Date.now(),
    };
    log(
      state,
      `${player.name} rolou ${values.length > 1 ? `${values.join(" e ")} (ficou com ${base})` : base}${vento ? ` +${vento} do Vento nas Costas` : ""} e foi da casa ${from} para a ${pos}.`,
      "dice",
    );

    if (base === 1) {
      player.seeds += 1;
      state.consecutiveOnes += 1;
      if (player.skipOne) {
        player.skipOne = false;
        state.extraRoll = false;
        log(
          state,
          `${player.name} tirou 1 e ganhou 1 semente, mas o barulho na mata impede jogar de novo.`,
          "seed",
        );
      } else {
        state.extraRoll = true;
        log(state, `${player.name} tirou 1: +1 semente e joga de novo!`, "seed");
      }
    } else {
      state.consecutiveOnes = 0;
      state.extraRoll = player.rerollBanked;
      if (player.rerollBanked) {
        player.rerollBanked = false;
        log(state, `Ajuda do João: ${player.name} vai rolar de novo.`, "card");
      }
    }

    if (pos === 98) {
      arriveAtTree(state, player);
    } else {
      applySquare(state, player, false);
      const pendingAfter = state.pending as Pending | null;
      if (!pendingAfter) {
        encounterCheck(state, player);
        proceedAfterPending(state, room.mode);
      } else if (pendingAfter.kind !== "mimic") {
        encounterCheck(state, player);
      }
    }
    // A carta só aparece na tela quando o peão termina de andar casa a
    // casa (giro do dado + um passo por casa); o prazo da pergunta conta
    // a partir da chegada, não da rolagem.
    if (state.pending && state.pending.kind !== "info") {
      state.pending.deadline += 650 + (path.length + Math.abs(player.position - pos)) * 340;
    }
    saveRoom(room, state);
    return { room: publicRoom(room, state, me.id), playerId: me.id, token: null, reconnectCode: null };
    
  },

  // Responde a pergunta A-D da Missão ou da Mímica Animal.
  async answerCard(raw: unknown) {
    const a = asObject(raw);
    const args = { ...authArgs(a), choice: intField(a, "choice", 0, 3) };
    const { room, state, me } = await authPlayer(args.code, args.token);
    const pending = state.pending;
    if (!pending || pending.kind === "info")
      throw new Error("Não há pergunta aberta.");
    if (pending.result) throw new Error("Esta carta já foi resolvida.");
    if (pending.kind === "mission") {
      if (pending.playerId !== me.id)
        throw new Error("Quem responde a Missão é o jogador da vez.");
      const player = playerById(state, me.id);
      if (!player) throw new Error("Jogador não encontrado.");
      const timedOut = Date.now() > pending.deadline;
      const correct = !timedOut && args.choice === pending.correct;
      if (correct) {
        const gain = pending.reward * (player.doubleMission ? 2 : 1);
        player.seeds += gain;
        const doubled = player.doubleMission;
        player.doubleMission = false;
        pending.result = {
          correct: true,
          chosen: args.choice,
          text: `Acertou! ${player.name} ganha ${gain} Sementes de Cristal${doubled ? " (Missão Dourada: valeu o dobro!)" : ""}.`,
        };
        log(state, `Missão cumprida: ${player.name} ganhou ${gain} sementes.`, "seed");
      } else {
        pending.result = {
          correct: false,
          chosen: timedOut ? -1 : args.choice,
          text: timedOut
            ? `O tempo acabou! A resposta certa era “${pending.options[pending.correct]}”. Sem castigo: devolve a carta e não ganha sementes.`
            : `Não foi dessa vez. A resposta certa era “${pending.options[pending.correct]}”. Sem castigo: devolve a carta e não ganha sementes.`,
        };
        log(state, `${player.name} não cumpriu a Missão desta vez.`, "card");
      }
    } else {
      // Mímica: os outros respondem; primeiro acerto vale.
      if (pending.playerId === me.id)
        throw new Error("Você está fazendo a mímica; quem adivinha são os amigos.");
      if (pending.answers[String(me.id)] !== undefined)
        throw new Error("Você já respondeu esta mímica.");
      if (Date.now() > pending.deadline) {
        resolveMimicFail(state);
      } else {
        pending.answers[String(me.id)] = args.choice;
        const mime = playerById(state, pending.playerId);
        const answerer = playerById(state, me.id);
        if (args.choice === pending.correct && mime && answerer) {
          answerer.seeds += 2;
          mime.seeds += 1;
          pending.result = {
            correct: true,
            chosen: args.choice,
            text: `${answerer.name} acertou: era ${pending.animal}! ${answerer.name} ganha 2 sementes e ${mime.name} ganha 1 pela boa imitação. Ninguém avança casas.`,
          };
          log(
            state,
            `Mímica acertada por ${answerer.name} (${pending.animal}): +2 sementes para quem acertou, +1 para ${mime.name}.`,
            "seed",
          );
        } else {
          log(state, `${answerer?.name} chutou e errou a mímica.`, "card");
          const others = state.players.filter((p) => p.id !== pending.playerId);
          if (others.every((p) => pending.answers[String(p.id)] !== undefined)) {
            resolveMimicFail(state);
          }
        }
      }
    }
    saveRoom(room, state);
    return { room: publicRoom(room, state, me.id), playerId: me.id, token: null, reconnectCode: null };
    
  },

  // Confirma a carta aberta e segue o jogo.
  async ackPending(raw: unknown) {
    const args = authArgs(raw);
    const { room, state, me } = await authPlayer(args.code, args.token);
    const pending = state.pending;
    if (!pending) throw new Error("Não há carta aberta.");
    if (pending.kind !== "info" && !pending.result)
      throw new Error("A pergunta ainda não foi resolvida.");
    if (pending.playerId !== me.id)
      throw new Error("Quem confirma é o jogador da vez.");
    state.pending = null;
    if (state.phase === "playing") proceedAfterPending(state, room.mode);
    saveRoom(room, state);
    return { room: publicRoom(room, state, me.id), playerId: me.id, token: null, reconnectCode: null };
    
  },

  // Resolve a pergunta cujo tempo acabou.
  async expirePending(raw: unknown) {
    const args = authArgs(raw);
    const { room, state, me } = await authPlayer(args.code, args.token);
    const pending = state.pending;
    if (pending && pending.kind !== "info" && !pending.result && Date.now() > pending.deadline) {
      if (pending.kind === "mimic") {
        resolveMimicFail(state);
      } else {
        const player = playerById(state, pending.playerId);
        pending.result = {
          correct: false,
          chosen: -1,
          text: `O tempo acabou! A resposta certa era “${pending.options[pending.correct]}”. Sem castigo para ${player?.name ?? "o jogador"}.`,
        };
        log(state, "O tempo da Missão acabou.", "card");
      }
      saveRoom(room, state);
    }
    return { room: publicRoom(room, state, me.id), playerId: me.id, token: null, reconnectCode: null };
    
  },

  // Usa uma carta Ajuda de Personagem guardada, antes de rolar.
  async useHelp(raw: unknown) {
    const a = asObject(raw);
    const args = { ...authArgs(a), handIndex: intField(a, "handIndex", 0, 20) };
    const { room, state, me } = await authPlayer(args.code, args.token);
    const player = requireTurn(state, me.id);
    const cardIdx = player.help[args.handIndex];
    if (cardIdx === undefined) throw new Error("Carta Ajuda não encontrada na sua mão.");
    const help = HELPS[cardIdx];
    if (!help) throw new Error("Carta Ajuda inválida.");
    if (help.swapAhead) {
      const ahead = state.players
        .filter((p) => p.id !== player.id && !p.finished && p.position > player.position)
        .sort((a, b) => a.position - b.position)[0];
      if (!ahead)
        throw new Error("Não há jogador à sua frente para trocar de lugar.");
      player.help.splice(args.handIndex, 1);
      const tmp = player.position;
      player.position = ahead.position;
      ahead.position = tmp;
      log(
        state,
        `Travessura do Bento: ${player.name} trocou de lugar com ${ahead.name} (casa ${player.position}).`,
        "card",
      );
    } else {
      player.help.splice(args.handIndex, 1);
      if (help.move) moveByEffect(state, player, help.move);
      if (help.moveAll)
        for (const p of state.players) if (!p.finished) moveByEffect(state, p, help.moveAll);
      if (help.seeds) player.seeds = Math.max(0, player.seeds + help.seeds);
      if (help.seedsAll)
        for (const p of state.players)
          if (p.id !== player.id) p.seeds = Math.max(0, p.seeds + help.seedsAll);
      if (help.reroll) player.rerollBanked = true;
      if (help.shield) player.shield = true;
      if (help.giveAndGain) {
        const friend = state.players
          .filter((p) => p.id !== player.id)
          .sort((a, b) => a.seeds - b.seeds)[0];
        if (friend && player.seeds > 0) {
          player.seeds -= 1;
          friend.seeds += 1;
        }
        player.seeds += 2;
      }
      log(
        state,
        `${player.name} usou a Ajuda de ${characterName(help.character)}: ${help.text}`,
        "card",
      );
      if (help.drawMission) makeMissionPending(state, player, "help");
    }
    saveRoom(room, state);
    return { room: publicRoom(room, state, me.id), playerId: me.id, token: null, reconnectCode: null };
    
  },

  // Usa uma carta Bônus dourada secreta (no máximo 1 por turno).
  async useBonus(raw: unknown) {
    const a = asObject(raw);
    const args = { ...authArgs(a), handIndex: intField(a, "handIndex", 0, 5) };
    const { room, state, me } = await authPlayer(args.code, args.token);
    const player = requireTurn(state, me.id);
    if (state.bonusUsedThisTurn)
      throw new Error("Você já usou um Bônus neste turno.");
    const bonusId = player.bonus[args.handIndex];
    if (!bonusId) throw new Error("Carta Bônus não encontrada na sua mão.");
    const bonus = BONUSES.find((b) => b.id === bonusId);
    if (!bonus) throw new Error("Bônus inválido.");
    player.bonus.splice(args.handIndex, 1);
    state.bonusUsedThisTurn = true;
    switch (bonus.id) {
      case "passo-vagalume":
        moveByEffect(state, player, 3);
        break;
      case "bolso-sementes":
        player.seeds += 3;
        break;
      case "escudo-folha":
        player.shield = true;
        break;
      case "dado-sorte":
        player.luckyDice = true;
        break;
      case "missao-dourada":
        player.doubleMission = true;
        break;
      case "vento-costas":
        player.vento += 2;
        break;
      case "ponte-raizes": {
        let target = player.position;
        for (let step = 1; step <= 6; step++) {
          const pos = Math.min(97, player.position + step);
          if (SQUARES[pos - 1]?.type === "boa") {
            target = pos;
            break;
          }
          target = pos;
        }
        player.position = target;
        break;
      }
      case "coracao-floresta":
        for (const p of state.players) p.seeds += p.id === player.id ? 2 : 1;
        break;
      case "segunda-chance": {
        const h = draw(state.decks.help, state.discards.help);
        player.help.push(h);
        break;
      }
    }
    log(
      state,
      `${player.name} usou o Bônus dourado ${bonus.name}: ${bonus.text}`,
      "bonus",
    );
    if (bonus.id === "segunda-chance") makeMissionPending(state, player, "bonus");
    saveRoom(room, state);
    return { room: publicRoom(room, state, me.id), playerId: me.id, token: null, reconnectCode: null };
    
  },

  // Anfitrião gera um novo código pessoal de reconexão para um jogador.
  async resetReconnectCode(raw: unknown) {
    const a = asObject(raw);
    const args = { ...authArgs(a), playerId: intField(a, "playerId", 1, Number.MAX_SAFE_INTEGER) };
    const { room, state, me } = await authPlayer(args.code, args.token);
    if (!me.isHost) throw new Error("Só o anfitrião gera um novo código pessoal.");
    const target = playerById(state, args.playerId);
    if (!target) throw new Error("Jogador não encontrado nesta sala.");
    const reconnectCode = newReconnectCode();
    const targetAuth = room.auth.find((p) => p.id === args.playerId);
    if (targetAuth)
      targetAuth.reconnectHash = await sha256(`${room.code}:${reconnectCode}`);
    log(state, `O anfitrião gerou um novo código pessoal para ${target.name}.`, "room");
    saveRoom(room, room.state);
    return { playerId: target.id, name: target.name, reconnectCode };
  },

  // Anfitrião volta a sala para o lobby para jogar outra partida.
  async restartGame(raw: unknown) {
    const args = authArgs(raw);
    const { room, state, me } = await authPlayer(args.code, args.token);
    if (!me.isHost) throw new Error("Só o anfitrião reinicia a sala.");
    const players = state.players.map((p) =>
      freshPlayer(p.id, p.name, p.character, p.isHost, startPos(room.mode)),
    );
    const fresh = freshState(players);
    log(fresh, `${me.name} reiniciou a sala. Prontos para outra partida?`, "room");
    saveRoom(room, fresh);
    return { room: publicRoom(room, fresh, me.id), playerId: me.id, token: null, reconnectCode: null };
    
  },

};

export const ACTION_NAMES = Object.keys(actions);

// Uma fila por sala: actions da mesma sala rodam uma de cada vez (os hashes
// assíncronos não podem intercalar duas jogadas), salas diferentes seguem em
// paralelo — é o que mantém vários grupos isolados e consistentes.
const roomQueues = new Map<string, Promise<unknown>>();

export function runAction(action: string, args: unknown): Promise<unknown> {
  const fn = actions[action];
  if (!fn) throw new Error(`Ação desconhecida: ${action}`);
  const code =
    args && typeof args === "object" && "code" in args &&
    typeof (args as { code: unknown }).code === "string"
      ? ((args as { code: string }).code.trim().toUpperCase())
      : "";
  if (!code) return fn(args); // createRoom: sem sala ainda
  const prev = roomQueues.get(code) ?? Promise.resolve();
  const next = prev.then(
    () => fn(args),
    () => fn(args),
  );
  roomQueues.set(code, next);
  // Não deixa a fila crescer para sempre.
  void next.then(
    () => { if (roomQueues.get(code) === next) roomQueues.delete(code); },
    () => { if (roomQueues.get(code) === next) roomQueues.delete(code); },
  );
  return next;
}

function requireTurn(state: GameState, playerId: number): PlayerState {
  if (state.phase !== "playing") throw new Error("A partida não está em jogo.");
  if (state.pending) throw new Error("Resolva a carta aberta primeiro.");
  const player = currentPlayer(state);
  if (!player || player.id !== playerId)
    throw new Error(`Agora é a vez de ${player?.name ?? "outro jogador"}.`);
  if (state.hasRolled)
    throw new Error("Use suas cartas antes de rolar o dado.");
  return player;
}

function resolveOrder(state: GameState) {
  const key = (p: PlayerState) => [p.initialRoll ?? 0, ...p.tieRolls];
  const sorted = [...state.players].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    for (let i = 0; i < Math.max(ka.length, kb.length); i++) {
      const diff = (ka[i] ?? 0) - (kb[i] ?? 0);
      if (diff !== 0) return diff;
    }
    return 0;
  });
  const tied = new Set<number>();
  for (let i = 0; i + 1 < sorted.length; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (!a || !b) continue;
    const ka = key(a);
    const kb = key(b);
    const equal =
      ka.length === kb.length && ka.every((v, j) => v === kb[j]);
    if (equal) {
      tied.add(a.id);
      tied.add(b.id);
    }
  }
  if (tied.size > 0) {
    state.phase = "tiebreak";
    state.tieNeeded = [...tied];
    state.tieRoundRolls = {};
    log(
      state,
      `Empate na rolagem inicial entre ${state.tieNeeded
        .map((id) => playerById(state, id)?.name)
        .join(" e ")}! Eles rolam de novo só para desempatar, sem ganhar sementes.`,
      "dice",
    );
    return;
  }
  state.tieNeeded = [];
  state.turnOrder = sorted.map((p) => p.id);
  state.currentIdx = 0;
  state.phase = "playing";
  state.hasRolled = false;
  log(
    state,
    `Ordem de início (quem tem menos sementes primeiro): ${sorted
      .map((p) => `${p.name} (${p.seeds})`)
      .join(" → ")}. Vez de ${sorted[0]?.name}.`,
    "turn",
  );
}
