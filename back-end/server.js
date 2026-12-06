#!/usr/bin/env node

require("dotenv").config();

const app = require("./app");
const { connectToDatabase } = require("./db");

const port = process.env.PORT || 3000;

const start = async () => {
  await connectToDatabase();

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