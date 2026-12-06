const mongoose = require("mongoose")
const Schema = mongoose.Schema
const crypto = require('crypto')

// const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

const generateInviteCode = () => crypto.randomBytes(3).toString("hex").toUpperCase()
  

//household schema
const HouseholdSchema = new Schema({
name: {
    type: String,
    required: true
},
address:{
    type: String, 
    required: true,
},
inviteCode:{
    type: String,
    unique: true,
    required: true,
},
owner_id: {
    type: Number, 
    default: null 
},
members_ids: {
    type: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    default: [],
    index: true,
    
}

})

HouseholdSchema.pre('validate', async function () {
    if (this.inviteCode) return

    for (let i = 0; i < 5; i++) {
        const code = generateInviteCode()
        const taken = await this.constructor.exists({ inviteCode: code })
        if (!taken) {
            this.inviteCode = code
            return
        }
    }
  
  throw new Error('Could not generate a unique invite code')
})

const Household = mongoose.model('Household', HouseholdSchema)
module.exports = Household