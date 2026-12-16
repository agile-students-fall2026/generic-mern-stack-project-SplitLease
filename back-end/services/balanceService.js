const User = require("../models/User");
const Expense = require("../models/Expense");
const Payment = require("../models/Payment");

const toCents = (amount) => Math.round(Number(amount) * 100);
const fromCents = (amount) => amount / 100;

const equalShares = (totalCents, members) => {
  const base = Math.floor(totalCents / members.length);
  const remainder = totalCents % members.length;

  return members.map((member, index) => ({
    memberId: member.memberId,
    amount: base + (index < remainder ? 1 : 0),
  }));
};

const expenseShares = (expense, members) => {
  const totalCents = toCents(expense.amount);
  const splits = expense.splits || [];

  if (splits.length === 0) {
    return equalShares(totalCents, members);
  }

  const shares = splits.map((split) => ({
    memberId: Number(split.memberId),
    amount: toCents(split.amount),
  }));
  const memberIds = new Set(shares.map((share) => share.memberId));
  const splitTotal = shares.reduce((total, share) => total + share.amount, 0);

  if (memberIds.size !== shares.length || splitTotal !== totalCents) {
    return null;
  }

  return shares;
};

const loadHouseholdBalances = async (
  householdId,
  requesterId,
  {
    UserModel = User,
    ExpenseModel = Expense,
    PaymentModel = Payment,
  } = {},
) => {
  const houseId = Number(householdId);
  const userId = Number(requesterId);

  const members = await UserModel.find({ householdIds: houseId })
    .sort({ memberId: 1 })
    .lean();

  if (members.length === 0) {
    return { status: 404, error: "Household not found" };
  }

  if (!members.some((member) => member.memberId === userId)) {
    return { status: 403, error: "You are not a member of this household" };
  }

  const [expenses, payments] = await Promise.all([
    ExpenseModel.find({ householdId: houseId }).lean(),
    PaymentModel.find({ householdId: houseId }).sort({ settledAt: 1 }).lean(),
  ]);

  const toBalance = (member, former = false) => ({
    memberId: member.memberId,
    name: `${member.firstName} ${member.lastName || ""}`.trim(),
    cents: 0,
    former,
  });

  const balances = new Map(
    members.map((member) => [member.memberId, toBalance(member)]),
  );

  const referencedIds = new Set();

  for (const expense of expenses) {
    referencedIds.add(Number(expense.paidByMemberIds?.[0]));
    for (const split of expense.splits || []) {
      referencedIds.add(Number(split.memberId));
    }
  }

  for (const payment of payments) {
    referencedIds.add(Number(payment.fromMemberId));
    referencedIds.add(Number(payment.toMemberId));
  }

  const formerIds = [...referencedIds].filter(
    (id) => Number.isInteger(id) && id > 0 && !balances.has(id),
  );

  if (formerIds.length > 0) {
    const formerUsers = await UserModel.find({ memberId: { $in: formerIds } })
      .sort({ memberId: 1 })
      .lean();

    for (const id of formerIds) {
      const user = formerUsers.find((u) => u.memberId === id);
      balances.set(
        id,
        toBalance(user || { memberId: id, firstName: "Former roommate", lastName: `#${id}` }, true),
      );
    }
  }

  for (const expense of expenses) {
    const payer = balances.get(Number(expense.paidByMemberIds?.[0]));
    const shares = expenseShares(expense, members);

    if (!payer || !shares || shares.some((share) => !balances.has(share.memberId))) {
      return {
        status: 409,
        error: "A saved expense cannot be matched to this household's members",
      };
    }

    payer.cents -= toCents(expense.amount);

    for (const share of shares) {
      balances.get(share.memberId).cents += share.amount;
    }
  }

  for (const payment of payments) {
    const payer = balances.get(Number(payment.fromMemberId));
    const payee = balances.get(Number(payment.toMemberId));

    if (!payer || !payee) {
      return {
        status: 409,
        error: "A saved payment cannot be matched to this household's members",
      };
    }

    const amount = toCents(payment.amount);
    payer.cents -= amount;
    payee.cents += amount;
  }

  return {
    householdId: houseId,
    balances: [...balances.values()]
      .filter((balance) => !balance.former || balance.cents !== 0)
      .map(({ cents, former, ...balance }) => ({
        ...balance,
        ...(former ? { former: true } : {}),
        owes: fromCents(cents),
      })),
  };
};

const buildDebts = (balances) => {
  const debtors = balances
    .filter((balance) => balance.owes > 0)
    .map((balance) => ({ ...balance, cents: toCents(balance.owes) }));

  const creditors = balances
    .filter((balance) => balance.owes < 0)
    .map((balance) => ({ ...balance, cents: -toCents(balance.owes) }));

  const debts = [];
  let debtorIndex = 0;
  let creditorIndex = 0;

  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const debtor = debtors[debtorIndex];
    const creditor = creditors[creditorIndex];
    const amount = Math.min(debtor.cents, creditor.cents);

    debts.push({
      fromMemberId: debtor.memberId,
      fromName: debtor.name,
      toMemberId: creditor.memberId,
      toName: creditor.name,
      amount: fromCents(amount),
    });

    debtor.cents -= amount;
    creditor.cents -= amount;

    if (debtor.cents === 0) debtorIndex += 1;
    if (creditor.cents === 0) creditorIndex += 1;
  }

  return debts;
};

module.exports = {
  loadHouseholdBalances,
  buildDebts,
};