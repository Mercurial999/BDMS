import express from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { authConfig } from "../src/config/auth.js";
import supplierRoutes from "../src/features/suppliers/supplier.routes.js";
import { authService } from "../src/features/auth/auth.service.js";
import { userRepository } from "../src/features/users/user.repository.js";
import { errorMiddleware } from "../src/middleware/error.middleware.js";

const mocks = vi.hoisted(() => ({
  findAll: vi.fn(),
  findById: vi.fn(),
  findByNameInsensitive: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  deactivate: vi.fn(),
}));

vi.mock("../src/features/suppliers/supplier.repository.js", () => ({
  SupplierRepository: class {
    findAll = mocks.findAll;
    findById = mocks.findById;
    findByNameInsensitive = mocks.findByNameInsensitive;
    create = mocks.create;
    update = mocks.update;
    deactivate = mocks.deactivate;
  },
}));

vi.mock("../src/features/users/user.repository.js", () => ({
  userRepository: {
    findById: vi.fn(),
  },
}));

vi.mock("../src/features/auth/auth.service.js", () => ({
  authService: {
    getUserPermissions: vi.fn(),
  },
}));

const mockFindUser = vi.mocked(userRepository.findById);
const mockGetPermissions = vi.mocked(authService.getUserPermissions);

const activeUser = {
  id: 1,
  roleId: 1,
  status: "ACTIVE",
  role: { name: "Administrator" },
};

const supplier = {
  id: 7,
  name: "Northstar Flour",
  contactPerson: "Jamie",
  phone: "09171234567",
  address: "Cebu City",
  notes: null,
  status: "ACTIVE",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function createToken() {
  return jwt.sign(
    { userId: 1, roleId: 1, role: "Administrator" },
    authConfig.jwtSecret,
    { expiresIn: "1h" }
  );
}

function createApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/suppliers", supplierRoutes);
  app.use(errorMiddleware);
  return app;
}

const app = createApp();

describe("Supplier API routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockFindUser.mockResolvedValue(activeUser as never);
    mockGetPermissions.mockResolvedValue([
      "suppliers.read",
      "suppliers.create",
      "suppliers.update",
      "suppliers.delete",
    ]);

    mocks.findAll.mockResolvedValue([supplier]);
    mocks.findById.mockResolvedValue(supplier);
    mocks.findByNameInsensitive.mockResolvedValue(null);
    mocks.create.mockResolvedValue(supplier);
    mocks.update.mockResolvedValue(supplier);
    mocks.deactivate.mockResolvedValue({ ...supplier, status: "INACTIVE" });
  });

  it("requires authentication before accessing suppliers", async () => {
    const response = await request(app).get("/api/suppliers");

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Authentication token is required.");
    expect(mocks.findAll).not.toHaveBeenCalled();
  });

  it("rejects users without the required supplier permission", async () => {
    mockGetPermissions.mockResolvedValue(["customers.read"]);

    const response = await request(app)
      .get("/api/suppliers")
      .set("Authorization", `Bearer ${createToken()}`);

    expect(response.status).toBe(403);
    expect(mocks.findAll).not.toHaveBeenCalled();
  });

  it("validates the supplier status query", async () => {
    const response = await request(app)
      .get("/api/suppliers?status=UNKNOWN")
      .set("Authorization", `Bearer ${createToken()}`);

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Validation failed.");
    expect(mocks.findAll).not.toHaveBeenCalled();
  });

  it("lists suppliers with the requested status", async () => {
    const response = await request(app)
      .get("/api/suppliers?status=ACTIVE")
      .set("Authorization", `Bearer ${createToken()}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([supplier]);
    expect(mocks.findAll).toHaveBeenCalledWith("ACTIVE");
  });

  it("rejects a blank supplier name before reaching the service", async () => {
    const response = await request(app)
      .post("/api/suppliers")
      .set("Authorization", `Bearer ${createToken()}`)
      .send({ name: "   " });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Validation failed.");
    expect(mocks.findByNameInsensitive).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("creates a supplier after validation and permission checks", async () => {
    const response = await request(app)
      .post("/api/suppliers")
      .set("Authorization", `Bearer ${createToken()}`)
      .send({ name: "Northstar Flour", contactPerson: "Jamie" });

    expect(response.status).toBe(201);
    expect(response.body.data).toEqual(supplier);
    expect(mocks.create).toHaveBeenCalledWith({
      name: "Northstar Flour",
      contactPerson: "Jamie",
    });
  });

  it("soft-deactivates a supplier through the delete route", async () => {
    const response = await request(app)
      .delete("/api/suppliers/7")
      .set("Authorization", `Bearer ${createToken()}`);

    expect(response.status).toBe(200);
    expect(response.body.message).toBe("Supplier deactivated successfully.");
    expect(mocks.deactivate).toHaveBeenCalledWith(7);
  });
});
