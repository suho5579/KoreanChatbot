import { type Order, type InsertOrder, type Vendor, type InsertVendor } from "@shared/schema";
import { randomUUID } from "crypto";

export interface IStorage {
  // Vendor methods
  getVendors(): Promise<Vendor[]>;
  getVendor(id: string): Promise<Vendor | undefined>;
  createVendor(vendor: InsertVendor): Promise<Vendor>;
  
  // Order methods
  getOrders(): Promise<Order[]>;
  getOrder(id: string): Promise<Order | undefined>;
  createOrder(order: InsertOrder): Promise<Order>;
  updateOrder(id: string, order: Partial<Order>): Promise<Order | undefined>;
  deleteOrder(id: string): Promise<boolean>;
  getOrdersByStatus(status: string): Promise<Order[]>;
  searchOrders(query: string): Promise<Order[]>;
}

export class MemStorage implements IStorage {
  private vendors: Map<string, Vendor>;
  private orders: Map<string, Order>;
  private orderCounter: number;

  constructor() {
    this.vendors = new Map();
    this.orders = new Map();
    this.orderCounter = 1;
    
    // Initialize with default vendors
    this.initializeVendors();
  }

  private initializeVendors() {
    const defaultVendors: InsertVendor[] = [
      {
        name: "삼성텍스타일",
        phone: "02-123-4567",
        email: "contact@samsung-textile.co.kr",
        address: "서울특별시 강남구"
      },
      {
        name: "한국인쇄",
        phone: "031-234-5678", 
        email: "info@korea-print.co.kr",
        address: "경기도 수원시"
      },
      {
        name: "프리미엄텍스",
        phone: "032-345-6789",
        email: "sales@premium-tex.co.kr", 
        address: "인천광역시 남동구"
      }
    ];

    defaultVendors.forEach(vendor => {
      const id = randomUUID();
      const vendorWithId: Vendor = { 
        ...vendor, 
        id,
        address: vendor.address || null,
        email: vendor.email || null
      };
      this.vendors.set(id, vendorWithId);
    });
  }

  private generateOrderNumber(): string {
    const year = new Date().getFullYear();
    const orderNum = this.orderCounter.toString().padStart(3, '0');
    this.orderCounter++;
    return `ORD-${year}-${orderNum}`;
  }

  private calculateOrderDetails(quantity: number, handkerchiefSize: number) {
    let repeatCount: number;
    let fabricLength: number;
    
    if (handkerchiefSize === 50) {
      repeatCount = Math.ceil(quantity / 6); // 6장 per repeat
      fabricLength = repeatCount * 104; // 104cm per repeat
    } else if (handkerchiefSize === 60) {
      repeatCount = Math.ceil(quantity / 4); // 4장 per repeat
      fabricLength = repeatCount * 124; // 124cm per repeat
    } else {
      throw new Error("Invalid handkerchief size. Must be 50 or 60.");
    }
    
    const yardQuantity = parseFloat((fabricLength / 90).toFixed(1)); // 1 yard = 90cm
    
    return { repeatCount, fabricLength, yardQuantity };
  }

  // Vendor methods
  async getVendors(): Promise<Vendor[]> {
    return Array.from(this.vendors.values());
  }

  async getVendor(id: string): Promise<Vendor | undefined> {
    return this.vendors.get(id);
  }

  async createVendor(insertVendor: InsertVendor): Promise<Vendor> {
    const id = randomUUID();
    const vendor: Vendor = { 
      ...insertVendor, 
      id,
      address: insertVendor.address || null,
      email: insertVendor.email || null
    };
    this.vendors.set(id, vendor);
    return vendor;
  }

  // Order methods
  async getOrders(): Promise<Order[]> {
    return Array.from(this.orders.values()).sort((a, b) => 
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  async getOrder(id: string): Promise<Order | undefined> {
    return this.orders.get(id);
  }

  async createOrder(insertOrder: InsertOrder): Promise<Order> {
    const id = randomUUID();
    const orderNumber = this.generateOrderNumber();
    const now = new Date();
    
    const calculations = this.calculateOrderDetails(
      insertOrder.quantity, 
      insertOrder.handkerchiefSize
    );
    
    const order: Order = {
      ...insertOrder,
      id,
      orderNumber,
      ...calculations,
      yardQuantity: calculations.yardQuantity.toString(),
      status: insertOrder.status || "pending",
      vendorId: insertOrder.vendorId || null,
      estimatedCost: insertOrder.estimatedCost?.toString() || null,
      actualCost: insertOrder.actualCost?.toString() || null,
      createdAt: now,
      updatedAt: now,
    };
    
    this.orders.set(id, order);
    return order;
  }

  async updateOrder(id: string, updateData: Partial<Order>): Promise<Order | undefined> {
    const existingOrder = this.orders.get(id);
    if (!existingOrder) {
      return undefined;
    }

    const updatedOrder: Order = {
      ...existingOrder,
      ...updateData,
      updatedAt: new Date(),
    };

    this.orders.set(id, updatedOrder);
    return updatedOrder;
  }

  async deleteOrder(id: string): Promise<boolean> {
    return this.orders.delete(id);
  }

  async getOrdersByStatus(status: string): Promise<Order[]> {
    return Array.from(this.orders.values())
      .filter(order => order.status === status)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async searchOrders(query: string): Promise<Order[]> {
    const lowerQuery = query.toLowerCase();
    return Array.from(this.orders.values())
      .filter(order => 
        order.fileName.toLowerCase().includes(lowerQuery) ||
        order.orderNumber.toLowerCase().includes(lowerQuery)
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }
}

export const storage = new MemStorage();
