const chai = require("chai");
const chaiHttp = require("chai-http");
const sinon = require("sinon");
const Asset = require("../models/Asset");
    
const { expect } = chai;
chai.use(chaiHttp);
    
describe("POST /api/households/:householdId/move-out", () => {
    let app;
    let clock;
    beforeEach(() => {
      sinon.stub(Asset, "find").returns({ sort: sinon.stub().resolves([]) });
    });
    afterEach(() => sinon.restore());
    
    const reloadApp = () => {
        delete require.cache[require.resolve("../app")];
        delete require.cache[require.resolve("../services/purchase_asset")];
        delete require.cache[require.resolve("../services/edit_asset")];
        delete require.cache[require.resolve("../services/delete_asset")];
        delete require.cache[require.resolve("../services/item_value")];
        delete require.cache[require.resolve("../services/move_out")];
        delete require.cache[require.resolve("../mock-data/assets.json")];
        app = require("../app");
    };
    
    beforeEach(() => {
        // Only fake Date so chai-http / Express timers still run normally
        clock = sinon.useFakeTimers({
            now: new Date("2026-11-27T12:00:00").getTime(),
            toFake: ["Date"],
        });
        reloadApp();
    });

    
    afterEach(() => {
        clock.restore();
        reloadApp();
    });
    
    it("keeps owned items at $0 buyout and removes them from household assets", async () => {
        // Member 1 in household 1 has existingBalance = -1966 (owed $1966)
        // Asset 1 has paid_by = 1; assets 2 (paid_by 2) and 4 (paid_by 3) are left behind ($0 credit)
        const res = await chai
          .request(app)
          .post("/api/households/1/move-out")
          .send({ memberId: 1, keptItemIds: [1] });
    
        expect(res).to.have.status(200);
        expect(res.body.existingBalance).to.equal(-1966);
        expect(res.body.keptItemsCost).to.equal(0);
        expect(res.body.leftItemsCredit).to.equal(0);
        expect(res.body.finalAmount).to.equal(-1966);
    
        const remaining = await chai
          .request(app)
          .get("/api/households/1/assets")
          .query({ memberId: 1 });
        expect(remaining.body.map((a) => a.id)).to.deep.equal([2, 4]);
      });
    
      it("handles selecting no items and credits the departing owner for left-behind owned items", async () => {
        // Asset 1 ($457.52 purchased 05/18/2026 -> 6 months @ 12%/yr = $430.07)
        // Left behind by member 1 -> 4 remaining roommates owe $430.07 total ($107.52 each)
        const res = await chai
          .request(app)
          .post("/api/households/1/move-out")
          .send({ memberId: 1, keptItemIds: [] });
    
        expect(res).to.have.status(200);
        expect(res.body.keptItemsCost).to.equal(0);
        expect(res.body.leftItemsCredit).to.equal(430.07);
        expect(res.body.finalAmount).to.equal(-2396.07);
        expect(res.body.leftItems[0].perRemainingRoommate).to.equal(107.52);
    
        const remaining = await chai
          .request(app)
          .get("/api/households/1/assets")
          .query({ memberId: 1 });
        expect(remaining.body.map((a) => a.id)).to.deep.equal([1, 2, 4]);
        expect(remaining.body.find((a) => a.id === 1).owner_id).to.equal(null);
      });
    
      it("charges current value for taking other roommates' items", async () => {
        // Member 2 in household 1 has existingBalance = 364 (owes $364)
        // Keeps Asset 1 (paid_by 1 -> $430.07), Asset 2 (paid_by 2 -> $0), Asset 4 (paid_by 3 ->$361.26)
        const res = await chai
          .request(app)
          .post("/api/households/1/move-out")
          .send({ memberId: 2, keptItemIds: [1, 2, 4] });
    
        expect(res).to.have.status(200);
        expect(res.body.existingBalance).to.equal(364);
        expect(res.body.keptItemsCost).to.equal(791.33);
        expect(res.body.leftItemsCredit).to.equal(0);
        expect(res.body.finalAmount).to.equal(1155.33);
      });
    
      it("treats owner_id: null items as $0 credit when left behind and full value when kept", async () => {
        // Member 1 leaves Asset 1 behind -> Asset 1 now has owner_id: null
        await chai
          .request(app)
          .post("/api/households/1/move-out")
          .send({ memberId: 1, keptItemIds: [] });
    
        // Member 3 (existingBalance = 534) keeps Asset 1 (owner_id: null -> $430.07) and own Asset 4 ($0)
        const res = await chai
          .request(app)
          .post("/api/households/1/move-out")
          .send({ memberId: 2, keptItemIds: [1, 2] });
    
        expect(res).to.have.status(200);
        expect(res.body.keptItemsCost).to.equal(430.07);
        expect(res.body.leftItemsCredit).to.equal(0);
        expect(res.body.finalAmount).to.equal(794.07);
      });
    
      it("uses custom current_value when set and different from original price", async () => {
        await chai
          .request(app)
          .put("/api/assets/2/value")
          .send({ memberId: 1, value: "150.00" });

        // Member 1 keeps Asset 1 ($0) and Asset 2 (custom current_value $150.00)
        const res = await chai
          .request(app)
          .post("/api/households/1/move-out")
          .send({ memberId: 1, keptItemIds: [1, 2] });

        expect(res).to.have.status(200);
        expect(res.body.keptItemsCost).to.equal(150);
        expect(res.body.finalAmount).to.equal(-1816);
      });

      it("returns 403 when selecting an item from another household and keeps all assets", async () => {
        // Asset 3 belongs to household 2, not household 1
        const res = await chai
          .request(app)
          .post("/api/households/1/move-out")
          .send({ memberId: 1, keptItemIds: [1, 3] });

        expect(res).to.have.status(403);
        expect(res.body).to.have.property(
          "error",
          "You cannot select items from another household.",
        );

        const remaining = await chai
          .request(app)
          .get("/api/households/1/assets")
          .query({ memberId: 1 });
        expect(remaining.body.map((a) => a.id)).to.deep.equal([1, 2, 4]);
      });

      it("returns 403 when a non-member submits move-out for a household", async () => {
        const res = await chai
          .request(app)
          .post("/api/households/1/move-out")
          .send({ memberId: 4, keptItemIds: [1] });

        expect(res).to.have.status(403);
      });
});
