export interface ReportDateRange {
  from?: string;
  to?: string;
}

export interface SalesReportSummary {
  completedSales: number;
  totalQuantitySold: number;
  totalSales: number | string;
}

export interface SalesReportItem {
  product: string;
  quantity: number;
  unit: string;
  unitPrice: number | null;
  subtotal: number | null;
}

export interface SalesDetailReport {
  deliveryId: number;
  orderId: number;
  deliveryDate: string;
  customer: string;
  status: string;
  items: SalesReportItem[];
  total: number;
}

export interface ProductSalesReport {
  product: string;
  unit: string;
  quantitySold: number;
  totalSales: number;
}

export interface CustomerSalesReport {
  customer: string;
  completedDeliveries: number;
  quantitySold: number;
  totalSales: number;
}

export interface InventoryReport {
  product: string;
  unit: string;
  currentStock: number;
  minimumStock: number;
}

export interface StockMovementReport {
  id: number;
  product: string;
  unit: string;
  type: string;
  reason: string;
  quantity: number;
  reference: string | null;
  notes: string | null;
  createdAt: string;
}

export interface DeliveryReport {
  deliveryId: number;
  orderId: number;
  deliveryDate: string;
  customer: string;
  status: string;
  items: SalesReportItem[];
  total: number;
}
export interface PurchaseOrderReport {
  id: number;
  poNumber: string;
  supplier: string;
  supplierId: number;
  orderDate: string;
  expectedDate: string | null;
  status: string;
  itemCount: number;
  totalQuantity: number;
  receivedQuantity: number;
  totalCost: number;
}

export interface StockInReport {
  id: number;
  receivedAt: string;
  receiptNumber: string;
  purchaseOrderNumber: string;
  supplier: string;
  supplierId: number;
  product: string;
  productId: number;
  unit: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  reference: string | null;
}

export interface SupplierPurchaseReport {
  supplier: string;
  supplierId: number;
  product: string;
  productId: number;
  unit: string;
  receiptCount: number;
  totalQuantityReceived: number;
  totalPurchaseCost: number;
  lastReceivedAt: string;
}
