import { beforeEach, describe, expect, it, vi } from "vitest";

import { SupplierService } from "../src/features/suppliers/supplier.service.js";
import { ValidationError } from "../src/shared/errors/index.js";

const supplier = {
  id: 7,
  name: "Northstar Flour",
  contactPerson: "Jamie",
  phone: "09171234567",
  address: "Cebu City",
  notes: null,
  status: "ACTIVE" as const,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

function createRepository() {
  return {
    findAll: vi.fn(),
    findById: vi.fn(),
    findByNameInsensitive: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    deactivate: vi.fn(),
  };
}

describe("SupplierService", () => {
  let repository: ReturnType<typeof createRepository>;
  let service: SupplierService;

  beforeEach(() => {
    repository = createRepository();
    service = new SupplierService(repository as never);
  });

  it("lists suppliers with the optional status filter", async () => {
    repository.findAll.mockResolvedValue([supplier]);

    await expect(service.getAllSuppliers("ACTIVE")).resolves.toEqual([supplier]);
    expect(repository.findAll).toHaveBeenCalledWith("ACTIVE");
  });

  it("rejects invalid supplier IDs before querying the repository", async () => {
    await expect(service.getSupplierById(0)).rejects.toBeInstanceOf(ValidationError);
    await expect(service.getSupplierById(1.5)).rejects.toBeInstanceOf(ValidationError);
    expect(repository.findById).not.toHaveBeenCalled();
  });

  it("returns 404 when a supplier does not exist", async () => {
    repository.findById.mockResolvedValue(null);

    await expect(service.getSupplierById(999)).rejects.toMatchObject({
      message: "Supplier not found.",
      statusCode: 404,
    });
  });

  it("rejects a case-insensitive duplicate name", async () => {
    repository.findByNameInsensitive.mockResolvedValue(supplier);

    await expect(
      service.createSupplier({ name: "NORTHSTAR FLOUR" })
    ).rejects.toMatchObject({
      message: "Supplier name already exists.",
      statusCode: 409,
    });
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("creates a supplier when the name is available", async () => {
    repository.findByNameInsensitive.mockResolvedValue(null);
    repository.create.mockResolvedValue(supplier);

    await expect(
      service.createSupplier({ name: "Northstar Flour" })
    ).resolves.toEqual(supplier);
    expect(repository.create).toHaveBeenCalledWith({ name: "Northstar Flour" });
  });

  it("translates a database uniqueness conflict during create to 409", async () => {
    repository.findByNameInsensitive.mockResolvedValue(null);
    repository.create.mockRejectedValue({ code: "P2002" });

    await expect(
      service.createSupplier({ name: "Northstar Flour" })
    ).rejects.toMatchObject({
      message: "Supplier name already exists.",
      statusCode: 409,
    });
  });

  it("allows a supplier to retain its own name during update", async () => {
    repository.findById.mockResolvedValue(supplier);
    repository.findByNameInsensitive.mockResolvedValue(supplier);
    repository.update.mockResolvedValue(supplier);

    await expect(
      service.updateSupplier(supplier.id, { name: supplier.name })
    ).resolves.toEqual(supplier);
    expect(repository.update).toHaveBeenCalledWith(supplier.id, {
      name: supplier.name,
    });
  });

  it("rejects renaming a supplier to another supplier's name", async () => {
    repository.findById.mockResolvedValue(supplier);
    repository.findByNameInsensitive.mockResolvedValue({ ...supplier, id: 8 });

    await expect(
      service.updateSupplier(supplier.id, { name: "Another Supplier" })
    ).rejects.toMatchObject({
      message: "Supplier name already exists.",
      statusCode: 409,
    });
    expect(repository.update).not.toHaveBeenCalled();
  });

  it("translates a database uniqueness conflict during update to 409", async () => {
    repository.findById.mockResolvedValue(supplier);
    repository.findByNameInsensitive.mockResolvedValue(null);
    repository.update.mockRejectedValue({ code: "P2002" });

    await expect(
      service.updateSupplier(supplier.id, { name: "Renamed Supplier" })
    ).rejects.toMatchObject({
      message: "Supplier name already exists.",
      statusCode: 409,
    });
  });

  it("soft-deactivates an active supplier", async () => {
    repository.findById.mockResolvedValue(supplier);
    repository.deactivate.mockResolvedValue({ ...supplier, status: "INACTIVE" });

    await expect(service.deactivateSupplier(supplier.id)).resolves.toMatchObject({
      status: "INACTIVE",
    });
    expect(repository.deactivate).toHaveBeenCalledWith(supplier.id);
  });

  it("rejects deactivating a supplier that is already inactive", async () => {
    repository.findById.mockResolvedValue({ ...supplier, status: "INACTIVE" });

    await expect(service.deactivateSupplier(supplier.id)).rejects.toMatchObject({
      message: "Supplier is already inactive.",
      statusCode: 409,
    });
    expect(repository.deactivate).not.toHaveBeenCalled();
  });
});
