import type { ReactNode } from "react";
import type { Pose, Season } from "../lib/scene";

/** Units to the right of the feet that the pose takes up: that far it keeps from the flag. */
export const REACH: Record<Pose, number> = { walk: 15, look: 14, wave: 15, sit: 15, stretch: 14, coffee: 17, strong: 21, ill: 18, duty: 24, fire: 18, sleep: 30 };
/** Poses with something beside the person: on the far half of the path they turn, away from the flag. */
export const TURNS = new Set<Pose>(["ill", "fire"]);
/** Too much in them for a companion. */
const ALONE = new Set<Pose>(["sleep", "duty"]);

const Steam = ({ x, y }: { x: number; y: number }) => (
  <g className="steam" stroke="var(--tr)" strokeWidth="1.5" opacity="0.85"><path d={`M${x} ${y}c-2-2.500 2-3.500 0-6`} /><path d={`M${x + 3.6} ${y}c-2-2.500 2-3.500 0-6`} /></g>
);
const Cup = ({ x, y }: { x: number; y: number }) => <path d={`M${x} ${y}h6v4.500a1.500 1.500 0 0 1-1.500 1.500h-3a1.500 1.500 0 0 1-1.500-1.500ZM${x + 6} ${y + 1.2}h1.600v2.600h-1.600`} fill="var(--cup)" stroke="var(--cup)" strokeWidth="1.2" />;

function Head({ x = 0, y = -26, season, bare, tired }: { x?: number; y?: number; season: Season; bare?: boolean; tired?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke="none">
      <circle r="5" fill="var(--skin)" />
      {tired
        ? <path d="M-2.700.9q1 .9 2 0M.900.900q1 .9 2 0" stroke="#4a3428" strokeWidth=".9" fill="none" strokeLinecap="round" />
        : <><circle cx="0.400" cy="0.500" r="0.800" fill="#4a3428" /><circle cx="3.200" cy="0.500" r="0.800" fill="#4a3428" /><path d="M.700 2.700q1.100.8 2.200 0" stroke="#4a3428" strokeWidth=".7" fill="none" strokeLinecap="round" /></>}
      {(bare || season === "spring") && <path d="M-5.200.6C-6.400-7.600 6.200-8 5.200-1.200 2.600-1.600.6-2.600-.6-3.600-1.400-1.800-3.400-.6-5.200.6Z" fill="var(--hair)" />}
      {!bare && season === "winter" && <><path d="M-5.300-.6a5.300 5.300 0 0 1 10.600 0Z" fill="var(--hat)" /><path d="M-5.400-.8H5.400" stroke="var(--cup)" strokeWidth="2.200" strokeLinecap="round" /><circle cy="-6.400" r="1.900" fill="var(--cup)" /></>}
      {!bare && season === "summer" && <><path d="M-3.800-2.200c0-5.600 7.600-5.600 7.600 0Z" fill="#ffdf8a" /><path d="M-8-1.800Q0-3.800 8-1.800" stroke="#ffdf8a" strokeWidth="2.200" strokeLinecap="round" fill="none" /></>}
      {!bare && season === "autumn" && <path d="M-5.200-.8c-.4-6 8.800-6.600 10-1.200l3 .8" fill="var(--hat)" stroke="var(--hat)" strokeWidth="1.400" strokeLinejoin="round" />}
    </g>
  );
}
const Scarf = ({ x = 0, y = -20.4 }: { x?: number; y?: number }) => <path d={`M${x - 2.9} ${y}h5.800M${x + 1.6} ${y}l1 6`} stroke="var(--cup)" strokeWidth="2.400" />;

const COAT = "M-3.800-20.200Q0-22 3.800-20.200L4.600-10.600Q0-9-4.600-10.600Z";
const Coat = () => <path d={COAT} fill="var(--coat)" stroke="var(--coat)" strokeWidth="1.500" />;
const Arm = ({ d }: { d: string }) => <path d={d} stroke="var(--coat)" strokeWidth="3" />;
const Hand = ({ x, y }: { x: number; y: number }) => <circle cx={x} cy={y} r="1.700" fill="var(--skin)" stroke="none" />;
/** Hinged at the hips, so the same legs stand and walk. */
const Legs = ({ still }: { still?: boolean }) => (
  <g stroke="var(--leg)" strokeWidth="3.200">
    <g transform="translate(-1.600 -10.500)"><path className="leg a" d={still ? "M0 0-1.400 5.200-1.600 10h1.600" : "M0 0-1 5.400-4.200 9.800l1.700.7"} /></g>
    <g transform="translate(1.600 -10.500)"><path className="leg b" d={still ? "M0 0 1.200 5.200 1.400 10h1.800" : "M0 0 2.900 4.800 3.200 10h2"} /></g>
  </g>
);
const Pack = () => <rect x="-9" y="-20" width="6.500" height="9.500" rx="2.600" fill="var(--pack)" stroke="none" />;
/** What they sit on. */
const Stone = () => <path d="M-10 1.500c-1-6 3-9 8-9s8 3 7.500 9Z" fill="var(--pack)" stroke="none" />;

