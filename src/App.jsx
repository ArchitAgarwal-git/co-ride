import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useRegisterSW } from 'virtual:pwa-register/react';
import {
    Sun,
    Moon,
    Compass,
    Plus,
    Receipt,
    Users,
    Calendar,
    ChevronLeft,
    ChevronRight,
    Check,
    X,
    Trash2,
    Edit3,
    Settings,
    Download,
    Upload,
    Copy,
    Sparkles,
    ArrowRight,
    Archive,
    RotateCcw,
    SlidersHorizontal,
    History,
    CheckCircle2,
    FileText,
    Zap
} from 'lucide-react';

// ============================================================================
// CONSTANTS & STORAGE HELPERS
// ============================================================================
const STORAGE_KEY = 'coride_state_v1';
const ONBOARDED_KEY = 'coride_onboarded_v1';
const DEMO_MODE_KEY = 'coride_demo_mode';
const INSTALL_DISMISSED_KEY = 'coride_install_dismissed';
const SIMPLIFY_DEBTS_KEY = 'coride_simplify_debts';
const LEGACY_STORAGE_KEYS = ['nothing_carpool_os_v1', 'poolos', 'pool_os', 'poolos_v1', 'pool_os_v1'];

const getDefaultTimeOfDay = () => (new Date().getHours() < 14 ? 'MORNING' : 'EVENING');

const sanitizeAmountInput = (raw) => {
    const cleaned = String(raw || '').replace(/,/g, '').replace(/[^0-9.-]/g, '');
    const isNeg = cleaned.startsWith('-');
    const unsigned = cleaned.replace(/-/g, '');
    const dotIdx = unsigned.indexOf('.');
    let intPart = dotIdx >= 0 ? unsigned.slice(0, dotIdx) : unsigned;
    const decPart = dotIdx >= 0 ? unsigned.slice(dotIdx + 1).replace(/\./g, '').slice(0, 2) : null;
    intPart = intPart.slice(0, 7);
    const body = decPart !== null ? `${intPart}.${decPart}` : intPart;
    return isNeg ? `-${body}` : body;
};

const parseAmountToPaise = (amountStr) => {
    const trimmed = String(amountStr || '').trim();
    if (!trimmed || trimmed.startsWith('-')) return 0;
    if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) return 0;
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num <= 0 || num > 9999999.99) return 0;
    return Math.round(num * 100);
};

const isStandaloneMode = () => {
    if (typeof window === 'undefined') return false;
    return Boolean(
        window.matchMedia?.('(display-mode: standalone)')?.matches ||
        window.navigator?.standalone === true
    );
};

const CURRENCIES = [
    { code: 'INR', symbol: '₹', label: '₹ INR' },
    { code: 'USD', symbol: '$', label: '$ USD' },
    { code: 'EUR', symbol: '€', label: '€ EUR' },
    { code: 'GBP', symbol: '£', label: '£ GBP' },
];
const DEFAULT_CURRENCY = 'INR';
const getCurrencyObj = (code) => CURRENCIES.find((c) => c.code === code) || CURRENCIES[0];
const isValidCurrency = (code) => CURRENCIES.some((c) => c.code === code);

/**
 * One-time startup migration: if legacy poolos / pool_os / prior app keys exist
 * and no coride_ keys exist yet, copy existing trips and crew into coride_ keys.
 */
const migrateLegacyStorage = () => {
    try {
        if (typeof window === 'undefined' || !window.localStorage) return;

        const existingKeys = Object.keys(localStorage);
        if (existingKeys.some((k) => k.startsWith('coride_'))) return;

        let migratedMainPayload = null;
        const migratedFields = {};

        existingKeys.forEach((key) => {
            const lower = key.toLowerCase();
            if (!lower.includes('poolos') && !lower.includes('pool_os')) return;

            const value = localStorage.getItem(key);
            if (value === null) return;

            const targetKey = /^pool_?os$/i.test(key)
                ? STORAGE_KEY
                : /^pool_?os_/i.test(key)
                    ? key.replace(/^pool_?os_/i, 'coride_')
                    : /^pool_?os/i.test(key)
                        ? key.replace(/^pool_?os/i, 'coride_')
                        : `coride_${key.replace(/pool_?os_?/gi, '')}`;

            localStorage.setItem(targetKey, value);

            try {
                const parsed = JSON.parse(value);
                if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && ('trips' in parsed || 'friends' in parsed)) {
                    migratedMainPayload = migratedMainPayload || value;
                } else if (Array.isArray(parsed)) {
                    if (lower.includes('trip')) migratedFields.trips = parsed;
                    else if (lower.includes('friend') || lower.includes('crew')) migratedFields.friends = parsed;
                    else if (lower.includes('settlement')) migratedFields.settlements = parsed;
                    else if (lower.includes('preset')) migratedFields.presets = parsed;
                }
            } catch {
                // Non-JSON legacy value copied verbatim above
            }
        });

        if (!localStorage.getItem(STORAGE_KEY)) {
            if (migratedMainPayload) {
                localStorage.setItem(STORAGE_KEY, migratedMainPayload);
            } else if (Object.keys(migratedFields).length > 0) {
                localStorage.setItem(
                    STORAGE_KEY,
                    JSON.stringify({
                        friends: migratedFields.friends || [],
                        trips: migratedFields.trips || [],
                        settlements: migratedFields.settlements || [],
                        presets: migratedFields.presets || DEFAULT_PRESETS,
                        theme: 'dark',
                        lastPayerId: null,
                        lastRiderIds: [],
                    })
                );
            } else {
                for (const legacyKey of LEGACY_STORAGE_KEYS) {
                    const legacyVal = localStorage.getItem(legacyKey);
                    if (legacyVal) {
                        localStorage.setItem(STORAGE_KEY, legacyVal);
                        break;
                    }
                }
            }
        }
    } catch (e) {
        console.error('Failed to migrate legacy state', e);
    }
};
const DEFAULT_PRESETS = [150, 200, 250, 300];
const QUICK_NOTES = ['Uber Go', 'Fuel', 'Toll', 'Auto', 'Ola Prime', 'Parking'];

const AVATAR_STYLES = [
    { id: 'mono-light', bg: 'bg-zinc-200 text-zinc-950', border: 'border-zinc-300' },
    { id: 'mono-dark', bg: 'bg-zinc-800 text-zinc-100', border: 'border-zinc-700' },
    { id: 'red-accent', bg: 'bg-[#D71921] text-white', border: 'border-[#D71921]' },
    { id: 'slate', bg: 'bg-zinc-700 text-zinc-100', border: 'border-zinc-600' },
    { id: 'steel', bg: 'bg-neutral-300 text-neutral-900', border: 'border-neutral-400' },
];

const uid = () => `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

const todayISO = () => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
};

const parseISODate = (iso) => {
    if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
        return new Date();
    }
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
};

const toISODate = (date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

// Returns Monday 00:00 of the week containing `date`
const getMondayOfWeek = (date) => {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const day = d.getDay(); // 0=Sun, 1=Mon, ...
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    return d;
};

const getWeekKey = (iso) => {
    const monday = getMondayOfWeek(parseISODate(iso));
    const sunday = addDays(monday, 6);
    return `${toISODate(monday)}_${toISODate(sunday)}`;
};

const addDays = (date, days) => {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    d.setDate(d.getDate() + days);
    return d;
};

const MONTHS_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DAYS_SHORT = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

const formatDateHeader = (iso) => {
    const d = parseISODate(iso);
    return `${DAYS_SHORT[d.getDay()]} · ${String(d.getDate()).padStart(2, '0')} ${MONTHS_SHORT[d.getMonth()]}`;
};

const formatShortDate = (date) => {
    return `${String(date.getDate()).padStart(2, '0')} ${MONTHS_SHORT[date.getMonth()]}`;
};

const formatWeekRange = (mondayDate) => {
    const sunday = addDays(mondayDate, 6);
    return `MON ${formatShortDate(mondayDate)} – SUN ${formatShortDate(sunday)}`;
};

// Currency formatting from integer minor units (paise / cents)
const formatMoney = (paise, symbol = '₹', showSign = false) => {
    const absPaise = Math.abs(paise);
    const major = (absPaise / 100).toFixed(2);
    const sign = paise < 0 ? '-' : showSign && paise > 0 ? '+' : '';
    return `${sign}${symbol}${major}`;
};

const formatMoneyCompact = (paise, symbol = '₹') => {
    const absPaise = Math.abs(paise);
    const isWhole = absPaise % 100 === 0;
    const val = isWhole ? String(absPaise / 100) : (absPaise / 100).toFixed(2);
    return `${paise < 0 ? '-' : ''}${symbol}${val}`;
};

const getInitials = (name) => {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '??';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

// ============================================================================
// INTEGER PAISE SPLIT & MIN-TRANSACTIONS SETTLEMENT ENGINE
// ============================================================================
/**
 * Computes per-person Paid, Fair Share, and Net Balance in exact integer paise.
 * Also applies any partial/individual settlement transfers recorded for the period.
 * Guarantees sum(netPaise) === 0.
 */
function calculateBalances(trips, friends, individualSettlements = []) {
    const stats = {};
    const ensure = (id) => {
        if (!stats[id]) {
            stats[id] = { id, paidPaise: 0, sharePaise: 0, netPaise: 0, tripCount: 0 };
        }
    };

    friends.forEach((f) => ensure(f.id));

    trips.forEach((trip) => {
        const amountPaise = Math.round(trip.amountPaise || 0);
        if (amountPaise <= 0 || !trip.riderIds || trip.riderIds.length === 0) return;

        ensure(trip.payerId);
        stats[trip.payerId].paidPaise += amountPaise;
        stats[trip.payerId].netPaise += amountPaise;

        // Deterministic paise distribution across sorted unique rider IDs
        const sortedRiders = [...new Set(trip.riderIds)].sort();
        const count = sortedRiders.length;
        if (count === 0) return;
        const baseShare = Math.floor(amountPaise / count);
        const remainder = amountPaise % count;

        sortedRiders.forEach((riderId, idx) => {
            ensure(riderId);
            const share = baseShare + (idx < remainder ? 1 : 0);
            stats[riderId].sharePaise += share;
            stats[riderId].netPaise -= share;
            stats[riderId].tripCount += 1;
        });
    });

    // Apply individual settlement transfers (fromId paid toId amountPaise)
    individualSettlements.forEach((s) => {
        if (s.type !== 'transfer') return;
        ensure(s.fromId);
        ensure(s.toId);
        stats[s.fromId].netPaise += s.amountPaise;
        stats[s.toId].netPaise -= s.amountPaise;
    });

    return stats;
}

/**
 * Greedy Min-Cash-Flow Debt Simplification
 * Matches largest debtor with largest creditor until all balances are 0.
 */
function simplifyDebts(statsMap) {
    const debtors = [];
    const creditors = [];

    Object.values(statsMap).forEach((s) => {
        if (s.netPaise < 0) debtors.push({ id: s.id, amount: -s.netPaise });
        else if (s.netPaise > 0) creditors.push({ id: s.id, amount: s.netPaise });
    });

    debtors.sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id));
    creditors.sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id));

    const transfers = [];
    let i = 0;
    let j = 0;

    while (i < debtors.length && j < creditors.length) {
        const debtor = debtors[i];
        const creditor = creditors[j];
        const settleAmount = Math.min(debtor.amount, creditor.amount);

        if (settleAmount > 0) {
            transfers.push({
                fromId: debtor.id,
                toId: creditor.id,
                amountPaise: settleAmount,
            });
        }

        debtor.amount -= settleAmount;
        creditor.amount -= settleAmount;

        if (debtor.amount === 0) i++;
        if (creditor.amount === 0) j++;
    }

    return transfers;
}

/**
 * Direct (Pairwise) Settlement Engine in exact integer paise.
 * - Uses the same deterministic remainder distribution across sorted unique riders.
 * - Accumulates directed debts (rider -> payer) without rerouting through third parties.
 * - Deducts partial/individual transfer settlements directly from matching (fromId -> toId)
 *   pairs (netting inversely if over-settled) and nets each unordered pair (A, B) bilaterally.
 */
function calculateDirectTransfers(trips, individualSettlements = []) {
    const pairNet = {};

    const addDirected = (fromId, toId, deltaPaise) => {
        if (!fromId || !toId || fromId === toId || deltaPaise === 0) return;
        const [u, v, sign] = fromId < toId ? [fromId, toId, 1] : [toId, fromId, -1];
        if (!pairNet[u]) pairNet[u] = {};
        pairNet[u][v] = (pairNet[u][v] || 0) + sign * deltaPaise;
    };

    trips.forEach((trip) => {
        const amountPaise = Math.round(trip.amountPaise || 0);
        if (amountPaise <= 0 || !trip.riderIds || trip.riderIds.length === 0) return;

        const sortedRiders = [...new Set(trip.riderIds)].sort();
        const count = sortedRiders.length;
        if (count === 0) return;
        const baseShare = Math.floor(amountPaise / count);
        const remainder = amountPaise % count;

        sortedRiders.forEach((riderId, idx) => {
            if (riderId === trip.payerId) return;
            const share = baseShare + (idx < remainder ? 1 : 0);
            if (share > 0) {
                addDirected(riderId, trip.payerId, share);
            }
        });
    });

    individualSettlements.forEach((s) => {
        if (s.type !== 'transfer') return;
        const settledPaise = Math.round(s.amountPaise || 0);
        if (settledPaise === 0) return;
        addDirected(s.fromId, s.toId, -settledPaise);
    });

    const transfers = [];
    Object.entries(pairNet).forEach(([u, neighbors]) => {
        Object.entries(neighbors).forEach(([v, net]) => {
            if (net > 0) {
                transfers.push({ fromId: u, toId: v, amountPaise: net });
            } else if (net < 0) {
                transfers.push({ fromId: v, toId: u, amountPaise: -net });
            }
        });
    });

    transfers.sort(
        (a, b) =>
            b.amountPaise - a.amountPaise ||
            a.fromId.localeCompare(b.fromId) ||
            a.toId.localeCompare(b.toId)
    );

    return transfers;
}

/**
 * Removes unarchived partial transfer settlements that become orphaned or oversized
 * when underlying trips are edited or deleted.
 */
function pruneOrphanedTransfers(nextTrips, prevSettlements, friendsList) {
    const groups = {};
    prevSettlements.forEach((s) => {
        if (s.type === 'transfer' && !s.archivedWithWeek) {
            const pk = s.periodKey || 'ALL_UNSETTLED';
            if (!groups[pk]) groups[pk] = [];
            groups[pk].push(s);
        }
    });

    const keepIds = new Set();
    Object.entries(groups).forEach(([pk, list]) => {
        const periodUnsettled =
            pk === 'ALL_UNSETTLED'
                ? nextTrips.filter((t) => !t.settled)
                : nextTrips.filter((t) => !t.settled && getWeekKey(t.date) === pk);
        if (periodUnsettled.length === 0) return;

        const rawStats = calculateBalances(periodUnsettled, friendsList, []);
        const rawDirectMap = {};
        calculateDirectTransfers(periodUnsettled, []).forEach((tr) => {
            rawDirectMap[`${tr.fromId}->${tr.toId}`] = tr.amountPaise;
        });

        const usedFrom = {};
        const usedTo = {};
        const usedPair = {};

        list.forEach((s) => {
            if (s.mode === 'direct') {
                const pairKey = `${s.fromId}->${s.toId}`;
                const rawPairDebt = rawDirectMap[pairKey] || 0;
                const nextPairUsed = (usedPair[pairKey] || 0) + s.amountPaise;
                if (rawPairDebt > 0 && nextPairUsed <= rawPairDebt) {
                    usedPair[pairKey] = nextPairUsed;
                    keepIds.add(s.id);
                }
                return;
            }

            const rawFromNet = rawStats[s.fromId]?.netPaise || 0;
            const rawToNet = rawStats[s.toId]?.netPaise || 0;
            const nextFromUsed = (usedFrom[s.fromId] || 0) + s.amountPaise;
            const nextToUsed = (usedTo[s.toId] || 0) + s.amountPaise;

            if (rawFromNet < 0 && rawToNet > 0 && nextFromUsed <= -rawFromNet && nextToUsed <= rawToNet) {
                usedFrom[s.fromId] = nextFromUsed;
                usedTo[s.toId] = nextToUsed;
                keepIds.add(s.id);
            }
        });
    });

    return prevSettlements.filter(
        (s) => s.type !== 'transfer' || s.archivedWithWeek || keepIds.has(s.id)
    );
}

// ============================================================================
// SAMPLE DATA GENERATOR
// ============================================================================
function createSampleData() {
    const monday = getMondayOfWeek(new Date());
    const d0 = toISODate(monday);
    const d1 = toISODate(addDays(monday, 1));
    const d2 = toISODate(addDays(monday, 2));
    const d3 = toISODate(addDays(monday, 3));
    const d4 = toISODate(addDays(monday, 4));

    const friends = [
        { id: 'f_me', name: 'Aarav', initials: 'AA', isMe: true, archived: false, avatarStyle: 'red-accent' },
        { id: 'f_priya', name: 'Priya', initials: 'PR', isMe: false, archived: false, avatarStyle: 'mono-light' },
        { id: 'f_rohan', name: 'Rohan', initials: 'RO', isMe: false, archived: false, avatarStyle: 'mono-dark' },
        { id: 'f_sneha', name: 'Sneha', initials: 'SN', isMe: false, archived: false, avatarStyle: 'slate' },
        { id: 'f_vikram', name: 'Vikram', initials: 'VK', isMe: false, archived: false, avatarStyle: 'steel' },
    ];

    const trips = [
        {
            id: uid(),
            date: d0,
            timeOfDay: 'MORNING',
            amountPaise: 24000,
            payerId: 'f_me',
            riderIds: ['f_me', 'f_priya', 'f_rohan', 'f_sneha'],
            note: 'Uber Go',
            settled: false,
            createdAt: Date.now() - 86400000 * 4,
        },
        {
            id: uid(),
            date: d0,
            timeOfDay: 'EVENING',
            amountPaise: 28000,
            payerId: 'f_priya',
            riderIds: ['f_me', 'f_priya', 'f_rohan', 'f_sneha'],
            note: 'Uber Go · Traffic surge',
            settled: false,
            createdAt: Date.now() - 86400000 * 3.8,
        },
        {
            id: uid(),
            date: d1,
            timeOfDay: 'MORNING',
            amountPaise: 25000,
            payerId: 'f_rohan',
            riderIds: ['f_me', 'f_rohan', 'f_vikram'],
            note: 'Fuel split',
            settled: false,
            createdAt: Date.now() - 86400000 * 3,
        },
        {
            id: uid(),
            date: d1,
            timeOfDay: 'EVENING',
            amountPaise: 22500,
            payerId: 'f_me',
            riderIds: ['f_priya', 'f_rohan', 'f_sneha'], // Payer NOT riding edge case!
            note: 'Booked cab for team',
            settled: false,
            createdAt: Date.now() - 86400000 * 2.8,
        },
        {
            id: uid(),
            date: d2,
            timeOfDay: 'MORNING',
            amountPaise: 30000,
            payerId: 'f_sneha',
            riderIds: ['f_me', 'f_priya', 'f_rohan', 'f_sneha', 'f_vikram'],
            note: 'Uber XL',
            settled: false,
            createdAt: Date.now() - 86400000 * 2,
        },
        {
            id: uid(),
            date: d2,
            timeOfDay: 'EVENING',
            amountPaise: 19500,
            payerId: 'f_vikram',
            riderIds: ['f_me', 'f_priya', 'f_vikram'],
            note: 'Auto + Toll',
            settled: false,
            createdAt: Date.now() - 86400000 * 1.8,
        },
        {
            id: uid(),
            date: d3,
            timeOfDay: 'MORNING',
            amountPaise: 21000,
            payerId: 'f_me',
            riderIds: ['f_me', 'f_priya', 'f_sneha'],
            note: 'Uber Go',
            settled: false,
            createdAt: Date.now() - 86400000 * 1,
        },
        {
            id: uid(),
            date: d4,
            timeOfDay: 'OTHER',
            amountPaise: 16000,
            payerId: 'f_priya',
            riderIds: ['f_me', 'f_priya', 'f_rohan', 'f_vikram'],
            note: 'Team lunch cab',
            settled: false,
            createdAt: Date.now() - 3600000 * 4,
        },
    ];

    return { friends, trips };
}

// ============================================================================
// REUSABLE UI PRIMITIVES
// ============================================================================
const DOT_RUPEE_COORDS = [
    // Row 0 (top bar): cols 0, 1, 2, 3, 4
    [0, 0], [1, 0], [2, 0], [3, 0], [4, 0],
    // Row 1 (upper loop): col 3
    [3, 1],
    // Row 2 (middle bar): cols 0, 1, 2, 3, 4
    [0, 2], [1, 2], [2, 2], [3, 2], [4, 2],
    // Row 3 (lower loop): col 3
    [3, 3],
    // Row 4 (loop base): cols 0, 1, 2
    [0, 4], [1, 4], [2, 4],
    // Row 5 (diagonal): col 1
    [1, 5],
    // Row 6 (diagonal): col 2
    [2, 6],
    // Row 7 (diagonal): col 3
    [3, 7],
];

function CurrencySymbol({ symbol = '₹', variant = 'mono', className = '' }) {
    if (symbol !== '₹' || variant === 'sans') {
        return <span className={className}>{symbol}</span>;
    }

    if (variant === 'dot') {
        return (
            <span className="inline">
                <svg
                    aria-hidden="true"
                    viewBox="0 0 20 32"
                    fill="currentColor"
                    className={`h-[0.74em] w-auto inline-block align-[-0.015em] mr-[0.12em] ${className}`}
                >
                    {DOT_RUPEE_COORDS.map(([col, row]) => (
                        <circle
                            key={`${col}-${row}`}
                            cx={2 + col * 4}
                            cy={2 + row * 4}
                            r={1.72}
                        />
                    ))}
                </svg>
                <span className="sr-only">₹</span>
            </span>
        );
    }

    return (
        <span className="inline">
            <svg
                aria-hidden="true"
                viewBox="0 0 16 22"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="square"
                strokeLinejoin="miter"
                className={`h-[0.76em] w-auto inline-block align-[-0.06em] mr-[0.15em] ${className}`}
            >
                <path d="M2.5 2.5 H13.5" />
                <path d="M2.5 7.5 H13.5" />
                <path d="M6.5 2.5 H9 L11 4.5 V10.5 L9 12.5 H4.2 L11.5 19.5" />
            </svg>
            <span className="sr-only">₹</span>
        </span>
    );
}

function Money({ paise, currency, variant = 'mono', showSign = false, compact = false, className = '' }) {
    const symbol = typeof currency === 'string' ? currency : currency?.symbol || '₹';
    const safePaise = Math.round(paise || 0);
    const absPaise = Math.abs(safePaise);
    const isWhole = compact && absPaise % 100 === 0;
    const numericStr = isWhole ? String(absPaise / 100) : (absPaise / 100).toFixed(2);
    const sign = safePaise < 0 ? '-' : showSign && safePaise > 0 ? '+' : '';

    return (
        <span
            className={`whitespace-nowrap ${variant === 'mono' ? 'tabular-nums' : ''} ${className}`}
        >
            {sign}
            <CurrencySymbol symbol={symbol} variant={variant} />
            {numericStr}
        </span>
    );
}

function Avatar({ friend, size = 'md', isDark }) {
    const styleObj = AVATAR_STYLES.find((s) => s.id === friend?.avatarStyle) || AVATAR_STYLES[0];
    const sizeClass =
        size === 'xs'
            ? 'w-6 h-6 text-[9px]'
            : size === 'sm'
                ? 'w-7 h-7 text-[10px]'
                : size === 'lg'
                    ? 'w-11 h-11 text-sm'
                    : 'w-9 h-9 text-xs';

    return (
        <div
            className={`relative inline-flex items-center justify-center rounded-full font-mono-tech font-bold shrink-0 border ${sizeClass} ${styleObj.bg} ${styleObj.border}`}
        >
            {friend?.initials || '??'}
            {friend?.isMe && (
                <span
                    className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#D71921] ring-2 ${isDark ? 'ring-[#141416]' : 'ring-white'
                        }`}
                />
            )}
        </div>
    );
}

