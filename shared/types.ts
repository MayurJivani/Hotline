// Types and constants both the server and the browser read. No game logic, no secrets.

export type Pid = string;
export type Tone = 'good' | 'bad' | 'warn' | 'info' | 'gold' | 'betray';
export type IconId =
  | 'cup' | 'gavel' | 'cuffs' | 'bomb' | 'dice' | 'envelope' | 'phone' | 'eye' | 'case' | 'coin'
  | 'card' | 'pencil' | 'door' | 'crown' | 'chart' | 'clock' | 'mask' | 'scale' | 'key' | 'gift'
  | 'handshake' | 'knife' | 'map' | 'fist' | 'star' | 'skull' | 'question' | 'bolt' | 'suit' | 'vault' | 'speaker' | 'mute';

export interface Opt { id: string; label: string; sub?: string; icon?: IconId; tone?: Tone }
export interface Card { label: string; sub?: string; value?: string; icon?: IconId; tone?: Tone; pid?: Pid; id?: string; hidden?: boolean }
/** A drawn stroke: colour index, width, flat x,y pairs in 0..1000. */
export interface Stroke { c: number; w: number; p: number[] }

/** What a screen shows: the table's public board, a player's secret card, a stage of a reveal. */
export interface Board {
  title?: string;
  big?: string;
  text?: string[];
  cards?: Card[];
  cols?: number;
  pairs?: [Pid, Pid | null][];
  ink?: Stroke[];
  gallery?: { pid: Pid; ink: Stroke[] }[];
  /** cards the viewer must hold the screen to see */
  secret?: boolean;
}

export type Spec = (
  | { kind: 'choice'; options: Opt[]; cols?: number }
  | { kind: 'player'; options: Pid[]; none?: string; min?: number; max?: number }
  | { kind: 'number'; min: number; max: number; step?: number; unit?: string }
  | { kind: 'allocate'; total: number; buckets: Opt[]; step?: number }
  | { kind: 'text'; max: number; placeholder?: string; repeat?: boolean }
  | { kind: 'draw'; word?: string }
  | { kind: 'rank'; items: Opt[] }
  | { kind: 'assign'; rows: Opt[]; options: Opt[] }
  | { kind: 'tap' }
) & { prompt: string; hint?: string };

export type Beat =
  | { t: 'say'; text: string; sub?: string; tone?: Tone; icon?: IconId }
  | { t: 'picks'; title?: string; rows: { pid: Pid; label: string; sub?: string; tone?: Tone }[] }
  | { t: 'tally'; title?: string; bars: { label: string; pids: Pid[]; tone?: Tone; icon?: IconId }[] }
  | { t: 'pairs'; title?: string; pairs: { a: Pid; b: Pid | null; al: string; bl: string; tone?: Tone; note?: string }[] }
  | { t: 'cards'; title?: string; cards: Card[]; cols?: number }
  | { t: 'gallery'; title?: string; items: { pid: Pid; ink: Stroke[]; tone?: Tone; label?: string }[] }
  | { t: 'cash'; deltas: { pid: Pid; d: number }[] };

export type StatKey = 'lies' | 'trust' | 'betray' | 'betrayGain' | 'betrayed' | 'predict' | 'deals' | 'luck' | 'chaos' | 'gamble';

export type Phase = 'intro' | 'secret' | 'talk' | 'decide' | 'reveal' | 'scores' | 'final';
export type Mode = 'classic' | 'deception' | 'chaos' | 'teams' | 'quick' | 'tournament' | 'custom';
export type Length = 'quick' | 'standard' | 'extended' | 'custom';

export interface Settings {
  mode: Mode;
  length: Length;
  rounds: number;
  talk: number;
  decide: number;
  roles: boolean;
  teams: boolean;
  chaos: boolean;
  tv: boolean;
  stakes: number;
  /** null: the game picks; otherwise the host's own list, in order */
  picks: string[] | null;
}

export const LIMITS = { min: 4, max: 24, classicMax: 16, name: 14, deals: 6 } as const;
export const START_CASH = 300;
/** Phase lengths in ms. The reveal runs one beat at a time, so screens can time their animation from endsAt. */
export const T = { intro: 7000, secret: 25_000, beat: 3400, revealTail: 4500, scores: 8000 };