/** Sitting on something 7 units high, looking to the right. */
const Sitting = ({ season, arms, bare }: { season: Season; arms: ReactNode; bare?: boolean }) => (
  <>
    <path d="M-2-7.500 5-8 5.800 0h2.200M-2-7 2.400-6.800 2.600 0h2" stroke="var(--leg)" strokeWidth="3.200" />
    <path d="M-6-17Q-3-18.800.6-17.200L1.600-7Q-2.400-5.600-6-7Z" fill="var(--coat)" stroke="var(--coat)" strokeWidth="1.500" />
    {season === "winter" && <Scarf x={-2.2} y={-17.4} />}
    <Head x={-1.8} y={-23} season={season} bare={bare} />
    {arms}
  </>
);

/** The second person: smaller, with a ponytail. */
const Companion = ({ season, up, sit }: { season: Season; up?: boolean; sit?: boolean }) => (
  <g className="her" transform="scale(0.9)">
    <path d={sit ? "M-3-26c-5 1-6 5-5.500 9" : "M-3-29c-5 1-6 5-5 9.500"} stroke="var(--hair)" strokeWidth="3" />
    {sit ? <><Stone /><Sitting season={season} arms={<><Arm d="M-.6-15 3-11.500 7-12.500" /><Hand x={7.6} y={-12.5} /></>} /></> : (
      <>
        <Legs still /><Coat />{season === "winter" && <Scarf />}
        <Head season={season} />
        <Arm d={up ? "M3.600-18.600 7.600-23 8.600-28.500" : "M3.600-18.600 5.800-14.500 5-10.500"} /><Hand x={up ? 8.7 : 5} y={up ? -29.4 : -9.6} />
        <Arm d="M-3.600-18.600-5.800-14.500-5-10.500" /><Hand x={-5} y={-9.6} />
      </>
    )}
  </g>
);

/** Letters in the air above a sleeping person. */
const Zzz = () => <g className="zzz" strokeWidth="1.700" stroke="var(--tr)"><path d="M13-24h4.500l-4.500 5h4.500" /><path d="M20-32h6l-6 6.500h6" /></g>;

/**
 * The little man: feet at 0, about 32 units tall. `met` is the flag reached, `walking` while the
 * place on the path changes; then any pose first gets there on foot.
 */
