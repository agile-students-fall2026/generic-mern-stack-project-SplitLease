const chai = require("chai")
const chaiHttp = require("chai-http")
const server = require("../app")
const paymentService = require("../services/paymentService")

chai.use(chaiHttp)
const { expect } = chai

// these tests settle payments in household 1, so each group wipes them afterwards
// to leave the balances exactly how the other test files expect them
const clearPayments = async () => {
  const realListPayments = paymentService.listPayments
  paymentService.listPayments = async () => []
  await server.loadSavedPayments()
  paymentService.listPayments = realListPayments
}

describe("POST /api/households/:householdId/settle saves to the database", () => {
  const realSavePayment = paymentService.savePayment
  let saved

  beforeEach(() => {
    saved = []
    paymentService.savePayment = async (householdId, payment) => {
      saved.push({ householdId, ...payment })
      return { id: "665f1c2ab9e4a2d1f0c3b002", householdId, ...payment, settledAt: "2026-12-06T12:00:00.000Z" }
    }
  })

  afterEach(() => {
    paymentService.savePayment = realSavePayment
  })

  after(clearPayments)

  it("saves a valid payment and returns it with its database id", async () => {
    const res = await chai
      .request(server)
      .post("/api/households/1/settle")
      .send({ fromMemberId: "3", toMemberId: "1", amount: "5" })

    expect(res).to.have.status(201)
    expect(saved).to.deep.equal([{ householdId: 1, fromMemberId: 3, toMemberId: 1, amount: 5 }])
    expect(res.body.payment).to.include({ id: "665f1c2ab9e4a2d1f0c3b002", amount: 5 })
  })

  it("lowers the payer's balance after the payment is saved", async () => {
    const before = await chai.request(server).get("/api/households/1/members/3/balance")

    await chai.request(server).post("/api/households/1/settle").send({ fromMemberId: 3, toMemberId: 1, amount: 1 })

    const after = await chai.request(server).get("/api/households/1/members/3/balance")
    expect(after.body.owes).to.be.closeTo(before.body.owes - 1, 0.001)
  })

  it("does not save anything when the household id is not a number", async () => {
    const res = await chai.request(server).post("/api/households/abc/settle").send({ fromMemberId: 3, toMemberId: 1, amount: 5 })

    expect(res).to.have.status(400)
    expect(res.body).to.have.property("error", "householdId must be a positive integer")
    expect(saved).to.have.lengthOf(0)
  })

  it("does not save anything when the amount is negative", async () => {
    const res = await chai.request(server).post("/api/households/1/settle").send({ fromMemberId: 3, toMemberId: 1, amount: -5 })

    expect(res).to.have.status(400)
    expect(res.body).to.have.property("error", "amount must be a positive number")
    expect(saved).to.have.lengthOf(0)
  })

  it("does not save anything when the amount is not a number", async () => {
    const res = await chai.request(server).post("/api/households/1/settle").send({ fromMemberId: 3, toMemberId: 1, amount: "ten" })

    expect(res).to.have.status(400)
    expect(saved).to.have.lengthOf(0)
  })

  it("does not save anything when no payer is chosen", async () => {
    const res = await chai.request(server).post("/api/households/1/settle").send({ toMemberId: 1, amount: 5 })

    expect(res).to.have.status(400)
    expect(res.body).to.have.property("error", "Choose who is paying")
    expect(saved).to.have.lengthOf(0)
  })

  it("does not save anything when someone pays themselves", async () => {
    const res = await chai.request(server).post("/api/households/1/settle").send({ fromMemberId: 3, toMemberId: 3, amount: 5 })

    expect(res).to.have.status(400)
    expect(res.body).to.have.property("error", "You cannot pay yourself")
    expect(saved).to.have.lengthOf(0)
  })

  it("returns 502 and keeps the balance the same when the database fails", async () => {
    paymentService.savePayment = async () => {
      throw new Error("Atlas is down")
    }
    const before = await chai.request(server).get("/api/households/1/members/3/balance")

    const res = await chai.request(server).post("/api/households/1/settle").send({ fromMemberId: 3, toMemberId: 1, amount: 1 })

    const after = await chai.request(server).get("/api/households/1/members/3/balance")
    expect(res).to.have.status(502)
    expect(res.body).to.have.property("error", "Could not save the payment, please try again")
    expect(after.body.owes).to.equal(before.body.owes)
  })
})

describe("app.loadSavedPayments", () => {
  const realListPayments = paymentService.listPayments

  afterEach(() => {
    paymentService.listPayments = realListPayments
  })

  after(clearPayments)

  it("loads payments saved before a restart so balances include them", async () => {
    const before = await chai.request(server).get("/api/households/1/members/2/balance")
    paymentService.listPayments = async () => [
      { id: "x", householdId: 1, fromMemberId: 2, toMemberId: 1, amount: 4, settledAt: "2026-12-01T00:00:00.000Z" },
    ]

    const count = await server.loadSavedPayments()

    const after = await chai.request(server).get("/api/households/1/members/2/balance")
    expect(count).to.equal(1)
    expect(after.body.owes).to.be.closeTo(before.body.owes - 4, 0.001)
  })
})
