import { ChevronDown, ChevronUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  CognitiveScript,
  ExperimentPact,
  FieldNote,
  PlusMinusNextEntry,
  ResistanceCheckIn,
} from '../../shared/types/index.ts';

interface TinyCityDioramaProps {
  pacts: ExperimentPact[];
  fieldNotes: FieldNote[];
  cognitiveScripts: CognitiveScript[];
  resistanceLogs: ResistanceCheckIn[];
  plusMinusNext: PlusMinusNextEntry[];
}

type DistrictId = 'observatory' | 'workshop' | 'conservatory' | 'agora';

interface BuildingTier {
  level: number;
  name: string;
  threshold: number;
}

interface DistrictSummary {
  id: DistrictId;
  name: string;
  phase: string;
  principle: string;
  points: number;
  level: number;
  prevThreshold: number;
  nextMilestone: number | null;
  milestoneName: string;
  nextBuildingName: string | null;
  accentHex: string;
  tiers: BuildingTier[];
}

const MAX_DISTRICT_LEVEL = 25;

// Exponential cumulative threshold curve across 25 levels per district (4 × 25 = 100 states).
// Each step grows by ~1.23x: early upgrades happen in 1-3 signals, master monuments require deep consistency.
const EXPONENTIAL_THRESHOLDS: number[] = (() => {
  const arr = [0];
  let total = 0;
  for (let lvl = 1; lvl < MAX_DISTRICT_LEVEL; lvl++) {
    const step = Math.max(1, Math.round(1.4 * Math.pow(1.23, lvl - 1)));
    total += step;
    arr.push(total);
  }
  return arr;
})();

const DISTRICT_BUILDINGS: Record<DistrictId, string[]> = {
  observatory: [
    'Campfire Tent',
    'Trail Cairn',
    'Wooden Lookout',
    'Lantern Terrace',
    'Sketching Pavilion',
    'Sextant Pedestal',
    'Field Journal Hut',
    'Brass Telescope',
    'Weathervane Gable',
    'Retaining Masonry',
    'Clockwork Sundial',
    'Lens Grinding Shed',
    'Copper Dome',
    'Spiral Stair Tower',
    'Archive Wing',
    'Great Refractor',
    'Cartography Bridge',
    'Twin Star Turrets',
    'Telemetry Dish',
    'Aurora Wind Harp',
    'Grand Planetarium',
    'Celestial Rotunda',
    'Meridian Light Beam',
    'Orbital Ring',
    'Astral Citadel',
  ],
  workshop: [
    'Field Sketchpad',
    'Timber Shelter',
    'Anvil Court',
    'Craft Bench',
    'Tool Barn',
    'Canal Waterwheel',
    'Drafting Loft',
    'Copper Kiln',
    'Bellows Bay',
    'Brick Smokestack',
    'Timber Gantry',
    'Clockwork Gearhouse',
    'Riveted Boiler',
    'Apprentice Hall',
    'Brass Flywheel',
    'Kinetic Tower',
    'Overhead Tram',
    'Turbine Spire',
    'Skylit Foundry',
    'Artisan Guildhall',
    'Dynamo Vault',
    'Lattice Boom Crane',
    'Skyforge Truss',
    'Master Foundry',
    'Perpetual Engine',
  ],
  conservatory: [
    'Moss Stones',
    'Herb Planter',
    'Quiet Bench',
    'Tea Pavilion',
    'Koi Basin',
    'Bamboo Grove',
    'Blossom Arch',
    'Seed Glasshouse',
    'Orchard Saplings',
    'Lantern Path',
    'Sun Arbor',
    'Glass Conservatory',
    'Fern Grotto',
    'Copper Cistern',
    'Lotus Terrace',
    'Botanical Atrium',
    'Hanging Terrarium',
    'Wind Chime Belfry',
    'Amber Pagoda',
    'Moonlight Pond',
    'Canopy Skywalk',
    'Solar Prism',
    'Firefly Glade',
    'Aurora Sanctuary',
    'World Tree Crown',
  ],
  agora: [
    'Message Post',
    'Story Pillar',
    'Stone Circle',
    'Wooden Stoa',
    'Courier Kiosk',
    'Marble Plinth',
    'Doric Colonnade',
    'Fountain Plaza',
    'Bell Archway',
    'Scroll Library',
    'Stone Amphitheater',
    'Civic Pediment',
    'Press House',
    'Clock Courtyard',
    'Forum Loggia',
    'Signal Lighthouse',
    'Harbor Beacon',
    'Relay Mast',
    'Council Rotunda',
    'Triumphal Gate',
    'Grand Forum',
    'Beacon Needle',
    'Starlight Bridge',
    'Public Agora',
    'Nexus Citadel',
  ],
};

function computeExponentialLevel(points: number): {
  level: number;
  prevThreshold: number;
  nextMilestone: number | null;
} {
  let level = 1;
  for (let i = 1; i < EXPONENTIAL_THRESHOLDS.length; i++) {
    if (points >= EXPONENTIAL_THRESHOLDS[i]) {
      level = i + 1;
    } else {
      return {
        level,
        prevThreshold: EXPONENTIAL_THRESHOLDS[i - 1],
        nextMilestone: EXPONENTIAL_THRESHOLDS[i],
      };
    }
  }
  return {
    level: MAX_DISTRICT_LEVEL,
    prevThreshold: EXPONENTIAL_THRESHOLDS[MAX_DISTRICT_LEVEL - 1],
    nextMilestone: null,
  };
}

function getCityEra(cityState: number): string {
  if (cityState >= 85) return 'Astral Citadel';
  if (cityState >= 65) return 'Luminescent Metropolis';
  if (cityState >= 45) return 'Clockwork Township';
  if (cityState >= 25) return 'Growing Settlement';
  return 'Frontier Outpost';
}

