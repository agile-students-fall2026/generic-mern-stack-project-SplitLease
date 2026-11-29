const express = require("express");
const { getAssets, removeAsset } = require("./purchase_asset");
const members = require("../mock-data/members.json");
    
const YEARLY_DEPRECIATION_RATE = 0.12; // 12% per year (1% per month)
    
const roundCents = (amount) => Math.round(amount * 100) / 100;
    
const parsePurchaseDate = (dateStr) => {
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(dateStr || "").trim(),);

    if (!match) return null;
    const month = Number(match[1]);
    const day = Number(match[2]);
    const year = Number(match[3]);
    return new Date(year, month - 1, day);
};
    
const monthsSincePurchase = (dateStr, asOfDate = new Date()) => {
    const purchaseDate = parsePurchaseDate(dateStr);
    if (!purchaseDate) return 0;
    
    let months = (asOfDate.getFullYear() - purchaseDate.getFullYear()) * 12 + (asOfDate.getMonth() - purchaseDate.getMonth());
    
    if (asOfDate.getDate() < purchaseDate.getDate()) {
        months -= 1;
    }
    return Math.max(0, months);
};
    
const calculateAssetCurrentValue = (asset, asOfDate = new Date()) => {
    const originalPrice = Number(asset.price) || 0;
    const hasCustomCurrentValue =
        asset.current_value !== undefined &&
        asset.current_value !== null &&
        Number(asset.current_value) !== originalPrice;
    
    if (hasCustomCurrentValue) {
        return roundCents(Number(asset.current_value));
    }
    
    const months = monthsSincePurchase(asset.date, asOfDate);
    const monthlyRate = YEARLY_DEPRECIATION_RATE / 12;
    const depreciated = originalPrice * Math.max(0, 1 - monthlyRate * months);
    return roundCents(depreciated);
};
    
const createMoveOutRouter = (getBalances) => {
    const router = express.Router();
    
    router.post("/api/households/:householdId/move-out", (req, res) => {
        const householdId = Number(req.params.householdId);
        const memberId = Number(req.body?.memberId);
        const rawKeptIds = req.body?.keptItemIds ?? [];
    
        if (!Number.isInteger(householdId) || !Number.isInteger(memberId)) {
          return res.status(400).json({
            error: "householdId and memberId must be numbers.",
          });
        }
    
        if (!Array.isArray(rawKeptIds)) {
          return res.status(400).json({
            error: "keptItemIds must be an array.",
          });
        }
    
        const householdMembers = members.filter((m) =>
          m.household_ids.includes(householdId),
        );

        const isMember = householdMembers.some((m) => m.id === memberId);
    
        if (!isMember) {
          return res.status(403).json({
            error: "Only members of this household can complete move-out.",
          });
        }
    
        const keptIds = [...new Set(rawKeptIds.map(Number))];
        if (keptIds.some((id) => !Number.isInteger(id))) {
          return res.status(400).json({
            error: "All keptItemIds must be valid item IDs.",
          });
        }
    
        const allAssets = getAssets();
        const selectedAssets = [];
    
        for (const id of keptIds) {
          const asset = allAssets.find((a) => a.id === id);
          if (!asset) {
            return res.status(404).json({
              error: `Asset ${id} was not found.`,
            });
          }
          if (asset.household_id !== householdId) {
            return res.status(403).json({
              error: "You cannot select items from another household.",
            });
          }
          selectedAssets.push(asset);
        }
    
        const householdAssets = allAssets.filter(
          (a) => a.household_id === householdId,);

        const keptIdSet = new Set(keptIds);
        const remainingRoommateCount = Math.max(householdMembers.length - 1, 0);
    
        let keptItemsCost = 0;
        let leftItemsCredit = 0;
        const keptItems = [];
        const leftItems = [];
    
        for (const asset of householdAssets) {
          const currentValue = calculateAssetCurrentValue(asset);
          const isOwnedByDepartingUser = asset.owner_id === memberId;
    
          if (keptIdSet.has(asset.id)) {
            const charge = isOwnedByDepartingUser ? 0 : currentValue;
            keptItemsCost += charge;
            keptItems.push({
              id: asset.id,
              asset_name: asset.asset_name,
              currentValue,
              buyoutAmount: charge,
            });
          } else {
            const credit =
              isOwnedByDepartingUser && remainingRoommateCount > 0
                ? currentValue
                : 0;
            leftItemsCredit += credit;
            leftItems.push({
              id: asset.id,
              asset_name: asset.asset_name,
              currentValue,
              creditAmount: credit,
              perRemainingRoommate:
                credit > 0 ? roundCents(credit / remainingRoommateCount) : 0,
            });
          }
        }
    
        const balanceRecord = getBalances(householdId).find(
          (b) => b.memberId === memberId,
        );
        const existingBalance = balanceRecord ? balanceRecord.owes : 0;
    
        keptItemsCost = roundCents(keptItemsCost);
        leftItemsCredit = roundCents(leftItemsCredit);
        const finalAmount = roundCents(
          existingBalance + keptItemsCost - leftItemsCredit,
        );
    
        // can modify list only after validation
        for (const asset of selectedAssets) {
          removeAsset(asset.id);
        }
        for (const asset of householdAssets) {
          if (!keptIdSet.has(asset.id) && asset.owner_id === memberId) {
            asset.owner_id = null;
          }
        }
    
        return res.status(200).json({
          householdId,
          memberId,
          existingBalance,
          keptItemsCost,
          leftItemsCredit,
          finalAmount,
          keptItems,
          leftItems,
        });
      });
    
    return router;
};
    
module.exports = {
    createMoveOutRouter,
    calculateAssetCurrentValue,
    monthsSincePurchase,
};
