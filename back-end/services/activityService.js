const User = require("../models/User");
const Expense = require("../models/Expense");

const toMemberDto = (user) => ({
  id: user.memberId,
  first_name: user.firstName,
  last_name: user.lastName,
});

const toActivityDto = (expense) => ({
  id: String(expense._id),
  household_id: expense.householdId,
  paid_by: expense.paidByMemberIds[0],
  date: new Date(expense.createdAt).toISOString().slice(0, 10),
  type: expense.kind === "recurring" ? "bill" : "expense",
  name: expense.name,
  amount: expense.amount,
});

const getHouseholdActivity = async (
  householdId,
  UserModel = User,
  ExpenseModel = Expense,
) => {
  const normalizedHouseholdId = Number(householdId);

  const [members, expenses] = await Promise.all([
    UserModel.find({ householdIds: normalizedHouseholdId })
      .select("memberId firstName lastName")
      .lean(),
    ExpenseModel.find({ householdId: normalizedHouseholdId })
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  return {
    members: members.map(toMemberDto),
    activity: expenses.map(toActivityDto),
  };
};

module.exports = {
  getHouseholdActivity,
};