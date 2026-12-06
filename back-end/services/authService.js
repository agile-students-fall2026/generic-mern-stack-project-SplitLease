const bcrypt = require("bcryptjs");
const User = require("../models/User");
const { signToken } = require("../utils/token");
const localMembers = require("../mock-data/members.json");
const loadLocalMembers = async () => localMembers;

const loginUser = async (email, password, loadMembers = loadLocalMembers) => {
  const members = await loadMembers();
  const normalizedEmail = String(email).trim().toLowerCase();

  const match = members.find(
    (member) =>
      String(member.email).toLowerCase() === normalizedEmail &&
      member.password === password,
  );

  if (!match) {
    return null;
  }

  return {
    id: match.id,
    firstName: match.first_name,
    lastName: match.last_name,
    email: match.email,
    householdIds: match.household_ids,
  };
};

const SALT_ROUNDS = 10;

const toUserDto = (user) => ({
  id: user.memberId,
  firstName: user.firstName,
  lastName: user.lastName,
  email: user.email,
  householdIds: user.householdIds || [],
});

// Saves a new account to MongoDB. The form is already checked by registerValidators,
// so this only makes sure the email is free, hashes the password and stores the user.
// Returns { errors, emailTaken } when the email is used, or { user, token } for the new account.
const registerUser = async (form = {}, UserModel = User) => {
  const name = String(form.name || "").trim();
  const email = String(form.email || "")
    .trim()
    .toLowerCase();

  const existing = await UserModel.findOne({ email }).lean();

  if (existing) {
    return {
      errors: { email: "An account with this email already exists" },
      emailTaken: true,
    };
  }

  // next numeric member id, so other collections can keep pointing at members by number
  const newest = await UserModel.findOne().sort({ memberId: -1 }).lean();
  const memberId = (newest ? newest.memberId : 0) + 1;

  const [firstName, ...otherNames] = name.split(/\s+/);
  const passwordHash = await bcrypt.hash(String(form.password), SALT_ROUNDS);

  const saved = await UserModel.create({
    memberId,
    firstName,
    lastName: otherNames.join(" "),
    email,
    passwordHash,
    householdIds: [],
  });

  const user = toUserDto(saved);

  return { user, token: signToken(user) };
};

module.exports = {
  loginUser,
  registerUser,
};
