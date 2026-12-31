// Converts rows between the app's shape (camelCase, nested fields) and the
// online database's shape (snake_case columns). Rows that come from the
// network are checked, and anything that doesn't look right is skipped rather
// than trusted.

import { isTestId, isTestValue } from './fitness-tests.ts'
import { isValidPhoto } from './photo.ts'
import type { SyncTable } from './storage.ts'
import { EXERCISE_TYPES, parseSetDetails, parseSetReps, type BodyweightEntry, type WeightsEntry, type Entry, type Exercise, type Profile, type Template, type TestResult } from './types.ts'

export type RemoteRow = Record<string, unknown>

const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isWhole = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)

// App row -> database columns (without household_id/updated_at: the server sets them).
export function toRemote(table: SyncTable, row: unknown): RemoteRow {
  switch (table) {
    case 'profiles': {
      const p = row as Profile
      return {
        id: p.id,
        name: p.name,
        colour: p.colour,
        photo: p.photo ?? null,
        weight_unit: p.weightUnit ?? null,
        distance_unit: p.distanceUnit ?? null,
        // PINs were removed from the app: clear any that an older version saved.
        pin_hash: null,
        pin_salt: null,
        deleted_at: null,
      }
    }
    case 'exercises': {
      const e = row as Exercise
      return { id: e.id, name: e.name, type: e.type, is_custom: e.isCustom, deleted_at: null }
    }
    case 'templates': {
      const t = row as Template
      return { id: t.id, profile_id: t.profileId, name: t.name, exercise_ids: t.exerciseIds, deleted_at: null }
    }
    case 'test_results': {
      const r = row as TestResult
      return { id: r.id, profile_id: r.profileId, test: r.test, date: r.date, value: r.value, deleted_at: null }
    }
    case 'entries': {
      const e = row as Entry
      return {
        id: e.id,
        profile_id: e.profileId,
        exercise_id: e.exerciseId,
        type: e.type,
        date: e.date,
        notes: e.notes ?? null,
        distance_km: e.type === 'cardio' ? e.distanceKm : null,
        duration_min: e.type === 'cardio' ? e.durationMin : null,
        difficulty: e.type === 'cardio' ? e.difficulty : null,
        weight_kg: e.type === 'weights' ? e.weightKg : null,
        reps: e.type === 'weights' || e.type === 'bodyweight' ? e.reps : null,
        sets: e.type === 'weights' || e.type === 'bodyweight' ? e.sets : null,
        // Weights: a weight and reps for each set. Body weight: just the reps of each.
        set_details: (e.type === 'weights' ? e.setDetails : e.type === 'bodyweight' ? e.setReps : null) ?? null,
        deleted_at: null,
      }
    }
  }
}

// Database columns -> app row, or null if the row is damaged.
export function fromRemote(table: SyncTable, r: RemoteRow): { id: string } | null {
  if (!isText(r.id, 100)) return null
  const id = r.id
  switch (table) {
    case 'profiles': {
      if (!isText(r.name, 30) || typeof r.colour !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(r.colour)) return null
      const p: Profile = { id, name: r.name, colour: r.colour }
      if (typeof r.photo === 'string' && isValidPhoto(r.photo)) p.photo = r.photo
      if (r.weight_unit === 'kg' || r.weight_unit === 'lb') p.weightUnit = r.weight_unit
      if (r.distance_unit === 'km' || r.distance_unit === 'mi') p.distanceUnit = r.distance_unit
      return p
    }
    case 'exercises': {
      if (!isText(r.name, 100) || typeof r.is_custom !== 'boolean') return null
      const type = EXERCISE_TYPES.find((t) => t.type === r.type)?.type
      if (!type) return null
      const e: Exercise = { id, name: r.name, type, isCustom: r.is_custom }
      return e
    }
    case 'templates': {
      if (!isText(r.profile_id, 100) || !isText(r.name, 40) || !Array.isArray(r.exercise_ids)) return null
      if (!r.exercise_ids.every((x) => typeof x === 'string')) return null
      const t: Template = { id, profileId: r.profile_id, name: r.name, exerciseIds: r.exercise_ids as string[] }
      return t
    }
    case 'test_results': {
      if (!isText(r.profile_id, 100) || !isTestId(r.test) || !isTestValue(r.value)) return null
      if (typeof r.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) return null
      const result: TestResult = { id, profileId: r.profile_id, test: r.test, date: r.date, value: r.value }
      return result
    }
    case 'entries': {
      if (!isText(r.profile_id, 100) || !isText(r.exercise_id, 100)) return null
      if (typeof r.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) return null
      const base = {
        id,
        profileId: r.profile_id,
        exerciseId: r.exercise_id,
        date: r.date,
        ...(typeof r.notes === 'string' && r.notes !== '' ? { notes: r.notes } : {}),
      }
      if (r.type === 'cardio') {
        if (!isNum(r.distance_km) || !isNum(r.duration_min) || !isWhole(r.difficulty)) return null
        const entry: Entry = { ...base, type: 'cardio', distanceKm: r.distance_km, durationMin: r.duration_min, difficulty: r.difficulty }
        return entry
      }
      if (r.type === 'weights') {
        if (!isNum(r.weight_kg) || !isWhole(r.reps) || !isWhole(r.sets)) return null
        const entry: WeightsEntry = { ...base, type: 'weights', weightKg: r.weight_kg, reps: r.reps, sets: r.sets }
        // Ignored if it doesn't fit (an older version of the app edited the entry).
        const setDetails = parseSetDetails(r.set_details, entry)
        if (setDetails) entry.setDetails = setDetails
        return entry
      }
      if (r.type === 'bodyweight') {
        if (!isWhole(r.reps) || !isWhole(r.sets)) return null
        const entry: BodyweightEntry = { ...base, type: 'bodyweight', reps: r.reps, sets: r.sets }
        const setReps = parseSetReps(r.set_details, entry)
        if (setReps) entry.setReps = setReps
        return entry
      }
      return null
    }
  }
}
