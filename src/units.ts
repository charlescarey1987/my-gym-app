// Converting between the units we STORE (kg, km) and the ones a person prefers
// to see (kg or lb, km or miles). Saved data never changes when you switch
// units: only what's shown on screen and what you type is converted.

import { formatPace, round2 } from './stats.ts'
import type { DistanceUnit, Profile, WeightUnit } from './types.ts'

const KG_PER_LB = 0.45359237
const KM_PER_MILE = 1.609344

export interface Units {
  weight: WeightUnit
  distance: DistanceUnit
}

export function unitsOf(profile: Pick<Profile, 'weightUnit' | 'distanceUnit'>): Units {
  return { weight: profile.weightUnit ?? 'kg', distance: profile.distanceUnit ?? 'km' }
}

// Stored values are rounded to 4 decimals, so saved files stay tidy
// (e.g. 135 lb becomes 61.2349 kg, which still shows as 135 lb).
function round4(n: number): number {
  return Math.round(n * 10000) / 10000
}

// --- Weight ---
export function kgToUnit(kg: number, unit: WeightUnit): number {
  return unit === 'lb' ? kg / KG_PER_LB : kg
}
export function unitToKg(value: number, unit: WeightUnit): number {
  return round4(unit === 'lb' ? value * KG_PER_LB : value)
}

// --- Distance ---
export function kmToUnit(km: number, unit: DistanceUnit): number {
  return unit === 'mi' ? km / KM_PER_MILE : km
}
export function unitToKm(value: number, unit: DistanceUnit): number {
  return round4(unit === 'mi' ? value * KM_PER_MILE : value)
}

// Pace: minutes per km -> minutes per km or per mile
export function paceToUnit(minPerKm: number, unit: DistanceUnit): number {
  return unit === 'mi' ? minPerKm * KM_PER_MILE : minPerKm
}

// --- Text for the screens ---
export function formatWeight(kg: number, unit: WeightUnit): string {
  return `${round2(kgToUnit(kg, unit))} ${unit}`
}

export function formatDistance(km: number, unit: DistanceUnit): string {
  return `${round2(kmToUnit(km, unit))} ${unit}`
}

// 5.5 min/km -> "5:30 /km", or "8:51 /mi" in miles
export function formatPaceWithUnit(minPerKm: number, unit: DistanceUnit): string {
  return `${formatPace(paceToUnit(minPerKm, unit))} /${unit}`
}
