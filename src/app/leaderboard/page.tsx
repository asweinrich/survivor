'use client';

import { useMemo, useState, useEffect } from 'react';
import { ChevronDownIcon, IdentificationIcon, ArrowPathIcon, NoSymbolIcon, CurrencyDollarIcon, MagnifyingGlassIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { FireIcon, TrophyIcon } from '@heroicons/react/24/solid';

import { useSeason } from '../../context/SeasonContext';
import ContestantProfile from '../components/ContestantProfile';

import type { Contestant, PlayerTribe, RankedPlayerTribe, Tribe } from '@/lib/types';
import { hexToRgba } from '@/lib/utils/color';
import { getStatusBorder } from '@/lib/utils/status';
import { formatVotedOutOrder } from '@/lib/utils/format';
import { rankAndScorePlayerTribes, type ScoredPlayerTribe } from '@/lib/utils/score';
import { useSeasonData } from '@/lib/hooks/useSeasonData';
import TribePickemSummary from '../components/TribePickemSummary';

// You may want to replace this with SWR or your own fetching logic if you want SSR/caching.
async function fetchPickemLeaderboard(season: string) {
  // This endpoint needs to be implemented in your API.
  const res = await fetch(`/api/pickem-leaderboard?season=${season}`);
  if (!res.ok) return [];
  return res.json();
}

// Case-insensitive match against tribe name or player (display) name.
function matchesSearch(item: any, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const tribeName = (item.tribeName || '').toLowerCase();
  const playerName = (item.playerName || '').toLowerCase();
  return tribeName.includes(q) || playerName.includes(q);
}

type PayoutTribe = {
  id: number;
  paid: boolean;
  score?: number;
  pickemPoints?: number;
};

const TRIBE_PRIZES = [308, 220, 172, 135, 111, 86, 74, 62, 37, 25];
const PICKEM_PRIZES = [164, 102, 74, 45, 25];

function buildPayoutMap(tribes: PayoutTribe[], isPickem: boolean) {
  const prizes = isPickem ? PICKEM_PRIZES : TRIBE_PRIZES;
  const eligible = tribes.filter((tribe) => tribe.paid);
  const payouts = new Map<number, { amount: number; place: number }>();

  const getScore = (tribe: PayoutTribe) =>
    isPickem ? tribe.pickemPoints : tribe.score;

  for (let i = 0; i < eligible.length;) {
    let end = i + 1;
    while (end < eligible.length && getScore(eligible[end]) === getScore(eligible[i])) {
      end++;
    }

    if (i < prizes.length) {
      const total = prizes.slice(i, end).reduce((sum, prize) => sum + prize, 0);
      const amount = total / (end - i);

      for (let j = i; j < end; j++) {
        payouts.set(eligible[j].id, { amount, place: i + 1 });
      }
    }

    i = end;
  }

  return payouts;
}

function payoutBarClass(place: number) {
  if (place === 1) return 'bg-yellow-500/90';
  if (place === 2) return 'bg-zinc-400';
  if (place === 3) return 'bg-amber-600/80';
  return 'bg-green-700';
}

function formatPayout(amount: number) {
  const rounded = Math.round(amount * 100) / 100;
  return Number.isInteger(rounded) ? `$${rounded}` : `$${rounded.toFixed(2)}`;
}

export default function Leaderboard() {
  const { season } = useSeason();
  const [expandedTribes, setExpandedTribes] = useState<number[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [focusContestant, setFocusContestant] = useState(0);
  const [helpOpen, setHelpOpen] = useState(false);
  const revealSpoilers = true;
  const [search, setSearch] = useState('');

  
  const [leaderboardType, setLeaderboardType] = useState<'tribe' | 'pickem'>('tribe');
  const [pickemLeaderboard, setPickemLeaderboard] = useState<any[]>([]);
  const [pickemLoading, setPickemLoading] = useState(false);

  const [pickemTribeDetails, setPickemTribeDetails] = useState<any[]>([]);
  const [weekQuestionMatrix, setWeekQuestionMatrix] = useState<{ week: number; numQuestions: number }[]>([]);
  const [pickemTribeLoading, setPickemTribeLoading] = useState(false);

  const { playerTribes, contestants, tribes, loading } = useSeasonData(season);

  const [prevContestants, setPrevContestants] = useState<Contestant[]>([]);

  const CURRENT_WEEK = 13;     
  const ACTIVE_SEASON = '51';    // update this each week as Season 51 progresses

  async function fetchPickemTribeDetails(season: string) {
    const res = await fetch(`/api/pickem-tribe-details?season=${season}`);
    if (!res.ok) return { tribeDetails: [], weekQuestionMatrix: [] };
    return res.json();
  }

  useEffect(() => {
    if (leaderboardType === 'pickem' && Number(season) >= 49) {
      setPickemTribeLoading(true);
      fetchPickemTribeDetails(season)
        .then(({ tribeDetails, weekQuestionMatrix }) => {
          setPickemTribeDetails(tribeDetails ?? []);
          setWeekQuestionMatrix(weekQuestionMatrix ?? []);
        })
        .finally(() => setPickemTribeLoading(false));
    }
  }, [leaderboardType, season]);

  useEffect(() => {
    if (Number(season) < 49 && leaderboardType === 'pickem') {
      setLeaderboardType('tribe');
    }
  }, [season, leaderboardType]);

  useEffect(() => {
  if (CURRENT_WEEK <= 1 || Number(season) < 50) {
    setPrevContestants([]);
    return;
  }
  fetch(`/api/cast/${season}?week=${CURRENT_WEEK - 1}`)
    .then(r => r.json())
    .then(setPrevContestants)
    .catch(() => setPrevContestants([]));
}, [season]);

  // Fetch pickem leaderboard when needed
  useMemo(() => {
    if (leaderboardType === 'pickem' && Number(season) >= 49) {
      setPickemLoading(true);
      fetchPickemLeaderboard(season)
        .then((data) => setPickemLeaderboard(data))
        .finally(() => setPickemLoading(false));
    }
  }, [leaderboardType, season]);



  const contestantMap = useMemo(
    () => contestants.reduce<Record<number, Contestant>>((acc, c) => { acc[c.id] = c; return acc; }, {}),
    [contestants]
  );

  const prevContestantMap = useMemo(
    () => prevContestants.reduce<Record<number, Contestant>>((acc, c) => { acc[c.id] = c; return acc; }, {}),
    [prevContestants]
  );

  const rankedTribes = useMemo(() => {
    return rankAndScorePlayerTribes(playerTribes, season, contestantMap);
  }, [playerTribes, season, contestantMap]) as Array<ScoredPlayerTribe & { rank: number }>;

  const prevRankedTribes = useMemo(() => {
    if (!prevContestants.length) return [];
    return rankAndScorePlayerTribes(playerTribes, season, prevContestantMap) as Array<ScoredPlayerTribe & { rank: number }>;
  }, [playerTribes, season, prevContestantMap, prevContestants]);

  const rankChangeMap = useMemo(() => {
    const map = new Map<number, number>();
    if (!prevRankedTribes.length) return map;
    const prevRankById = new Map(prevRankedTribes.map(t => [t.id, t.rank]));
    for (const tribe of rankedTribes) {
      const prev = prevRankById.get(tribe.id);
      if (prev !== undefined) map.set(tribe.id, prev - tribe.rank);
    }
    return map;
  }, [rankedTribes, prevRankedTribes]);

  const filteredRankedTribes = useMemo(
    () => rankedTribes.filter((t) => matchesSearch(t, search)),
    [rankedTribes, search]
  );

  

  const toggleDropdown = (tribeId: number) =>
    setExpandedTribes((prev) => prev.includes(tribeId) ? prev.filter((id) => id !== tribeId) : [...prev, tribeId]);

  const closeModal = () => { setModalVisible(false); setFocusContestant(0); };
  const activateModal = (id: number) => { setFocusContestant(id); setModalVisible(true); };

  const pickemTribes = useMemo(() => {
    // Build a map for quick lookup of pickem scores by tribe id
    const pickemMap = new Map<number, any>();
    pickemLeaderboard.forEach((t: any) => {
      pickemMap.set(t.id, t);
    });

    // Always show all drafted tribes; attach pickemPoints if available, else 0
    const allTribes = playerTribes.map((tribe: any) => {
      const pickemData = pickemMap.get(tribe.id);
      return {
        ...tribe,
        pickemPoints: pickemData?.pickemPoints ?? 0,
        rank: 0 // We'll set rank below
      };
    });

    // Sort by pickemPoints descending, then assign rank
    allTribes.sort((a, b) => b.pickemPoints - a.pickemPoints);

    // Assign competition ranks
    let currentRank = 1;
    for (let i = 0; i < allTribes.length; i++) {
      if (i > 0 && allTribes[i].pickemPoints === allTribes[i - 1].pickemPoints) {
        allTribes[i].rank = allTribes[i - 1].rank;
      } else {
        allTribes[i].rank = currentRank;
      }
      currentRank = i + 2; // always pushes the "potential" rank forward
    }

    return allTribes;
  }, [playerTribes, pickemLeaderboard]);

  const filteredPickemTribes = useMemo(
    () => pickemTribes.filter((t) => matchesSearch(t, search)),
    [pickemTribes, search]
  );

  // Main leaderboard rendering function (tribe or pickem)
  function renderLeaderboard(data: any[], isPickem: boolean, hasUnfilteredData: boolean) {
    
    if (loading || (isPickem && pickemLoading)) {
      return (
        <div className="flex flex-col justify-center items-center py-10">
          <ArrowPathIcon className="w-10 h-10 animate-spin text-stone-200" />
          <p className="font-lostIsland text-xl lowercase my-4 tracking-wider">Loading...</p>
        </div>
      );
    }

    if (!data.length) {
      if (hasUnfilteredData && search.trim()) {
        return (
          <div className="flex flex-col justify-center items-center py-10 px-4 text-center leading-tight">
            <p className="font-lostIsland text-lg my-2 tracking-wider">No results found for &ldquo;{search.trim()}&rdquo;.</p>
          </div>
        );
      }

      return (
        <div className="flex flex-col justify-center items-center py-10 px-4 text-center leading-tight">
          <p className="font-lostIsland text-lg my-2 tracking-wider">No tribes have been drafted for this season yet.</p>
          <p className="font-lostIsland text-lg my-2 tracking-wider">Tribe rosters will be displayed here once the draft process begins after the first episode airs.</p>
        </div>
      );
    }

    const payoutMap = String(season) === '51'
      ? buildPayoutMap(isPickem ? pickemTribes : rankedTribes, isPickem)
      : new Map<number, { amount: number; place: number }>();

    return data.map((tribe: any) => {
      // For pickem leaderboard, use pickemPoints instead of score
      const score = isPickem ? tribe.pickemPoints : tribe.score;
      const hasWinnerBonus = !isPickem && !!contestantMap[tribe.tribeArray?.[0]]?.soleSurvivor;
      return (
        <div key={tribe.id} className="mb-2 overflow-hidden">
          <div
            key={tribe.id}
            className="rounded-lg border border-stone-700 bg-stone-800"
          >
            <div className="py-2 px-1">
              <div className="flex items-center justify-start" onClick={() => toggleDropdown(tribe.id)}>
                <div className="flex flex-col items-center w-8 font-lostIsland me-1.5">
                  <span className="text-2xl mx-auto leading-none mb-1.5">{tribe.rank}</span>
                  {!isPickem && String(season) === ACTIVE_SEASON && (() => {
                    const change = rankChangeMap.get(tribe.id);
                    if (change === undefined || change === 0) return (
                      <span className="text-stone-600 text-xs font-lostIsland leading-none">—</span>
                    );
                    if (change > 0) return (
                      <span className="text-green-400 text-xs font-lostIsland leading-none tracking-wider">▲{change}</span>
                    );
                    return (
                      <span className="text-red-400 text-xs font-lostIsland leading-none tracking-wider">▼{Math.abs(change)}</span>
                    );
                  })()}
                </div>
                <div className="flex items-center">
                  <div className="w-12 h-12 rounded-full border border-stone-700 flex items-center justify-center text-3xl" style={{ backgroundColor: hexToRgba(tribe.color, 0.95) }}>
                    {tribe.emoji}
                  </div>
                  <div className="ms-3">
                    <div className="flex items-center text-lg font-lostIsland leading-tight">
                      {tribe.tribeName}
                      {!tribe.paid && (
                        <span className="relative inline-flex items-center justify-center w-5 h-5 ms-1.5 mb-0.5 rounded-full bg-red-900">
                          <NoSymbolIcon className="absolute z-20 inset-0 w-full h-full text-red-400" />
                          <CurrencyDollarIcon className="absolute z-10 inset-0 w-full h-full text-red-200" />
                        </span>
                      )}
                    </div>
                    <div className="flex items-center text-stone-400 font-lostIsland leading-tight">
                      {tribe.playerName}
                    </div>
                    {/* Only show winner bonus on standard leaderboard */}
                    {revealSpoilers && hasWinnerBonus && (
                      <div className="lowercase bg-yellow-900 text-yellow-300 text-xs font-lostIsland px-2 py-0.5 -ms-1 rounded-full">
                        Predicted Winner Bonus +{Number(season) >= 50 ? 500 : 200}
                      </div>
                    )}
                                    
                  </div>
                </div>
                <div className="flex items-center ms-auto me-0">
                  <span className="text-2xl font-lostIsland tracking-wide mr-1.5">
                    {score}
                  </span>
                  <ChevronDownIcon className={`w-4 h-4 stroke-3 cursor-pointer ${expandedTribes.includes(tribe.id) ? 'rotate-180' : ''}`} />
                </div>
              </div>

              {/* Expanded dropdown */}
              {expandedTribes.includes(tribe.id) && (
                <div className="px-2 mt-3">
                  {isPickem ? (
                    (() => {
                      const tribeDetails = pickemTribeDetails.find(t => t.id === tribe.id);
                      return (
                        <TribePickemSummary
                          pickemWeeks={tribeDetails?.pickemWeeks ?? []}
                          weekQuestionMatrix={weekQuestionMatrix}
                        />
                      );
                    })()
                  ) : (() => {
                    const ids = tribe.tribeArray;
                    if (!ids?.length) return null;

                    const soleSurvivor = contestants.find((c) => c.id === ids[0]);
                    const rest = ids.slice(1)
                      .map((id: number) => contestants.find((c) => c && c.id === id))
                      .filter((c: Contestant | undefined): c is Contestant => !!c)
                      .sort((a: Contestant, b: Contestant) => (a.inPlay === b.inPlay ? a.name.localeCompare(b.name) : a.inPlay ? -1 : 1));

                    const list = soleSurvivor ? [soleSurvivor, ...rest] : rest;

                    return list.map((contestant: Contestant, idx: number) => {
                      const statusBorder = getStatusBorder(contestant, revealSpoilers);
                      const isSoleSlot = idx === 0;

                      return (
                        <div key={`${tribe.id}-${contestant.id}`} className="flex items-center py-2 border-b border-stone-700">
                          <div className="relative">
                            <img
                              src={`/imgs/${contestant.img}.png`}
                              alt={contestant.name}
                              className={`h-14 w-14 object-cover me-2 border-2 rounded-full p-1 ${statusBorder}`}
                            />
                          </div>
                          <div className="flex-grow">
                            <div className="text-lg font-lostIsland leading-tight ps-0.5">{contestant.name}</div>
                            {isSoleSlot && (
                              <span className="inline-block text-xs tracking-wider font-lostIsland uppercase px-1.5 pt-0.5 rounded-lg bg-yellow-900 text-yellow-300">
                                Predicted Winner
                              </span>
                            )}
                            <div className="flex items-center leading-tight">
                              {revealSpoilers ? (
                                <>
                                  {contestant.inPlay && (
                                    <>
                                      <FireIcon className="h-5 w-5 text-orange-400 me-1" />
                                      <div className="text-stone-300 lowercase font-lostIsland tracking-wider">In Play</div>
                                    </>
                                  )}
                                  {!contestant.inPlay && (
                                    <>
                                      {contestant.voteOutOrder >= 900 ? (
                                        <>
                                          <TrophyIcon
                                            className={`h-5 w-5 me-2 ${
                                              contestant.voteOutOrder === 903 ? 'text-yellow-400'
                                              : contestant.voteOutOrder === 902 ? 'text-zinc-400'
                                              : 'text-amber-600'
                                            }`}
                                          />
                                          <div className="text-stone-200 lowercase font-lostIsland tracking-wider mt-1">
                                            {formatVotedOutOrder(contestant.voteOutOrder)}
                                          </div>
                                        </>
                                      ) : (
                                        <>
                                          <FireIcon className="h-5 w-5 text-white opacity-60 me-1" />
                                          <div className="text-stone-400 lowercase font-lostIsland tracking-wider">
                                            {formatVotedOutOrder(contestant.voteOutOrder)}
                                          </div>
                                        </>
                                      )}
                                    </>
                                  )}
                                </>
                              ) : (
                                <div className="text-stone-400 lowercase font-lostIsland tracking-wider ps-1">Status Hidden</div>
                              )}
                            </div>
                          </div>
                          <div className="text-xl font-lostIsland text-stone-300">
                            {revealSpoilers ? (contestant.points || 0) : '—'}
                          </div>
                          <IdentificationIcon
                            className="w-6 h-6 ms-3 cursor-pointer text-stone-400 hover:text-stone-200"
                            onClick={() => activateModal(contestant.id)}
                          />
                        </div>
                      );
                    });
                  })()}
                </div>
              )}

              
            </div>



          </div>


          {payoutMap.has(tribe.id) && (() => {
            const payout = payoutMap.get(tribe.id)!;

            return (
              <div className={`max-w-[96%] py-0.5 px-3 flex mx-auto justify-between rounded-b-lg text-stone-900 ${payoutBarClass(payout.place)}`}>
                <span className="text-xl leading-tight font-lostIsland tracking-widest">
                  projected payout:
                </span>
                <span className="text-xl font-lostIsland tracking-widest">
                  {formatPayout(payout.amount)}
                </span>
              </div>
            );
          })()}

          
        </div>
      );
    });
  }

  return (
    <div className="min-h-screen bg-stone-900 text-stone-200 p-0">
      <div className="max-w-6xl mx-auto">
        {/* Title + help toggle row */}
        <div className="border-b border-stone-500 font-lostIsland tracking-wider">
          <div className="flex items-center justify-between p-4">
            <h1 className="text-2xl font-bold text-stone-100 font-survivor tracking-wider">
              {leaderboardType === 'tribe' ? 'Tribe Leaderboard' : 'Pick Em Leaderboard'}
            </h1>
            <button
              type="button"
              onClick={() => setHelpOpen((v) => !v)}
              aria-expanded={helpOpen}
              className="flex items-center gap-1.5 text-stone-300 lowercase text-sm shrink-0"
            >
              <span>information</span>
              <ChevronDownIcon
                className={`w-4 h-4 stroke-2 transition-transform ${helpOpen ? 'rotate-180' : ''}`}
              />
            </button>
          </div>

          {helpOpen && (
            <div className="lowercase text-stone-200 px-4 pb-4">
              <p className="font-lostIsland lowercase mb-3 text-stone-300/90 leading-tight">
                {leaderboardType === 'tribe'
                  ? "Click a tribe to expand their lineup and see contestant points."
                  : "Click a tribe to expand their picks and see weekly points."
                }
              </p>
              <p className="font-lostIsland lowercase mb-3 text-stone-300/90 leading-tight">
                {leaderboardType === 'tribe'
                  ? "Rankings are based on total points earned by each tribe."
                  : "Pick Em Rankings are based on total pick em points for each tribe this season."
                }
              </p>
              <p className="font-lostIsland lowercase mb-3 text-stone-300/90 leading-tight">
                {leaderboardType === 'tribe'
                  ? <>Tap the <IdentificationIcon className="inline mx-1.5 w-5 h-5 stroke-2 text-stone-300" /> icon to view detailed contestant stats.</>
                  : <>Make your weekly picks <a href="/pick-em" className="text-blue-400 underline">here</a>.</>
                }
              </p>
              {season === '47' && (
                <p className="mt-3 text-orange-300">
                  Season 47 was scored using a different set of rules than the current season. The three contestants in a tribe represent that tribe's top 3 picks from Season 47.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Season selector removed — now controlled from the site-wide nav */}

        {Number(season) >= 49 && (
          <div className="flex items-center tracking-wider border border-stone-300/20 mt-4 mb-4 w-auto mx-4 rounded-xl text-2xl font-lostIsland lowercase ">
            <button
              className={`w-1/2 p-3 transition-shadow duration-150 rounded-s-xl ${
                leaderboardType === 'tribe'
                  ? 'bg-orange-500/75 text-stone-100 shadow-[0_4px_16px_rgba(234,88,12,0.5)]'
                  : 'bg-stone-800 text-stone-300'
              }`}
              onClick={() => setLeaderboardType('tribe')}
            >
              TRIBES
            </button>
            <button
              className={`w-1/2 p-3 transition-shadow duration-150 rounded-e-xl ${
                leaderboardType === 'pickem'
                  ? 'bg-blue-500/60 text-stone-100 shadow-[0_4px_16px_rgba(37,99,235,0.5)]'
                  : 'bg-stone-800 text-stone-300'
              }`}
              onClick={() => setLeaderboardType('pickem')}
            >
              PICK EM
            </button>
          </div>
        )}

        {/* Search — persists across Tribe / Pick Em tab switches */}
        <div className={`px-4 ${Number(season) < 49 ? 'mt-4' : ''} mb-4`}>
          <div className="flex items-center gap-2 bg-stone-800 border border-stone-700 rounded-lg px-3 py-2">
            <MagnifyingGlassIcon className="w-5 h-5 text-stone-400 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tribe or player name..."
              className="flex-1 min-w-0 bg-transparent outline-none text-stone-100 font-lostIsland tracking-wider placeholder:text-stone-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="text-stone-400 hover:text-stone-200 shrink-0"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        <div className={`flex px-2 text-lg lowercase bg-stone-800 border-b-2 border-stone-700 py-2 mb-3 text-stone-400 font-lostIsland`}>
          <span className="mx-2 w-20">rank</span>
          <span className="mx-2">tribe</span>
          <span className="ms-auto w-16">score</span>
        </div>

        

        <div className="px-2">
          {leaderboardType === 'tribe'
            ? renderLeaderboard(filteredRankedTribes, false, rankedTribes.length > 0)
            : renderLeaderboard(filteredPickemTribes, true, pickemTribes.length > 0)
          }
        </div>

        {modalVisible && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black bg-opacity-50" onClick={closeModal}>
            <div className="w-full max-w-3xl h-[92%] overflow-y-scroll bg-stone-800 rounded-t-xl shadow-lg animate-slide-up relative font-lostIsland" onClick={(e) => e.stopPropagation()}>
              <button className="text-stone-400 hover:text-stone-200 absolute top-3 right-4" onClick={closeModal}>✕</button>
              <ContestantProfile contestantId={focusContestant} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}