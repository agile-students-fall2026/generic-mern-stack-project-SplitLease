const crypto = require("crypto")
const Household = require("../models/Household");

const MAX_NAME_LENGTH = 50

// short code that roommates type on the Join Household page, e.g. "A3F9C1"
// const makeInviteCode = () => crypto.randomBytes(3).toString("hex").toUpperCase()

// mock ids until households are saved in the database
let nextHouseholdId = 100

// Checks the new household's details and returns it with an invite code and invite link.
// Uses the same field names as the households mock API so the Join Household page can read it.
// Returns { errors } when something is wrong. Nothing is saved until the database is added.
const createHousehold =  async (form = {}) => {
    const name = String(form.name || "").trim()
    const address = String(form.address || "").trim()
    const errors = {}

    if (!name) {
        errors.name = "Household name is required"
    } else if (name.length > MAX_NAME_LENGTH) {
        errors.name = `Household name must be ${MAX_NAME_LENGTH} characters or less`
    }
    if (!address) {
        errors.address = 'Address is required'
    }
    if (Object.keys(errors).length > 0) {
        return { errors }
    }

    // const inviteCode = makeCode()
    const saved = await Household.create({
        name,
        address,
        members: form.ownerId ? [form.ownerId] : [],
    })
    return {
        household: {
            household_id: saved._id.toString(),
            name: saved.name,
            address: saved.address,
            invite_code: saved.inviteCode,
            owner_id: form.ownerId ?? null,
            members: saved.members,
        },
        inviteLink: `/join-household?code=${saved.inviteCode}`,
  }
}
const findHouseholdByInviteCode = async (code) => {
  const inviteCode = String(code || '').trim().toUpperCase()
  if (!inviteCode) return null
  return Household.findOne({ inviteCode })
}
module.exports = {
    createHousehold, findHouseholdByInviteCode
}
