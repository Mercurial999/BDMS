const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error(
    "Integration tests require DATABASE_URL to target the disposable test database.",
  );
}

const database = new URL(databaseUrl);

if (
  database.protocol !== "postgresql:" ||
  database.hostname !== "localhost" ||
  database.port !== "5544" ||
  database.pathname !== "/bdms_transaction_test"
) {
  throw new Error(
    "Refusing to run integration tests: DATABASE_URL must target localhost:5544/bdms_transaction_test.",
  );
}

process.env.JWT_SECRET = "test-only-secret-for-integration-tests";
process.env.JWT_EXPIRES_IN = "1h";