function BottomSheet({ open, onClose, title, subtitle, isDark, children }) {
    useEffect(() => {
        if (!open) return;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open, onClose]);

    return (
        <AnimatePresence>
            {open && (
                <div className="fixed inset-0 z-50 flex items-end justify-center">
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="fixed inset-0 bg-black/65 backdrop-blur-sm"
                    />
                    <motion.div
                        role="dialog"
                        aria-modal="true"
                        aria-label={title}
                        initial={{ y: '100%' }}
                        animate={{ y: 0 }}
                        exit={{ y: '100%' }}
                        transition={{ type: 'spring', damping: 30, stiffness: 340 }}
                        className={`relative z-10 w-full max-w-md max-h-[88dvh] flex flex-col rounded-t-[2rem] border-t border-x overflow-hidden ${isDark
                                ? 'bg-[#141416] border-white/10 text-white'
                                : 'bg-white border-black/10 text-[#0A0A0B]'
                            }`}
                    >
                        {/* Drag Handle */}
                        <div className="flex justify-center pt-3 pb-1">
                            <div
                                className={`w-10 h-1 rounded-full ${isDark ? 'bg-white/20' : 'bg-black/15'}`}
                            />
                        </div>

                        {/* Header */}
                        <div
                            className={`flex items-center justify-between px-5 py-3 border-b ${isDark ? 'border-white/10' : 'border-black/10'
                                }`}
                        >
                            <div>
                                <h2 className="font-dot text-lg tracking-wider uppercase">{title}</h2>
                                {subtitle && (
                                    <p
                                        className={`font-mono-tech text-[11px] mt-0.5 ${isDark ? 'text-zinc-400' : 'text-zinc-600'
                                            }`}
                                    >
                                        {subtitle}
                                    </p>
                                )}
                            </div>
                            <button
                                onClick={onClose}
                                className={`p-2 rounded-full transition-transform active:scale-90 ${isDark ? 'bg-[#1E1E22] text-zinc-300' : 'bg-[#F2F2F0] text-zinc-700'
                                    }`}
                                aria-label="Close modal"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Body */}
                        <div
                            className="overflow-y-auto p-5 space-y-4 custom-scroll"
                            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
                        >
                            {children}
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
}

// ============================================================================
// MAIN APPLICATION
// ============================================================================
export default function App() {
    // Load initial state from localStorage (migrating legacy keys once if present)
    const loadState = () => {
        migrateLegacyStorage();
        let state = {
            friends: [],
            trips: [],
            settlements: [],
            presets: DEFAULT_PRESETS,
            currency: DEFAULT_CURRENCY,
            theme: 'dark',
            lastPayerId: null,
            lastRiderIds: [],
        };
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                state = {
                    friends: Array.isArray(parsed.friends) ? parsed.friends : [],
                    trips: Array.isArray(parsed.trips) ? parsed.trips : [],
                    settlements: Array.isArray(parsed.settlements) ? parsed.settlements : [],
                    presets: Array.isArray(parsed.presets) && parsed.presets.length ? parsed.presets : DEFAULT_PRESETS,
                    currency: isValidCurrency(parsed.currency) ? parsed.currency : DEFAULT_CURRENCY,
                    theme: parsed.theme === 'light' ? 'light' : 'dark',
                    lastPayerId: parsed.lastPayerId || null,
                    lastRiderIds: Array.isArray(parsed.lastRiderIds) ? parsed.lastRiderIds : [],
                };
            }
        } catch (e) {
            console.error('Failed to load state', e);
        }

        let shouldShowOnboarding = false;
        let demoMode = false;
        let simplifyDebts = false;
        try {
            const hasExistingData = state.friends.length > 0 || state.trips.length > 0;
            const alreadyOnboarded = localStorage.getItem(ONBOARDED_KEY) === 'true';
            if (hasExistingData && !alreadyOnboarded) {
                localStorage.setItem(ONBOARDED_KEY, 'true');
            }
            shouldShowOnboarding = !alreadyOnboarded && !hasExistingData;
            demoMode = localStorage.getItem(DEMO_MODE_KEY) === 'true';
            simplifyDebts = localStorage.getItem(SIMPLIFY_DEBTS_KEY) === 'true';
        } catch {
            shouldShowOnboarding = false;
        }

        return { ...state, shouldShowOnboarding, demoMode, simplifyDebts };
    };

    const initial = useMemo(() => loadState(), []);

    const [friends, setFriends] = useState(initial.friends);
    const [trips, setTrips] = useState(initial.trips);
    const [settlements, setSettlements] = useState(initial.settlements);
    const [presets, setPresets] = useState(initial.presets);
    const [currency, setCurrency] = useState(initial.currency);
    const [theme, setTheme] = useState(initial.theme);
    const [lastPayerId, setLastPayerId] = useState(initial.lastPayerId);
    const [lastRiderIds, setLastRiderIds] = useState(initial.lastRiderIds);
    const [demoMode, setDemoMode] = useState(initial.demoMode);
    const [simplifyDebtsEnabled, setSimplifyDebtsEnabled] = useState(initial.simplifyDebts);

    const [activeTab, setActiveTab] = useState('log'); // 'log' | 'feed' | 'weekly' | 'crew'
    const [toast, setToast] = useState(null);

    // Modals
    const [onboardingOpen, setOnboardingOpen] = useState(initial.shouldShowOnboarding);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [editingTrip, setEditingTrip] = useState(null);
    const [receiptOpen, setReceiptOpen] = useState(false);
    const [friendModal, setFriendModal] = useState({ open: false, friend: null });

    // Native PWA Install Prompt
    const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null);
    const [isStandalone, setIsStandalone] = useState(() => isStandaloneMode());
    const [installDismissed, setInstallDismissed] = useState(() => {
        try {
            return localStorage.getItem(INSTALL_DISMISSED_KEY) === 'true';
        } catch {
            return false;
        }
    });

    useEffect(() => {
        if (typeof window === 'undefined') return;

        const mediaQuery = window.matchMedia?.('(display-mode: standalone)');
        const handleDisplayChange = (e) => {
            setIsStandalone(Boolean(e.matches || window.navigator?.standalone === true));
        };
        mediaQuery?.addEventListener?.('change', handleDisplayChange);

        const handleBeforeInstallPrompt = (e) => {
            e.preventDefault();
            setDeferredInstallPrompt(e);
        };

        const handleAppInstalled = () => {
            setDeferredInstallPrompt(null);
            setIsStandalone(true);
        };

        window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
        window.addEventListener('appinstalled', handleAppInstalled);

        return () => {
            mediaQuery?.removeEventListener?.('change', handleDisplayChange);
            window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
            window.removeEventListener('appinstalled', handleAppInstalled);
        };
    }, []);

    // Native PWA Update Detection & One-Tap Reload
    const swUrlRef = useRef('');
    const swRegistrationRef = useRef(null);
    const lastUpdateCheckRef = useRef(0);
    const reloadingRef = useRef(false);
    const checkForUpdatesRef = useRef(() => {});
    const [checkingUpdates, setCheckingUpdates] = useState(false);
    const [updateDismissed, setUpdateDismissed] = useState(false);

    const {
        needRefresh: [needRefresh, setNeedRefresh],
        updateServiceWorker,
    } = useRegisterSW({
        onNeedRefresh() {
            setUpdateDismissed(false);
        },
        onNeedReload() {
            if (reloadingRef.current) return;
            reloadingRef.current = true;
            window.location.reload();
        },
        onRegisteredSW(swUrl, registration) {
            swUrlRef.current = swUrl || '';
            swRegistrationRef.current = registration || null;
        },
        onRegisterError(error) {
            console.error('SW registration error', error);
        },
    });

    const checkForUpdates = async ({ manual = false } = {}) => {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            if (manual) showToast('OFFLINE · CANNOT CHECK UPDATES', 'red');
            return;
        }

        const now = Date.now();
        if (!manual && now - lastUpdateCheckRef.current < 60000) {
            return;
        }

        let registration = swRegistrationRef.current;
        if (!registration && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
            try {
                registration = await navigator.serviceWorker.getRegistration();
                if (registration) swRegistrationRef.current = registration;
            } catch {
                // ignore lookup failure
            }
        }

        if (!registration) {
            if (manual) {
                window.location.reload();
            }
            return;
        }

        lastUpdateCheckRef.current = now;
        if (manual) setCheckingUpdates(true);

        try {
            const targetUrl = swUrlRef.current || '/sw.js';
            try {
                await fetch(targetUrl, {
                    cache: 'no-store',
                    headers: { 'cache-control': 'no-cache' },
                });
            } catch {
                // Proceed to registration.update() even if preflight fetch hits network nuance
            }

            await registration.update();

            if (registration.waiting) {
                setNeedRefresh(true);
            }

            if (manual && !registration.waiting && !registration.installing) {
                showToast('ALREADY ON LATEST VERSION', 'emerald');
            }
        } catch {
            if (manual) {
                showToast('UPDATE CHECK FAILED · TRY AGAIN', 'red');
            }
        } finally {
            if (manual) setCheckingUpdates(false);
        }
    };

    useEffect(() => {
        checkForUpdatesRef.current = checkForUpdates;
    });

    const applyAppUpdate = async () => {
        const triggerReloadOnce = () => {
            if (reloadingRef.current) return;
            reloadingRef.current = true;
            window.location.reload();
        };

        if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
            navigator.serviceWorker.addEventListener('controllerchange', triggerReloadOnce, {
                once: true,
            });
        }

        const fallbackTimer = setTimeout(triggerReloadOnce, 800);

        try {
            await updateServiceWorker(true);
        } catch {
            clearTimeout(fallbackTimer);
            triggerReloadOnce();
        }
    };

    useEffect(() => {
        if (typeof window === 'undefined' || typeof document === 'undefined') return;

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                checkForUpdatesRef.current({ manual: false });
            }
        };

        const handleOnline = () => {
            checkForUpdatesRef.current({ manual: false });
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('online', handleOnline);
        const intervalId = setInterval(() => {
            checkForUpdatesRef.current({ manual: false });
        }, 30 * 60 * 1000);

        return () => {
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('online', handleOnline);
            clearInterval(intervalId);
        };
    }, []);

    const showUpdateBanner = Boolean(needRefresh) && !updateDismissed;
    const showInstallBanner = Boolean(deferredInstallPrompt) && !isStandalone && !installDismissed && !showUpdateBanner;
    const activeBottomPill = showUpdateBanner
        ? {
              key: 'pwa-update-pill',
              label: 'UPDATE READY',
              actionLabel: 'UPDATE',
              onAction: applyAppUpdate,
              onDismiss: () => setUpdateDismissed(true),
              dismissLabel: 'Dismiss update pill',
          }
        : showInstallBanner
          ? {
                key: 'pwa-install-pill',
                label: 'INSTALL CO.RIDE FOR OFFLINE USE',
                actionLabel: 'INSTALL',
                onAction: handleInstallClick,
                onDismiss: handleDismissInstall,
                dismissLabel: 'Dismiss install banner',
            }
          : null;

    const handleInstallClick = async () => {
        if (!deferredInstallPrompt) return;
        const promptEvent = deferredInstallPrompt;
        try {
            await promptEvent.prompt();
            const choice = await promptEvent.userChoice;
            if (choice?.outcome === 'accepted') {
                setDeferredInstallPrompt(null);
                showToast('INSTALLING CO.RIDE', 'emerald');
            } else {
                // Chromium invalidates a BeforeInstallPromptEvent after one prompt() call
                setDeferredInstallPrompt(null);
            }
        } catch {
            setDeferredInstallPrompt(null);
        }
    };

    const handleDismissInstall = () => {
        setInstallDismissed(true);
        try {
            localStorage.setItem(INSTALL_DISMISSED_KEY, 'true');
        } catch {
            // ignore storage errors
        }
    };

    const currencyObj = useMemo(() => getCurrencyObj(currency), [currency]);
    const fmt = (paise, showSign = false) => formatMoney(paise, currencyObj.symbol, showSign);
    const fmtCompact = (paise) => formatMoneyCompact(paise, currencyObj.symbol);

    const markOnboarded = () => {
        try {
            localStorage.setItem(ONBOARDED_KEY, 'true');
        } catch {
            // ignore storage errors
        }
    };

    const setDemoModePersisted = (enabled) => {
        setDemoMode(enabled);
        try {
            localStorage.setItem(DEMO_MODE_KEY, enabled ? 'true' : 'false');
        } catch {
            // ignore storage errors
        }
    };

    // Persist to localStorage
    useEffect(() => {
        try {
            localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify({
                    friends,
                    trips,
                    settlements,
                    presets,
                    currency,
                    theme,
                    lastPayerId,
                    lastRiderIds,
                })
            );
        } catch (e) {
            console.error('Failed to save state', e);
        }
    }, [friends, trips, settlements, presets, currency, theme, lastPayerId, lastRiderIds]);

    useEffect(() => {
        try {
            localStorage.setItem(SIMPLIFY_DEBTS_KEY, simplifyDebtsEnabled ? 'true' : 'false');
        } catch {
            // ignore storage errors
        }
    }, [simplifyDebtsEnabled]);

    const showToast = (text, accent = 'red') => {
        setToast({ id: Date.now(), text, accent });
    };

    useEffect(() => {
        if (!toast) return;
        const t = setTimeout(() => setToast(null), 2600);
        return () => clearTimeout(t);
    }, [toast]);

    const isDark = theme === 'dark';

    // Sync root/body background, color-scheme, and theme-color meta tag with current appearance
    useEffect(() => {
        const bgColor = isDark ? '#0A0A0B' : '#F2F2F0';
        document.documentElement.style.backgroundColor = bgColor;
        document.body.style.backgroundColor = bgColor;
        document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', bgColor);
    }, [isDark]);

    const activeFriends = useMemo(() => friends.filter((f) => !f.archived), [friends]);
    const archivedFriends = useMemo(() => friends.filter((f) => f.archived), [friends]);
    const meFriend = useMemo(
        () => activeFriends.find((f) => f.isMe) || activeFriends[0] || null,
        [activeFriends]
    );

    const friendMap = useMemo(() => {
        const m = {};
        friends.forEach((f) => {
            m[f.id] = f;
        });
        return m;
    }, [friends]);

    // ============================================================================
    // LOG TAB STATE
    // ============================================================================
    const [logTimeOfDay, setLogTimeOfDay] = useState(() => getDefaultTimeOfDay());
    const [logAmountStr, setLogAmountStr] = useState('');
    const [logDate, setLogDate] = useState(todayISO());
    const [logPayerId, setLogPayerId] = useState('');
    const [logRiderIds, setLogRiderIds] = useState([]);
    const [logNote, setLogNote] = useState('');

    const validLastRiderIds = useMemo(
        () => lastRiderIds.filter((id) => activeFriends.some((f) => f.id === id)),
        [lastRiderIds, activeFriends]
    );

    // Keep default payer & riders synced when friends list changes (pruning archived/deleted IDs)
    useEffect(() => {
        if (activeFriends.length === 0) {
            setLogPayerId('');
            setLogRiderIds([]);
            return;
        }
        const activeIdSet = new Set(activeFriends.map((f) => f.id));
        if (!logPayerId || !activeIdSet.has(logPayerId)) {
            const preferred =
                activeFriends.find((f) => f.id === lastPayerId)?.id ||
                meFriend?.id ||
                activeFriends[0].id;
            setLogPayerId(preferred);
        }
        setLogRiderIds((prev) => {
            const pruned = prev.filter((id) => activeIdSet.has(id));
            if (pruned.length > 0) return pruned;
            const validLast = lastRiderIds.filter((id) => activeIdSet.has(id));
            return validLast.length > 0 ? validLast : activeFriends.map((f) => f.id);
        });
    }, [activeFriends, meFriend, lastPayerId]);

    const logAmountPaise = useMemo(() => parseAmountToPaise(logAmountStr), [logAmountStr]);

    const logPerRiderPaise = useMemo(() => {
        if (logAmountPaise <= 0 || logRiderIds.length === 0) return 0;
        return Math.round(logAmountPaise / logRiderIds.length);
    }, [logAmountPaise, logRiderIds.length]);

    const handleLogTrip = () => {
        if (activeFriends.length === 0) {
            showToast('ADD CREW MEMBERS FIRST', 'red');
            setActiveTab('crew');
            return;
        }
        if (logAmountPaise <= 0) {
            showToast('ENTER A VALID FARE AMOUNT', 'red');
            return;
        }
        if (!logPayerId) {
            showToast('SELECT WHO PAID', 'red');
            return;
        }
        if (logRiderIds.length === 0) {
            showToast('SELECT AT LEAST 1 RIDER', 'red');
            return;
        }

        const newTrip = {
            id: uid(),
            date: logDate,
            timeOfDay: logTimeOfDay,
            amountPaise: logAmountPaise,
            payerId: logPayerId,
            riderIds: [...logRiderIds],
            note: logNote.trim(),
            settled: false,
            createdAt: Date.now(),
        };

        setTrips((prev) => [newTrip, ...prev]);
        setLastPayerId(logPayerId);
        setLastRiderIds([...logRiderIds]);
        setLogAmountStr('');
        setLogNote('');

        const shareTxt = fmt(Math.round(logAmountPaise / logRiderIds.length));
        showToast(`LOGGED · ${shareTxt} / RIDER`, 'emerald');
    };

    // ============================================================================
    // FEED TAB STATE
    // ============================================================================
    const [feedRange, setFeedRange] = useState('ALL'); // 'ALL' | 'THIS_WEEK'
    const [feedFriendId, setFeedFriendId] = useState('ALL');

    const currentWeekMonday = useMemo(() => getMondayOfWeek(new Date()), []);
    const currentWeekStartISO = toISODate(currentWeekMonday);
    const currentWeekEndISO = toISODate(addDays(currentWeekMonday, 6));

    const filteredFeedTrips = useMemo(() => {
        return trips
            .filter((t) => {
                if (feedRange === 'THIS_WEEK') {
                    if (t.date < currentWeekStartISO || t.date > currentWeekEndISO) return false;
                }
                if (feedFriendId !== 'ALL') {
                    if (t.payerId !== feedFriendId && !t.riderIds.includes(feedFriendId)) return false;
                }
                return true;
            })
            .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
    }, [trips, feedRange, feedFriendId, currentWeekStartISO, currentWeekEndISO]);

    const groupedFeedTrips = useMemo(() => {
        const groups = [];
        const map = {};
        filteredFeedTrips.forEach((t) => {
            if (!map[t.date]) {
                map[t.date] = { date: t.date, items: [] };
                groups.push(map[t.date]);
            }
            map[t.date].items.push(t);
        });
        return groups;
    }, [filteredFeedTrips]);

    // ============================================================================
    // WEEKLY TAB STATE & CALCULATIONS
    // ============================================================================
    const [selectedMonday, setSelectedMonday] = useState(() => getMondayOfWeek(new Date()));
    const [allUnsettledMode, setAllUnsettledMode] = useState(false);

    const periodStartISO = toISODate(selectedMonday);
    const periodEndISO = toISODate(addDays(selectedMonday, 6));
    const periodKey = allUnsettledMode ? 'ALL_UNSETTLED' : `${periodStartISO}_${periodEndISO}`;

    const periodTrips = useMemo(() => {
        if (allUnsettledMode) {
            return trips.filter((t) => !t.settled);
        }
        return trips.filter((t) => t.date >= periodStartISO && t.date <= periodEndISO);
    }, [trips, allUnsettledMode, periodStartISO, periodEndISO]);

    // Unsettled trips in the current view (used for active balances & transfers)
    const unsettledPeriodTrips = useMemo(
        () => periodTrips.filter((t) => !t.settled),
        [periodTrips]
    );

    // Individual transfer settlements matching this period
    const periodTransferSettlements = useMemo(() => {
        if (unsettledPeriodTrips.length === 0) return [];
        if (allUnsettledMode) {
            return settlements.filter((s) => s.type === 'transfer' && !s.archivedWithWeek);
        }
        return settlements.filter(
            (s) => s.type === 'transfer' && s.periodKey === `${periodStartISO}_${periodEndISO}` && !s.archivedWithWeek
        );
    }, [settlements, unsettledPeriodTrips.length, allUnsettledMode, periodStartISO, periodEndISO]);

    // Settlement log filtered to active period (or all in ALL UNSETTLED mode)
    const periodSettlementLog = useMemo(() => {
        if (allUnsettledMode) return settlements;
        return settlements.filter((s) => !s.periodKey || s.periodKey === periodKey);
    }, [settlements, allUnsettledMode, periodKey]);

    // Active balances for unsettled trips
    const activeStatsMap = useMemo(
        () => calculateBalances(unsettledPeriodTrips, friends, periodTransferSettlements),
        [unsettledPeriodTrips, friends, periodTransferSettlements]
    );

    // Total period stats (including settled trips) for visual spend breakdown
    const totalPeriodStatsMap = useMemo(
        () => calculateBalances(periodTrips, friends, []),
        [periodTrips, friends]
    );

    const activeTransfers = useMemo(
        () =>
            simplifyDebtsEnabled
                ? simplifyDebts(activeStatsMap)
                : calculateDirectTransfers(unsettledPeriodTrips, periodTransferSettlements),
        [simplifyDebtsEnabled, activeStatsMap, unsettledPeriodTrips, periodTransferSettlements]
    );

    const totalPeriodSpendPaise = useMemo(
        () => periodTrips.reduce((sum, t) => sum + (t.amountPaise || 0), 0),
        [periodTrips]
    );

    const spendByTimeOfDay = useMemo(() => {
        const res = { MORNING: 0, EVENING: 0, OTHER: 0 };
        periodTrips.forEach((t) => {
            const key = res[t.timeOfDay] !== undefined ? t.timeOfDay : 'OTHER';
            res[key] += t.amountPaise || 0;
        });
        return res;
    }, [periodTrips]);

    const meToPayPaise = useMemo(() => {
        if (!meFriend) return 0;
        return activeTransfers.reduce(
            (sum, tr) => (tr.fromId === meFriend.id ? sum + tr.amountPaise : sum),
            0
        );
    }, [activeTransfers, meFriend]);

    const meToReceivePaise = useMemo(() => {
        if (!meFriend) return 0;
        return activeTransfers.reduce(
            (sum, tr) => (tr.toId === meFriend.id ? sum + tr.amountPaise : sum),
            0
        );
    }, [activeTransfers, meFriend]);

    const meNetPaise = meToReceivePaise - meToPayPaise;

    const meTransfers = useMemo(() => {
        if (!meFriend) return [];
        return activeTransfers.filter((t) => t.fromId === meFriend.id || t.toId === meFriend.id);
    }, [activeTransfers, meFriend]);

    // Mark single transfer as settled
    const handleSettleTransfer = (transfer) => {
        const newSettlement = {
            id: uid(),
            type: 'transfer',
            mode: simplifyDebtsEnabled ? 'simplified' : 'direct',
            periodKey,
            fromId: transfer.fromId,
            toId: transfer.toId,
            amountPaise: transfer.amountPaise,
            timestamp: Date.now(),
            archivedWithWeek: false,
        };
        const nextPeriodTransfers = [...periodTransferSettlements, newSettlement];
        const remainingTransfers = simplifyDebtsEnabled
            ? simplifyDebts(
                  calculateBalances(unsettledPeriodTrips, friends, nextPeriodTransfers)
              )
            : calculateDirectTransfers(unsettledPeriodTrips, nextPeriodTransfers);

        if (remainingTransfers.length === 0 && unsettledPeriodTrips.length > 0) {
            const tripIds = new Set(unsettledPeriodTrips.map((t) => t.id));
            setTrips((prev) => prev.map((t) => (tripIds.has(t.id) ? { ...t, settled: true } : t)));
            setSettlements((prev) => [
                {
                    id: uid(),
                    type: 'period',
                    periodKey,
                    periodLabel: allUnsettledMode ? 'ALL UNSETTLED' : formatWeekRange(selectedMonday),
                    tripCount: unsettledPeriodTrips.length,
                    totalPaise: unsettledPeriodTrips.reduce((s, t) => s + t.amountPaise, 0),
                    timestamp: Date.now(),
                },
                { ...newSettlement, archivedWithWeek: true },
                ...prev.map((s) =>
                    s.type === 'transfer' && (allUnsettledMode || s.periodKey === periodKey)
                        ? { ...s, archivedWithWeek: true }
                        : s
                ),
            ]);
            showToast(`ALL SETTLED · ${currencyObj.symbol}0.00 DUE`, 'emerald');
            return;
        }

        setSettlements((prev) => [newSettlement, ...prev]);
        const fromName = friendMap[transfer.fromId]?.name || 'Member';
        const toName = friendMap[transfer.toId]?.name || 'Member';
        showToast(`SETTLED · ${fromName} → ${toName}`, 'emerald');
    };

    // Mark entire period as settled
    const handleSettleAllPeriod = () => {
        if (unsettledPeriodTrips.length === 0) return;
        const tripIds = new Set(unsettledPeriodTrips.map((t) => t.id));
        setTrips((prev) =>
            prev.map((t) => (tripIds.has(t.id) ? { ...t, settled: true } : t))
        );
        // Mark any partial transfers for this period as archivedWithWeek so they don't linger
        setSettlements((prev) => [
            {
                id: uid(),
                type: 'period',
                periodKey,
                periodLabel: allUnsettledMode ? 'ALL UNSETTLED' : formatWeekRange(selectedMonday),
                tripCount: unsettledPeriodTrips.length,
                totalPaise: unsettledPeriodTrips.reduce((s, t) => s + t.amountPaise, 0),
                timestamp: Date.now(),
            },
            ...prev.map((s) =>
                s.type === 'transfer' && (allUnsettledMode || s.periodKey === periodKey)
                    ? { ...s, archivedWithWeek: true }
                    : s
            ),
        ]);
        showToast(`PERIOD MARKED SETTLED · ${currencyObj.symbol}0.00 DUE`, 'emerald');
    };

    // ============================================================================
    // SAMPLE DATA & DATA MANAGEMENT
    // ============================================================================
    const handleLoadSampleWeek = () => {
        const sample = createSampleData();
        const sampleRiderIds = ['f_me', 'f_priya', 'f_rohan', 'f_sneha'];
        setFriends(sample.friends);
        setTrips(sample.trips);
        setSettlements([]);
        setLastPayerId('f_me');
        setLastRiderIds(sampleRiderIds);
        setLogPayerId('f_me');
        setLogRiderIds(sampleRiderIds);
        setSelectedMonday(getMondayOfWeek(new Date()));
        setAllUnsettledMode(false);
        markOnboarded();
        setDemoModePersisted(true);
        setOnboardingOpen(false);
        showToast('DEMO WEEK LOADED · 8 TRIPS', 'emerald');
    };

    const handleExitDemoMode = () => {
        setFriends([]);
        setTrips([]);
        setSettlements([]);
        setLastPayerId(null);
        setLastRiderIds([]);
        setLogAmountStr('');
        setLogNote('');
        setEditingTrip(null);
        setReceiptOpen(false);
        markOnboarded();
        setDemoModePersisted(false);
        showToast('DEMO CLEARED · READY FOR YOUR CREW', 'emerald');
    };

    const handleResetAllData = () => {
        setFriends([]);
        setTrips([]);
        setSettlements([]);
        setLastPayerId(null);
        setLastRiderIds([]);
        setLogAmountStr('');
        setLogNote('');
        setDemoModePersisted(false);
        showToast('ALL DATA CLEARED', 'red');
    };

    const handleCompleteOnboarding = ({ meName, crewNames, selectedCurrency }) => {
        const cleanMe = meName.trim();
        if (!cleanMe) return;

        const meProfile = {
            id: uid(),
            name: cleanMe,
            initials: getInitials(cleanMe),
            isMe: true,
            archived: false,
            avatarStyle: 'red-accent',
        };

        const nonRedStyles = AVATAR_STYLES.filter((s) => s.id !== 'red-accent');
        const crewProfiles = crewNames.map((name, idx) => ({
            id: uid(),
            name,
            initials: getInitials(name),
            isMe: false,
            archived: false,
            avatarStyle: nonRedStyles[idx % nonRedStyles.length].id,
        }));

        const allProfiles = [meProfile, ...crewProfiles];
        const allIds = allProfiles.map((f) => f.id);
        setCurrency(isValidCurrency(selectedCurrency) ? selectedCurrency : DEFAULT_CURRENCY);
        setFriends(allProfiles);
        setTrips([]);
        setSettlements([]);
        setLastPayerId(meProfile.id);
        setLastRiderIds(allIds);
        setLogPayerId(meProfile.id);
        setLogRiderIds(allIds);
        setDemoModePersisted(false);
        markOnboarded();
        setOnboardingOpen(false);
        showToast(`CREW READY · ${allProfiles.length} MEMBER${allProfiles.length === 1 ? '' : 'S'}`, 'emerald');
    };

    const handleSkipOnboarding = () => {
        markOnboarded();
        setOnboardingOpen(false);
    };

    // ============================================================================
    // WHATSAPP SUMMARY GENERATOR
    // ============================================================================
    const buildWhatsAppSummary = () => {
        const label = allUnsettledMode ? 'ALL UNSETTLED' : formatWeekRange(selectedMonday);
        const lines = [
            `🚗 *CO.RIDE — CARPOOL SETTLEMENT*`,
            `📅 ${label}`,
            `────────────────────`,
            `Trips: ${periodTrips.length} | Total: ${fmt(totalPeriodSpendPaise)}`,
            ``,
            `*MEMBER SUMMARY*`,
        ];

        const relevantMembers = friends.filter((f) => {
            const st = totalPeriodStatsMap[f.id];
            return st && (st.paidPaise > 0 || st.sharePaise > 0);
        });

        relevantMembers.forEach((f) => {
            const st = activeStatsMap[f.id] || { paidPaise: 0, sharePaise: 0, netPaise: 0 };
            const tot = totalPeriodStatsMap[f.id] || { paidPaise: 0, sharePaise: 0 };
            lines.push(
                `• ${f.name}: Paid ${fmtCompact(tot.paidPaise)} | Share ${fmtCompact(
                    tot.sharePaise
                )} | Net ${fmt(st.netPaise, true)}`
            );
        });

        lines.push(
            ``,
            `*SETTLEMENT TRANSFERS (${simplifyDebtsEnabled ? 'SIMPLIFIED' : 'DIRECT'})*`
        );
        if (activeTransfers.length === 0) {
            lines.push(`✅ All settled up! ${currencyObj.symbol}0.00 remaining.`);
        } else {
            activeTransfers.forEach((tr) => {
                const from = friendMap[tr.fromId]?.name || 'Member';
                const to = friendMap[tr.toId]?.name || 'Member';
                lines.push(`▸ ${from} pays ${to}: *${fmt(tr.amountPaise)}*`);
            });
        }

        return lines.join('\n');
    };

    const copyTextToClipboard = async (text, toastMsg) => {
        try {
            await navigator.clipboard.writeText(text);
            showToast(toastMsg, 'emerald');
        } catch {
            // Fallback
            const ta = document.createElement('textarea');
            ta.value = text;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
            showToast(toastMsg, 'emerald');
        }
    };

    // ============================================================================
    // RENDER
    // ============================================================================
    return (
        <div
            className={`min-h-dvh w-full transition-colors duration-300 font-sans-ui selection:bg-[#D71921] selection:text-white ${isDark ? 'bg-[#050506] text-white' : 'bg-[#E5E5E1] text-[#0A0A0B]'
                }`}
        >
            {/* Nothing OS Styles (Google Fonts loaded via index.html) */}
            <style>{`
        .font-dot {
          font-family: 'Doto', 'DotGothic16', 'Inter', sans-serif;
        }
        .font-mono-tech {
          font-family: 'Space Mono', 'Inter', ui-monospace, -apple-system, BlinkMacSystemFont, monospace;
          font-variant-numeric: tabular-nums;
        }
        .font-sans-ui {
          font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        }
        .dot-matrix-dark {
          background-image: radial-gradient(rgba(255, 255, 255, 0.14) 1px, transparent 1px);
          background-size: 14px 14px;
        }
        .dot-matrix-light {
          background-image: radial-gradient(rgba(10, 10, 11, 0.13) 1px, transparent 1px);
          background-size: 14px 14px;
        }
        .custom-scroll::-webkit-scrollbar {
          width: 4px;
          height: 4px;
        }
        .custom-scroll::-webkit-scrollbar-thumb {
          background: rgba(161, 161, 170, 0.25);
          border-radius: 999px;
        }
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>

            {/* Mobile-First Industrial Frame */}
            <div
                className={`relative max-w-md mx-auto min-h-dvh flex flex-col overflow-x-clip sm:border-x transition-colors duration-300 ${isDark
                        ? 'bg-[#0A0A0B] sm:border-white/10 shadow-[0_0_80px_rgba(0,0,0,0.9)]'
                        : 'bg-[#F2F2F0] sm:border-black/10 shadow-[0_0_60px_rgba(0,0,0,0.08)]'
                    }`}
            >
                {/* Top Toast Notification */}
                <AnimatePresence>
                    {toast && (
                        <motion.div
                            key={toast.id}
                            initial={{ opacity: 0, y: -24, scale: 0.94 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -16, scale: 0.94 }}
                            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                            style={{ top: 'calc(env(safe-area-inset-top, 0px) + 16px)' }}
                            className="fixed left-1/2 -translate-x-1/2 z-[60] w-max max-w-[90vw]"
                        >
                            <div
                                className={`flex items-center gap-2.5 px-4 py-2 rounded-full border backdrop-blur-xl shadow-xl font-mono-tech text-[11px] tracking-wider uppercase ${isDark
                                        ? 'bg-[#141416]/90 border-white/15 text-white'
                                        : 'bg-white/95 border-black/15 text-[#0A0A0B]'
                                    }`}
                            >
                                <span
                                    className={`w-2 h-2 rounded-full ${toast.accent === 'emerald' ? 'bg-[#10B981]' : 'bg-[#D71921]'
                                        }`}
                                />
                                <span>{toast.text}</span>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* App Header */}
                <header
                    style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 12px)' }}
                    className={`sticky top-0 z-30 flex items-center justify-between px-5 pb-3 backdrop-blur-xl border-b ${isDark
                            ? 'bg-[#0A0A0B]/85 border-white/10'
                            : 'bg-[#F2F2F0]/85 border-black/10'
                        }`}
                >
                    <div className="flex items-center gap-2.5">
                        <div className="w-2.5 h-2.5 rounded-full bg-[#D71921] animate-pulse" />
                        <div>
                            <h1 className="font-dot text-xl font-bold tracking-[0.14em] leading-none">
                                CO<span className="text-[#D71921]">.</span>RIDE
                            </h1>
                            <p
                                className={`font-mono-tech text-[9px] tracking-[0.18em] uppercase mt-0.5 ${isDark ? 'text-zinc-400' : 'text-zinc-600'
                                    }`}
                            >
                                CARPOOL LEDGER
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => setTheme(isDark ? 'light' : 'dark')}
                            className={`p-2.5 rounded-full border transition-transform active:scale-90 ${isDark
                                    ? 'bg-[#141416] border-white/10 text-zinc-300 hover:text-white'
                                    : 'bg-white border-black/10 text-zinc-700 hover:text-black'
                                }`}
                            aria-label="Toggle theme"
                        >
                            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                        </button>
                        <button
                            onClick={() => setSettingsOpen(true)}
                            className={`p-2.5 rounded-full border transition-transform active:scale-90 ${isDark
                                    ? 'bg-[#141416] border-white/10 text-zinc-300 hover:text-white'
                                    : 'bg-white border-black/10 text-zinc-700 hover:text-black'
                                }`}
                            aria-label="Open settings"
                        >
                            <Settings className="w-4 h-4" />
                        </button>
                    </div>
                </header>

                {/* Main Content Area */}
                <main
                    className="flex-1 px-4 pt-4"
                    style={{
                        paddingBottom: activeBottomPill
                            ? 'calc(env(safe-area-inset-bottom, 0px) + 156px)'
                            : 'calc(env(safe-area-inset-bottom, 0px) + 112px)',
                    }}
                >
                    <AnimatePresence>
                        {demoMode && (
                            <motion.div
                                initial={{ opacity: 0, y: -12, scale: 0.96 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -12, scale: 0.96 }}
                                transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                                style={{ top: 'calc(env(safe-area-inset-top, 0px) + 68px)' }}
                                className="sticky z-20 flex justify-center mb-3"
                            >
                                <button
                                    type="button"
                                    onClick={handleExitDemoMode}
                                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border backdrop-blur-xl shadow-lg font-mono-tech text-[10px] font-bold tracking-wider uppercase transition-transform active:scale-95 ${isDark
                                            ? 'bg-[#141416]/90 border-[#D71921]/45 text-zinc-100 hover:border-[#D71921]'
                                            : 'bg-white/95 border-[#D71921]/45 text-[#0A0A0B] hover:border-[#D71921]'
                                        }`}
                                >
                                    <span className="w-2 h-2 rounded-full bg-[#D71921] animate-pulse" />
                                    <span>DEMO MODE · CLEAR &amp; START FRESH</span>
                                </button>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    <AnimatePresence mode="wait">
                        {/* ============================================================
                TAB 1: ULTRA-FAST DAILY TRIP LOGGING
               ============================================================ */}
                        {activeTab === 'log' && (
                            <motion.div
                                key="tab-log"
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -8 }}
                                transition={{ duration: 0.18 }}
                                className="space-y-4"
                            >
                                {/* Empty Crew Prompt */}
                                {activeFriends.length === 0 ? (
                                    <EmptyStateCard
                                        isDark={isDark}
                                        title="NO CREW CONFIGURED"
                                        subtitle="Add your carpool friends or load a realistic sample week to explore the app."
                                        onLoadSample={handleLoadSampleWeek}
                                        onPrimaryAction={() => {
                                            setActiveTab('crew');
                                            setFriendModal({ open: true, friend: null });
                                        }}
                                        primaryLabel="ADD FIRST FRIEND"
                                    />
                                ) : (
                                    <>
                                        {/* Time-of-Day Segmented Control */}
                                        <div
                                            className={`grid grid-cols-3 p-1 rounded-full border ${isDark
                                                    ? 'bg-[#141416] border-white/10'
                                                    : 'bg-white border-black/10'
                                                }`}
                                        >
                                            {[
                                                { id: 'MORNING', label: 'MORNING', icon: Sun },
                                                { id: 'EVENING', label: 'EVENING', icon: Moon },
                                                { id: 'OTHER', label: 'OTHER', icon: Compass },
                                            ].map((item) => {
                                                const Icon = item.icon;
                                                const active = logTimeOfDay === item.id;
                                                return (
                                                    <button
                                                        key={item.id}
                                                        onClick={() => setLogTimeOfDay(item.id)}
                                                        className={`relative flex items-center justify-center gap-1.5 py-2.5 rounded-full font-mono-tech text-[11px] font-bold tracking-wider transition-colors ${active
                                                                ? isDark
                                                                    ? 'text-black'
                                                                    : 'text-white'
                                                                : isDark
                                                                    ? 'text-zinc-400 hover:text-zinc-200'
                                                                    : 'text-zinc-500 hover:text-zinc-800'
                                                            }`}
                                                    >
                                                        {active && (
                                                            <motion.div
                                                                layoutId="tod-pill"
                                                                transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                                                                className={`absolute inset-0 rounded-full ${isDark ? 'bg-white' : 'bg-[#0A0A0B]'
                                                                    }`}
                                                            />
                                                        )}
                                                        <Icon className="w-3.5 h-3.5 relative z-10" />
                                                        <span className="relative z-10">{item.label}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>

                                        {/* Hero Amount Card */}
                                        <div
                                            className={`relative overflow-hidden rounded-3xl border p-5 ${isDark
                                                    ? 'bg-[#141416] border-white/10 dot-matrix-dark'
                                                    : 'bg-white border-black/10 dot-matrix-light'
                                                }`}
                                        >
                                            <div className="flex items-center justify-between gap-2 mb-3">
                                                <label
                                                    htmlFor="log-fare-input"
                                                    className={`font-mono-tech text-[10px] tracking-[0.18em] uppercase ${isDark ? 'text-zinc-400' : 'text-zinc-600'
                                                        }`}
                                                >
                                                    FARE AMOUNT ({currencyObj.code})
                                                </label>
                                                {/* Compact Date Pill */}
                                                <label
                                                    htmlFor="log-date-input"
                                                    className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[36px] rounded-full border cursor-pointer font-mono-tech text-[10px] tracking-wider ${isDark
                                                            ? 'bg-[#1E1E22] border-white/10 text-zinc-200'
                                                            : 'bg-[#F2F2F0] border-black/10 text-zinc-800'
                                                        }`}
                                                >
                                                    <Calendar className="w-3 h-3 text-[#D71921]" />
                                                    <span>{logDate === todayISO() ? 'TODAY' : formatDateHeader(logDate)}</span>
                                                    <input
                                                        id="log-date-input"
                                                        aria-label="Trip date"
                                                        type="date"
                                                        value={logDate}
                                                        onChange={(e) => e.target.value && setLogDate(e.target.value)}
                                                        className="absolute inset-0 opacity-0 cursor-pointer text-base"
                                                    />
                                                </label>
                                            </div>

                                            {/* Oversized Doto Input */}
                                            <div className="flex items-baseline justify-center gap-1.5 py-2 min-w-0">
                                                <span className="font-dot text-3xl sm:text-4xl text-[#D71921] font-bold shrink-0">
                                                    <CurrencySymbol symbol={currencyObj.symbol} variant="dot" className="!mr-0" />
                                                </span>
                                                <input
                                                    id="log-fare-input"
                                                    aria-label="Fare amount"
                                                    type="text"
                                                    inputMode="decimal"
                                                    placeholder="0"
                                                    value={logAmountStr}
                                                    onChange={(e) => setLogAmountStr(sanitizeAmountInput(e.target.value))}
                                                    style={{
                                                        width: `${Math.max(2.6, (logAmountStr || '0').length * 0.95 + 1.1)}ch`,
                                                    }}
                                                    className={`min-w-0 max-w-[calc(100%-3rem)] bg-transparent text-center font-dot font-bold tracking-tight outline-none placeholder:opacity-25 ${
                                                        logAmountStr.length > 7
                                                            ? 'text-4xl'
                                                            : logAmountStr.length > 5
                                                                ? 'text-5xl'
                                                                : 'text-6xl'
                                                    } ${isDark ? 'text-white' : 'text-[#0A0A0B]'}`}
                                                />
                                            </div>

                                            {/* Quick-Fare Presets */}
                                            <div className="flex items-center justify-center gap-2 mt-4 flex-wrap">
                                                {presets.map((p) => (
                                                    <button
                                                        key={p}
                                                        onClick={() => setLogAmountStr(String(p))}
                                                        className={`px-3.5 py-1.5 rounded-full font-mono-tech text-xs font-bold border transition-transform active:scale-95 ${logAmountStr === String(p)
                                                                ? 'bg-[#D71921] border-[#D71921] text-white'
                                                                : isDark
                                                                    ? 'bg-[#1E1E22] border-white/10 text-zinc-300 hover:border-white/30'
                                                                    : 'bg-[#F2F2F0] border-black/10 text-zinc-700 hover:border-black/30'
                                                            }`}
                                                    >
                                                        <CurrencySymbol symbol={currencyObj.symbol} variant="mono" />{p}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        {/* Paid By Strip */}
                                        <div
                                            className={`rounded-3xl border p-4 ${isDark ? 'bg-[#141416] border-white/10' : 'bg-white border-black/10'
                                                }`}
                                        >
                                            <div className="flex items-center justify-between gap-2 mb-3">
                                                <span
                                                    className={`font-mono-tech text-[10px] tracking-[0.18em] uppercase shrink-0 ${isDark ? 'text-zinc-400' : 'text-zinc-600'
                                                        }`}
                                                >
                                                    PAID BY
                                                </span>
                                                <span
                                                    className={`font-mono-tech text-[10px] font-bold truncate ${isDark ? 'text-[#FF5A60]' : 'text-[#B91C1C]'
                                                        }`}
                                                >
                                                    {friendMap[logPayerId]?.name?.toUpperCase() || 'SELECT'}
                                                </span>
                                            </div>
                                            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                                                {activeFriends.map((f) => {
                                                    const selected = logPayerId === f.id;
                                                    return (
                                                        <button
                                                            key={f.id}
                                                            onClick={() => setLogPayerId(f.id)}
                                                            className={`flex items-center gap-2 pl-1.5 pr-3.5 py-1.5 rounded-full border shrink-0 transition-all active:scale-95 ${selected
                                                                    ? isDark
                                                                        ? 'bg-white text-black border-white'
                                                                        : 'bg-[#0A0A0B] text-white border-[#0A0A0B]'
                                                                    : isDark
                                                                        ? 'bg-[#1E1E22] text-zinc-300 border-white/10'
                                                                        : 'bg-[#F2F2F0] text-zinc-700 border-black/10'
                                                                }`}
                                                        >
                                                            <Avatar friend={f} size="xs" isDark={isDark} />
                                                            <span className="text-xs font-medium">{f.name}</span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        {/* Riders Multi-Select Grid */}
                                        <div
                                            className={`rounded-3xl border p-4 ${isDark ? 'bg-[#141416] border-white/10' : 'bg-white border-black/10'
                                                }`}
                                        >
                                            <div className="flex items-center justify-between mb-3">
                                                <span
                                                    className={`font-mono-tech text-[10px] tracking-[0.18em] uppercase ${isDark ? 'text-zinc-400' : 'text-zinc-600'
                                                        }`}
                                                >
                                                    RIDERS ({logRiderIds.length}/{activeFriends.length})
                                                </span>
                                                <div className="flex items-center gap-1.5">
                                                    {validLastRiderIds.length > 0 && (
                                                        <button
                                                            onClick={() => setLogRiderIds(validLastRiderIds)}
                                                            className={`px-2.5 py-1 rounded-full font-mono-tech text-[10px] border transition-transform active:scale-95 ${isDark
                                                                    ? 'bg-[#1E1E22] border-white/10 text-zinc-300'
                                                                    : 'bg-[#F2F2F0] border-black/10 text-zinc-700'
                                                                }`}
                                                        >
                                                            SAME AS LAST
                                                        </button>
                                                    )}
                                                    <button
                                                        onClick={() => {
                                                            if (logRiderIds.length === activeFriends.length) {
                                                                setLogRiderIds([]);
                                                            } else {
                                                                setLogRiderIds(activeFriends.map((f) => f.id));
                                                            }
                                                        }}
                                                        className={`px-2.5 py-1 rounded-full font-mono-tech text-[10px] border transition-transform active:scale-95 ${isDark
                                                                ? 'bg-[#1E1E22] border-white/10 text-zinc-300'
                                                                : 'bg-[#F2F2F0] border-black/10 text-zinc-700'
                                                            }`}
                                                    >
                                                        {logRiderIds.length === activeFriends.length ? 'CLEAR' : 'ALL'}
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-2 gap-2">
                                                {activeFriends.map((f) => {
                                                    const active = logRiderIds.includes(f.id);
                                                    return (
                                                        <motion.button
                                                            key={f.id}
                                                            whileTap={{ scale: 0.96 }}
                                                            onClick={() => {
                                                                setLogRiderIds((prev) =>
                                                                    prev.includes(f.id)
                                                                        ? prev.filter((id) => id !== f.id)
                                                                        : [...prev, f.id]
                                                                );
                                                            }}
                                                            className={`flex items-center justify-between gap-2 p-2.5 rounded-2xl border transition-colors min-w-0 ${active
                                                                    ? isDark
                                                                        ? 'bg-[#1E1E22] border-white/40 text-white'
                                                                        : 'bg-[#0A0A0B]/5 border-[#0A0A0B] text-[#0A0A0B]'
                                                                    : isDark
                                                                        ? 'bg-transparent border-white/10 text-zinc-400'
                                                                        : 'bg-transparent border-black/10 text-zinc-600'
                                                                }`}
                                                        >
                                                            <div className="flex items-center gap-2 min-w-0 flex-1">
                                                                <Avatar friend={f} size="sm" isDark={isDark} />
                                                                <span className="text-xs font-medium truncate">{f.name}</span>
                                                            </div>
                                                            <div
                                                                className={`w-4 h-4 rounded-full flex items-center justify-center border shrink-0 ${active
                                                                        ? 'bg-[#D71921] border-[#D71921] text-white'
                                                                        : isDark
                                                                            ? 'border-white/20'
                                                                            : 'border-black/20'
                                                                    }`}
                                                            >
                                                                {active && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                                                            </div>
                                                        </motion.button>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        {/* Optional Note Input */}
                                        <div
                                            className={`rounded-3xl border p-4 ${isDark ? 'bg-[#141416] border-white/10' : 'bg-white border-black/10'
                                                }`}
                                        >
                                            <input
                                                id="log-note-input"
                                                aria-label="Trip note"
                                                type="text"
                                                placeholder="Add note (e.g., Uber Go, Fuel, Toll)..."
                                                value={logNote}
                                                onChange={(e) => setLogNote(e.target.value)}
                                                className={`w-full bg-transparent text-base outline-none ${isDark ? 'text-white placeholder:text-zinc-500' : 'text-[#0A0A0B] placeholder:text-zinc-500'
                                                    }`}
                                            />
                                            <div className="flex flex-wrap gap-1.5 mt-2.5">
                                                {QUICK_NOTES.map((tag) => (
                                                    <button
                                                        key={tag}
                                                        onClick={() => setLogNote(tag)}
                                                        className={`px-2.5 py-1 rounded-full font-mono-tech text-[10px] shrink-0 border transition-transform active:scale-95 ${logNote === tag
                                                                ? 'bg-[#D71921] border-[#D71921] text-white'
                                                                : isDark
                                                                    ? 'bg-[#1E1E22] border-white/10 text-zinc-300'
                                                                    : 'bg-[#F2F2F0] border-black/10 text-zinc-700'
                                                            }`}
                                                    >
                                                        {tag}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        {/* Live Split Telemetry Bar + Primary CTA */}
                                        <div className="space-y-2.5 pt-1">
                                            <div
                                                className={`flex items-center justify-between gap-2 px-4 py-2.5 rounded-2xl border border-dashed font-mono-tech text-[11px] ${isDark
                                                        ? 'bg-[#141416]/70 border-white/15 text-zinc-300'
                                                        : 'bg-white/80 border-black/15 text-zinc-700'
                                                    }`}
                                            >
                                                <span className="truncate">
                                                    <Money paise={logAmountPaise} currency={currencyObj} variant="mono" compact /> ÷ {logRiderIds.length} RIDER
                                                    {logRiderIds.length === 1 ? '' : 'S'}
                                                </span>
                                                <motion.span
                                                    key={`${logAmountPaise}-${logRiderIds.length}`}
                                                    initial={{ opacity: 0.4, y: -2 }}
                                                    animate={{ opacity: 1, y: 0 }}
                                                    className={`font-bold shrink-0 ${isDark ? 'text-[#10B981]' : 'text-[#047857]'
                                                        }`}
                                                >
                                                    = <Money paise={logPerRiderPaise} currency={currencyObj} variant="mono" /> / EACH
                                                </motion.span>
                                            </div>

                                            <motion.button
                                                whileTap={{ scale: 0.97 }}
                                                onClick={handleLogTrip}
                                                className="w-full py-4 rounded-full bg-[#D71921] hover:bg-[#c0151c] text-white font-dot text-lg font-bold tracking-[0.16em] uppercase shadow-[0_8px_30px_rgba(215,25,33,0.35)] flex items-center justify-center gap-2"
                                            >
                                                <Zap className="w-4 h-4 fill-current" />
                                                <span>LOG TRIP</span>
                                            </motion.button>
                                        </div>
                                    </>
                                )}
                            </motion.div>
                        )}

                        {/* ============================================================
                TAB 2: TRIP FEED (HISTORY)
               ============================================================ */}
                        {activeTab === 'feed' && (
                            <motion.div
                                key="tab-feed"
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -8 }}
                                transition={{ duration: 0.18 }}
                                className="space-y-4"
                            >
                                {/* Filter Pills */}
                                <div className="space-y-2">
                                    <div className="flex items-center gap-2">
                                        {[
                                            { id: 'ALL', label: 'ALL TRIPS' },
                                            { id: 'THIS_WEEK', label: 'THIS WEEK' },
                                        ].map((opt) => (
                                            <button
                                                key={opt.id}
                                                onClick={() => setFeedRange(opt.id)}
                                                className={`px-3.5 py-1.5 rounded-full font-mono-tech text-[11px] font-bold border transition-transform active:scale-95 ${feedRange === opt.id
                                                        ? isDark
                                                            ? 'bg-white text-black border-white'
                                                            : 'bg-[#0A0A0B] text-white border-[#0A0A0B]'
                                                        : isDark
                                                            ? 'bg-[#141416] text-zinc-400 border-white/10'
                                                            : 'bg-white text-zinc-600 border-black/10'
                                                    }`}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>

                                    {friends.length > 0 && (
                                        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                                            <button
                                                onClick={() => setFeedFriendId('ALL')}
                                                className={`px-3 py-1 rounded-full font-mono-tech text-[10px] shrink-0 border ${feedFriendId === 'ALL'
                                                        ? 'bg-[#D71921] border-[#D71921] text-white'
                                                        : isDark
                                                            ? 'bg-[#141416] border-white/10 text-zinc-400'
                                                            : 'bg-white border-black/10 text-zinc-600'
                                                    }`}
                                            >
                                                EVERYONE
                                            </button>
                                            {friends.map((f) => (
                                                <button
                                                    key={f.id}
                                                    onClick={() => setFeedFriendId(f.id)}
                                                    className={`px-3 py-1 rounded-full font-mono-tech text-[10px] shrink-0 border ${feedFriendId === f.id
                                                            ? 'bg-[#D71921] border-[#D71921] text-white'
                                                            : isDark
                                                                ? 'bg-[#141416] border-white/10 text-zinc-400'
                                                                : 'bg-white border-black/10 text-zinc-600'
                                                        }`}
                                                >
                                                    {f.name.toUpperCase()}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Feed List */}
                                {groupedFeedTrips.length === 0 ? (
                                    trips.length === 0 ? (
                                        <EmptyStateCard
                                            isDark={isDark}
                                            title="NO TRIPS LOGGED"
                                            subtitle="Your carpool history will appear here grouped by day."
                                            onLoadSample={handleLoadSampleWeek}
                                            onPrimaryAction={() => setActiveTab('log')}
                                            primaryLabel="LOG A TRIP"
                                        />
                                    ) : (
                                        <div
                                            className={`rounded-3xl border p-7 text-center space-y-4 ${isDark
                                                    ? 'bg-[#141416] border-white/10 dot-matrix-dark'
                                                    : 'bg-white border-black/10 dot-matrix-light'
                                                }`}
                                        >
                                            <div className="font-dot text-4xl tracking-[0.25em] text-[#D71921]">● ○ ●</div>
                                            <div className="space-y-1">
                                                <h2 className="font-dot text-xl font-bold tracking-wider">NO MATCHING TRIPS</h2>
                                                <p className={`text-xs max-w-xs mx-auto ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                                                    No trips match the active Feed filters.
                                                </p>
                                            </div>
                                            <button
                                                onClick={() => {
                                                    setFeedRange('ALL');
                                                    setFeedFriendId('ALL');
                                                }}
                                                className="w-full py-3 rounded-full bg-[#D71921] text-white font-mono-tech text-xs font-bold tracking-wider transition-transform active:scale-95"
                                            >
                                                SHOW ALL TRIPS
                                            </button>
                                        </div>
                                    )
                                ) : (
                                    <div className="space-y-5">
                                        {groupedFeedTrips.map((group) => (
                                            <div key={group.date} className="space-y-2.5">
                                                <div className="flex items-center gap-2 px-1">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-[#D71921]" />
                                                    <h2
                                                        className={`font-dot text-sm tracking-[0.16em] uppercase ${isDark ? 'text-zinc-300' : 'text-zinc-700'
                                                            }`}
                                                    >
                                                        {formatDateHeader(group.date)}
                                                    </h2>
                                                    <div
                                                        className={`flex-1 h-px ${isDark ? 'bg-white/10' : 'bg-black/10'
                                                            }`}
                                                    />
                                                </div>

                                                {group.items.map((trip) => {
                                                    const payer = friendMap[trip.payerId];
                                                    const TodIcon =
                                                        trip.timeOfDay === 'MORNING'
                                                            ? Sun
                                                            : trip.timeOfDay === 'EVENING'
                                                                ? Moon
                                                                : Compass;
                                                    const perRider = Math.round(
                                                        trip.amountPaise / Math.max(1, trip.riderIds.length)
                                                    );

                                                    return (
                                                        <motion.div
                                                            key={trip.id}
                                                            whileTap={{ scale: 0.985 }}
                                                            onClick={() => setEditingTrip(trip)}
                                                            className={`p-4 rounded-3xl border cursor-pointer transition-colors overflow-hidden ${isDark
                                                                    ? 'bg-[#141416] border-white/10 hover:border-white/25'
                                                                    : 'bg-white border-black/10 hover:border-black/25'
                                                                }`}
                                                        >
                                                            <div className="flex items-start justify-between gap-3 min-w-0">
                                                                <div className="space-y-1.5 min-w-0 flex-1">
                                                                    <div className="flex items-center gap-2 flex-wrap">
                                                                        <span
                                                                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-mono-tech text-[10px] font-bold ${isDark
                                                                                    ? 'bg-[#1E1E22] text-zinc-200'
                                                                                    : 'bg-[#F2F2F0] text-zinc-800'
                                                                                }`}
                                                                        >
                                                                            <TodIcon className="w-3 h-3 text-[#D71921]" />
                                                                            {trip.timeOfDay}
                                                                        </span>
                                                                        {trip.settled && (
                                                                            <span
                                                                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono-tech text-[9px] font-bold ${isDark
                                                                                        ? 'bg-[#10B981]/15 text-[#10B981]'
                                                                                        : 'bg-[#047857]/12 text-[#047857]'
                                                                                    }`}
                                                                            >
                                                                                <Check className="w-2.5 h-2.5" /> SETTLED
                                                                            </span>
                                                                        )}
                                                                    </div>

                                                                    <div className="flex items-center flex-wrap gap-1.5 text-xs min-w-0">
                                                                        <span
                                                                            className={isDark ? 'text-zinc-400' : 'text-zinc-600'}
                                                                        >
                                                                            Paid by
                                                                        </span>
                                                                        <span className="font-semibold break-words min-w-0">
                                                                            {payer?.name || 'Unknown'}
                                                                        </span>
                                                                        {!trip.riderIds.includes(trip.payerId) && (
                                                                            <span
                                                                                className={`font-mono-tech text-[9px] px-1.5 py-0.5 rounded font-bold ${isDark
                                                                                        ? 'bg-[#D71921]/20 text-[#FF5A60]'
                                                                                        : 'bg-[#D71921]/10 text-[#B91C1C]'
                                                                                    }`}
                                                                            >
                                                                                NOT RIDING
                                                                            </span>
                                                                        )}
                                                                    </div>

                                                                    {trip.note && (
                                                                        <p
                                                                            className={`text-xs break-words [overflow-wrap:anywhere] ${isDark ? 'text-zinc-400' : 'text-zinc-600'
                                                                                }`}
                                                                        >
                                                                            {trip.note}
                                                                        </p>
                                                                    )}
                                                                </div>

                                                                <div className="text-right shrink-0">
                                                                    <div className="font-dot text-2xl font-bold leading-none">
                                                                        <Money paise={trip.amountPaise} currency={currencyObj} variant="dot" compact />
                                                                    </div>
                                                                    <div
                                                                        className={`font-mono-tech text-[10px] mt-1 ${isDark ? 'text-zinc-400' : 'text-zinc-600'
                                                                            }`}
                                                                    >
                                                                        <Money paise={perRider} currency={currencyObj} variant="mono" />/ea
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            {/* Mini Rider Chips */}
                                                            <div
                                                                className={`flex items-center justify-between gap-2 mt-3 pt-3 border-t border-dashed ${isDark ? 'border-white/10' : 'border-black/10'
                                                                    }`}
                                                            >
                                                                <div className="flex items-center -space-x-1.5 min-w-0 overflow-hidden">
                                                                    {trip.riderIds.map((rid) => (
                                                                        <Avatar
                                                                            key={rid}
                                                                            friend={friendMap[rid]}
                                                                            size="xs"
                                                                            isDark={isDark}
                                                                        />
                                                                    ))}
                                                                </div>
                                                                <span
                                                                    className={`font-mono-tech text-[10px] shrink-0 ${isDark ? 'text-zinc-400' : 'text-zinc-600'
                                                                        }`}
                                                                >
                                                                    {trip.riderIds.length} RIDER{trip.riderIds.length === 1 ? '' : 'S'} · TAP TO EDIT
                                                                </span>
                                                            </div>
                                                        </motion.div>
                                                    );
                                                })}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </motion.div>
                        )}

                        {/* ============================================================
                TAB 3: WEEKLY SUMMARY & SETTLEMENT HUB
               ============================================================ */}
                        {activeTab === 'weekly' && (
                            <motion.div
                                key="tab-weekly"
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -8 }}
                                transition={{ duration: 0.18 }}
                                className="space-y-4"
                            >
                                {/* Week Navigator + All Unsettled Toggle */}
                                <div className="space-y-2">
                                    <div
                                        className={`flex items-center justify-between p-1.5 rounded-full border ${isDark ? 'bg-[#141416] border-white/10' : 'bg-white border-black/10'
                                            }`}
                                    >
                                        <button
                                            disabled={allUnsettledMode}
                                            aria-label="Previous week"
                                            onClick={() => setSelectedMonday((prev) => addDays(prev, -7))}
                                            className={`p-2 rounded-full transition-transform active:scale-90 disabled:opacity-30 ${isDark ? 'hover:bg-[#1E1E22]' : 'hover:bg-[#F2F2F0]'
                                                }`}
                                        >
                                            <ChevronLeft className="w-4 h-4" />
                                        </button>
                                        <span className="font-mono-tech text-[11px] font-bold tracking-wider text-center">
                                            {allUnsettledMode ? 'ALL UNSETTLED TRIPS' : formatWeekRange(selectedMonday)}
                                        </span>
                                        <button
                                            disabled={allUnsettledMode}
                                            aria-label="Next week"
                                            onClick={() => setSelectedMonday((prev) => addDays(prev, 7))}
                                            className={`p-2 rounded-full transition-transform active:scale-90 disabled:opacity-30 ${isDark ? 'hover:bg-[#1E1E22]' : 'hover:bg-[#F2F2F0]'
                                                }`}
                                        >
                                            <ChevronRight className="w-4 h-4" />
                                        </button>
                                    </div>

                                    <div className="flex items-center justify-between gap-2">
                                        <button
                                            onClick={() => setAllUnsettledMode((v) => !v)}
                                            className={`px-3.5 py-1.5 rounded-full font-mono-tech text-[10px] font-bold border transition-transform active:scale-95 ${allUnsettledMode
                                                    ? 'bg-[#D71921] border-[#D71921] text-white'
                                                    : isDark
                                                        ? 'bg-[#141416] border-white/10 text-zinc-400'
                                                        : 'bg-white border-black/10 text-zinc-600'
                                                }`}
                                        >
                                            ● ALL UNSETTLED
                                        </button>

                                        <button
                                            onClick={() => setReceiptOpen(true)}
                                            disabled={periodTrips.length === 0}
                                            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-mono-tech text-[10px] font-bold border transition-transform active:scale-95 disabled:opacity-40 ${isDark
                                                    ? 'bg-[#1E1E22] border-white/15 text-white'
                                                    : 'bg-white border-black/15 text-[#0A0A0B]'
                                                }`}
                                        >
                                            <Receipt className="w-3.5 h-3.5 text-[#D71921]" />
                                            RECEIPT / SHARE
                                        </button>
                                    </div>
                                </div>

                                {periodTrips.length === 0 ? (
                                    <EmptyStateCard
                                        isDark={isDark}
                                        title="NO DATA FOR PERIOD"
                                        subtitle="Log trips for this week or load a sample week to preview charts and settlements."
                                        onLoadSample={handleLoadSampleWeek}
                                        onPrimaryAction={() => setActiveTab('log')}
                                        primaryLabel="LOG A TRIP"
                                    />
                                ) : (
                                    <>
                                        {/* Personal Balance Bento Hero Card */}
                                        <div
                                            className={`rounded-3xl border p-5 space-y-4 ${isDark
                                                    ? 'bg-[#141416] border-white/10 dot-matrix-dark'
                                                    : 'bg-white border-black/10 dot-matrix-light'
                                                }`}
                                        >
                                            <div className="flex items-center justify-between gap-2 min-w-0">
                                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                                    <span className="w-2 h-2 rounded-full bg-[#D71921] shrink-0" />
                                                    <span
                                                        className={`font-mono-tech text-[10px] tracking-[0.14em] uppercase truncate ${isDark ? 'text-zinc-400' : 'text-zinc-600'
                                                            }`}
                                                    >
                                                        {meFriend ? `${meFriend.name.toUpperCase()} (ME) NET` : 'PERSONAL NET'}
                                                    </span>
                                                </div>
                                                <span
                                                    className={`font-mono-tech text-[10px] shrink-0 whitespace-nowrap ${isDark ? 'text-zinc-400' : 'text-zinc-600'
                                                        }`}
                                                >
                                                    {periodTrips.length} TRIP{periodTrips.length === 1 ? '' : 'S'} · <Money paise={totalPeriodSpendPaise} currency={currencyObj} variant="mono" compact />
                                                </span>
                                            </div>

                                            <div className="py-1">
                                                <div
                                                    className={`font-dot font-bold tracking-tight break-words ${
                                                        Math.abs(meNetPaise) >= 1000000 ? 'text-4xl sm:text-5xl' : 'text-5xl'
                                                    } ${meNetPaise > 0
                                                            ? isDark
                                                                ? 'text-[#10B981]'
                                                                : 'text-[#047857]'
                                                            : meNetPaise < 0
                                                                ? isDark
                                                                    ? 'text-[#FF5A60]'
                                                                    : 'text-[#B91C1C]'
                                                                : ''
                                                        }`}
                                                >
                                                    <Money paise={meNetPaise} currency={currencyObj} variant="dot" showSign />
                                                </div>
                                                <p
                                                    className={`font-mono-tech text-[10px] mt-1 uppercase ${isDark ? 'text-zinc-400' : 'text-zinc-600'
                                                        }`}
                                                >
                                                    {meToPayPaise === 0 && meToReceivePaise === 0
                                                        ? 'ALL SETTLED'
                                                        : meNetPaise > 0
                                                            ? 'OWED TO YOU THIS PERIOD'
                                                            : meNetPaise < 0
                                                                ? 'YOU OWE THIS PERIOD'
                                                                : 'PAY & COLLECT BALANCED'}
                                                </p>
                                            </div>

                                            {/* Two Side-by-Side Mini Bento Tiles */}
                                            <div className="grid grid-cols-2 gap-2.5">
                                                <div
                                                    className={`p-3.5 rounded-2xl border min-w-0 ${isDark
                                                            ? 'bg-[#0A0A0B]/80 border-white/10'
                                                            : 'bg-[#F2F2F0]/90 border-black/10'
                                                        }`}
                                                >
                                                    <div
                                                        className={`font-mono-tech text-[9px] tracking-[0.16em] font-bold ${isDark ? 'text-[#FF5A60]' : 'text-[#B91C1C]'
                                                            }`}
                                                    >
                                                        TO PAY
                                                    </div>
                                                    <div className="font-dot text-xl sm:text-2xl font-bold mt-1 truncate">
                                                        <Money paise={meToPayPaise} currency={currencyObj} variant="dot" />
                                                    </div>
                                                </div>

                                                <div
                                                    className={`p-3.5 rounded-2xl border min-w-0 ${isDark
                                                            ? 'bg-[#0A0A0B]/80 border-white/10'
                                                            : 'bg-[#F2F2F0]/90 border-black/10'
                                                        }`}
                                                >
                                                    <div
                                                        className={`font-mono-tech text-[9px] tracking-[0.16em] font-bold ${isDark ? 'text-[#10B981]' : 'text-[#047857]'
                                                            }`}
                                                    >
                                                        TO RECEIVE
                                                    </div>
                                                    <div className="font-dot text-xl sm:text-2xl font-bold mt-1 truncate">
                                                        <Money paise={meToReceivePaise} currency={currencyObj} variant="dot" />
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Plain-English Personal Action List */}
                                            {meTransfers.length > 0 && (
                                                <div
                                                    className={`pt-3 border-t border-dashed space-y-2 ${isDark ? 'border-white/15' : 'border-black/15'
                                                        }`}
                                                >
                                                    {meTransfers.map((tr, idx) => {
                                                        const iPay = tr.fromId === meFriend?.id;
                                                        const otherName = friendMap[iPay ? tr.toId : tr.fromId]?.name || 'Member';
                                                        return (
                                                            <div
                                                                key={idx}
                                                                className="flex items-center justify-between gap-2 font-mono-tech text-xs min-w-0"
                                                            >
                                                                <span
                                                                    className={`truncate ${iPay
                                                                            ? isDark
                                                                                ? 'text-[#FF5A60]'
                                                                                : 'text-[#B91C1C]'
                                                                            : isDark
                                                                                ? 'text-[#10B981]'
                                                                                : 'text-[#047857]'
                                                                        }`}
                                                                >
                                                                    {iPay
                                                                        ? `YOU PAY ${otherName.toUpperCase()}`
                                                                        : `${otherName.toUpperCase()} PAYS YOU`}
                                                                </span>
                                                                <span className="font-bold shrink-0">
                                                                    <Money paise={tr.amountPaise} currency={currencyObj} variant="mono" />
                                                                </span>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>

                                        {/* Visual Breakdown Widget */}
                                        <div
                                            className={`rounded-3xl border p-4 space-y-4 ${isDark ? 'bg-[#141416] border-white/10' : 'bg-white border-black/10'
                                                }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-dot text-sm tracking-[0.14em] uppercase">
                                                    SPEND TELEMETRY
                                                </span>
                                                <span
                                                    className={`font-mono-tech text-[10px] shrink-0 ${isDark ? 'text-zinc-400' : 'text-zinc-600'
                                                        }`}
                                                >
                                                    TOTAL <Money paise={totalPeriodSpendPaise} currency={currencyObj} variant="mono" compact />
                                                </span>
                                            </div>

                                            {/* Morning vs Evening vs Other Stacked Bar */}
                                            <div className="space-y-2">
                                                <div className="h-3 w-full rounded-full overflow-hidden flex gap-0.5">
                                                    {spendByTimeOfDay.MORNING > 0 && (
                                                        <div
                                                            style={{
                                                                width: `${(spendByTimeOfDay.MORNING / totalPeriodSpendPaise) * 100}%`,
                                                            }}
                                                            className="bg-[#D71921] h-full"
                                                        />
                                                    )}
                                                    {spendByTimeOfDay.EVENING > 0 && (
                                                        <div
                                                            style={{
                                                                width: `${(spendByTimeOfDay.EVENING / totalPeriodSpendPaise) * 100}%`,
                                                            }}
                                                            className={isDark ? 'bg-white h-full' : 'bg-[#0A0A0B] h-full'}
                                                        />
                                                    )}
                                                    {spendByTimeOfDay.OTHER > 0 && (
                                                        <div
                                                            style={{
                                                                width: `${(spendByTimeOfDay.OTHER / totalPeriodSpendPaise) * 100}%`,
                                                            }}
                                                            className="bg-zinc-500 h-full"
                                                        />
                                                    )}
                                                </div>
                                                <div
                                                    className={`flex items-center justify-between flex-wrap gap-2 font-mono-tech text-[10px] ${isDark ? 'text-zinc-400' : 'text-zinc-600'
                                                        }`}
                                                >
                                                    <span className="flex items-center gap-1.5">
                                                        <span className="w-2 h-2 rounded-full bg-[#D71921]" />
                                                        AM <Money paise={spendByTimeOfDay.MORNING} currency={currencyObj} variant="mono" compact />
                                                    </span>
                                                    <span className="flex items-center gap-1.5">
                                                        <span
                                                            className={`w-2 h-2 rounded-full ${isDark ? 'bg-white' : 'bg-[#0A0A0B]'
                                                                }`}
                                                        />
                                                        PM <Money paise={spendByTimeOfDay.EVENING} currency={currencyObj} variant="mono" compact />
                                                    </span>
                                                    {spendByTimeOfDay.OTHER > 0 && (
                                                        <span className="flex items-center gap-1.5">
                                                            <span className="w-2 h-2 rounded-full bg-zinc-500" />
                                                            OTH <Money paise={spendByTimeOfDay.OTHER} currency={currencyObj} variant="mono" compact />
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Per-Friend Share Bars */}
                                            <div
                                                className={`pt-3 border-t border-dashed space-y-2.5 ${isDark ? 'border-white/10' : 'border-black/10'
                                                    }`}
                                            >
                                                {friends
                                                    .filter((f) => (totalPeriodStatsMap[f.id]?.sharePaise || 0) > 0)
                                                    .sort(
                                                        (a, b) =>
                                                            (totalPeriodStatsMap[b.id]?.sharePaise || 0) -
                                                            (totalPeriodStatsMap[a.id]?.sharePaise || 0)
                                                    )
                                                    .map((f) => {
                                                        const share = totalPeriodStatsMap[f.id]?.sharePaise || 0;
                                                        const pct =
                                                            totalPeriodSpendPaise > 0
                                                                ? Math.round((share / totalPeriodSpendPaise) * 100)
                                                                : 0;
                                                        return (
                                                            <div key={f.id} className="space-y-1">
                                                                <div className="flex items-center justify-between gap-2 text-xs min-w-0">
                                                                    <span className="font-medium truncate">{f.name}</span>
                                                                    <span
                                                                        className={`font-mono-tech text-[11px] shrink-0 ${isDark ? 'text-zinc-400' : 'text-zinc-600'
                                                                            }`}
                                                                    >
                                                                        <Money paise={share} currency={currencyObj} variant="mono" compact /> ({pct}%)
                                                                    </span>
                                                                </div>
                                                                <div
                                                                    className={`h-1.5 w-full rounded-full overflow-hidden ${isDark ? 'bg-[#1E1E22]' : 'bg-[#E6E6E2]'
                                                                        }`}
                                                                >
                                                                    <div
                                                                        style={{ width: `${pct}%` }}
                                                                        className={`h-full rounded-full ${f.isMe
                                                                                ? 'bg-[#D71921]'
                                                                                : isDark
                                                                                    ? 'bg-zinc-300'
                                                                                    : 'bg-zinc-700'
                                                                            }`}
                                                                    />
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                            </div>
                                        </div>

                                        {/* Group Settlement Hub (Direct Pairwise / Optional Min-Transactions) */}
                                        <div
                                            className={`rounded-3xl border p-4 space-y-4 ${isDark ? 'bg-[#141416] border-white/10' : 'bg-white border-black/10'
                                                }`}
                                        >
                                            <div className="space-y-2">
                                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        <span className="font-dot text-sm tracking-[0.14em] uppercase">
                                                            SETTLEMENTS
                                                        </span>
                                                        <span
                                                            className={`font-mono-tech text-[10px] shrink-0 ${isDark ? 'text-zinc-400' : 'text-zinc-600'
                                                                }`}
                                                        >
                                                            · {activeTransfers.length} TRANSFER{activeTransfers.length === 1 ? '' : 'S'}
                                                        </span>
                                                    </div>

                                                    <div
                                                        role="group"
                                                        aria-label="Settlement Mode"
                                                        className={`inline-flex items-center p-0.5 rounded-full border shrink-0 ${isDark
                                                                ? 'bg-[#0A0A0B] border-white/10'
                                                                : 'bg-[#F2F2F0] border-black/10'
                                                            }`}
                                                    >
                                                        <button
                                                            type="button"
                                                            onClick={() => setSimplifyDebtsEnabled(false)}
                                                            aria-pressed={!simplifyDebtsEnabled}
                                                            className={`px-2.5 py-1 rounded-full font-mono-tech text-[9.5px] font-bold tracking-wider transition-all ${!simplifyDebtsEnabled
                                                                    ? 'bg-[#D71921] text-white shadow-sm'
                                                                    : isDark
                                                                        ? 'text-zinc-400 hover:text-white'
                                                                        : 'text-zinc-600 hover:text-[#0A0A0B]'
                                                                }`}
                                                        >
                                                            DIRECT
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setSimplifyDebtsEnabled(true)}
                                                            aria-pressed={simplifyDebtsEnabled}
                                                            className={`px-2.5 py-1 rounded-full font-mono-tech text-[9.5px] font-bold tracking-wider transition-all ${simplifyDebtsEnabled
                                                                    ? isDark
                                                                        ? 'bg-white text-[#0A0A0B] shadow-sm'
                                                                        : 'bg-[#0A0A0B] text-white shadow-sm'
                                                                    : isDark
                                                                        ? 'text-zinc-400 hover:text-white'
                                                                        : 'text-zinc-600 hover:text-[#0A0A0B]'
                                                                }`}
                                                        >
                                                            SIMPLIFIED
                                                        </button>
                                                    </div>
                                                </div>

                                                <p
                                                    className={`font-mono-tech text-[9.5px] tracking-wide uppercase leading-snug ${isDark ? 'text-zinc-400' : 'text-zinc-600'
                                                        }`}
                                                >
                                                    {simplifyDebtsEnabled
                                                        ? 'MINIMIZES TOTAL TRANSFERS ACROSS THE WHOLE GROUP'
                                                        : 'EACH RIDER SETTLES DIRECTLY WITH WHO PAID FOR THEIR RIDE'}
                                                </p>
                                            </div>

                                            {activeTransfers.length === 0 ? (
                                                <div
                                                    className={`p-4 rounded-2xl border border-dashed text-center font-mono-tech text-xs font-bold ${isDark
                                                            ? 'border-white/10 bg-[#0A0A0B]/50 text-[#10B981]'
                                                            : 'border-black/10 bg-[#F2F2F0] text-[#047857]'
                                                        }`}
                                                >
                                                    ● ALL BALANCES SETTLED · <Money paise={0} currency={currencyObj} variant="mono" /> DUE
                                                </div>
                                            ) : (
                                                <div className="space-y-2">
                                                    {activeTransfers.map((tr, i) => {
                                                        const from = friendMap[tr.fromId];
                                                        const to = friendMap[tr.toId];
                                                        return (
                                                            <div
                                                                key={`${tr.fromId}-${tr.toId}-${i}`}
                                                                className={`flex items-center justify-between gap-3 p-3 rounded-2xl border ${isDark
                                                                        ? 'bg-[#1E1E22] border-white/10'
                                                                        : 'bg-[#F2F2F0] border-black/10'
                                                                    }`}
                                                            >
                                                                <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 min-w-0 flex-1">
                                                                    <Avatar friend={from} size="xs" isDark={isDark} />
                                                                    <span className="text-xs font-semibold break-words max-w-full">
                                                                        {from?.name || 'Member'}
                                                                    </span>
                                                                    <ArrowRight className="w-3.5 h-3.5 text-[#D71921] shrink-0" />
                                                                    <span className="text-xs font-semibold break-words max-w-full">
                                                                        {to?.name || 'Member'}
                                                                    </span>
                                                                </div>

                                                                <div className="flex items-center gap-2 shrink-0">
                                                                    <span className="font-mono-tech text-xs font-bold">
                                                                        <Money paise={tr.amountPaise} currency={currencyObj} variant="mono" />
                                                                    </span>
                                                                    <button
                                                                        onClick={() => handleSettleTransfer(tr)}
                                                                        className="px-2.5 py-1 rounded-full bg-[#047857] hover:bg-[#065f46] text-white font-mono-tech text-[9px] font-bold transition-transform active:scale-95"
                                                                    >
                                                                        SETTLE
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}

                                                    <button
                                                        onClick={handleSettleAllPeriod}
                                                        className={`w-full py-3 rounded-full border font-mono-tech text-xs font-bold tracking-wider transition-transform active:scale-98 ${isDark
                                                                ? 'bg-white text-black border-white'
                                                                : 'bg-[#0A0A0B] text-white border-[#0A0A0B]'
                                                            }`}
                                                    >
                                                        MARK ALL SETTLED
                                                    </button>
                                                </div>
                                            )}

                                            {/* Monospace Ledger Table */}
                                            <div
                                                className={`pt-3 border-t border-dashed ${isDark ? 'border-white/10' : 'border-black/10'
                                                    }`}
                                            >
                                                <div
                                                    className={`grid grid-cols-[1.2fr_1fr_1fr_1fr] gap-1 font-mono-tech text-[9px] tracking-wider pb-2 ${isDark ? 'text-zinc-400' : 'text-zinc-600'
                                                        }`}
                                                >
                                                    <span>MEMBER</span>
                                                    <span className="text-right">PAID</span>
                                                    <span className="text-right">SHARE</span>
                                                    <span className="text-right">NET</span>
                                                </div>
                                                <div className="space-y-1.5">
                                                    {friends
                                                        .filter((f) => {
                                                            const s = totalPeriodStatsMap[f.id];
                                                            return s && (s.paidPaise > 0 || s.sharePaise > 0);
                                                        })
                                                        .map((f) => {
                                                            const tot = totalPeriodStatsMap[f.id];
                                                            const act = activeStatsMap[f.id] || { netPaise: 0 };
                                                            return (
                                                                <div
                                                                    key={f.id}
                                                                    className="grid grid-cols-[1.2fr_1fr_1fr_1fr] gap-1 items-center font-mono-tech text-[10.5px] py-1"
                                                                >
                                                                    <span className="font-sans-ui font-medium truncate pr-1">
                                                                        {f.name}
                                                                    </span>
                                                                    <span
                                                                        className={`text-right truncate ${isDark ? 'text-zinc-400' : 'text-zinc-600'
                                                                            }`}
                                                                    >
                                                                        <Money paise={tot.paidPaise} currency={currencyObj} variant="mono" compact />
                                                                    </span>
                                                                    <span
                                                                        className={`text-right truncate ${isDark ? 'text-zinc-400' : 'text-zinc-600'
                                                                            }`}
                                                                    >
                                                                        <Money paise={tot.sharePaise} currency={currencyObj} variant="mono" compact />
                                                                    </span>
                                                                    <span
                                                                        className={`text-right font-bold truncate ${act.netPaise > 0
                                                                                ? isDark
                                                                                    ? 'text-[#10B981]'
                                                                                    : 'text-[#047857]'
                                                                                : act.netPaise < 0
                                                                                    ? isDark
                                                                                        ? 'text-[#FF5A60]'
                                                                                        : 'text-[#B91C1C]'
                                                                                    : isDark
                                                                                        ? 'text-zinc-400'
                                                                                        : 'text-zinc-600'
                                                                            }`}
                                                                    >
                                                                        <Money paise={act.netPaise} currency={currencyObj} variant="mono" compact />
                                                                    </span>
                                                                </div>
                                                            );
                                                        })}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Recent Settlement Archive */}
                                        {periodSettlementLog.length > 0 && (
                                            <div
                                                className={`rounded-3xl border p-4 space-y-2.5 ${isDark ? 'bg-[#141416] border-white/10' : 'bg-white border-black/10'
                                                    }`}
                                            >
                                                <div className="flex items-center gap-2">
                                                    <History className={`w-3.5 h-3.5 ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`} />
                                                    <span
                                                        className={`font-mono-tech text-[10px] tracking-[0.16em] uppercase ${isDark ? 'text-zinc-400' : 'text-zinc-600'
                                                            }`}
                                                    >
                                                        SETTLEMENT LOG
                                                    </span>
                                                </div>
                                                {periodSettlementLog.slice(0, 5).map((s) => (
                                                    <div
                                                        key={s.id}
                                                        className={`flex items-center justify-between gap-2 text-xs py-1.5 border-b last:border-b-0 ${isDark ? 'border-white/5' : 'border-black/5'
                                                            }`}
                                                    >
                                                        <span className="truncate pr-2">
                                                            {s.type === 'period'
                                                                ? `Period Settled (${s.periodLabel})`
                                                                : `${friendMap[s.fromId]?.name || '?'} → ${friendMap[s.toId]?.name || '?'
                                                                }`}
                                                        </span>
                                                        <span
                                                            className={`font-mono-tech text-[11px] font-bold shrink-0 ${isDark ? 'text-[#10B981]' : 'text-[#047857]'
                                                                }`}
                                                        >
                                                            <Money
                                                                paise={s.type === 'period' ? s.totalPaise : s.amountPaise}
                                                                currency={currencyObj}
                                                                variant="mono"
                                                                compact
                                                            />
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </>
                                )}
                            </motion.div>
                        )}

                        {/* ============================================================
                TAB 4: CREW (FRIENDS MANAGEMENT)
               ============================================================ */}
                        {activeTab === 'crew' && (
                            <motion.div
                                key="tab-crew"
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -8 }}
                                transition={{ duration: 0.18 }}
                                className="space-y-4"
                            >
                                <div className="flex items-center justify-between px-1">
                                    <div>
                                        <h2 className="font-dot text-xl tracking-[0.12em] uppercase">
                                            CARPOOL CREW
                                        </h2>
                                        <p className={`font-mono-tech text-[10px] ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                                            {activeFriends.length} ACTIVE MEMBER{activeFriends.length === 1 ? '' : 'S'}
                                        </p>
                                    </div>
                                    <button
                                        onClick={() => setFriendModal({ open: true, friend: null })}
                                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#D71921] text-white font-mono-tech text-xs font-bold transition-transform active:scale-95"
                                    >
                                        <Plus className="w-3.5 h-3.5" />
                                        ADD
                                    </button>
                                </div>

                                {activeFriends.length === 0 ? (
                                    <EmptyStateCard
                                        isDark={isDark}
                                        title="EMPTY ROSTER"
                                        subtitle="Add yourself and your daily carpool buddies to start splitting fares."
                                        onLoadSample={handleLoadSampleWeek}
                                        onPrimaryAction={() => setFriendModal({ open: true, friend: null })}
                                        primaryLabel="ADD MEMBER"
                                    />
                                ) : (
                                    <div className="space-y-2.5">
                                        {activeFriends.map((f) => {
                                            const hasTrips = trips.some(
                                                (t) => t.payerId === f.id || t.riderIds.includes(f.id)
                                            );
                                            return (
                                                <div
                                                    key={f.id}
                                                    className={`flex items-center justify-between p-3.5 rounded-3xl border ${isDark ? 'bg-[#141416] border-white/10' : 'bg-white border-black/10'
                                                        }`}
                                                >
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <Avatar friend={f} size="md" isDark={isDark} />
                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-2">
                                                                <span className="font-semibold text-sm truncate">{f.name}</span>
                                                                {f.isMe && (
                                                                    <span className="px-2 py-0.5 rounded-full bg-[#D71921] text-white font-mono-tech text-[9px] font-bold">
                                                                        ME
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <p className={`font-mono-tech text-[10px] ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                                                                {hasTrips ? 'ACTIVE HISTORY' : 'NO TRIPS YET'}
                                                            </p>
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center gap-1.5 shrink-0">
                                                        {!f.isMe && (
                                                            <button
                                                                onClick={() => {
                                                                    setFriends((prev) =>
                                                                        prev.map((item) => ({ ...item, isMe: item.id === f.id }))
                                                                    );
                                                                    showToast(`${f.name.toUpperCase()} SET AS ME`, 'red');
                                                                }}
                                                                className={`px-2.5 py-1.5 rounded-full font-mono-tech text-[9px] border ${isDark
                                                                        ? 'bg-[#1E1E22] border-white/10 text-zinc-300'
                                                                        : 'bg-[#F2F2F0] border-black/10 text-zinc-700'
                                                                    }`}
                                                            >
                                                                SET ME
                                                            </button>
                                                        )}
                                                        <button
                                                            onClick={() => setFriendModal({ open: true, friend: f })}
                                                            className={`p-2 rounded-full border ${isDark
                                                                    ? 'bg-[#1E1E22] border-white/10 text-zinc-300'
                                                                    : 'bg-[#F2F2F0] border-black/10 text-zinc-700'
                                                                }`}
                                                            aria-label="Edit friend"
                                                        >
                                                            <Edit3 className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}

                                {/* Archived Crew */}
                                {archivedFriends.length > 0 && (
                                    <div
                                        className={`rounded-3xl border p-4 space-y-3 ${isDark ? 'bg-[#141416]/60 border-white/10' : 'bg-white/60 border-black/10'
                                            }`}
                                    >
                                        <div className={`flex items-center gap-2 font-mono-tech text-[10px] tracking-[0.16em] ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                                            <Archive className="w-3.5 h-3.5" />
                                            ARCHIVED CREW ({archivedFriends.length})
                                        </div>
                                        {archivedFriends.map((f) => (
                                            <div key={f.id} className="flex items-center justify-between">
                                                <div className="flex items-center gap-2.5 opacity-60">
                                                    <Avatar friend={f} size="sm" isDark={isDark} />
                                                    <span className="text-sm">{f.name}</span>
                                                </div>
                                                <button
                                                    onClick={() => {
                                                        setFriends((prev) =>
                                                            prev.map((item) =>
                                                                item.id === f.id ? { ...item, archived: false } : item
                                                            )
                                                        );
                                                        showToast(`${f.name.toUpperCase()} RESTORED`, 'emerald');
                                                    }}
                                                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-full font-mono-tech text-[10px] border ${isDark
                                                            ? 'bg-[#1E1E22] border-white/10 text-zinc-200'
                                                            : 'bg-[#F2F2F0] border-black/10 text-zinc-800'
                                                        }`}
                                                >
                                                    <RotateCcw className="w-3 h-3" /> RESTORE
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </motion.div>
                        )}
                    </AnimatePresence>
                </main>

                {/* ============================================================
            PWA UPDATE READY PILL & INSTALL BANNER (ABOVE BOTTOM DOCK)
           ============================================================ */}
                <AnimatePresence>
                    {activeBottomPill && (
                        <motion.div
                            key={activeBottomPill.key}
                            initial={{ opacity: 0, y: 16, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 12, scale: 0.98 }}
                            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                            style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 86px)' }}
                            className="fixed left-1/2 -translate-x-1/2 z-30 w-[calc(100%-2rem)] max-w-[416px]"
                        >
                            <div
                                className={`flex items-center justify-between gap-2 pl-3.5 pr-2 py-2 rounded-full border backdrop-blur-2xl shadow-xl ${isDark
                                        ? 'bg-[#141416]/92 border-white/15 text-zinc-100'
                                        : 'bg-white/92 border-black/15 text-[#0A0A0B]'
                                    }`}
                            >
                                <div className="flex items-center gap-2 min-w-0">
                                    <span className="w-2 h-2 rounded-full bg-[#D71921] shrink-0 animate-pulse" />
                                    <span className="font-mono-tech text-[9.5px] font-bold tracking-wider uppercase truncate">
                                        {activeBottomPill.label}
                                    </span>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                    <button
                                        type="button"
                                        onClick={activeBottomPill.onAction}
                                        className="px-3 py-1 rounded-full bg-[#D71921] hover:bg-[#c0151c] text-white font-mono-tech text-[9.5px] font-bold tracking-wider transition-transform active:scale-95"
                                    >
                                        {activeBottomPill.actionLabel}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={activeBottomPill.onDismiss}
                                        aria-label={activeBottomPill.dismissLabel}
                                        className={`p-1.5 rounded-full transition-colors ${isDark
                                                ? 'text-zinc-400 hover:text-white hover:bg-white/10'
                                                : 'text-zinc-500 hover:text-black hover:bg-black/5'
                                            }`}
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* ============================================================
            FLOATING GLASSMORPHIC BOTTOM DOCK
           ============================================================ */}
                <nav
                    style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 16px)' }}
                    className="fixed left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-[416px]"
                >
                    <div
                        className={`grid grid-cols-4 p-1.5 rounded-full border backdrop-blur-2xl shadow-2xl ${isDark
                                ? 'bg-[#141416]/85 border-white/15'
                                : 'bg-white/85 border-black/15'
                            }`}
                    >
                        {[
                            { id: 'log', label: 'LOG', icon: Plus },
                            { id: 'feed', label: 'FEED', icon: FileText },
                            { id: 'weekly', label: 'WEEKLY', icon: Receipt },
                            { id: 'crew', label: 'CREW', icon: Users },
                        ].map((tab) => {
                            const Icon = tab.icon;
                            const active = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`relative flex flex-col items-center justify-center py-2 rounded-full transition-colors ${active
                                            ? isDark
                                                ? 'text-white'
                                                : 'text-[#0A0A0B]'
                                            : isDark
                                                ? 'text-zinc-400'
                                                : 'text-zinc-600'
                                        }`}
                                >
                                    <Icon className="w-4 h-4 mb-0.5" />
                                    <span className="font-mono-tech text-[9px] font-bold tracking-wider">
                                        {tab.label}
                                    </span>
                                    {active && (
                                        <motion.div
                                            layoutId="nav-red-dot"
                                            transition={{ type: 'spring', stiffness: 460, damping: 30 }}
                                            className="w-1.5 h-1.5 rounded-full bg-[#D71921] mt-0.5"
                                        />
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </nav>

                {/* ============================================================
            MODALS / BOTTOM SHEETS
           ============================================================ */}

                {/* 1. Edit Trip Bottom Sheet */}
                <EditTripSheet
                    trip={editingTrip}
                    onClose={() => setEditingTrip(null)}
                    friends={friends}
                    isDark={isDark}
                    currencyObj={currencyObj}
                    onError={(msg) => showToast(msg, 'red')}
                    onSave={(updated) => {
                        setTrips((prev) => {
                            const nextTrips = prev.map((t) => (t.id === updated.id ? updated : t));
                            setSettlements((prevS) => pruneOrphanedTransfers(nextTrips, prevS, friends));
                            return nextTrips;
                        });
                        setEditingTrip(null);
                        showToast('TRIP UPDATED', 'emerald');
                    }}
                    onDelete={(id) => {
                        setTrips((prev) => {
                            const nextTrips = prev.filter((t) => t.id !== id);
                            setSettlements((prevS) => pruneOrphanedTransfers(nextTrips, prevS, friends));
                            return nextTrips;
                        });
                        setEditingTrip(null);
                        showToast('TRIP DELETED', 'red');
                    }}
                />

                {/* 2. Add / Edit Friend Bottom Sheet */}
                <FriendModalSheet
                    open={friendModal.open}
                    friend={friendModal.friend}
                    onClose={() => setFriendModal({ open: false, friend: null })}
                    isDark={isDark}
                    hasTripHistory={(id) =>
                        trips.some((t) => t.payerId === id || t.riderIds.includes(id))
                    }
                    onSave={(data) => {
                        if (friendModal.friend) {
                            setFriends((prev) =>
                                prev.map((f) => {
                                    if (f.id === friendModal.friend.id) return { ...f, ...data };
                                    if (data.isMe) return { ...f, isMe: false };
                                    return f;
                                })
                            );
                            showToast('MEMBER UPDATED', 'emerald');
                        } else {
                            const isFirst = activeFriends.length === 0;
                            const newFriend = {
                                id: uid(),
                                ...data,
                                isMe: data.isMe || isFirst,
                                archived: false,
                            };
                            setFriends((prev) => {
                                const base = newFriend.isMe ? prev.map((f) => ({ ...f, isMe: false })) : prev;
                                return [...base, newFriend];
                            });
                            showToast(`${data.name.toUpperCase()} ADDED`, 'emerald');
                        }
                        markOnboarded();
                        setFriendModal({ open: false, friend: null });
                    }}
                    onArchive={(id) => {
                        setFriends((prev) =>
                            prev.map((f) => (f.id === id ? { ...f, archived: true, isMe: false } : f))
                        );
                        setFriendModal({ open: false, friend: null });
                        showToast('MEMBER ARCHIVED', 'red');
                    }}
                    onDelete={(id) => {
                        setFriends((prev) => prev.filter((f) => f.id !== id));
                        setFriendModal({ open: false, friend: null });
                        showToast('MEMBER REMOVED', 'red');
                    }}
                />

                {/* 3. Thermal Receipt Share Modal */}
                <BottomSheet
                    open={receiptOpen}
                    onClose={() => setReceiptOpen(false)}
                    title="THERMAL RECEIPT"
                    subtitle={allUnsettledMode ? 'ALL UNSETTLED' : formatWeekRange(selectedMonday)}
                    isDark={isDark}
                >
                    <div className="bg-[#F8F8F6] text-[#0A0A0B] p-5 rounded-2xl border border-black/15 font-mono-tech text-xs space-y-3 shadow-inner">
                        <div className="text-center space-y-0.5 pb-3 border-b border-dashed border-black/30">
                            <div className="font-dot text-lg font-bold tracking-[0.2em]">CO.RIDE RECEIPT</div>
                            <div className="text-[10px] text-zinc-600">
                                {allUnsettledMode ? 'ALL UNSETTLED PERIOD' : formatWeekRange(selectedMonday)}
                            </div>
                            <div className="text-[10px] text-zinc-600">
                                TRIPS: {periodTrips.length} · TOTAL: <Money paise={totalPeriodSpendPaise} currency={currencyObj} variant="mono" />
                            </div>
                        </div>

                        <div className="space-y-1.5 pb-3 border-b border-dashed border-black/30">
                            <div className="flex justify-between text-[10px] text-zinc-600 font-bold">
                                <span>MEMBER</span>
                                <span>PAID / SHARE</span>
                            </div>
                            {friends
                                .filter((f) => {
                                    const s = totalPeriodStatsMap[f.id];
                                    return s && (s.paidPaise > 0 || s.sharePaise > 0);
                                })
                                .map((f) => {
                                    const tot = totalPeriodStatsMap[f.id];
                                    return (
                                        <div key={f.id} className="flex justify-between gap-2 min-w-0">
                                            <span className="truncate">{f.name}</span>
                                            <span className="shrink-0">
                                                <Money paise={tot.paidPaise} currency={currencyObj} variant="mono" compact /> / <Money paise={tot.sharePaise} currency={currencyObj} variant="mono" compact />
                                            </span>
                                        </div>
                                    );
                                })}
                        </div>

                        <div className="space-y-1.5">
                            <div className="text-[10px] text-zinc-600 font-bold">
                                SETTLEMENT TRANSFERS · {simplifyDebtsEnabled ? 'SIMPLIFIED' : 'DIRECT'}
                            </div>
                            {activeTransfers.length === 0 ? (
                                <div className="text-[#047857] font-bold">● ALL SETTLED · <Money paise={0} currency={currencyObj} variant="mono" /> DUE</div>
                            ) : (
                                activeTransfers.map((tr, i) => (
                                    <div key={i} className="flex justify-between gap-2 font-bold min-w-0">
                                        <span className="truncate">
                                            {friendMap[tr.fromId]?.name} → {friendMap[tr.toId]?.name}
                                        </span>
                                        <span className="shrink-0">
                                            <Money paise={tr.amountPaise} currency={currencyObj} variant="mono" />
                                        </span>
                                    </div>
                                ))
                            )}
                        </div>

                        <div className="pt-3 border-t border-dashed border-black/30 text-center text-[9px] text-zinc-600 tracking-widest">
                            *** GENERATED BY CO.RIDE ***
                        </div>
                    </div>

                    <button
                        onClick={() =>
                            copyTextToClipboard(buildWhatsAppSummary(), 'WHATSAPP SUMMARY COPIED')
                        }
                        className="w-full py-3.5 rounded-full bg-[#D71921] text-white font-mono-tech text-xs font-bold tracking-wider flex items-center justify-center gap-2 transition-transform active:scale-95"
                    >
                        <Copy className="w-4 h-4" />
                        COPY WHATSAPP SUMMARY
                    </button>
                </BottomSheet>

                {/* 4. Settings & Backup/Restore Sheet */}
                <SettingsSheet
                    open={settingsOpen}
                    onClose={() => setSettingsOpen(false)}
                    isDark={isDark}
                    onToggleTheme={() => setTheme(isDark ? 'light' : 'dark')}
                    needRefresh={needRefresh}
                    checkingUpdates={checkingUpdates}
                    onCheckForUpdates={() => checkForUpdates({ manual: true })}
                    onApplyUpdate={applyAppUpdate}
                    currency={currency}
                    currencyObj={currencyObj}
                    onChangeCurrency={(nextCode) => {
                        if (!isValidCurrency(nextCode)) return;
                        setCurrency(nextCode);
                        showToast(`CURRENCY · ${getCurrencyObj(nextCode).label}`, 'emerald');
                    }}
                    presets={presets}
                    onUpdatePresets={(newPresets) => {
                        setPresets(newPresets);
                        showToast('PRESETS UPDATED', 'emerald');
                    }}
                    exportData={() => ({
                        version: 1,
                        exportedAt: new Date().toISOString(),
                        currency,
                        theme,
                        simplifyDebts: simplifyDebtsEnabled,
                        friends,
                        trips,
                        settlements,
                        presets,
                    })}
                    onRestoreData={(parsed) => {
                        const validFriends =
                            parsed &&
                            typeof parsed === 'object' &&
                            !Array.isArray(parsed) &&
                            Array.isArray(parsed.friends) &&
                            parsed.friends.every(
                                (f) => f && typeof f === 'object' && typeof f.id === 'string' && typeof f.name === 'string'
                            );
                        const validTrips =
                            parsed &&
                            typeof parsed === 'object' &&
                            !Array.isArray(parsed) &&
                            Array.isArray(parsed.trips) &&
                            parsed.trips.every(
                                (t) =>
                                    t &&
                                    typeof t === 'object' &&
                                    typeof t.id === 'string' &&
                                    typeof t.payerId === 'string' &&
                                    Number.isFinite(t.amountPaise) &&
                                    t.amountPaise > 0 &&
                                    Array.isArray(t.riderIds)
                            );
                        if (!validFriends || !validTrips) {
                            showToast('INVALID BACKUP JSON', 'red');
                            return false;
                        }
                        const validSettlements = Array.isArray(parsed.settlements)
                            ? parsed.settlements.filter((s) => s && typeof s === 'object' && typeof s.id === 'string')
                            : [];
                        const restoredActive = parsed.friends.filter((f) => !f.archived);
                        const restoredMe = restoredActive.find((f) => f.isMe) || restoredActive[0] || null;
                        const restoredIds = restoredActive.map((f) => f.id);

                        setFriends(parsed.friends);
                        setTrips(parsed.trips);
                        setSettlements(validSettlements);
                        if (Array.isArray(parsed.presets) && parsed.presets.length) {
                            const cleanPresets = parsed.presets.filter((n) => Number.isFinite(n) && n > 0);
                            if (cleanPresets.length) setPresets(cleanPresets);
                        }
                        if (isValidCurrency(parsed.currency)) {
                            setCurrency(parsed.currency);
                        }
                        if (parsed.theme === 'light' || parsed.theme === 'dark') {
                            setTheme(parsed.theme);
                        }
                        setSimplifyDebtsEnabled(parsed.simplifyDebts === true);
                        setLastPayerId(restoredMe?.id || null);
                        setLastRiderIds(restoredIds);
                        setLogPayerId(restoredMe?.id || '');
                        setLogRiderIds(restoredIds);
                        markOnboarded();
                        setDemoModePersisted(false);
                        setOnboardingOpen(false);
                        setSettingsOpen(false);
                        showToast('BACKUP RESTORED SUCCESSFULLY', 'emerald');
                        return true;
                    }}
                    onCopyJson={(txt) => copyTextToClipboard(txt, 'BACKUP JSON COPIED')}
                    onLoadSample={() => {
                        handleLoadSampleWeek();
                        setSettingsOpen(false);
                    }}
                    onResetAll={() => {
                        handleResetAllData();
                        setSettingsOpen(false);
                    }}
                />

                {/* 5. First-Visit 2-Step Onboarding Sheet */}
                <OnboardingSheet
                    open={onboardingOpen}
                    isDark={isDark}
                    initialCurrency={currency}
                    onComplete={handleCompleteOnboarding}
                    onTryDemo={handleLoadSampleWeek}
                    onSkip={handleSkipOnboarding}
                />
            </div>
        </div>
    );
}

// ============================================================================
// SUB-COMPONENTS
// ============================================================================

function EmptyStateCard({
    isDark,
    title,
    subtitle,
    onLoadSample,
    onPrimaryAction,
    primaryLabel,
}) {
    return (
        <div
            className={`rounded-3xl border p-7 text-center space-y-4 ${isDark
                    ? 'bg-[#141416] border-white/10 dot-matrix-dark'
                    : 'bg-white border-black/10 dot-matrix-light'
                }`}
        >
            <div className="font-dot text-4xl tracking-[0.25em] text-[#D71921]">● ○ ●</div>
            <div className="space-y-1">
                <h2 className="font-dot text-xl font-bold tracking-wider">{title}</h2>
                <p className={`text-xs max-w-xs mx-auto ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    {subtitle}
                </p>
            </div>
            <div className="flex flex-col gap-2 pt-2">
                <button
                    onClick={onPrimaryAction}
                    className="w-full py-3 rounded-full bg-[#D71921] text-white font-mono-tech text-xs font-bold tracking-wider transition-transform active:scale-95"
                >
                    {primaryLabel}
                </button>
                <button
                    onClick={onLoadSample}
                    className={`w-full py-3 rounded-full border font-mono-tech text-xs font-bold tracking-wider inline-flex items-center justify-center gap-2 transition-transform active:scale-95 ${isDark
                            ? 'bg-[#1E1E22] border-white/15 text-zinc-200'
                            : 'bg-[#F2F2F0] border-black/15 text-zinc-800'
                        }`}
                >
                    <Sparkles className="w-3.5 h-3.5 text-[#D71921]" />
                    LOAD SAMPLE WEEK
                </button>
            </div>
        </div>
    );
}

function EditTripSheet({ trip, onClose, friends, isDark, currencyObj, onError, onSave, onDelete }) {
    const [date, setDate] = useState('');
    const [timeOfDay, setTimeOfDay] = useState('MORNING');
    const [amountStr, setAmountStr] = useState('');
    const [payerId, setPayerId] = useState('');
    const [riderIds, setRiderIds] = useState([]);
    const [note, setNote] = useState('');
    const [settled, setSettled] = useState(false);

    useEffect(() => {
        if (!trip) return;
        setDate(trip.date);
        setTimeOfDay(trip.timeOfDay);
        setAmountStr(String((trip.amountPaise / 100).toFixed(2)).replace(/\.00$/, ''));
        setPayerId(trip.payerId);
        setRiderIds(trip.riderIds);
        setNote(trip.note || '');
        setSettled(Boolean(trip.settled));
    }, [trip]);

    const selectableFriends = useMemo(() => {
        if (!trip) return friends.filter((f) => !f.archived);
        const participantSet = new Set([trip.payerId, ...(trip.riderIds || [])]);
        return friends.filter((f) => !f.archived || participantSet.has(f.id));
    }, [friends, trip]);

    const handleSave = () => {
        const paise = parseAmountToPaise(amountStr);
        if (paise <= 0) {
            onError?.('ENTER A VALID FARE AMOUNT');
            return;
        }
        if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            onError?.('SELECT A VALID DATE');
            return;
        }
        if (!payerId) {
            onError?.('SELECT WHO PAID');
            return;
        }
        if (riderIds.length === 0) {
            onError?.('SELECT AT LEAST 1 RIDER');
            return;
        }
        onSave({
            ...trip,
            date,
            timeOfDay,
            amountPaise: paise,
            payerId,
            riderIds: [...new Set(riderIds)],
            note: note.trim(),
            settled,
        });
    };

    const labelMuted = isDark ? 'text-zinc-400' : 'text-zinc-600';

    return (
        <BottomSheet
            open={Boolean(trip)}
            onClose={onClose}
            title="EDIT TRIP"
            subtitle={trip ? formatDateHeader(trip.date) : ''}
            isDark={isDark}
        >
            {trip && (
                <div className="space-y-4">
                    <div className="grid grid-cols-3 gap-1.5">
                        {['MORNING', 'EVENING', 'OTHER'].map((tod) => (
                            <button
                                key={tod}
                                onClick={() => setTimeOfDay(tod)}
                                className={`py-2 rounded-full font-mono-tech text-[10px] font-bold border ${timeOfDay === tod
                                        ? 'bg-[#D71921] border-[#D71921] text-white'
                                        : isDark
                                            ? 'bg-[#1E1E22] border-white/10 text-zinc-300'
                                            : 'bg-[#F2F2F0] border-black/10 text-zinc-700'
                                    }`}
                            >
                                {tod}
                            </button>
                        ))}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label htmlFor="edit-trip-amount" className={`font-mono-tech text-[10px] block mb-1 ${labelMuted}`}>
                                AMOUNT (<CurrencySymbol symbol={currencyObj.symbol} variant="mono" className="!mr-0" />)
                            </label>
                            <input
                                id="edit-trip-amount"
                                type="text"
                                inputMode="decimal"
                                value={amountStr}
                                onChange={(e) => setAmountStr(sanitizeAmountInput(e.target.value))}
                                className={`w-full px-3.5 py-2.5 rounded-2xl border font-mono-tech text-base outline-none ${isDark
                                        ? 'bg-[#1E1E22] border-white/10 text-white'
                                        : 'bg-[#F2F2F0] border-black/10 text-[#0A0A0B]'
                                    }`}
                            />
                        </div>
                        <div>
                            <label htmlFor="edit-trip-date" className={`font-mono-tech text-[10px] block mb-1 ${labelMuted}`}>DATE</label>
                            <input
                                id="edit-trip-date"
                                type="date"
                                value={date}
                                onChange={(e) => e.target.value && setDate(e.target.value)}
                                className={`w-full px-3.5 py-2.5 rounded-2xl border font-mono-tech text-base outline-none ${isDark
                                        ? 'bg-[#1E1E22] border-white/10 text-white'
                                        : 'bg-[#F2F2F0] border-black/10 text-[#0A0A0B]'
                                    }`}
                            />
                        </div>
                    </div>

                    <div>
                        <span className={`font-mono-tech text-[10px] block mb-1.5 ${labelMuted}`}>
                            PAID BY
                        </span>
                        <div className="flex gap-1.5 flex-wrap">
                            {selectableFriends.map((f) => (
                                <button
                                    key={f.id}
                                    onClick={() => setPayerId(f.id)}
                                    className={`px-3 py-1.5 rounded-full text-xs border ${payerId === f.id
                                            ? isDark
                                                ? 'bg-white text-black border-white font-semibold'
                                                : 'bg-[#0A0A0B] text-white border-[#0A0A0B] font-semibold'
                                            : isDark
                                                ? 'bg-[#1E1E22] border-white/10 text-zinc-300'
                                                : 'bg-[#F2F2F0] border-black/10 text-zinc-700'
                                        }`}
                                >
                                    {f.name}{f.archived ? ' (ARC)' : ''}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div>
                        <span className={`font-mono-tech text-[10px] block mb-1.5 ${labelMuted}`}>
                            RIDERS ({riderIds.length})
                        </span>
                        <div className="flex gap-1.5 flex-wrap">
                            {selectableFriends.map((f) => {
                                const active = riderIds.includes(f.id);
                                return (
                                    <button
                                        key={f.id}
                                        onClick={() =>
                                            setRiderIds((prev) =>
                                                prev.includes(f.id) ? prev.filter((id) => id !== f.id) : [...prev, f.id]
                                            )
                                        }
                                        className={`px-3 py-1.5 rounded-full text-xs border ${active
                                                ? 'bg-[#D71921] border-[#D71921] text-white font-semibold'
                                                : isDark
                                                    ? 'bg-[#1E1E22] border-white/10 text-zinc-300'
                                                    : 'bg-[#F2F2F0] border-black/10 text-zinc-700'
                                            }`}
                                    >
                                        {f.name}{f.archived ? ' (ARC)' : ''}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div>
                        <label htmlFor="edit-trip-note" className={`font-mono-tech text-[10px] block mb-1 ${labelMuted}`}>NOTE</label>
                        <input
                            id="edit-trip-note"
                            type="text"
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            placeholder="Optional note..."
                            className={`w-full px-3.5 py-2.5 rounded-2xl border text-base outline-none ${isDark
                                    ? 'bg-[#1E1E22] border-white/10 text-white'
                                    : 'bg-[#F2F2F0] border-black/10 text-[#0A0A0B]'
                                }`}
                        />
                    </div>

                    <label htmlFor="edit-trip-settled" className="flex items-center justify-between p-3 rounded-2xl border border-dashed border-zinc-500/30 cursor-pointer">
                        <span className="font-mono-tech text-xs">MARK AS SETTLED</span>
                        <input
                            id="edit-trip-settled"
                            type="checkbox"
                            checked={settled}
                            onChange={(e) => setSettled(e.target.checked)}
                            className="accent-[#047857] w-4 h-4"
                        />
                    </label>

                    <div className="flex gap-2 pt-2">
                        <button
                            aria-label="Delete trip"
                            onClick={() => onDelete(trip.id)}
                            className={`px-4 py-3 rounded-full border font-mono-tech text-xs font-bold ${isDark ? 'border-white/10 bg-[#1E1E22] text-[#FF5A60]' : 'border-black/10 bg-[#F2F2F0] text-[#B91C1C]'
                                }`}
                        >
                            <Trash2 className="w-4 h-4" />
                        </button>
                        <button
                            onClick={handleSave}
                            className="flex-1 py-3 rounded-full bg-[#D71921] text-white font-mono-tech text-xs font-bold tracking-wider"
                        >
                            SAVE CHANGES
                        </button>
                    </div>
                </div>
            )}
        </BottomSheet>
    );
}

function FriendModalSheet({
    open,
    friend,
    onClose,
    isDark,
    hasTripHistory,
    onSave,
    onArchive,
    onDelete,
}) {
    const [name, setName] = useState('');
    const [initials, setInitials] = useState('');
    const [avatarStyle, setAvatarStyle] = useState('mono-light');
    const [isMe, setIsMe] = useState(false);

    useEffect(() => {
        if (friend) {
            setName(friend.name);
            setInitials(friend.initials);
            setAvatarStyle(friend.avatarStyle || 'mono-light');
            setIsMe(Boolean(friend.isMe));
        } else {
            setName('');
            setInitials('');
            setAvatarStyle('mono-light');
            setIsMe(false);
        }
    }, [friend, open]);

    const handleSubmit = () => {
        if (!name.trim()) return;
        onSave({
            name: name.trim(),
            initials: (initials.trim() || getInitials(name)).slice(0, 2).toUpperCase(),
            avatarStyle,
            isMe,
        });
    };

    const historyExists = friend ? hasTripHistory(friend.id) : false;
    const labelMuted = isDark ? 'text-zinc-400' : 'text-zinc-600';

    return (
        <BottomSheet
            open={open}
            onClose={onClose}
            title={friend ? 'EDIT MEMBER' : 'ADD MEMBER'}
            isDark={isDark}
        >
            <div className="space-y-4">
                <div className="grid grid-cols-3 gap-3">
                    <div className="col-span-2">
                        <label htmlFor="friend-name-input" className={`font-mono-tech text-[10px] block mb-1 ${labelMuted}`}>NAME</label>
                        <input
                            id="friend-name-input"
                            type="text"
                            placeholder="e.g., Priya"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className={`w-full px-3.5 py-2.5 rounded-2xl border text-base outline-none ${isDark
                                    ? 'bg-[#1E1E22] border-white/10 text-white'
                                    : 'bg-[#F2F2F0] border-black/10 text-[#0A0A0B]'
                                }`}
                        />
                    </div>
                    <div>
                        <label htmlFor="friend-initials-input" className={`font-mono-tech text-[10px] block mb-1 ${labelMuted}`}>
                            INITIALS
                        </label>
                        <input
                            id="friend-initials-input"
                            type="text"
                            maxLength={2}
                            placeholder={getInitials(name || 'AA')}
                            value={initials}
                            onChange={(e) => setInitials(e.target.value.toUpperCase())}
                            className={`w-full px-3.5 py-2.5 rounded-2xl border font-mono-tech text-base uppercase text-center outline-none ${isDark
                                    ? 'bg-[#1E1E22] border-white/10 text-white'
                                    : 'bg-[#F2F2F0] border-black/10 text-[#0A0A0B]'
                                }`}
                        />
                    </div>
                </div>

                <div>
                    <span className={`font-mono-tech text-[10px] block mb-2 ${labelMuted}`}>
                        AVATAR FINISH
                    </span>
                    <div className="flex items-center gap-3">
                        {AVATAR_STYLES.map((st) => (
                            <button
                                key={st.id}
                                aria-label={`Avatar style ${st.id}`}
                                onClick={() => setAvatarStyle(st.id)}
                                className={`w-10 h-10 rounded-full font-mono-tech text-xs font-bold border-2 transition-transform ${st.bg
                                    } ${avatarStyle === st.id
                                        ? 'scale-110 ring-2 ring-[#D71921] ring-offset-2 ring-offset-transparent'
                                        : 'opacity-70'
                                    }`}
                            >
                                {(initials || getInitials(name || 'AA')).slice(0, 2)}
                            </button>
                        ))}
                    </div>
                </div>

                <label htmlFor="friend-is-me" className="flex items-center justify-between p-3 rounded-2xl border border-dashed border-zinc-500/30 cursor-pointer">
                    <div>
                        <div className="font-mono-tech text-xs font-bold">DESIGNATE AS "ME"</div>
                        <div className={`text-[11px] ${labelMuted}`}>
                            Highlights your payables &amp; receivables first
                        </div>
                    </div>
                    <input
                        id="friend-is-me"
                        type="checkbox"
                        checked={isMe}
                        onChange={(e) => setIsMe(e.target.checked)}
                        className="accent-[#D71921] w-4 h-4"
                    />
                </label>

                <div className="flex gap-2 pt-2">
                    {friend && (
                        <button
                            onClick={() => (historyExists ? onArchive(friend.id) : onDelete(friend.id))}
                            className={`px-4 py-3 rounded-full border font-mono-tech text-xs font-bold inline-flex items-center gap-1.5 ${isDark ? 'border-white/10 bg-[#1E1E22] text-[#FF5A60]' : 'border-black/10 bg-[#F2F2F0] text-[#B91C1C]'
                                }`}
                        >
                            {historyExists ? <Archive className="w-4 h-4" /> : <Trash2 className="w-4 h-4" />}
                            {historyExists ? 'ARCHIVE' : 'DELETE'}
                        </button>
                    )}
                    <button
                        onClick={handleSubmit}
                        className="flex-1 py-3 rounded-full bg-[#D71921] text-white font-mono-tech text-xs font-bold tracking-wider"
                    >
                        {friend ? 'SAVE MEMBER' : 'ADD TO CREW'}
                    </button>
                </div>
            </div>
        </BottomSheet>
    );
}

function SettingsSheet({
    open,
    onClose,
    isDark,
    onToggleTheme,
    needRefresh,
    checkingUpdates,
    onCheckForUpdates,
    onApplyUpdate,
    currency,
    currencyObj,
    onChangeCurrency,
    presets,
    onUpdatePresets,
    exportData,
    onRestoreData,
    onCopyJson,
    onLoadSample,
    onResetAll,
}) {
    const [presetInput, setPresetInput] = useState(presets.join(', '));
    const [pasteJson, setPasteJson] = useState('');
    const [confirmReset, setConfirmReset] = useState(false);
    const fileRef = useRef(null);

    useEffect(() => {
        setPresetInput(presets.join(', '));
        setConfirmReset(false);
    }, [presets, open]);

    const handleSavePresets = () => {
        const nums = presetInput
            .split(',')
            .map((s) => parseInt(s.trim(), 10))
            .filter((n) => !isNaN(n) && n > 0)
            .slice(0, 6);
        if (nums.length > 0) onUpdatePresets(nums);
    };

    const handleDownloadBackup = () => {
        const json = JSON.stringify(exportData(), null, 2);
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `coride-backup-${todayISO()}.json`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const handleFileUpload = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            try {
                onRestoreData(JSON.parse(reader.result));
            } catch {
                onRestoreData({});
            }
        };
        reader.readAsText(file);
        e.target.value = '';
    };

    const labelMuted = isDark ? 'text-zinc-400' : 'text-zinc-600';

    return (
        <BottomSheet open={open} onClose={onClose} title="SYSTEM SETTINGS" isDark={isDark}>
            <div className="space-y-5">
                {/* Appearance */}
                <div className="flex items-center justify-between">
                    <div>
                        <div className="font-mono-tech text-xs font-bold">APPEARANCE</div>
                        <div className={`text-[11px] ${labelMuted}`}>
                            {isDark ? 'Matte Obsidian Dark' : 'Industrial Light'}
                        </div>
                    </div>
                    <button
                        onClick={onToggleTheme}
                        className={`px-4 py-2 rounded-full font-mono-tech text-[10px] font-bold border ${isDark
                                ? 'bg-[#1E1E22] border-white/15 text-white'
                                : 'bg-[#F2F2F0] border-black/15 text-[#0A0A0B]'
                            }`}
                    >
                        SWITCH TO {isDark ? 'LIGHT' : 'DARK'}
                    </button>
                </div>

                {/* Currency Switcher */}
                <div className="space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="font-mono-tech text-xs font-bold">CURRENCY</span>
                        <span className={`font-mono-tech text-[10px] ${labelMuted}`}>
                            <CurrencySymbol
                                symbol={currencyObj.symbol}
                                variant="mono"
                                className={currencyObj.symbol === '₹' ? '!mr-0' : ''}
                            />{' '}
                            {currencyObj.code}
                        </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                        {CURRENCIES.map((c) => {
                            const active = currency === c.code;
                            return (
                                <button
                                    key={c.code}
                                    type="button"
                                    onClick={() => onChangeCurrency(c.code)}
                                    className={`py-2 rounded-full font-mono-tech text-[10px] font-bold border transition-transform active:scale-95 ${active
                                            ? 'bg-[#D71921] border-[#D71921] text-white'
                                            : isDark
                                                ? 'bg-[#1E1E22] border-white/10 text-zinc-300 hover:border-white/25'
                                                : 'bg-[#F2F2F0] border-black/10 text-zinc-700 hover:border-black/25'
                                        }`}
                                >
                                    <CurrencySymbol
                                        symbol={c.symbol}
                                        variant="mono"
                                        className={c.symbol === '₹' ? '!mr-0' : ''}
                                    />{' '}
                                    {c.code}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Quick-Fare Presets */}
                <div className="space-y-2">
                    <label htmlFor="settings-presets-input" className={`font-mono-tech text-[10px] block ${labelMuted}`}>
                        QUICK-FARE PRESETS (COMMA SEPARATED <CurrencySymbol symbol={currencyObj.symbol} variant="mono" className="!mr-0" />)
                    </label>
                    <div className="flex gap-2">
                        <input
                            id="settings-presets-input"
                            type="text"
                            value={presetInput}
                            onChange={(e) => setPresetInput(e.target.value)}
                            className={`flex-1 min-w-0 px-3.5 py-2 rounded-2xl border font-mono-tech text-base outline-none ${isDark
                                    ? 'bg-[#1E1E22] border-white/10 text-white'
                                    : 'bg-[#F2F2F0] border-black/10 text-[#0A0A0B]'
                                }`}
                        />
                        <button
                            onClick={handleSavePresets}
                            className="px-4 py-2 rounded-2xl bg-[#D71921] text-white font-mono-tech text-[10px] font-bold"
                        >
                            SAVE
                        </button>
                    </div>
                </div>

                {/* Backup & Restore */}
                <div
                    className={`pt-4 border-t border-dashed space-y-3 ${isDark ? 'border-white/10' : 'border-black/10'
                        }`}
                >
                    <div className={`font-mono-tech text-[10px] tracking-[0.16em] ${labelMuted}`}>
                        LOCALSTORAGE BACKUP / RESTORE
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            onClick={handleDownloadBackup}
                            className={`py-2.5 rounded-2xl border font-mono-tech text-[10px] font-bold inline-flex items-center justify-center gap-1.5 ${isDark
                                    ? 'bg-[#1E1E22] border-white/10 text-zinc-200'
                                    : 'bg-[#F2F2F0] border-black/10 text-zinc-800'
                                }`}
                        >
                            <Download className="w-3.5 h-3.5" /> DOWNLOAD JSON
                        </button>
                        <button
                            onClick={() => onCopyJson(JSON.stringify(exportData(), null, 2))}
                            className={`py-2.5 rounded-2xl border font-mono-tech text-[10px] font-bold inline-flex items-center justify-center gap-1.5 ${isDark
                                    ? 'bg-[#1E1E22] border-white/10 text-zinc-200'
                                    : 'bg-[#F2F2F0] border-black/10 text-zinc-800'
                                }`}
                        >
                            <Copy className="w-3.5 h-3.5" /> COPY JSON
                        </button>
                    </div>

                    <input
                        id="settings-file-input"
                        aria-label="Restore backup JSON file"
                        ref={fileRef}
                        type="file"
                        accept=".json"
                        onChange={handleFileUpload}
                        className="hidden"
                    />
                    <button
                        onClick={() => fileRef.current?.click()}
                        className={`w-full py-2.5 rounded-2xl border font-mono-tech text-[10px] font-bold inline-flex items-center justify-center gap-1.5 ${isDark
                                ? 'bg-[#1E1E22] border-white/10 text-zinc-200'
                                : 'bg-[#F2F2F0] border-black/10 text-zinc-800'
                            }`}
                    >
                        <Upload className="w-3.5 h-3.5" /> RESTORE FROM .JSON FILE
                    </button>

                    <div className="flex gap-2">
                        <input
                            id="settings-paste-json"
                            aria-label="Paste backup JSON"
                            type="text"
                            placeholder="Or paste backup JSON here..."
                            value={pasteJson}
                            onChange={(e) => setPasteJson(e.target.value)}
                            className={`flex-1 min-w-0 px-3 py-2 rounded-2xl border font-mono-tech text-base outline-none placeholder:text-xs ${isDark
                                    ? 'bg-[#1E1E22] border-white/10 text-white'
                                    : 'bg-[#F2F2F0] border-black/10 text-[#0A0A0B]'
                                }`}
                        />
                        <button
                            onClick={() => {
                                try {
                                    const ok = onRestoreData(JSON.parse(pasteJson));
                                    if (ok) setPasteJson('');
                                } catch {
                                    onRestoreData({});
                                }
                            }}
                            className="px-3.5 py-2 rounded-2xl bg-[#047857] hover:bg-[#065f46] text-white font-mono-tech text-[10px] font-bold"
                        >
                            IMPORT
                        </button>
                    </div>
                </div>

                {/* Sample Data & Reset */}
                <div
                    className={`pt-4 border-t border-dashed space-y-2 ${isDark ? 'border-white/10' : 'border-black/10'
                        }`}
                >
                    <button
                        onClick={onLoadSample}
                        className={`w-full py-2.5 rounded-full border font-mono-tech text-[11px] font-bold inline-flex items-center justify-center gap-1.5 ${isDark
                                ? 'bg-[#1E1E22] border-white/10 text-zinc-200'
                                : 'bg-[#F2F2F0] border-black/10 text-zinc-800'
                            }`}
                    >
                        <Sparkles className="w-3.5 h-3.5 text-[#D71921]" /> LOAD SAMPLE WEEK
                    </button>

                    {!confirmReset ? (
                        <button
                            onClick={() => setConfirmReset(true)}
                            className={`w-full py-2.5 rounded-full border border-[#D71921]/40 font-mono-tech text-[11px] font-bold ${isDark ? 'text-[#FF5A60]' : 'text-[#B91C1C]'}`}
                        >
                            RESET ALL DATA
                        </button>
                    ) : (
                        <div className="flex gap-2">
                            <button
                                onClick={() => setConfirmReset(false)}
                                className={`flex-1 py-2.5 rounded-full border font-mono-tech text-[11px] ${isDark ? 'border-white/15' : 'border-black/15'
                                    }`}
                            >
                                CANCEL
                            </button>
                            <button
                                onClick={onResetAll}
                                className="flex-1 py-2.5 rounded-full bg-[#D71921] text-white font-mono-tech text-[11px] font-bold"
                            >
                                CONFIRM WIPE
                            </button>
                        </div>
                    )}
                </div>

                {/* App Updates */}
                <div
                    className={`pt-4 border-t border-dashed flex items-center justify-between gap-3 ${isDark ? 'border-white/10' : 'border-black/10'
                        }`}
                >
                    <div className="min-w-0">
                        <div className="font-mono-tech text-xs font-bold">APP UPDATES</div>
                        <div
                            className={`font-mono-tech text-[10px] truncate ${needRefresh
                                    ? isDark
                                        ? 'text-[#FF5A60] font-bold'
                                        : 'text-[#B91C1C] font-bold'
                                    : labelMuted
                                }`}
                        >
                            {needRefresh ? 'UPDATE READY' : 'PWA OFFLINE CACHE ACTIVE'}
                        </div>
                    </div>
                    {needRefresh ? (
                        <button
                            type="button"
                            onClick={onApplyUpdate}
                            className="px-3.5 py-2 rounded-full bg-[#D71921] hover:bg-[#c0151c] text-white font-mono-tech text-[10px] font-bold tracking-wider shrink-0 transition-transform active:scale-95"
                        >
                            UPDATE NOW
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={onCheckForUpdates}
                            disabled={checkingUpdates}
                            className={`px-3.5 py-2 rounded-full border font-mono-tech text-[10px] font-bold tracking-wider shrink-0 transition-transform active:scale-95 disabled:opacity-60 ${isDark
                                    ? 'bg-[#1E1E22] border-white/15 text-zinc-200 hover:border-white/30'
                                    : 'bg-[#F2F2F0] border-black/15 text-[#0A0A0B] hover:border-black/30'
                                }`}
                        >
                            {checkingUpdates ? 'CHECKING...' : 'CHECK FOR UPDATES'}
                        </button>
                    )}
                </div>

                {/* Colophon */}
                <div
                    className={`pt-4 border-t text-center font-mono-tech text-[10px] tracking-[0.14em] uppercase space-y-1 ${isDark ? 'border-white/10 text-zinc-400' : 'border-black/10 text-zinc-600'
                        }`}
                >
                    <div>CO.RIDE v1.0 · OFFLINE-FIRST PWA</div>
                    <div>
                        BUILT BY{' '}
                        <a
                            href="https://github.com/ArchitAgarwal-git"
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`no-underline font-bold transition-colors ${isDark
                                    ? 'text-zinc-200 hover:text-[#FF5A60]'
                                    : 'text-[#0A0A0B] hover:text-[#D71921]'
                                }`}
                        >
                            ARCHIT AGARWAL
                        </a>
                    </div>
                </div>
            </div>
        </BottomSheet>
    );
}

function OnboardingSheet({ open, isDark, initialCurrency, onComplete, onTryDemo, onSkip }) {
    const [step, setStep] = useState(1);
    const [meName, setMeName] = useState('');
    const [meError, setMeError] = useState('');
    const [selectedCurrency, setSelectedCurrency] = useState(initialCurrency || DEFAULT_CURRENCY);
    const [crewChips, setCrewChips] = useState([]);
    const [crewInput, setCrewInput] = useState('');

    useEffect(() => {
        if (!open) return;
        setStep(1);
        setMeName('');
        setMeError('');
        setSelectedCurrency(initialCurrency || DEFAULT_CURRENCY);
        setCrewChips([]);
        setCrewInput('');
    }, [open, initialCurrency]);

    const parseAndMergeChips = (rawText, existing = crewChips) => {
        const parts = rawText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
        if (parts.length === 0) return existing;

        const seen = new Set(existing.map((c) => c.toLowerCase()));
        if (meName.trim()) seen.add(meName.trim().toLowerCase());

        const next = [...existing];
        parts.forEach((part) => {
            const key = part.toLowerCase();
            if (!seen.has(key)) {
                seen.add(key);
                next.push(part);
            }
        });
        return next;
    };

    const handleCrewInputChange = (val) => {
        if (val.includes(',')) {
            const segments = val.split(',');
            const tail = segments.pop() ?? '';
            const committed = segments.join(',');
            if (committed.trim()) {
                setCrewChips((prev) => parseAndMergeChips(committed, prev));
            }
            setCrewInput(tail);
            return;
        }
        setCrewInput(val);
    };

    const handleCommitCrewInput = () => {
        if (!crewInput.trim()) return;
        setCrewChips((prev) => parseAndMergeChips(crewInput, prev));
        setCrewInput('');
    };

    const handleStep1Next = () => {
        if (!meName.trim()) {
            setMeError('ENTER YOUR NAME TO CONTINUE');
            return;
        }
        setMeError('');
        setStep(2);
    };

    const handleFinish = () => {
        const finalCrew = crewInput.trim() ? parseAndMergeChips(crewInput, crewChips) : crewChips;
        onComplete({
            meName: meName.trim(),
            crewNames: finalCrew,
            selectedCurrency,
        });
    };

    const activeCurrencyObj = getCurrencyObj(selectedCurrency);

    return (
        <AnimatePresence>
            {open && (
                <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 bg-black/75 backdrop-blur-md"
                    />
                    <motion.div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="onboarding-title"
                        initial={{ y: 40, opacity: 0, scale: 0.98 }}
                        animate={{ y: 0, opacity: 1, scale: 1 }}
                        exit={{ y: 32, opacity: 0, scale: 0.98 }}
                        transition={{ type: 'spring', damping: 30, stiffness: 340 }}
                        className={`relative z-10 w-full max-w-md max-h-[90dvh] flex flex-col rounded-t-[2rem] sm:rounded-[2rem] border overflow-hidden shadow-2xl ${isDark
                                ? 'bg-[#141416] border-white/15 text-white dot-matrix-dark'
                                : 'bg-white border-black/15 text-[#0A0A0B] dot-matrix-light'
                            }`}
                    >
                        {/* Top Progress Bar */}
                        <div
                            className={`flex items-center justify-between px-5 pt-4 pb-3 border-b ${isDark ? 'border-white/10' : 'border-black/10'
                                }`}
                        >
                            <div className="flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-[#D71921] animate-pulse" />
                                <span className={`font-mono-tech text-[10px] font-bold tracking-[0.18em] uppercase ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                                    CO.RIDE SETUP · 0{step}/02
                                </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <span
                                    className={`h-1.5 w-6 rounded-full transition-colors ${step === 1 ? 'bg-[#D71921]' : isDark ? 'bg-white/30' : 'bg-black/25'
                                        }`}
                                />
                                <span
                                    className={`h-1.5 w-6 rounded-full transition-colors ${step === 2 ? 'bg-[#D71921]' : isDark ? 'bg-white/15' : 'bg-black/10'
                                        }`}
                                />
                            </div>
                        </div>

                        {/* Body */}
                        <div
                            className="overflow-y-auto p-5 space-y-5 custom-scroll"
                            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
                        >
                            <AnimatePresence mode="wait">
                                {step === 1 ? (
                                    <motion.div
                                        key="onboard-step-1"
                                        initial={{ opacity: 0, x: -12 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        exit={{ opacity: 0, x: -12 }}
                                        transition={{ duration: 0.16 }}
                                        className="space-y-5"
                                    >
                                        <div className="space-y-1">
                                            <h2
                                                id="onboarding-title"
                                                className="font-dot text-2xl font-bold tracking-wider uppercase leading-tight"
                                            >
                                                WHO&apos;S DRIVING THE LOG?
                                            </h2>
                                            <p
                                                className={`text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-600'
                                                    }`}
                                            >
                                                Set your profile name (tagged as ME) and pick your ledger currency.
                                            </p>
                                        </div>

                                        <div className="space-y-1.5">
                                            <label
                                                htmlFor="onboarding-me-name"
                                                className={`font-mono-tech text-[10px] tracking-[0.16em] uppercase block ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}
                                            >
                                                YOUR NAME (ME PROFILE)
                                            </label>
                                            <input
                                                id="onboarding-me-name"
                                                type="text"
                                                autoFocus
                                                placeholder="e.g., Aarav"
                                                value={meName}
                                                onChange={(e) => {
                                                    setMeName(e.target.value);
                                                    if (meError) setMeError('');
                                                }}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter') {
                                                        e.preventDefault();
                                                        handleStep1Next();
                                                    }
                                                }}
                                                className={`w-full px-4 py-3 rounded-2xl border text-base font-medium outline-none transition-colors ${isDark
                                                        ? 'bg-[#0A0A0B] border-white/15 text-white focus:border-[#D71921]'
                                                        : 'bg-[#F2F2F0] border-black/15 text-[#0A0A0B] focus:border-[#D71921]'
                                                    }`}
                                            />
                                            {meError && (
                                                <p className="font-mono-tech text-[10px] text-[#D71921] tracking-wider">
                                                    ● {meError}
                                                </p>
                                            )}
                                        </div>

                                        <div className="space-y-2">
                                            <span className={`font-mono-tech text-[10px] tracking-[0.16em] uppercase block ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                                                LEDGER CURRENCY
                                            </span>
                                            <div className="grid grid-cols-4 gap-1.5">
                                                {CURRENCIES.map((c) => {
                                                    const active = selectedCurrency === c.code;
                                                    return (
                                                        <button
                                                            key={c.code}
                                                            type="button"
                                                            onClick={() => setSelectedCurrency(c.code)}
                                                            className={`py-2.5 rounded-full font-mono-tech text-[11px] font-bold border transition-transform active:scale-95 ${active
                                                                    ? 'bg-[#D71921] border-[#D71921] text-white shadow-[0_4px_14px_rgba(215,25,33,0.35)]'
                                                                    : isDark
                                                                        ? 'bg-[#1E1E22] border-white/10 text-zinc-300 hover:border-white/25'
                                                                        : 'bg-[#F2F2F0] border-black/10 text-zinc-700 hover:border-black/25'
                                                                }`}
                                                        >
                                                            <CurrencySymbol
                                                                symbol={c.symbol}
                                                                variant="mono"
                                                                className={c.symbol === '₹' ? '!mr-0' : ''}
                                                            />{' '}
                                                            {c.code}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={handleStep1Next}
                                            className="w-full py-3.5 rounded-full bg-[#D71921] hover:bg-[#c0151c] text-white font-dot text-base font-bold tracking-[0.14em] uppercase shadow-[0_8px_24px_rgba(215,25,33,0.3)] inline-flex items-center justify-center gap-2 transition-transform active:scale-98"
                                        >
                                            <span>NEXT · ADD CREW</span>
                                            <ArrowRight className="w-4 h-4" />
                                        </button>
                                    </motion.div>
                                ) : (
                                    <motion.div
                                        key="onboard-step-2"
                                        initial={{ opacity: 0, x: 12 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        exit={{ opacity: 0, x: 12 }}
                                        transition={{ duration: 0.16 }}
                                        className="space-y-4"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setStep(1)}
                                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-mono-tech text-[10px] font-bold ${isDark
                                                        ? 'bg-[#1E1E22] border-white/10 text-zinc-300'
                                                        : 'bg-[#F2F2F0] border-black/10 text-zinc-700'
                                                    }`}
                                            >
                                                <ChevronLeft className="w-3 h-3" />
                                                BACK
                                            </button>
                                            <span className={`font-mono-tech text-[10px] truncate ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                                                ME: {meName.trim().toUpperCase()} · {activeCurrencyObj.label}
                                            </span>
                                        </div>

                                        <div className="space-y-1">
                                            <h2
                                                id="onboarding-title"
                                                className="font-dot text-2xl font-bold tracking-wider uppercase leading-tight"
                                            >
                                                ADD YOUR CREW
                                            </h2>
                                            <p
                                                className={`text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-600'
                                                    }`}
                                            >
                                                Press Enter or type commas to add carpool buddies as chips.
                                            </p>
                                        </div>

                                        <div className="space-y-2">
                                            <label
                                                htmlFor="onboarding-crew-input"
                                                className={`font-mono-tech text-[10px] tracking-[0.16em] uppercase block ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}
                                            >
                                                CARPOOL FRIENDS
                                            </label>
                                            <div className="flex gap-2">
                                                <input
                                                    id="onboarding-crew-input"
                                                    type="text"
                                                    autoFocus
                                                    placeholder="e.g., Priya, Rohan, Sneha"
                                                    value={crewInput}
                                                    onChange={(e) => handleCrewInputChange(e.target.value)}
                                                    onKeyDown={(e) => {
                                                        if (e.key === 'Enter') {
                                                            e.preventDefault();
                                                            handleCommitCrewInput();
                                                        } else if (e.key === 'Backspace' && !crewInput && crewChips.length > 0) {
                                                            setCrewChips((prev) => prev.slice(0, -1));
                                                        }
                                                    }}
                                                    className={`flex-1 min-w-0 px-4 py-2.5 rounded-2xl border text-base outline-none ${isDark
                                                            ? 'bg-[#0A0A0B] border-white/15 text-white focus:border-[#D71921]'
                                                            : 'bg-[#F2F2F0] border-black/15 text-[#0A0A0B] focus:border-[#D71921]'
                                                        }`}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={handleCommitCrewInput}
                                                    className={`px-3.5 py-2.5 rounded-2xl border font-mono-tech text-[10px] font-bold ${isDark
                                                            ? 'bg-[#1E1E22] border-white/15 text-white'
                                                            : 'bg-[#F2F2F0] border-black/15 text-[#0A0A0B]'
                                                        }`}
                                                >
                                                    + ADD
                                                </button>
                                            </div>
                                        </div>

                                        {crewChips.length > 0 && (
                                            <div className="flex flex-wrap gap-1.5">
                                                {crewChips.map((friendName) => (
                                                    <span
                                                        key={friendName}
                                                        className={`inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-full border font-mono-tech text-[11px] font-bold ${isDark
                                                                ? 'bg-[#1E1E22] border-white/15 text-zinc-100'
                                                                : 'bg-[#F2F2F0] border-black/15 text-[#0A0A0B]'
                                                            }`}
                                                    >
                                                        <span
                                                            className={`w-4 h-4 rounded-full text-[9px] inline-flex items-center justify-center ${isDark
                                                                    ? 'bg-[#D71921]/25 text-[#FF5A60]'
                                                                    : 'bg-[#D71921]/12 text-[#B91C1C]'
                                                                }`}
                                                        >
                                                            {getInitials(friendName)}
                                                        </span>
                                                        <span>{friendName}</span>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setCrewChips((prev) =>
                                                                    prev.filter((item) => item !== friendName)
                                                                )
                                                            }
                                                            aria-label={`Remove ${friendName}`}
                                                            className="p-0.5 rounded-full hover:bg-black/15"
                                                        >
                                                            <X className="w-3 h-3" />
                                                        </button>
                                                    </span>
                                                ))}
                                            </div>
                                        )}

                                        <button
                                            type="button"
                                            onClick={handleFinish}
                                            className="w-full py-3.5 rounded-full bg-[#D71921] hover:bg-[#c0151c] text-white font-dot text-base font-bold tracking-[0.14em] uppercase shadow-[0_8px_24px_rgba(215,25,33,0.35)] inline-flex items-center justify-center gap-2 transition-transform active:scale-98"
                                        >
                                            <Zap className="w-4 h-4 fill-current" />
                                            <span>START LOGGING</span>
                                        </button>
                                    </motion.div>
                                )}
                            </AnimatePresence>

                            {/* Secondary Actions */}
                            <div
                                className={`pt-4 border-t border-dashed flex items-center justify-between gap-2 ${isDark ? 'border-white/10' : 'border-black/10'
                                    }`}
                            >
                                <button
                                    type="button"
                                    onClick={onTryDemo}
                                    className={`flex-1 py-2.5 px-3 rounded-full border font-mono-tech text-[10px] font-bold tracking-wider inline-flex items-center justify-center gap-1.5 transition-transform active:scale-95 ${isDark
                                            ? 'bg-[#1E1E22] border-white/10 text-zinc-200 hover:border-white/25'
                                            : 'bg-[#F2F2F0] border-black/10 text-zinc-800 hover:border-black/25'
                                        }`}
                                >
                                    <Sparkles className="w-3.5 h-3.5 text-[#D71921]" />
                                    <span>TRY DEMO DATA</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={onSkip}
                                    className={`py-2.5 px-4 rounded-full border font-mono-tech text-[10px] font-bold tracking-wider transition-transform active:scale-95 ${isDark
                                            ? 'border-white/10 text-zinc-400 hover:text-white'
                                            : 'border-black/10 text-zinc-600 hover:text-black'
                                        }`}
                                >
                                    SKIP
                                </button>
                            </div>
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
}