export function Figure({ pose, season, met, walking, lit, turned, pair }: {
  pose: Pose; season: Season; met?: boolean; walking?: boolean;
  /** Dark enough for a lantern and a fire to throw light. */
  lit?: boolean; turned?: boolean; pair?: boolean;
}) {
  const now: Pose = walking ? "walk" : pose, up = met && now === "walk";
  const standing = (arms: ReactNode, o: { still?: boolean; pack?: boolean } = {}) => (
    <>
      {o.pack && <Pack />}<Legs still={o.still} /><Coat />{(season === "winter" || season === "autumn") && <Scarf />}<Head season={season} />{arms}
    </>
  );
  const body: Record<Pose, () => ReactNode> = {
    walk: () => up
      ? standing(<><Arm d="M-3.600-18.800-8-23-9-29" /><Hand x={-9.1} y={-30} /><Arm d="M3.600-18.800 8-23 9-29" /><Hand x={9.1} y={-30} /></>, { still: true })
      : standing(<><path d="M9.200-15 11 0" stroke="var(--pack)" strokeWidth="1.800" /><Arm d="M3.600-18.600 6.200-14 8.800-14.400" /><Hand x={9.2} y={-14.6} /></>, { pack: true }),
    look: () => standing(<><Arm d="M-3.600-18.600-6-14.400-5.200-10.200" /><Hand x={-5.1} y={-9.4} /><Arm d="M3.600-18.800 9.600-20.500 6.600-25.500" /><Hand x={5.6} y={-26.6} /></>, { pack: true, still: true }),
    wave: () => standing(<><Arm d="M-3.600-18.600-6-14.400-5.200-10.200" /><Hand x={-5.1} y={-9.4} /><g transform="translate(3.600 -18.600)"><g className="waving"><Arm d="M0 0 5.600-3.400 6.400-10" /><Hand x={6.5} y={-11} /></g></g></>, { pack: true, still: true }),
    stretch: () => <g className="sway">{standing(<><Arm d="M-3.600-18.800-8.600-25-3-33" /><Arm d="M3.600-18.800 8.600-25 3-33" /><Hand x={0} y={-34} /></>, { still: true })}</g>,
    coffee: () => standing(<><Arm d="M-3.600-18.600-6-14.400-5.200-10.200" /><Hand x={-5.1} y={-9.4} /><Cup x={9} y={-19} /><Steam x={10.4} y={-21.5} /><Arm d="M3.600-18.600 5.600-13.600 8.400-15.600" /><Hand x={9} y={-16} /></>, { still: true }),
    strong: () => standing(<g className="lift"><path d="M-15-32.500H15" stroke="var(--pack)" strokeWidth="2" /><path d="M-13.500-37v9M13.500-37v9M-17-35.500v6M17-35.500v6" stroke="var(--cup)" strokeWidth="3" /><Arm d="M-3.600-18.800-8.600-24-7.600-31" /><Hand x={-7.6} y={-32.3} /><Arm d="M3.600-18.800 8.600-24 7.600-31" /><Hand x={7.6} y={-32.3} /></g>, { still: true }),
    sit: () => <><Stone /><Sitting season={season} arms={<><Cup x={7} y={-15.500} /><Steam x={8.4} y={-18} /><Arm d="M-.4-15 2-10.500 6.200-12.500" /><Hand x={6.8} y={-12.8} /></>} /></>,
    ill: () => (
      <>
        <Head y={-22} season={season} bare tired />
        <path d="M-13.500 1C-15-12-8-18.500 0-18.500S15-12 13.500 1Z" fill="var(--coat)" stroke="none" />
        <path d="M-13.500 1C-9-2.500-5-2.500 0-1.500S9-.5 13.500 1M-5.500-17.300C-8-12-8.500-7-7.500-2.500M4.500-17.500C8-12 8.500-7 7-1.300" stroke="var(--cup)" strokeWidth="1.600" opacity="0.75" />
        <Cup x={18} y={-6} /><Steam x={19.4} y={-9} />
      </>
    ),
    duty: () => (
      <>
        {lit && <g className="glow" fill="#ffd66b" stroke="none"><circle cx="13" cy="-9" r="21" opacity="0.2" /><circle cx="13" cy="-9" r="11" opacity="0.35" /></g>}
        {standing(<><Arm d="M-3.600-18.600-6-14.400-5.200-10.200" /><Hand x={-5.1} y={-9.4} /><Arm d="M3.600-18.600 8-17.500 12.500-17.500" /><Hand x={13} y={-17.5} />
          <path d="M13-16.500v2.500" stroke="var(--pack)" strokeWidth="1.600" /><rect x="9.500" y="-14" width="7" height="9" rx="2" fill={lit ? "#ffd66b" : "var(--cup)"} stroke="var(--pack)" strokeWidth="1.500" /></>, { still: true })}
      </>
    ),
    fire: () => (
      <>
        {lit && <circle className="glow" cx="20" cy="-7" r="21" fill="#ffb347" opacity="0.25" stroke="none" />}
        <Stone /><Sitting season={season} arms={<><Arm d="M-.6-15 3.500-11.500 9-13" /><Hand x={9.8} y={-13.2} /></>} />
        <path d="M13 2.500l15-4M13-1.500l15 4" stroke="#8d5a4a" strokeWidth="3" />
        <g transform="translate(20.500 0)"><g className="flame" stroke="none">
          <path d="M0-20c2 6 7 8 7 13.500a7 7 0 0 1-14 0c0-4 3-5.500 3-8.500 2 1 3 2 3 4 1-3 2-5 1-9z" fill="#f4502f" /><path d="M0-10c1 3 3 4 3 6a3 3 0 0 1-6 0c0-2 2-3 3-6z" fill="#ffd27a" />
        </g></g>
      </>
    ),
    sleep: () => (
      <>
        <path d="M-21 2.500 0-25 21 2.500Z" fill="var(--coat)" stroke="none" /><path d="M-6 2.500 0-25 9 2.500Z" fill="var(--pack)" stroke="none" />
        <path d="M-21 2.500 0-25 21 2.500M0-25v-3" stroke="var(--cup)" strokeWidth="1.800" /><Zzz />
      </>
    ),
  };
  const kind = up ? "met" : walking ? "walking" : now;
  return (
    <g key={up ? "met" : now} className={`man p-${kind}`} strokeLinecap="round" strokeLinejoin="round" fill="none" transform={turned && now === pose ? "scale(-1 1)" : undefined}>
      {pair && !ALONE.has(now) && <g transform={`translate(${now === "ill" ? -23 : now === "fire" || now === "sit" ? -17 : -15} 0)`}><Companion season={season} up={up} sit={now === "fire" || now === "sit"} /></g>}
      <g className="him">{body[now]()}</g>
    </g>
  );
}
