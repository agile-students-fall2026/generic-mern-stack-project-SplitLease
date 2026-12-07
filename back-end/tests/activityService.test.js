const chai = require("chai");
const sinon = require("sinon");

const expect = chai.expect;
const { getHouseholdActivity } = require("../services/activityService");

const makeUserModel = (users) => {
  const lean = sinon.stub().resolves(users);
  const select = sinon.stub().returns({ lean });
  const find = sinon.stub().returns({ select });

  return {
    find,
    select,
    lean,
  };
};

const makeExpenseModel = (expenses) => {
  const lean = sinon.stub().resolves(expenses);
  const sort = sinon.stub().returns({ lean });
  const find = sinon.stub().returns({ sort });

  return {
    find,
    sort,
    lean,
  };
};

describe("getHouseholdActivity", () => {
  it("loads only the requested household's members and expenses", async () => {
    const UserModel = makeUserModel([
      {
        memberId: 1,
        firstName: "Demo",
        lastName: "User",
      },
    ]);
    const ExpenseModel = makeExpenseModel([
      {
        _id: "expense-1",
        householdId: 1,
        name: "Groceries",
        amount: 85.5,
        kind: "one-time",
        paidByMemberIds: [1],
        createdAt: new Date("2026-11-07T12:00:00.000Z"),
      },
    ]);

    const result = await getHouseholdActivity(1, UserModel, ExpenseModel);

    sinon.assert.calledWithExactly(UserModel.find, {
      householdIds: 1,
    });
    sinon.assert.calledWithExactly(
      UserModel.select,
      "memberId firstName lastName",
    );
    sinon.assert.calledWithExactly(ExpenseModel.find, {
      householdId: 1,
    });
    sinon.assert.calledWithExactly(ExpenseModel.sort, {
      createdAt: -1,
    });

    expect(result).to.deep.equal({
      members: [
        {
          id: 1,
          first_name: "Demo",
          last_name: "User",
        },
      ],
      activity: [
        {
          id: "expense-1",
          household_id: 1,
          paid_by: 1,
          date: "2026-11-07",
          type: "expense",
          name: "Groceries",
          amount: 85.5,
        },
      ],
    });
  });

  it("maps recurring expense charges to bill activity", async () => {
    const UserModel = makeUserModel([]);
    const ExpenseModel = makeExpenseModel([
      {
        _id: "expense-2",
        householdId: 1,
        name: "Electricity",
        amount: 120,
        kind: "recurring",
        paidByMemberIds: [2],
        createdAt: new Date("2026-11-03T12:00:00.000Z"),
      },
    ]);

    const result = await getHouseholdActivity(1, UserModel, ExpenseModel);

    expect(result.activity).to.deep.equal([
      {
        id: "expense-2",
        household_id: 1,
        paid_by: 2,
        date: "2026-11-03",
        type: "bill",
        name: "Electricity",
        amount: 120,
      },
    ]);
  });

  it("never returns member passwords, password hashes, or email addresses", async () => {
    const UserModel = makeUserModel([
      {
        memberId: 1,
        firstName: "Demo",
        lastName: "User",
        email: "demo@splitlease.com",
        password: "not-for-clients",
        passwordHash: "bcrypt-hash-not-for-clients",
      },
    ]);
    const ExpenseModel = makeExpenseModel([]);

    const result = await getHouseholdActivity(1, UserModel, ExpenseModel);

    expect(result.members).to.deep.equal([
      {
        id: 1,
        first_name: "Demo",
        last_name: "User",
      },
    ]);

    expect(result.members[0]).to.not.have.property("email");
    expect(result.members[0]).to.not.have.property("password");
    expect(result.members[0]).to.not.have.property("passwordHash");
  });

  it("returns empty activity data when the database finds no matching records", async () => {
    const UserModel = makeUserModel([]);
    const ExpenseModel = makeExpenseModel([]);

    const result = await getHouseholdActivity(99, UserModel, ExpenseModel);

    expect(result).to.deep.equal({
      members: [],
      activity: [],
    });
  });
});