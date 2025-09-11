import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, timestamp, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const workLogs = pgTable("work_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  orderNumber: text("order_number").notNull().unique(),
  customer: text("customer").notNull(), // 주문자
  channel: text("channel").notNull(), // 채널
  size: integer("size").notNull(), // 19 or 22
  quantity: integer("quantity").notNull(), // 수량
  deadline: timestamp("deadline").notNull(), // 마감일
  seaAllowanceChecked: boolean("sea_allowance_checked").notNull().default(false), // 시접확인 체크
  fileUploaded: text("file_uploaded"), // 파일 업로드 경로
  memo: text("memo"), // 메모
  status: text("status").notNull().default("waiting"), // 상태
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertWorkLogSchema = createInsertSchema(workLogs).omit({
  id: true,
  orderNumber: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  // 추가 유효성 검사
  size: z.number().refine((val) => val === 19 || val === 22, {
    message: "사이즈는 19cm 또는 22cm여야 합니다",
  }),
  quantity: z.number().min(1, "수량은 1개 이상이어야 합니다"),
  customer: z.string().min(1, "주문자를 입력해주세요"),
  channel: z.string().min(1, "채널을 입력해주세요"),
  deadline: z.date({
    required_error: "마감일을 선택해주세요",
  }),
});

export type InsertWorkLog = z.infer<typeof insertWorkLogSchema>;
export type WorkLog = typeof workLogs.$inferSelect;

export const workLogStatusValues = [
  "waiting",
  "file_check", 
  "production_wait",
  "in_production",
  "qc_packaging",
  "completed"
] as const;

export const workLogStatusLabels = {
  waiting: "대기",
  file_check: "파일확인",
  production_wait: "제작대기", 
  in_production: "제작중",
  qc_packaging: "QC/포장",
  completed: "완료"
} as const;

export const workLogStatusColors = {
  waiting: "bg-gray-100 text-gray-800 border-gray-200",
  file_check: "bg-blue-100 text-blue-800 border-blue-200",
  production_wait: "bg-yellow-100 text-yellow-800 border-yellow-200", 
  in_production: "bg-purple-100 text-purple-800 border-purple-200",
  qc_packaging: "bg-orange-100 text-orange-800 border-orange-200",
  completed: "bg-green-100 text-green-800 border-green-200"
} as const;

// 채널 옵션들 (사용자가 자주 사용할 것 같은 채널들)
export const channelOptions = [
  "온라인 쇼핑몰",
  "네이버 스마트스토어", 
  "쿠팡",
  "11번가",
  "G마켓",
  "옥션",
  "인스타그램",
  "카카오톡",
  "직접 문의",
  "기타"
] as const;

// 사이즈 옵션들
export const sizeOptions = [
  { value: 19, label: "19cm" },
  { value: 22, label: "22cm" }
] as const;

// 지연 상태 확인을 위한 유틸리티 함수
export const isOverdue = (deadline: Date): boolean => {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const deadlineDate = new Date(deadline.getFullYear(), deadline.getMonth(), deadline.getDate());
  return deadlineDate < today;
};

// 오늘이 마감일인지 확인하는 함수
export const isToday = (deadline: Date): boolean => {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const deadlineDate = new Date(deadline.getFullYear(), deadline.getMonth(), deadline.getDate());
  return deadlineDate.getTime() === today.getTime();
};