const SKY_STARS: [number, number, number][] = [
  [36, 22, 1.1],
  [84, 40, 0.9],
  [128, 16, 1.3],
  [174, 34, 0.8],
  [222, 20, 1.0],
  [268, 44, 1.2],
  [316, 18, 0.9],
  [362, 32, 1.4],
  [412, 22, 0.8],
  [458, 42, 1.1],
  [506, 16, 1.0],
  [554, 30, 1.3],
  [602, 20, 0.9],
  [648, 46, 1.0],
  [696, 18, 1.2],
  [744, 34, 0.9],
  [792, 24, 1.4],
  [842, 40, 1.0],
  [62, 62, 0.8],
  [154, 58, 1.1],
  [244, 66, 0.9],
  [338, 54, 1.0],
  [434, 64, 1.2],
  [528, 56, 0.8],
  [624, 62, 1.1],
  [720, 54, 0.9],
  [816, 60, 1.3],
  [104, 78, 0.8],
  [392, 76, 1.0],
  [674, 74, 0.9],
];

export function TinyCityDiorama({
  pacts,
  fieldNotes,
  cognitiveScripts,
  resistanceLogs,
  plusMinusNext,
}: TinyCityDioramaProps) {
  const [selectedId, setSelectedId] = useState<DistrictId>('observatory');
  const [atlasOpen, setAtlasOpen] = useState(false);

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

    const publicShares = plusMinusNext.filter((r) =>
      Boolean(r.learnInPublicSummary)
    ).length;
    const agoraPoints = plusMinusNext.length * 2 + publicShares * 2;

    const specs: {
      id: DistrictId;
      name: string;
      phase: string;
      principle: string;
      points: number;
      accentHex: string;
    }[] = [
      {
        id: 'observatory',
        name: 'Observatory Hill',
        phase: 'Self-Anthropology',
        principle: 'Built by Field Notes & unlearning old cognitive scripts.',
        points: observatoryPoints,
        accentHex: '#38BDF8',
      },
      {
        id: 'workshop',
        name: 'Workshop Quarter',
        phase: 'PACT Cycles',
        principle: 'Built by Pact check-ins, neutral skips, and Growth Loops.',
        points: workshopPoints,
        accentHex: '#34D399',
      },
      {
        id: 'conservatory',
        name: 'Kairos Conservatory',
        phase: 'ACT & Triple-Check',
        principle: 'Built by Head / Heart / Hand checks and energy alignment.',
        points: kairosPoints,
        accentHex: '#FBBF24',
      },
      {
        id: 'agora',
        name: 'Public Agora',
        phase: 'REACT & IMPACT',
        principle: 'Built by Plus-Minus-Next reviews & Learning in Public notes.',
        points: agoraPoints,
        accentHex: '#A78BFA',
      },
    ];

    return specs.map((spec) => {
      const names = DISTRICT_BUILDINGS[spec.id];
      const { level, prevThreshold, nextMilestone } = computeExponentialLevel(
        spec.points
      );
      const tiers: BuildingTier[] = names.map((name, idx) => ({
        level: idx + 1,
        name,
        threshold: EXPONENTIAL_THRESHOLDS[idx],
      }));

      return {
        ...spec,
        level,
        prevThreshold,
        nextMilestone,
        milestoneName: names[level - 1],
        nextBuildingName: level < MAX_DISTRICT_LEVEL ? names[level] : null,
        accentHex: spec.accentHex,
        tiers,
      };
    });
  }, [pacts, fieldNotes, cognitiveScripts, resistanceLogs, plusMinusNext]);

  const totalCityState = districts.reduce((sum, d) => sum + d.level, 0); // 4 .. 100
  const cityEra = getCityEra(totalCityState);
  const selected = districts.find((d) => d.id === selectedId) ?? districts[0];

  const obs = districts[0];
  const wrk = districts[1];
  const kai = districts[2];
  const ago = districts[3];

  const selectedSpan =
    selected.nextMilestone !== null
      ? Math.max(1, selected.nextMilestone - selected.prevThreshold)
      : 1;
  const selectedIntoLevel =
    selected.nextMilestone !== null
      ? Math.max(0, selected.points - selected.prevThreshold)
      : 1;
  const selectedProgressPct =
    selected.nextMilestone !== null
      ? Math.min(100, Math.round((selectedIntoLevel / selectedSpan) * 100))
      : 100;

  return (
    <section className="rounded-xl bg-[#0F1624] border border-white/[0.08] p-4 flex flex-col justify-between gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Evolving Tiny City
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Four curiosity districts evolve through 100 exponential buildings and city states. Zero decay.
          </p>
        </div>

        <div className="font-mono-tabular text-xs text-slate-300 flex items-center gap-2 shrink-0">
          <span className="text-slate-400">{cityEra}</span>
          <span aria-hidden="true">·</span>
          <span className="font-semibold text-slate-100">
            State {totalCityState} / 100
          </span>
        </div>
      </div>

      {/* Interactive 100-State Layered SVG Diorama */}
      <div className="rounded-lg bg-[#090E18] border border-white/[0.07] overflow-hidden">
        <svg
          viewBox="0 0 880 236"
          className="w-full h-[236px] block select-none"
          role="img"
          aria-label="Tiny Experiments 100-state evolving city skyline"
        >
          <defs>
            <linearGradient id="citySkyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor={
                  totalCityState >= 75
                    ? '#0A0D1E'
                    : totalCityState >= 40
                      ? '#080F1D'
                      : '#070B14'
                }
              />
              <stop
                offset="100%"
                stopColor={
                  totalCityState >= 75
                    ? '#1A1C3A'
                    : totalCityState >= 40
                      ? '#132036'
                      : '#101829'
                }
              />
            </linearGradient>
            <linearGradient id="cityGroundGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#162338" />
              <stop offset="100%" stopColor="#0B111C" />
            </linearGradient>
            <linearGradient id="meridianBeamGrad" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="nexusBeamGrad" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="#A78BFA" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#A78BFA" stopOpacity="0" />
            </linearGradient>
          </defs>

          <rect width="880" height="236" fill="url(#citySkyGrad)" />

          {/* Ambient Stars scaling with State 4..100 */}
          {SKY_STARS.map(([cx, cy, r], idx) => {
            const threshold = Math.round(((idx + 1) / SKY_STARS.length) * 88);
            const lit = totalCityState >= threshold;
            return (
              <circle
                key={idx}
                cx={cx}
                cy={cy}
                r={r}
                fill="#E2E8F0"
                opacity={lit ? 0.8 : 0.14}
              />
            );
          })}

          {/* Crescent Moon at State >= 20, Cosmic Aurora Arc at State >= 60 */}
          {totalCityState >= 20 && (
            <g opacity={totalCityState >= 50 ? 0.9 : 0.55}>
              <circle cx="776" cy="42" r="14" fill="#E2E8F0" opacity="0.14" />
              <path
                d="M782 32 A11 11 0 1 0 786 50 A8.5 8.5 0 1 1 782 32 Z"
                fill="#F8FAFC"
                opacity="0.75"
              />
            </g>
          )}
          {totalCityState >= 60 && (
            <path
              d="M60 72 Q260 22 470 58 T840 36"
              fill="none"
              stroke="#34D399"
              strokeWidth={totalCityState >= 85 ? 14 : 8}
              strokeOpacity={totalCityState >= 85 ? 0.1 : 0.06}
              strokeLinecap="round"
            />
          )}

          {/* Distant Mountain Ridge & City Silhouette */}
          <path
            d="M0 176 Q120 144 250 166 T510 156 T730 168 L880 158 L880 236 L0 236 Z"
            fill="#0D1626"
          />
          {totalCityState >= 32 && (
            <g fill="#121E34" opacity="0.8">
              <rect x="198" y="156" width="14" height="36" />
              <rect x="216" y="148" width="10" height="44" />
              <rect x="424" y="152" width="16" height="40" />
              <rect x="642" y="150" width="12" height="42" />
            </g>
          )}

          {/* Foreground Ground & Canal Line */}
          <rect x="0" y="192" width="880" height="44" fill="url(#cityGroundGrad)" />
          <line x1="0" y1="192" x2="880" y2="192" stroke="#334155" strokeOpacity="0.55" />

          {/* Connecting District Bridges / Aqueducts as City grows */}
          {totalCityState >= 16 && (
            <line x1="214" y1="190" x2="236" y2="190" stroke="#475569" strokeWidth="3" />
          )}
          {totalCityState >= 36 && (
            <path d="M428 192 Q440 182 452 192" fill="none" stroke="#64748B" strokeWidth="2.2" />
          )}
          {totalCityState >= 52 && (
            <path d="M644 192 Q656 180 668 192" fill="none" stroke="#818CF8" strokeWidth="2.2" />
          )}

          {/* ==========================================================
              1. OBSERVATORY HILL (Lv 1..25, x: 16..218)
          ========================================================== */}
          <g onClick={() => setSelectedId('observatory')} className="cursor-pointer">
            <rect
              x="18"
              y="192"
              width="198"
              height="6"
              rx="2"
              fill={selectedId === 'observatory' ? '#38BDF8' : '#1E293B'}
              opacity={selectedId === 'observatory' ? 0.9 : 0.55}
            />
            {/* Lv 1: Campfire Tent */}
            <polygon points="32,192 46,172 60,192" fill="#1E3A5F" stroke="#38BDF8" strokeOpacity="0.65" />
            <circle cx="67" cy="189" r="2.6" fill="#FBBF24" opacity="0.85" />
            {/* Lv 2: Trail Cairn */}
            {obs.level >= 2 && (
              <g>
                <rect x="20" y="185" width="9" height="7" rx="2" fill="#334155" />
                <rect x="22" y="180" width="5" height="5" rx="1" fill="#475569" />
              </g>
            )}
            {/* Lv 3: Wooden Lookout */}
            {obs.level >= 3 && (
              <g>
                <line x1="78" y1="176" x2="78" y2="192" stroke="#64748B" strokeWidth="2" />
                <line x1="96" y1="176" x2="96" y2="192" stroke="#64748B" strokeWidth="2" />
                <rect x="74" y="172" width="26" height="5" rx="1" fill="#38BDF8" fillOpacity="0.35" />
              </g>
            )}
            {/* Lv 4: Lantern Terrace */}
            {obs.level >= 4 && (
              <g>
                <rect x="104" y="168" width="66" height="24" rx="2" fill="#17253B" stroke="#38BDF8" strokeOpacity="0.45" />
                <circle cx="112" cy="176" r="2.3" fill="#7DD3FC" />
              </g>
            )}
            {/* Lv 5: Sketching Pavilion */}
            {obs.level >= 5 && (
              <polygon points="102,168 137,156 172,168" fill="#1E3A5F" stroke="#38BDF8" strokeOpacity="0.5" />
            )}
            {/* Lv 6: Sextant Pedestal */}
            {obs.level >= 6 && (
              <g>
                <rect x="176" y="176" width="8" height="16" fill="#1E293B" stroke="#38BDF8" strokeOpacity="0.4" />
                <circle cx="180" cy="173" r="3" fill="#BAE6FD" />
              </g>
            )}
            {/* Lv 7: Field Journal Hut */}
            {obs.level >= 7 && (
              <g>
                <rect x="34" y="150" width="28" height="24" rx="2" fill="#142942" stroke="#38BDF8" strokeOpacity="0.45" />
                <rect x="41" y="157" width="7" height="8" fill="#7DD3FC" opacity="0.8" />
                <rect x="51" y="157" width="6" height="8" fill="#38BDF8" opacity="0.55" />
              </g>
            )}
            {/* Lv 8: Brass Telescope */}
            {obs.level >= 8 && (
              <line x1="86" y1="172" x2="100" y2="156" stroke="#BAE6FD" strokeWidth="2.5" strokeLinecap="round" />
            )}
            {/* Lv 9: Weathervane Gable */}
            {obs.level >= 9 && (
              <g>
                <line x1="48" y1="150" x2="48" y2="138" stroke="#7DD3FC" strokeWidth="1.2" />
                <line x1="43" y1="141" x2="53" y2="141" stroke="#BAE6FD" strokeWidth="1.2" />
              </g>
            )}
            {/* Lv 10: Retaining Masonry */}
            {obs.level >= 10 && (
              <rect x="26" y="188" width="182" height="4" fill="#1E3A5F" stroke="#38BDF8" strokeOpacity="0.35" />
            )}
            {/* Lv 11: Clockwork Sundial */}
            {obs.level >= 11 && (
              <circle cx="122" cy="180" r="5" fill="#0F172A" stroke="#7DD3FC" strokeWidth="1.1" />
            )}
            {/* Lv 12: Lens Grinding Shed */}
            {obs.level >= 12 && (
              <g>
                <rect x="188" y="160" width="22" height="28" rx="1" fill="#162D4C" stroke="#38BDF8" strokeOpacity="0.45" />
                <rect x="193" y="166" width="12" height="7" fill="#E0F2FE" opacity="0.7" />
              </g>
            )}
            {/* Lv 13: Copper Dome */}
            {obs.level >= 13 && (
              <path d="M110 156 A27 27 0 0 1 164 156 Z" fill="#1E3A5F" stroke="#38BDF8" strokeWidth="1.3" />
            )}
            {/* Lv 14: Spiral Stair Tower */}
            {obs.level >= 14 && (
              <g>
                <rect x="64" y="126" width="18" height="46" rx="2" fill="#162D4C" stroke="#38BDF8" strokeOpacity="0.55" />
                <circle cx="73" cy="138" r="2.2" fill="#BAE6FD" />
                <circle cx="73" cy="150" r="2.2" fill="#BAE6FD" />
              </g>
            )}
            {/* Lv 15: Archive Wing */}
            {obs.level >= 15 && (
              <g>
                <rect x="166" y="132" width="26" height="56" rx="2" fill="#172E4E" stroke="#38BDF8" strokeOpacity="0.55" />
                <rect x="172" y="140" width="6" height="9" fill="#BAE6FD" opacity="0.8" />
                <rect x="181" y="140" width="6" height="9" fill="#BAE6FD" opacity="0.8" />
                <rect x="172" y="155" width="15" height="6" fill="#38BDF8" opacity="0.5" />
              </g>
            )}
            {/* Lv 16: Great Refractor */}
            {obs.level >= 16 && (
              <g>
                <line x1="142" y1="133" x2="170" y2="106" stroke="#7DD3FC" strokeWidth="3.5" strokeLinecap="round" />
                <circle cx="172" cy="104" r="3" fill="#E0F2FE" />
              </g>
            )}
            {/* Lv 17: Cartography Bridge */}
            {obs.level >= 17 && (
              <path d="M82 142 Q98 134 114 142" fill="none" stroke="#7DD3FC" strokeWidth="2.2" />
            )}
            {/* Lv 18: Twin Star Turrets */}
            {obs.level >= 18 && (
              <g>
                <polygon points="64,126 73,112 82,126" fill="#38BDF8" fillOpacity="0.5" />
                <polygon points="166,132 179,116 192,132" fill="#38BDF8" fillOpacity="0.5" />
              </g>
            )}
            {/* Lv 19: Telemetry Dish */}
            {obs.level >= 19 && (
              <g>
                <path d="M194 146 Q204 134 214 146" fill="none" stroke="#BAE6FD" strokeWidth="2" />
                <line x1="204" y1="146" x2="204" y2="160" stroke="#7DD3FC" strokeWidth="1.5" />
              </g>
            )}
            {/* Lv 20: Aurora Wind Harp */}
            {obs.level >= 20 && (
              <g>
                <line x1="42" y1="138" x2="42" y2="112" stroke="#38BDF8" strokeWidth="1.4" />
                <line x1="52" y1="138" x2="52" y2="118" stroke="#7DD3FC" strokeWidth="1.2" />
              </g>
            )}
            {/* Lv 21: Grand Planetarium */}
            {obs.level >= 21 && (
              <path d="M98 128 A39 30 0 0 1 176 128 Z" fill="#1D4470" fillOpacity="0.65" stroke="#7DD3FC" strokeWidth="1.2" />
            )}
            {/* Lv 22: Celestial Rotunda */}
            {obs.level >= 22 && (
              <ellipse cx="137" cy="100" rx="22" ry="5" fill="none" stroke="#BAE6FD" strokeWidth="1.3" />
            )}
            {/* Lv 23: Meridian Light Beam */}
            {obs.level >= 23 && (
              <polygon points="131,98 143,98 154,18 120,18" fill="url(#meridianBeamGrad)" />
            )}
            {/* Lv 24: Orbital Ring */}
            {obs.level >= 24 && (
              <ellipse
                cx="137"
                cy="86"
                rx="44"
                ry="10"
                transform="rotate(-10 137 86)"
                fill="none"
                stroke="#38BDF8"
                strokeWidth="1.4"
                strokeDasharray="4 3"
              />
            )}
            {/* Lv 25: Astral Citadel Crown */}
            {obs.level >= 25 && (
              <g>
                <circle cx="137" cy="86" r="6" fill="#E0F2FE" />
                <circle cx="137" cy="86" r="18" fill="#38BDF8" opacity="0.18" />
              </g>
            )}
          </g>

          {/* ==========================================================
              2. WORKSHOP QUARTER (Lv 1..25, x: 232..434)
          ========================================================== */}
          <g onClick={() => setSelectedId('workshop')} className="cursor-pointer">
            <rect
              x="232"
              y="192"
              width="200"
              height="6"
              rx="2"
              fill={selectedId === 'workshop' ? '#34D399' : '#1E293B'}
              opacity={selectedId === 'workshop' ? 0.9 : 0.55}
            />
            {/* Lv 1: Field Sketchpad */}
            <rect x="242" y="182" width="16" height="10" rx="1" fill="#134E4A" stroke="#34D399" strokeOpacity="0.6" />
            {/* Lv 2: Timber Shelter */}
            {wrk.level >= 2 && (
              <polygon points="240,182 250,174 260,182" fill="#1B433E" stroke="#34D399" strokeOpacity="0.5" />
            )}
            {/* Lv 3: Anvil Court */}
            {wrk.level >= 3 && (
              <g>
                <rect x="262" y="186" width="10" height="6" fill="#475569" />
                <circle cx="267" cy="182" r="1.4" fill="#FBBF24" />
              </g>
            )}
            {/* Lv 4: Craft Bench / Main Hall */}
            {wrk.level >= 4 && (
              <rect x="274" y="160" width="66" height="32" rx="2" fill="#132D2B" stroke="#34D399" strokeOpacity="0.45" />
            )}
            {/* Lv 5: Tool Barn Sawtooth Roof */}
            {wrk.level >= 5 && (
              <g>
                <polygon points="274,160 291,148 307,160" fill="#1B433E" stroke="#34D399" strokeOpacity="0.45" />
                <polygon points="307,160 324,148 340,160" fill="#1B433E" stroke="#34D399" strokeOpacity="0.45" />
              </g>
            )}
            {/* Lv 6: Canal Waterwheel */}
            {wrk.level >= 6 && (
              <g>
                <circle cx="266" cy="176" r="9" fill="none" stroke="#6EE7B7" strokeWidth="1.6" />
                <line x1="257" y1="176" x2="275" y2="176" stroke="#34D399" strokeWidth="1" />
                <line x1="266" y1="167" x2="266" y2="185" stroke="#34D399" strokeWidth="1" />
              </g>
            )}
            {/* Lv 7: Drafting Loft */}
            {wrk.level >= 7 && (
              <g>
                <rect x="282" y="168" width="14" height="14" rx="1" fill="#34D399" opacity="0.7" />
                <rect x="302" y="168" width="14" height="14" rx="1" fill="#6EE7B7" opacity="0.7" />
              </g>
            )}
            {/* Lv 8: Copper Kiln */}
            {wrk.level >= 8 && (
              <rect x="344" y="150" width="18" height="42" rx="2" fill="#163834" stroke="#34D399" strokeOpacity="0.5" />
            )}
            {/* Lv 9: Bellows Bay */}
            {wrk.level >= 9 && (
              <rect x="322" y="170" width="10" height="22" fill="#065F46" />
            )}
            {/* Lv 10: Brick Smokestack */}
            {wrk.level >= 10 && (
              <g>
                <rect x="348" y="118" width="10" height="32" fill="#1D4A43" stroke="#34D399" strokeOpacity="0.45" />
                <circle cx="353" cy="108" r="4" fill="#6EE7B7" opacity="0.35" />
                <circle cx="358" cy="99" r="3" fill="#6EE7B7" opacity="0.22" />
              </g>
            )}
            {/* Lv 11: Timber Gantry */}
            {wrk.level >= 11 && (
              <path d="M242 174 L242 140 L276 140" fill="none" stroke="#34D399" strokeWidth="1.6" strokeOpacity="0.65" />
            )}
            {/* Lv 12: Clockwork Gearhouse */}
            {wrk.level >= 12 && (
              <g>
                <circle cx="310" cy="138" r="10" fill="#12302C" stroke="#6EE7B7" strokeWidth="1.5" />
                <circle cx="310" cy="138" r="3.5" fill="#34D399" />
              </g>
            )}
            {/* Lv 13: Riveted Boiler */}
            {wrk.level >= 13 && (
              <rect x="366" y="156" width="20" height="36" rx="8" fill="#153E38" stroke="#34D399" strokeOpacity="0.55" />
            )}
            {/* Lv 14: Apprentice Hall */}
            {wrk.level >= 14 && (
              <g>
                <rect x="242" y="144" width="30" height="30" rx="2" fill="#163834" stroke="#34D399" strokeOpacity="0.45" />
                <rect x="248" y="150" width="6" height="8" fill="#A7F3D0" opacity="0.75" />
                <rect x="259" y="150" width="6" height="8" fill="#A7F3D0" opacity="0.75" />
              </g>
            )}
            {/* Lv 15: Brass Flywheel */}
            {wrk.level >= 15 && (
              <circle cx="376" cy="144" r="9" fill="none" stroke="#FBBF24" strokeWidth="1.5" opacity="0.8" />
            )}
            {/* Lv 16: Kinetic Tower */}
            {wrk.level >= 16 && (
              <g>
                <rect x="390" y="114" width="26" height="78" rx="2" fill="#1A443E" stroke="#34D399" strokeOpacity="0.6" />
                <rect x="397" y="124" width="12" height="10" fill="#6EE7B7" opacity="0.8" />
                <rect x="397" y="142" width="12" height="10" fill="#34D399" opacity="0.65" />
              </g>
            )}
            {/* Lv 17: Overhead Tram */}
            {wrk.level >= 17 && (
              <line x1="252" y1="128" x2="392" y2="128" stroke="#6EE7B7" strokeWidth="1.5" strokeDasharray="5 3" />
            )}
            {/* Lv 18: Turbine Spire */}
            {wrk.level >= 18 && (
              <g>
                <line x1="403" y1="114" x2="403" y2="86" stroke="#6EE7B7" strokeWidth="2" />
                <polygon points="403,86 415,96 403,102" fill="#34D399" opacity="0.75" />
              </g>
            )}
            {/* Lv 19: Skylit Foundry */}
            {wrk.level >= 19 && (
              <rect x="282" y="122" width="48" height="26" rx="2" fill="#1B4A44" stroke="#34D399" strokeOpacity="0.55" />
            )}
            {/* Lv 20: Artisan Guildhall */}
            {wrk.level >= 20 && (
              <polygon points="282,122 306,102 330,122" fill="#115E59" stroke="#6EE7B7" strokeOpacity="0.65" />
            )}
            {/* Lv 21: Dynamo Vault */}
            {wrk.level >= 21 && (
              <circle cx="306" cy="116" r="5" fill="#A7F3D0" />
            )}
            {/* Lv 22: Lattice Boom Crane */}
            {wrk.level >= 22 && (
              <g>
                <line x1="422" y1="192" x2="422" y2="82" stroke="#6EE7B7" strokeWidth="2" />
                <line x1="422" y1="84" x2="386" y2="74" stroke="#34D399" strokeWidth="1.8" />
                <line x1="392" y1="76" x2="392" y2="96" stroke="#A7F3D0" strokeWidth="1" />
              </g>
            )}
            {/* Lv 23: Skyforge Truss */}
            {wrk.level >= 23 && (
              <rect x="330" y="106" width="60" height="8" rx="1" fill="#0F766E" stroke="#6EE7B7" strokeOpacity="0.55" />
            )}
            {/* Lv 24: Master Foundry */}
            {wrk.level >= 24 && (
              <g>
                <rect x="250" y="96" width="22" height="48" rx="2" fill="#115E59" stroke="#6EE7B7" strokeOpacity="0.65" />
                <rect x="256" y="104" width="10" height="10" fill="#A7F3D0" opacity="0.85" />
              </g>
            )}
            {/* Lv 25: Perpetual Engine */}
            {wrk.level >= 25 && (
              <g>
                <circle cx="332" cy="82" r="14" fill="none" stroke="#6EE7B7" strokeWidth="1.6" />
                <circle cx="332" cy="82" r="7" fill="#34D399" opacity="0.65" />
                <circle cx="332" cy="82" r="22" fill="#34D399" opacity="0.12" />
              </g>
            )}
          </g>

          {/* ==========================================================
              3. KAIROS CONSERVATORY (Lv 1..25, x: 448..650)
          ========================================================== */}
          <g onClick={() => setSelectedId('conservatory')} className="cursor-pointer">
            <rect
              x="448"
              y="192"
              width="200"
              height="6"
              rx="2"
              fill={selectedId === 'conservatory' ? '#FBBF24' : '#1E293B'}
              opacity={selectedId === 'conservatory' ? 0.9 : 0.55}
            />
            {/* Lv 1: Moss Stones */}
            <circle cx="464" cy="187" r="5" fill="#059669" opacity="0.85" />
            <circle cx="472" cy="189" r="3.5" fill="#10B981" opacity="0.8" />
            {/* Lv 2: Herb Planter */}
            {kai.level >= 2 && (
              <rect x="480" y="182" width="22" height="10" rx="1" fill="#451A03" stroke="#FBBF24" strokeOpacity="0.45" />
            )}
            {/* Lv 3: Quiet Bench */}
            {kai.level >= 3 && (
              <rect x="508" y="184" width="16" height="5" rx="1" fill="#D97706" opacity="0.7" />
            )}
            {/* Lv 4: Tea Pavilion */}
            {kai.level >= 4 && (
              <g>
                <rect x="596" y="166" width="38" height="26" rx="2" fill="#332914" stroke="#FBBF24" strokeOpacity="0.55" />
                <polygon points="590,166 615,152 640,166" fill="#F59E0B" opacity="0.55" />
              </g>
            )}
            {/* Lv 5: Koi Basin */}
            {kai.level >= 5 && (
              <ellipse cx="488" cy="190" rx="16" ry="3" fill="#38BDF8" opacity="0.5" />
            )}
            {/* Lv 6: Bamboo Grove */}
            {kai.level >= 6 && (
              <g stroke="#34D399" strokeWidth="1.8" opacity="0.8">
                <line x1="458" y1="190" x2="458" y2="158" />
                <line x1="464" y1="190" x2="464" y2="152" />
                <line x1="470" y1="190" x2="470" y2="164" />
              </g>
            )}
            {/* Lv 7: Blossom Arch */}
            {kai.level >= 7 && (
              <path d="M510 192 Q520 170 530 192" fill="none" stroke="#F472B6" strokeWidth="2.2" />
            )}
            {/* Lv 8: Seed Glasshouse */}
            {kai.level >= 8 && (
              <rect x="534" y="156" width="58" height="36" rx="3" fill="#2A2416" stroke="#FBBF24" strokeOpacity="0.5" />
            )}
            {/* Lv 9: Orchard Saplings */}
            {kai.level >= 9 && (
              <g>
                <circle cx="484" cy="166" r="8" fill="#10B981" opacity="0.75" />
                <circle cx="496" cy="170" r="6" fill="#34D399" opacity="0.75" />
              </g>
            )}
            {/* Lv 10: Lantern Path */}
            {kai.level >= 10 && (
              <g>
                <circle cx="514" cy="180" r="2" fill="#FDE68A" />
                <circle cx="606" cy="180" r="2" fill="#FDE68A" />
              </g>
            )}
            {/* Lv 11: Sun Arbor */}
            {kai.level >= 11 && (
              <path d="M534 156 Q563 134 592 156 Z" fill="#3B3117" stroke="#FBBF24" strokeOpacity="0.6" />
            )}
            {/* Lv 12: Glass Conservatory Ribs */}
            {kai.level >= 12 && (
              <g stroke="#FBBF24" strokeOpacity="0.35">
                <line x1="552" y1="145" x2="552" y2="192" />
                <line x1="574" y1="145" x2="574" y2="192" />
              </g>
            )}
            {/* Lv 13: Fern Grotto */}
            {kai.level >= 13 && (
              <g>
                <circle cx="548" cy="176" r="10" fill="#10B981" opacity="0.72" />
                <circle cx="576" cy="174" r="11" fill="#059669" opacity="0.75" />
              </g>
            )}
            {/* Lv 14: Copper Cistern */}
            {kai.level >= 14 && (
              <rect x="636" y="164" width="10" height="28" rx="3" fill="#B45309" stroke="#FBBF24" strokeOpacity="0.5" />
            )}
            {/* Lv 15: Lotus Terrace */}
            {kai.level >= 15 && (
              <rect x="466" y="142" width="52" height="14" rx="2" fill="#2A2416" stroke="#FBBF24" strokeOpacity="0.45" />
            )}
            {/* Lv 16: Botanical Atrium */}
            {kai.level >= 16 && (
              <g>
                <rect x="542" y="114" width="42" height="42" rx="3" fill="#332914" stroke="#FBBF24" strokeOpacity="0.6" />
                <path d="M542 114 Q563 92 584 114 Z" fill="#78350F" stroke="#FCD34D" strokeOpacity="0.65" />
              </g>
            )}
            {/* Lv 17: Hanging Terrarium */}
            {kai.level >= 17 && (
              <g>
                <circle cx="526" cy="136" r="5" fill="#34D399" opacity="0.8" />
                <circle cx="600" cy="136" r="5" fill="#34D399" opacity="0.8" />
              </g>
            )}
            {/* Lv 18: Wind Chime Belfry */}
            {kai.level >= 18 && (
              <g>
                <rect x="480" y="114" width="18" height="28" rx="1" fill="#3B2E16" stroke="#FBBF24" strokeOpacity="0.55" />
                <polygon points="476,114 489,102 502,114" fill="#F59E0B" opacity="0.65" />
              </g>
            )}
            {/* Lv 19: Amber Pagoda */}
            {kai.level >= 19 && (
              <g>
                <rect x="602" y="128" width="26" height="38" rx="2" fill="#332914" stroke="#FBBF24" strokeOpacity="0.55" />
                <polygon points="598,128 615,114 632,128" fill="#F59E0B" opacity="0.6" />
                <polygon points="602,114 615,102 628,114" fill="#FCD34D" opacity="0.6" />
              </g>
            )}
            {/* Lv 20: Moonlight Pond */}
            {kai.level >= 20 && (
              <circle cx="563" cy="132" r="8" fill="#FDE68A" opacity="0.65" />
            )}
            {/* Lv 21: Canopy Skywalk */}
            {kai.level >= 21 && (
              <line x1="496" y1="126" x2="604" y2="126" stroke="#FBBF24" strokeWidth="2" strokeOpacity="0.7" />
            )}
            {/* Lv 22: Solar Prism */}
            {kai.level >= 22 && (
              <polygon points="563,76 571,94 555,94" fill="#FDE68A" opacity="0.88" />
            )}
            {/* Lv 23: Firefly Glade */}
            {kai.level >= 23 && (
              <g fill="#FDE68A">
                <circle cx="476" cy="128" r="1.7" />
                <circle cx="524" cy="108" r="1.7" />
                <circle cx="628" cy="96" r="1.7" />
                <circle cx="596" cy="94" r="1.5" />
              </g>
            )}
            {/* Lv 24: Aurora Sanctuary */}
            {kai.level >= 24 && (
              <circle cx="563" cy="114" r="34" fill="#FBBF24" opacity="0.1" />
            )}
            {/* Lv 25: World Tree Crown */}
            {kai.level >= 25 && (
              <g>
                <ellipse cx="563" cy="70" rx="28" ry="16" fill="#10B981" opacity="0.55" stroke="#6EE7B7" strokeOpacity="0.75" />
                <circle cx="563" cy="68" r="5" fill="#FEF3C7" />
              </g>
            )}
          </g>

          {/* ==========================================================
              4. PUBLIC AGORA (Lv 1..25, x: 664..864)
          ========================================================== */}
          <g onClick={() => setSelectedId('agora')} className="cursor-pointer">
            <rect
              x="664"
              y="192"
              width="198"
              height="6"
              rx="2"
              fill={selectedId === 'agora' ? '#A78BFA' : '#1E293B'}
              opacity={selectedId === 'agora' ? 0.9 : 0.55}
            />
            {/* Lv 1: Message Post */}
            <g>
              <line x1="676" y1="176" x2="676" y2="192" stroke="#C4B5FD" strokeWidth="2" />
              <rect x="671" y="176" width="12" height="7" rx="1" fill="#4C1D95" stroke="#A78BFA" />
            </g>
            {/* Lv 2: Story Pillar */}
            {ago.level >= 2 && (
              <rect x="690" y="178" width="7" height="14" rx="1" fill="#DDD6FE" opacity="0.55" />
            )}
            {/* Lv 3: Stone Circle */}
            {ago.level >= 3 && (
              <path d="M700 192 Q714 182 728 192" fill="none" stroke="#8B5CF6" strokeWidth="2.5" />
            )}
            {/* Lv 4: Wooden Stoa */}
            {ago.level >= 4 && (
              <rect x="732" y="160" width="68" height="32" rx="2" fill="#231D3D" stroke="#A78BFA" strokeOpacity="0.5" />
            )}
            {/* Lv 5: Courier Kiosk */}
            {ago.level >= 5 && (
              <rect x="672" y="162" width="20" height="16" rx="1" fill="#2E2652" stroke="#A78BFA" strokeOpacity="0.5" />
            )}
            {/* Lv 6: Marble Plinth */}
            {ago.level >= 6 && (
              <rect x="724" y="186" width="84" height="6" fill="#4C1D95" opacity="0.7" />
            )}
            {/* Lv 7: Doric Colonnade */}
            {ago.level >= 7 &&
              [738, 751, 764, 777, 790].map((x) => (
                <rect key={x} x={x} y="164" width="5" height="22" rx="1" fill="#DDD6FE" opacity="0.65" />
              ))}
            {/* Lv 8: Fountain Plaza */}
            {ago.level >= 8 && (
              <g>
                <rect x="702" y="180" width="18" height="12" rx="2" fill="#312E81" stroke="#A78BFA" strokeOpacity="0.45" />
                <circle cx="711" cy="176" r="2.5" fill="#93C5FD" />
              </g>
            )}
            {/* Lv 9: Bell Archway */}
            {ago.level >= 9 && (
              <path d="M674 162 Q682 146 690 162" fill="none" stroke="#C4B5FD" strokeWidth="2" />
            )}
            {/* Lv 10: Scroll Library */}
            {ago.level >= 10 && (
              <g>
                <rect x="698" y="146" width="30" height="34" rx="2" fill="#2B234D" stroke="#A78BFA" strokeOpacity="0.5" />
                <rect x="705" y="154" width="6" height="9" fill="#DDD6FE" opacity="0.75" />
                <rect x="715" y="154" width="6" height="9" fill="#DDD6FE" opacity="0.75" />
              </g>
            )}
            {/* Lv 11: Stone Amphitheater */}
            {ago.level >= 11 && (
              <polygon points="732,160 766,142 800,160" fill="#2E2652" stroke="#A78BFA" strokeOpacity="0.6" />
            )}
            {/* Lv 12: Civic Pediment */}
            {ago.level >= 12 && (
              <circle cx="766" cy="153" r="3" fill="#EDE9FE" />
            )}
            {/* Lv 13: Press House */}
            {ago.level >= 13 && (
              <rect x="804" y="152" width="22" height="40" rx="2" fill="#231D3D" stroke="#A78BFA" strokeOpacity="0.5" />
            )}
            {/* Lv 14: Clock Courtyard */}
            {ago.level >= 14 && (
              <g>
                <rect x="676" y="124" width="16" height="38" rx="1" fill="#2B234D" stroke="#A78BFA" strokeOpacity="0.55" />
                <circle cx="684" cy="134" r="4" fill="#EDE9FE" opacity="0.85" />
              </g>
            )}
            {/* Lv 15: Forum Loggia */}
            {ago.level >= 15 && (
              <rect x="740" y="128" width="52" height="14" rx="1" fill="#31275E" stroke="#C4B5FD" strokeOpacity="0.5" />
            )}
            {/* Lv 16: Signal Lighthouse */}
            {ago.level >= 16 && (
              <g>
                <rect x="830" y="102" width="24" height="90" rx="2" fill="#2B234D" stroke="#A78BFA" strokeOpacity="0.65" />
                <circle cx="842" cy="96" r="6" fill="#DDD6FE" />
              </g>
            )}
            {/* Lv 17: Harbor Beacon */}
            {ago.level >= 17 && (
              <polygon points="842,96 738,60 738,118" fill="#A78BFA" opacity="0.13" />
            )}
            {/* Lv 18: Relay Mast */}
            {ago.level >= 18 && (
              <g>
                <line x1="842" y1="90" x2="842" y2="62" stroke="#C4B5FD" strokeWidth="1.8" />
                <circle cx="842" cy="60" r="2.8" fill="#F5F3FF" />
              </g>
            )}
            {/* Lv 19: Council Rotunda */}
            {ago.level >= 19 && (
              <path d="M744 128 A22 20 0 0 1 788 128 Z" fill="#3B2E72" stroke="#C4B5FD" strokeWidth="1.2" />
            )}
            {/* Lv 20: Triumphal Gate */}
            {ago.level >= 20 && (
              <path d="M702 146 L702 128 L724 128 L724 146" fill="none" stroke="#C4B5FD" strokeWidth="2.2" />
            )}
            {/* Lv 21: Grand Forum */}
            {ago.level >= 21 && (
              <rect x="794" y="122" width="28" height="30" rx="2" fill="#332763" stroke="#A78BFA" strokeOpacity="0.55" />
            )}
            {/* Lv 22: Beacon Needle */}
            {ago.level >= 22 && (
              <line x1="766" y1="108" x2="766" y2="82" stroke="#DDD6FE" strokeWidth="1.8" />
            )}
            {/* Lv 23: Starlight Bridge */}
            {ago.level >= 23 && (
              <line x1="684" y1="120" x2="830" y2="120" stroke="#C4B5FD" strokeWidth="1.4" strokeDasharray="4 3" />
            )}
            {/* Lv 24: Public Agora Beam */}
            {ago.level >= 24 && (
              <polygon points="834,60 850,60 862,10 822,10" fill="url(#nexusBeamGrad)" />
            )}
            {/* Lv 25: Nexus Citadel Crown */}
            {ago.level >= 25 && (
              <g>
                <ellipse
                  cx="842"
                  cy="74"
                  rx="24"
                  ry="7"
                  fill="none"
                  stroke="#DDD6FE"
                  strokeWidth="1.3"
                />
                <circle cx="842" cy="60" r="14" fill="#A78BFA" opacity="0.2" />
              </g>
            )}
          </g>
        </svg>
      </div>

      {/* District Selectors (4 × 25 exponential levels) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {districts.map((d) => {
          const active = d.id === selectedId;
          const span =
            d.nextMilestone !== null
              ? Math.max(1, d.nextMilestone - d.prevThreshold)
              : 1;
          const progress =
            d.nextMilestone !== null
              ? Math.min(
                  100,
                  Math.round(
                    (Math.max(0, d.points - d.prevThreshold) / span) * 100
                  )
                )
              : 100;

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
                    className="w-2 h-2 rounded-[2px] shrink-0"
                    style={{ backgroundColor: d.accentHex }}
                  />
                  <span className="truncate">{d.name}</span>
                </span>
                <span className="font-mono-tabular text-[11px] text-slate-300 shrink-0">
                  Lv.{d.level}/25
                </span>
              </div>
              <p className="font-mono-tabular text-[11px] text-slate-400 mt-1 truncate">
                {d.milestoneName}
              </p>
              <div className="mt-2 h-1 rounded-full bg-white/[0.06] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${progress}%`,
                    backgroundColor: d.accentHex,
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>

      {/* Active District Exponential Progress Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.06] text-xs">
        <div className="min-w-0">
          <span className="font-medium text-slate-100">{selected.name}</span>
          <span className="text-slate-600 mx-2">·</span>
          <span className="text-slate-400">{selected.phase}</span>
          <span className="text-slate-600 mx-2">·</span>
          <span className="text-slate-300">{selected.principle}</span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="font-mono-tabular text-slate-300">
            {selected.nextMilestone !== null
              ? `${selected.points} / ${selected.nextMilestone} signals (${selectedProgressPct}% to ${selected.nextBuildingName})`
              : `${selected.points} signals · Max Lv.25`}
          </span>

          <button
            type="button"
            onClick={() => setAtlasOpen((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-[11px] font-medium text-slate-200 transition-colors"
          >
            <span>25 Buildings</span>
            {atlasOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
        </div>
      </div>

      {/* Collapsible 25-Building Exponential Progression Atlas for Selected District */}
      {atlasOpen && (
        <div className="pt-2 border-t border-white/[0.06] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <span>
              {selected.name} · Exponential Architecture Atlas (25 buildings · 100 total across all 4 districts)
            </span>
            <span className="font-mono-tabular">
              Current: {selected.points} signals (Lv.{selected.level})
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
            {selected.tiers.map((tier) => {
              const unlocked = selected.level >= tier.level;
              const isCurrent = selected.level === tier.level;
              return (
                <div
                  key={tier.level}
                  className={`px-2.5 py-1.5 rounded-md border text-[11px] ${
                    isCurrent
                      ? 'bg-[#162033] border-white/[0.25] text-white'
                      : unlocked
                        ? 'bg-[#0B101B] border-white/[0.1] text-slate-200'
                        : 'bg-[#090D16] border-white/[0.05] text-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 font-mono-tabular">
                    <span
                      style={
                        unlocked ? { color: selected.accentHex } : undefined
                      }
                    >
                      Lv.{tier.level}
                    </span>
                    <span>{tier.threshold} sig</span>
                  </div>
                  <p className="truncate font-medium mt-0.5">{tier.name}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
