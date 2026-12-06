const chai = require("chai")
const chaiHttp = require("chai-http")

const app = require("../app")
const rentSplitService = require("../services/rentSplitService")

chai.use(chaiHttp)
const { expect } = chai

describe("Rent split routes", () => {
  const originalGetMembers = rentSplitService.getRentSplitMembers
  const originalCalculate = rentSplitService.calculateRentSplit

  afterEach(() => {
    rentSplitService.getRentSplitMembers = originalGetMembers
    rentSplitService.calculateRentSplit = originalCalculate
  })

  it("returns the household members needed by the rent split page", async () => {
    rentSplitService.getRentSplitMembers = async () => ({
      members: [{ id: 1, firstName: "Ana", lastName: "Lopez" }],
    })

    const response = await chai
      .request(app)
      .get("/api/households/1/rent-split")

    expect(response).to.have.status(200)
    expect(response.body.members).to.deep.equal([
      { id: 1, firstName: "Ana", lastName: "Lopez" },
    ])
  })

  it("calculates and returns a rent split", async () => {
    const split = {
      householdId: 1,
      totalRent: 1200,
      shares: [{ memberId: 1, name: "Ana Lopez", amount: 1200 }],
    }

    rentSplitService.calculateRentSplit = async () => split

    const response = await chai
      .request(app)
      .post("/api/households/1/rent-split")
      .send({ totalRent: "1200.00" })

    expect(response).to.have.status(200)
    expect(response.body).to.deep.equal(split)
  })

  it("returns validation errors from the rent split service", async () => {
    rentSplitService.calculateRentSplit = async () => ({
      errors: {
        shares: "Rent shares must add up to the total rent",
      },
    })

    const response = await chai
      .request(app)
      .post("/api/households/1/rent-split")
      .send({ totalRent: "1200.00", shares: [] })

    expect(response).to.have.status(400)
    expect(response.body.errors).to.deep.equal({
      shares: "Rent shares must add up to the total rent",
    })
  })
})