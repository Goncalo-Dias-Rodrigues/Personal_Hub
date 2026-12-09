import { useMemo, useState } from 'react';
import type {
  CognitiveScript,
  ExperimentPact,
  FieldNote,
  PlusMinusNextEntry,
  ResistanceCheckIn,
} from '../types/calendar';

interface TinyCityDioramaProps {
  pacts: ExperimentPact[];
  fieldNotes: FieldNote[];
  cognitiveScripts: CognitiveScript[];
  resistanceLogs: ResistanceCheckIn[];
  plusMinusNext: PlusMinusNextEntry[];
}

type DistrictId = 'observatory' | 'workshop' | 'conservatory' | 'agora';

interface DistrictSummary {
  id: DistrictId;
  name: string;
  phase: string;
  principle: string;
  points: number;
  level: number;
  nextMilestone: number | null;
  milestoneName: string;
  accentHex: string;
}

const THRESHOLDS = [0, 2, 6, 14, 28];

function computeLevel(points: number): { level: number; nextMilestone: number | null } {
  let level = 1;
  for (let i = 1; i < THRESHOLDS.length; i++) {
    if (points >= THRESHOLDS[i]) {
      level = i + 1;
    } else {
      return { level, nextMilestone: THRESHOLDS[i] };
    }
  }
  return { level, nextMilestone: null };
}

