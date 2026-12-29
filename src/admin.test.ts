import { describe, expect, it } from 'vitest'
import { allowedActions } from './admin.ts'

const user = { id: 'u', is_admin: false, is_owner: false }
const admin = { id: 'a', is_admin: true, is_owner: false }
const owner = { id: 'o', is_admin: true, is_owner: true }

describe('allowedActions', () => {
  it('lets the owner manage everyone but themselves', () => {
    const me = { id: 'o', isOwner: true }
    expect(allowedActions(me, user)).toEqual({ manage: true, changeAdmin: true })
    expect(allowedActions(me, admin)).toEqual({ manage: true, changeAdmin: true })
    expect(allowedActions(me, owner)).toEqual({ manage: false, changeAdmin: false })
  })
  it('lets other administrators manage ordinary users only', () => {
    const me = { id: 'a', isOwner: false }
    expect(allowedActions(me, user)).toEqual({ manage: true, changeAdmin: false })
    expect(allowedActions(me, { ...admin, id: 'a2' })).toEqual({ manage: false, changeAdmin: false })
    expect(allowedActions(me, admin)).toEqual({ manage: false, changeAdmin: false })
    expect(allowedActions(me, owner)).toEqual({ manage: false, changeAdmin: false })
  })
})
