#!/usr/bin/env node

require("dotenv").config();

const app = require("./app");
const { connectToDatabase } = require("./db");
const { ensureDemoUser } = require("./services/demoUser");

const { createMonthlyCharges } = require("./services/recurringBillService");

const ONE_HOUR = 60 * 60 * 1000;

const runMonthlyCharges = async () => {
  try {
    const result = await createMonthlyCharges();
    console.log(`Recurring bills checked for ${result.period} (${result.createdForBills} bills)`);
  } catch (error) {
    console.error("Could not create monthly charges:", error.message);
  }
};

const port = process.env.PORT || 3000;

const start = async () => {
  await connectToDatabase();

  // keep demo@splitlease.com / password123 working for demos and grading
  if (await ensureDemoUser()) {
    console.log("Created the demo account demo@splitlease.com");
  }
  
  await runMonthlyCharges();
  setInterval(runMonthlyCharges, ONE_HOUR);

  const listener = app.listen(port, () => {
    console.log(`Server running on port ${port}`);
  });

  return listener;
};

if (require.main === module) {
  start().catch((error) => {
    console.error("Could not start server:", error.message);
    process.exit(1);
  });
}

module.exports = { start };
