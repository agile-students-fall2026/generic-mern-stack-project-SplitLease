const Expense = require("../models/Expense");
const Payment = require("../models/Payment");
const User = require("../models/User");
const {
  loadHouseholdMembers,
  resolveRecipientSplits,
  toMemberDto,
} = require("./expenseRecipientService");

const toNumber = (value) => Number(value);

const toExpenseDto = (expense) => {
  const data = expense.toObject ? expense.toObject() : expense;

  return {
    id: data._id.toString(),
    householdId: data.householdId,
    name: data.name,
    description: data.description,
    amount: data.amount,
    kind: data.kind,
    frequency: data.frequency,
    paidByMemberIds: data.paidByMemberIds,
    splits: data.splits,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
};

const createHouseholdExpense = async (
  householdId,
  form,
  payerId,
  {
    ExpenseModel = Expense,
    UserModel = User,
  } = {},
) => {
  const recipients = await resolveRecipientSplits(
    householdId,
    form,
    UserModel,
  );

  if (recipients.error) {
    return recipients;
  }

  const normalizedPayerId = toNumber(payerId);
  const payerBelongsToHousehold = recipients.members.some(
    (member) => member.memberId === normalizedPayerId,
  );

  if (!payerBelongsToHousehold) {
    return {
      status: 403,
      error: "You are not a member of this household",
    };
  }

  const savedExpense = await ExpenseModel.create({
    householdId: toNumber(householdId),
    name: form.name,
    description: form.description || "",
    amount: toNumber(form.amount),
    kind: form.expenseType,
    frequency: null,
    paidByMemberIds: [normalizedPayerId],
    splits: recipients.splits,
  });

  return { expense: toExpenseDto(savedExpense) };
};

const listHouseholdExpenses = async (
  householdId,
  {
    ExpenseModel = Expense,
    UserModel = User,
  } = {},
) => {
  const [expenses, members] = await Promise.all([
    ExpenseModel.find({ householdId: toNumber(householdId) })
      .sort({ createdAt: -1 })
      .lean(),
    loadHouseholdMembers(householdId, UserModel),
  ]);

  return {
    expenses: expenses.map(toExpenseDto),
    members: members.map(toMemberDto),
  };
};

const toCents = (amount) => Math.round(Number(amount) * 100);
const shareInCents = (expense, members, memberId) => {
  if (expense.splits?.length > 0) {
    const split = expense.splits.find((s) => Number(s.memberId) === memberId);
    return split ? toCents(split.amount) : 0;
  }

  const totalCents = toCents(expense.amount);
  const base = Math.floor(totalCents / members.length);
  const remainder = totalCents % members.length;
  const index = members.findIndex((m) => m.memberId === memberId);

  return base + (index < remainder ? 1 : 0);
};

const settleExpense = async (
  householdId,
  expenseId,
  memberId,
  {
    ExpenseModel = Expense,
    UserModel = User,
    PaymentModel = Payment,
  } = {},
) => {
  const expense = await ExpenseModel.findOne({
    _id: expenseId,
    householdId: toNumber(householdId),
  }).lean();

  if (!expense) {
    return { status: 404, error: "Expense not found in this household" };
  }

  const members = await loadHouseholdMembers(householdId, UserModel);
  const normalizedMemberId = toNumber(memberId);

  if (!members.some((member) => member.memberId === normalizedMemberId)) {
    return { status: 403, error: "You are not a member of this household" };
  }

  const liableMemberIds =
    expense.splits?.length > 0
      ? expense.splits.map((split) => Number(split.memberId))
      : members.map((member) => member.memberId);

  if (!liableMemberIds.includes(normalizedMemberId)) {
    return { status: 403, error: "You are not responsible for this expense" };
  }

  const payerId = Number(expense.paidByMemberIds?.[0]);

  if (payerId === normalizedMemberId) {
    return { status: 400, error: "You paid for this expense, so there is nothing to settle" };
  }

  const updatedExpense = await ExpenseModel.findOneAndUpdate(
    {
      _id: expenseId,
      householdId: toNumber(householdId),
      paidByMemberIds: { $ne: normalizedMemberId },
    },
    { $addToSet: { paidByMemberIds: normalizedMemberId } },
    { new: true, runValidators: true },
  ).lean();

  if (!updatedExpense) {
    return { status: 400, error: "You already settled this expense" };
  }

  const cents = shareInCents(expense, members, normalizedMemberId);

  if (cents > 0) {
    await PaymentModel.create({
      householdId: toNumber(householdId),
      fromMemberId: normalizedMemberId,
      toMemberId: payerId,
      amount: cents / 100,
    });
  }

  return { expense: toExpenseDto(updatedExpense) };
};

module.exports = {
  createHouseholdExpense,
  listHouseholdExpenses,
  settleExpense,
};