export function TinyCityDiorama({
  pacts,
  fieldNotes,
  cognitiveScripts,
  resistanceLogs,
  plusMinusNext,
}: TinyCityDioramaProps) {
  const [selectedId, setSelectedId] = useState<DistrictId>('observatory');

  const districts = useMemo<DistrictSummary[]>(() => {
    const observatoryPoints =
      fieldNotes.length +
      cognitiveScripts.reduce((acc, s) => acc + (s.unlearned ? 2 : 1), 0);

    const totalCheckIns = pacts.reduce((acc, p) => acc + p.checkIns.length, 0);
    const completedOrPivoted = pacts.filter(
      (p) => p.status === 'completed' || p.status === 'pivoted'
    ).length;
    const workshopPoints = totalCheckIns + completedOrPivoted * 2 + pacts.length;

    const kairosPoints =
      resistanceLogs.length * 2 +
      pacts.filter((p) => p.kairosMode === 'gentle' || p.kairosMode === 'deep').length;

    const publicShares = plusMinusNext.filter((r) => Boolean(r.learnInPublicSummary)).length;
    const agoraPoints = plusMinusNext.length * 2 + publicShares * 2;

    const obsLvl = computeLevel(observatoryPoints);
    const wrkLvl = computeLevel(workshopPoints);
    const kaiLvl = computeLevel(kairosPoints);
    const agoLvl = computeLevel(agoraPoints);

    const obsNames = ['Campfire Tent', 'Lantern Terrace', 'Brass Observatory', 'Starlight Dome', 'Celestial Meridian'];
    const wrkNames = ['Field Sketchpad', 'Craft Bench', 'Copper Kiln', 'Kinetic Workshop', 'Master Foundry'];
    const kaiNames = ['Moss Courtyard', 'Tea Pavilion', 'Glass Conservatory', 'Botanical Atrium', 'Aurora Sanctuary'];
    const agoNames = ['Message Post', 'Wooden Stoa', 'Stone Amphitheater', 'Signal Lighthouse', 'Public Agora'];

    return [
      {
        id: 'observatory',
        name: 'Observatory Hill',
        phase: 'Self-Anthropology',
        principle: 'Built by Field Notes & unlearning old cognitive scripts.',
        points: observatoryPoints,
        level: obsLvl.level,
        nextMilestone: obsLvl.nextMilestone,
        milestoneName: obsNames[obsLvl.level - 1],
        accentHex: '#38BDF8',
      },
      {
        id: 'workshop',
        name: 'Workshop Quarter',
        phase: 'PACT Cycles',
        principle: 'Built by Pact check-ins, neutral skips, and Growth Loops.',
        points: workshopPoints,
        level: wrkLvl.level,
        nextMilestone: wrkLvl.nextMilestone,
        milestoneName: wrkNames[wrkLvl.level - 1],
        accentHex: '#34D399',
      },
      {
        id: 'conservatory',
        name: 'Kairos Conservatory',
        phase: 'ACT & Triple-Check',
        principle: 'Built by Head / Heart / Hand checks and energy alignment.',
        points: kairosPoints,
        level: kaiLvl.level,
        nextMilestone: kaiLvl.nextMilestone,
        milestoneName: kaiNames[kaiLvl.level - 1],
        accentHex: '#FBBF24',
      },
      {
        id: 'agora',
        name: 'Public Agora',
        phase: 'REACT & IMPACT',
        principle: 'Built by Plus-Minus-Next reviews & Learning in Public notes.',
        points: agoraPoints,
        level: agoLvl.level,
        nextMilestone: agoLvl.nextMilestone,
        milestoneName: agoNames[agoLvl.level - 1],
        accentHex: '#A78BFA',
      },
    ];
  }, [pacts, fieldNotes, cognitiveScripts, resistanceLogs, plusMinusNext]);

  const totalCityLevel = districts.reduce((sum, d) => sum + d.level, 0);
  const selected = districts.find((d) => d.id === selectedId) ?? districts[0];

  const obs = districts[0];
  const wrk = districts[1];
  const kai = districts[2];
  const ago = districts[3];

  return (
    <section className="rounded-xl bg-[#0F1624] border border-white/[0.08] p-4 flex flex-col justify-between gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Evolving Tiny City
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Four curiosity districts expand permanently as you observe, run Pacts, and share lessons. Zero decay.
          </p>
        </div>

        <span className="font-mono-tabular text-xs text-slate-300 shrink-0">
          City Tier {totalCityLevel} / 20
        </span>
      </div>

      {/* Interactive Layered SVG Diorama */}
      <div className="rounded-lg bg-[#090E18] border border-white/[0.07] overflow-hidden">
        <svg
          viewBox="0 0 680 185"
          className="w-full h-[185px] block select-none"
          role="img"
          aria-label="Tiny Experiments evolving city skyline"
        >
          <defs>
            <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#080D17" />
              <stop offset="100%" stopColor="#121C30" />
            </linearGradient>
            <linearGradient id="groundGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#162236" />
              <stop offset="100%" stopColor="#0B111C" />
            </linearGradient>
          </defs>

          <rect width="680" height="185" fill="url(#skyGrad)" />

          {/* Subtle ambient stars proportional to total city level */}
          {[
            [42, 24],
            [118, 18],
            [198, 34],
            [295, 20],
            [388, 28],
            [474, 16],
            [560, 32],
            [635, 22],
            [86, 48],
            [510, 44],
          ].map(([cx, cy], idx) => (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r={idx % 3 === 0 ? 1.4 : 0.9}
              fill="#CBD5E1"
              opacity={idx < totalCityLevel ? 0.75 : 0.18}
            />
          ))}

          {/* Horizon Ridge */}
          <path
            d="M0 144 Q140 124 270 140 T520 136 T680 142 L680 185 L0 185 Z"
            fill="#0F1828"
          />
          <rect x="0" y="148" width="680" height="37" fill="url(#groundGrad)" />
          <line x1="0" y1="148" x2="680" y2="148" stroke="#334155" strokeOpacity="0.45" />

          {/* 1. OBSERVATORY DISTRICT (Left) */}
          <g
            onClick={() => setSelectedId('observatory')}
            className="cursor-pointer"
          >
            <rect
              x="22"
              y="148"
              width="144"
              height="6"
              rx="2"
              fill={selectedId === 'observatory' ? '#38BDF8' : '#1E293B'}
              opacity={selectedId === 'observatory' ? 0.9 : 0.6}
            />
            {/* Base platform & terrace */}
            <rect x="38" y="116" width="84" height="32" rx="3" fill="#17253B" stroke="#38BDF8" strokeOpacity="0.4" />
            <rect x="46" y="124" width="12" height="14" rx="1" fill="#38BDF8" fillOpacity={obs.level >= 2 ? 0.8 : 0.25} />
            <rect x="64" y="124" width="12" height="14" rx="1" fill="#38BDF8" fillOpacity={obs.level >= 2 ? 0.7 : 0.25} />
            {/* Dome (Lv 2+) */}
            {obs.level >= 2 && (
              <path
                d="M52 116 A28 28 0 0 1 108 116 Z"
                fill="#1E3A5F"
                stroke="#38BDF8"
                strokeWidth="1.2"
              />
            )}
            {/* Telescope Spire (Lv 3+) */}
            {obs.level >= 3 && (
              <>
                <line x1="88" y1="90" x2="112" y2="66" stroke="#7DD3FC" strokeWidth="3" strokeLinecap="round" />
                <circle cx="114" cy="64" r="2.5" fill="#E0F2FE" />
              </>
            )}
            {/* Starlight Archive Wing (Lv 4+) */}
            {obs.level >= 4 && (
              <g>
                <rect x="124" y="96" width="30" height="52" rx="2" fill="#162D4C" stroke="#38BDF8" strokeOpacity="0.5" />
                <rect x="131" y="104" width="6" height="8" fill="#BAE6FD" opacity="0.8" />
                <rect x="141" y="104" width="6" height="8" fill="#BAE6FD" opacity="0.8" />
                <rect x="131" y="118" width="16" height="8" fill="#38BDF8" opacity="0.55" />
              </g>
            )}
            {/* Meridian Beacon (Lv 5) */}
            {obs.level >= 5 && (
              <circle cx="80" cy="76" r="14" fill="#38BDF8" opacity="0.14" />
            )}
          </g>

          {/* 2. WORKSHOP QUARTER (Center-Left) */}
          <g
            onClick={() => setSelectedId('workshop')}
            className="cursor-pointer"
          >
            <rect
              x="184"
              y="148"
              width="148"
              height="6"
              rx="2"
              fill={selectedId === 'workshop' ? '#34D399' : '#1E293B'}
              opacity={selectedId === 'workshop' ? 0.9 : 0.6}
            />
            {/* Main Workshop Hall */}
            <rect x="196" y="106" width="76" height="42" rx="2" fill="#132D2B" stroke="#34D399" strokeOpacity="0.45" />
            <polygon points="194,106 213,92 232,106" fill="#1B433E" stroke="#34D399" strokeOpacity="0.4" />
            <polygon points="232,106 251,92 274,106" fill="#1B433E" stroke="#34D399" strokeOpacity="0.4" />
            <rect x="206" y="118" width="14" height="16" rx="1" fill="#34D399" fillOpacity={wrk.level >= 2 ? 0.75 : 0.3} />
            <rect x="228" y="118" width="14" height="16" rx="1" fill="#34D399" fillOpacity={wrk.level >= 3 ? 0.85 : 0.25} />
            <rect x="250" y="118" width="12" height="30" rx="1" fill="#065F46" />
            {/* Kiln Chimney (Lv 3+) */}
            {wrk.level >= 3 && (
              <g>
                <rect x="282" y="84" width="16" height="64" rx="2" fill="#163834" stroke="#34D399" strokeOpacity="0.45" />
                <circle cx="290" cy="74" r="4" fill="#6EE7B7" opacity="0.35" />
                <circle cx="296" cy="65" r="3" fill="#6EE7B7" opacity="0.22" />
              </g>
            )}
            {/* Kinetic Tower (Lv 4+) */}
            {wrk.level >= 4 && (
              <g>
                <rect x="302" y="76" width="22" height="72" rx="2" fill="#1A443E" stroke="#34D399" strokeOpacity="0.55" />
                <circle cx="313" cy="92" r="6" fill="none" stroke="#6EE7B7" strokeWidth="1.5" />
                <rect x="307" y="108" width="12" height="10" fill="#34D399" opacity="0.65" />
              </g>
            )}
          </g>

          {/* 3. KAIROS CONSERVATORY (Center-Right) */}
          <g
            onClick={() => setSelectedId('conservatory')}
            className="cursor-pointer"
          >
            <rect
              x="352"
              y="148"
              width="148"
              height="6"
              rx="2"
              fill={selectedId === 'conservatory' ? '#FBBF24' : '#1E293B'}
              opacity={selectedId === 'conservatory' ? 0.9 : 0.6}
            />
            {/* Glass Greenhouse Base */}
            <rect x="366" y="112" width="88" height="36" rx="3" fill="#2A2416" stroke="#FBBF24" strokeOpacity="0.45" />
            <path d="M366 112 Q410 82 454 112 Z" fill="#3B3117" stroke="#FBBF24" strokeOpacity="0.55" />
            <line x1="395" y1="96" x2="395" y2="148" stroke="#FBBF24" strokeOpacity="0.28" />
            <line x1="425" y1="96" x2="425" y2="148" stroke="#FBBF24" strokeOpacity="0.28" />
            {/* Botanical Canopy inside */}
            <circle cx="384" cy="132" r={kai.level >= 2 ? 10 : 6} fill="#10B981" opacity="0.7" />
            <circle cx="412" cy="128" r={kai.level >= 3 ? 12 : 7} fill="#34D399" opacity="0.75" />
            <circle cx="436" cy="133" r={kai.level >= 2 ? 9 : 5} fill="#059669" opacity="0.7" />
            {/* Tea Pavilion & Spire (Lv 4+) */}
            {kai.level >= 4 && (
              <g>
                <rect x="462" y="92" width="28" height="56" rx="2" fill="#332914" stroke="#FBBF24" strokeOpacity="0.55" />
                <polygon points="458,92 476,74 494,92" fill="#F59E0B" opacity="0.55" />
                <rect x="470" y="102" width="12" height="14" rx="1" fill="#FDE68A" opacity="0.75" />
              </g>
            )}
            {kai.level >= 5 && (
              <circle cx="410" cy="95" r="22" fill="#FBBF24" opacity="0.1" />
            )}
          </g>

          {/* 4. PUBLIC AGORA (Right) */}
          <g
            onClick={() => setSelectedId('agora')}
            className="cursor-pointer"
          >
            <rect
              x="518"
              y="148"
              width="140"
              height="6"
              rx="2"
              fill={selectedId === 'agora' ? '#A78BFA' : '#1E293B'}
              opacity={selectedId === 'agora' ? 0.9 : 0.6}
            />
            {/* Stoa Columns */}
            <rect x="528" y="114" width="84" height="34" rx="2" fill="#231D3D" stroke="#A78BFA" strokeOpacity="0.45" />
            {[536, 552, 568, 584, 598].map((x) => (
              <rect
                key={x}
                x={x}
                y="118"
                width="6"
                height="26"
                rx="1"
                fill="#DDD6FE"
                opacity={ago.level >= 2 ? 0.55 : 0.25}
              />
            ))}
            <polygon points="524,114 570,94 616,114" fill="#2E2652" stroke="#A78BFA" strokeOpacity="0.55" />
            {/* Signal Lighthouse (Lv 3+) */}
            {ago.level >= 3 && (
              <g>
                <rect x="622" y="68" width="22" height="80" rx="2" fill="#2B234D" stroke="#A78BFA" strokeOpacity="0.6" />
                <circle cx="633" cy="64" r="6" fill="#C4B5FD" opacity={ago.level >= 4 ? 0.9 : 0.5} />
                {ago.level >= 4 && (
                  <polygon points="633,64 560,36 560,82" fill="#A78BFA" opacity="0.12" />
                )}
              </g>
            )}
          </g>
        </svg>
      </div>

      {/* District Tabs + Selected District Details */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {districts.map((d) => {
          const active = d.id === selectedId;
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => setSelectedId(d.id)}
              className={`p-2.5 rounded-lg border text-left transition-colors ${
                active
                  ? 'bg-[#162033] border-white/[0.22]'
                  : 'bg-[#0B101B] border-white/[0.07] hover:border-white/[0.15]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-medium text-slate-100 truncate">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: d.accentHex }}
                  />
                  <span className="truncate">{d.name}</span>
                </span>
                <span className="font-mono-tabular text-[11px] text-slate-400 shrink-0">
                  Lv.{d.level}
                </span>
              </div>
              <p className="font-mono-tabular text-[11px] text-slate-400 mt-1 truncate">
                {d.milestoneName}
              </p>
            </button>
          );
        })}
      </div>

      {/* Active District Detail Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.06] text-xs">
        <div className="min-w-0">
          <span className="font-medium text-slate-100">{selected.name}</span>
          <span className="text-slate-600 mx-2">·</span>
          <span className="text-slate-400">{selected.phase}</span>
          <span className="text-slate-600 mx-2">·</span>
          <span className="text-slate-300">{selected.principle}</span>
        </div>

        <div className="font-mono-tabular text-slate-300 shrink-0">
          {selected.nextMilestone !== null
            ? `${selected.points} / ${selected.nextMilestone} signals to Lv.${selected.level + 1}`
            : `${selected.points} signals · Max tier`}
        </div>
      </div>
    </section>
  );
}
