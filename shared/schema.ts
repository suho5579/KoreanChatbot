import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, decimal, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const vendors = pgTable("vendors", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  email: text("email"),
  address: text("address"),
});

export const orders = pgTable("orders", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  orderNumber: text("order_number").notNull().unique(),
  fileName: text("file_name").notNull(),
  quantity: integer("quantity").notNull(),
  handkerchiefSize: integer("handkerchief_size").notNull(), // 50 or 60
  vendorId: varchar("vendor_id").references(() => vendors.id),
  estimatedCost: decimal("estimated_cost", { precision: 10, scale: 2 }),
  actualCost: decimal("actual_cost", { precision: 10, scale: 2 }),
  status: text("status").notNull().default("pending"), // pending, processing, production, completed, urgent
  repeatCount: integer("repeat_count").notNull(),
  fabricLength: integer("fabric_length").notNull(), // in cm
  yardQuantity: decimal("yard_quantity", { precision: 5, scale: 1 }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertVendorSchema = createInsertSchema(vendors).omit({
  id: true,
});

export const insertOrderSchema = createInsertSchema(orders).omit({
  id: true,
  orderNumber: true,
  repeatCount: true,
  fabricLength: true,
  yardQuantity: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertVendor = z.infer<typeof insertVendorSchema>;
export type Vendor = typeof vendors.$inferSelect;

export type InsertOrder = z.infer<typeof insertOrderSchema>;
export type Order = typeof orders.$inferSelect;

export const orderStatusColors = {
  pending: "bg-blue-100 text-blue-800 border-blue-200",
  processing: "bg-orange-100 text-orange-800 border-orange-200", 
  production: "bg-purple-100 text-purple-800 border-purple-200",
  completed: "bg-green-100 text-green-800 border-green-200",
  urgent: "bg-red-100 text-red-800 border-red-200"
} as const;

export const orderStatusLabels = {
  pending: "대기중",
  processing: "진행중",
  production: "제작중", 
  completed: "완료",
  urgent: "긴급"
} as const;