export const MODES: Record<Mode, { name: string; blurb: string; set: Partial<Settings> }> = {
  classic: { name: 'Classic', blurb: 'Every player for themselves.', set: { roles: false, teams: false, chaos: false } },
  deception: { name: 'Social Deception', blurb: 'Secret roles, hidden goals, public accusations.', set: { roles: true, teams: false, chaos: false } },
  chaos: { name: 'Chaos', blurb: 'A twist lands on every round.', set: { roles: false, teams: false, chaos: true } },
  teams: { name: 'Teams', blurb: 'Crews pool their cash.', set: { roles: false, teams: true, chaos: false } },
  quick: { name: 'Quick Party', blurb: 'Five fast challenges.', set: { length: 'custom', rounds: 5, talk: 40, decide: 25 } },
  tournament: { name: 'Tournament', blurb: 'Several matches, one running total.', set: {} },
  custom: { name: 'Custom', blurb: 'You pick the challenges.', set: {} },
};

export const LENGTHS: Record<Exclude<Length, 'custom'>, { name: string; time: string; rounds: number; talk: number; decide: number }> = {
  quick: { name: 'Quick', time: '15 to 20 min', rounds: 6, talk: 45, decide: 25 },
  standard: { name: 'Standard', time: '30 to 45 min', rounds: 10, talk: 75, decide: 30 },
  extended: { name: 'Extended', time: '60 to 90 min', rounds: 18, talk: 90, decide: 35 },
};

export type RoleId = 'scammer' | 'gambler' | 'informant' | 'saboteur' | 'guardian' | 'broker' | 'oracle' | 'opportunist' | 'double' | 'mark';
export interface RoleInfo {
  name: string; goal: string; ability: string; act: string; uses: number;
  /** who the ability points at: another player, yourself, or nobody */
  target: 'other' | 'any' | 'self' | 'none';
  tone: Tone; icon: IconId;
}
export const ROLES: Record<RoleId, RoleInfo> = {
  scammer: { name: 'The Scammer', icon: 'mask', tone: 'betray', uses: 2, target: 'other', act: 'Skim',
    goal: 'End the night unexposed: +$150 if nobody accuses you correctly.', ability: 'Skim $60 from a player. They learn they were robbed, not by whom.' },
  gambler: { name: 'The Gambler', icon: 'dice', tone: 'gold', uses: 3, target: 'other', act: 'Bet',
    goal: 'Back winners. Each correct bet pays double.', ability: 'Stake $50 that a player gains money this challenge.' },
  informant: { name: 'The Informant', icon: 'phone', tone: 'info', uses: 2, target: 'other', act: 'Wiretap',
    goal: 'Know everything, say nothing: +$100 if never accused correctly.', ability: 'Tap a line: see what a player has locked in this round.' },
  saboteur: { name: 'The Saboteur', icon: 'bomb', tone: 'bad', uses: 2, target: 'other', act: 'Jam',
    goal: 'Feed on misery: +$15 for each player who loses money in a round.', ability: 'Jam a player: their decision this round is thrown out.' },
  guardian: { name: 'The Guardian', icon: 'key', tone: 'good', uses: 2, target: 'any', act: 'Shield',
    goal: 'Protect the table: +$50 each time your shield blocks a loss.', ability: 'Shield a player (or yourself) from losses this challenge.' },
  broker: { name: 'The Broker', icon: 'handshake', tone: 'gold', uses: 2, target: 'none', act: 'Sweeten',
    goal: 'Close deals: +$20 for every deal you are part of.', ability: 'Your next deal gets $50 from the bank on top.' },
  oracle: { name: 'The Oracle', icon: 'eye', tone: 'info', uses: 2, target: 'other', act: 'Vision',
    goal: 'Unmask the table: +$60 for each correct accusation you make.', ability: 'See one player\'s secret role.' },
  opportunist: { name: 'The Opportunist', icon: 'coin', tone: 'warn', uses: 2, target: 'self', act: 'Double down',
    goal: 'Finish in the top three: +$100.', ability: 'Double your own winnings and losses this challenge.' },
  double: { name: 'The Double Agent', icon: 'suit', tone: 'betray', uses: 1, target: 'other', act: 'Mirror',
    goal: 'Sink your mark: +$200 if they finish in the bottom half.', ability: 'Copy a player\'s locked-in decision as your own.' },
  mark: { name: 'The Mark', icon: 'question', tone: 'info', uses: 0, target: 'none', act: '',
    goal: 'An honest sucker. Each correct accusation pays you $75 extra.', ability: 'No ability. Just your wits.' },
};

export const CHAOS: { id: string; name: string; text: string }[] = [
  { id: 'double', name: 'Double Stakes', text: 'Every win and loss this round counts twice.' },
  { id: 'blackout', name: 'Blackout', text: 'No talking time. Straight to the decision.' },
  { id: 'rush', name: 'Rush Hour', text: 'All timers cut in half.' },
  { id: 'robin', name: 'Robin Hood', text: 'After the round, the leader hands $75 to whoever is last.' },
  { id: 'jackpot', name: 'Jackpot', text: 'The biggest winner of this round takes an extra $100.' },
  { id: 'silent', name: 'Silent Treatment', text: 'No words this round. Gestures, faces and pointing only.' },
  { id: 'seats', name: 'Musical Chairs', text: 'Everybody swap seats with the player on your left, now.' },
  { id: 'reverse', name: 'Upside Down', text: 'Gains become losses and losses become gains.' },
  { id: 'whisper', name: 'Whisper Network', text: 'You may only whisper, one ear at a time.' },
];

export const AVATARS = 24;
export const COLORS = ['#FF2E7E', '#FFE14D', '#2EE6D6', '#FF8A3D', '#A77BFF', '#7CF06B', '#FF5A4E', '#4EA8FF', '#F2A7FF', '#FFC48A', '#5CF2B0', '#E8E3D9'];

export interface DealView {
  id: string; from: Pid; to: Pid; give: number; ask: number;
  giveItem?: Card; askItem?: Card; promise?: string; askPromise?: string;
  status: 'open' | 'accepted' | 'rejected' | 'cancelled';
}
export interface PromiseOpt { id: string; label: string }

export interface PlayerView { id: Pid; name: string; avatar: number; color: string; connected: boolean; cash: number; team?: number; ready?: boolean; done?: boolean }

export interface Award { id: string; title: string; pid: Pid | null; line: string; icon: IconId }

export interface View {
  code: string;
  seq: number;
  now: number;
  me: Pid | null;
  host: Pid | null;
  settings: Settings;
  players: PlayerView[];
  tally: Record<Pid, { name: string; total: number; wins: number }>;
  match: number;
  /** Host only: new devices asking for a dropped seat by name. */
  asks?: { id: Pid; name: string }[];
  catalog: { id: string; name: string; min: number; max: number; icon: IconId; kind: string }[];
  game: null | {
    round: number;
    rounds: number;
    phase: Phase;
    endsAt: number | null;
    paused: boolean;
    chaos: { name: string; text: string } | null;
    ch: { id: string; name: string; tag: string; rules: string[]; icon: IconId; kind: string; talk: string; stage: number; stages: number };
    board: Board;
    submitted: number;
    needed: number;
    beats: Beat[] | null;
    deals: number;
    accusations: { from: Pid; target: Pid; role: RoleId }[];
    awards: Award[] | null;
    recap: { round: number; text: string; tone: Tone }[] | null;
    roleReveal: { pid: Pid; role: RoleId; delta: number; note: string }[] | null;
    me: null | {
      secret: Board | null;
      spec: Spec | null;
      locked: boolean;
      note: string | null;
      result: { delta: number; note?: string } | null;
      items: Card[] | null;
      deals: DealView[];
      /** per partner: what I can pledge to them, and what I can ask them to pledge */
      promises: Record<Pid, { mine: PromiseOpt[]; theirs: PromiseOpt[] }>;
      role: RoleId | null;
      uses: number;
      roleNote: string | null;
      mark: Pid | null;
      accused: boolean;
      ready: boolean;
    };
  };
}
