import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, timestamp, decimal } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// 메인 작업일지 테이블
export const workLogs = pgTable("work_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  orderDate: timestamp("order_date").notNull(), // 주문날짜
  customerName: text("customer_name").notNull(), // 속성(주문자)
  orderChannel: text("order_channel"), // 주문경로
  consultChannel: text("consult_channel"), // 상담채널
  contactName: text("contact_name"), // 대화명
  productSize: text("product_size"), // 사이즈
  quantity: text("quantity"), // 수량 (복잡한 형태라서 text로)
  threadColor: text("thread_color"), // 봉제실색
  packagingMethod: text("packaging_method"), // 포장방법
  deliveryRequest: timestamp("delivery_request"), // 출고요청
  deliveryDate: timestamp("delivery_date"), // 출고일
  manufacturer: text("manufacturer"), // 제작업체
  orderPlacedDate: timestamp("order_placed_date"), // 발주일
  fabricReceived: timestamp("fabric_received"), // 원단수령
  fileUploaded: text("file_uploaded"), // 파일과 미디어 (파일 경로)
  fileNames: text("file_names").array(), // 파일명 목록 (최대 10개)
  memo: text("memo"), // 비고
  paymentStatus: text("payment_status"), // 결제상태
  paymentAmount: text("payment_amount"), // 결제금액
  paymentDate: timestamp("payment_date"), // 입금일
  invoiceDate: timestamp("invoice_date"), // 발행일
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// 드롭다운 옵션들을 저장하는 테이블
export const dropdownOptions = pgTable("dropdown_options", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  category: text("category").notNull(), // 어떤 필드의 옵션인지
  value: text("value").notNull(), // 옵션 값
  isDefault: integer("is_default").default(0), // 기본값 여부 (1: 기본값, 0: 사용자 추가)
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertWorkLogSchema = createInsertSchema(workLogs).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  customerName: z.string().min(1, "주문자명을 입력해주세요"),
  orderChannel: z.preprocess(v => v === '' ? undefined : v, z.string().optional()),
  consultChannel: z.preprocess(v => v === '' ? undefined : v, z.string().optional()),
  productSize: z.preprocess(v => v === '' ? undefined : v, z.string().optional()),
  quantity: z.preprocess(v => v === '' ? undefined : v, z.string().optional()),
  orderDate: z.coerce.date({
    required_error: "주문날짜를 선택해주세요",
  }),
  // 다른 날짜 필드들도 JSON 문자열에서 Date로 변환
  deliveryRequest: z.preprocess(v => v == null || v === '' ? undefined : v, z.coerce.date().optional()),
  deliveryDate: z.preprocess(v => v == null || v === '' ? undefined : v, z.coerce.date().optional()),
  orderPlacedDate: z.preprocess(v => v == null || v === '' ? undefined : v, z.coerce.date().optional()),
  fabricReceived: z.preprocess(v => v == null || v === '' ? undefined : v, z.coerce.date().optional()),
  paymentDate: z.preprocess(v => v === '' ? undefined : v, z.string().optional()),
  invoiceDate: z.preprocess(v => v === '' ? undefined : v, z.string().optional()),
  // 파일명 배열 (최대 10개, 각각 최대 100자)
  fileNames: z.array(z.string().max(100, "파일명은 100자 이하로 입력해주세요")).max(10, "파일명은 최대 10개까지 등록할 수 있습니다").default([]),
  // 기타 선택적 필드들도 빈 문자열 처리
  threadColor: z.preprocess(v => v === '' ? undefined : v, z.string().optional()),
  packagingMethod: z.preprocess(v => v === '' ? undefined : v, z.string().optional()),
  manufacturer: z.preprocess(v => v === '' ? undefined : v, z.string().optional()),
  paymentStatus: z.preprocess(v => v === '' ? undefined : v, z.string().optional()),
  paymentAmount: z.preprocess(v => v === '' ? undefined : v, z.string().optional()),
  fileUploaded: z.preprocess(v => v === '' ? undefined : v, z.string().optional()),
  memo: z.preprocess(v => v === '' ? undefined : v, z.string().optional()),
  contactName: z.preprocess(v => v === '' ? undefined : v, z.string().optional()),
});

export const insertDropdownOptionSchema = createInsertSchema(dropdownOptions).omit({
  id: true,
  createdAt: true,
});

export type InsertWorkLog = z.infer<typeof insertWorkLogSchema>;
export type WorkLog = typeof workLogs.$inferSelect;
export type DropdownOption = typeof dropdownOptions.$inferSelect;
export type InsertDropdownOption = z.infer<typeof insertDropdownOptionSchema>;

// Comments table for field-specific comments
export const comments = pgTable('comments', {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  workLogId: varchar("work_log_id").notNull().references(() => workLogs.id, { onDelete: 'cascade' }),
  fieldKey: varchar("field_key").notNull(), // 어떤 필드에 대한 댓글인지 (예: "customerName", "orderDate")
  text: text("text").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertCommentSchema = createInsertSchema(comments).omit({
  id: true,
  createdAt: true,
});

export type InsertComment = z.infer<typeof insertCommentSchema>;
export type SelectComment = typeof comments.$inferSelect;

// 통계 요약 타입
export type StatsSummary = {
  todayDelivery: number;
  overdueOrders: number;
  pendingPayment: number;
  missingFiles: number;
};

// 기본 드롭다운 옵션들
export const defaultDropdownOptions = {
  orderChannel: ["스스", "이메일", "카톡관리자", "재주문"],
  consultChannel: ["톡톡", "이메일", "카톡관리자", "전화", "문자"],
  productSize: ["40cm", "50cm", "60cm", "70cm", "55cm", "35x50cm", "45*32", "쿨타월"],
  threadColor: ["배경색", "흰색", "말아박기", "재작업", "피라미드", "봉제 전 컨펌", "연한 회색"],
  packagingMethod: ["OPP", "없음", "이중포장", "크래프트별도"],
  manufacturer: ["씨에스", "중국"],
  paymentStatus: ["입금완료", "미입금", "입금확인필요", "절반입금", "무료"]
} as const;

// 상태 관리를 위한 enum
export const workLogStatus = {
  pending: "대기중",
  fileCheck: "파일확인", 
  fabricOrder: "발주완료",
  fabricReceived: "원단도착",
  inProduction: "제작중",
  qcPacking: "QC/포장",
  shipped: "출고완료"
} as const;

export const workLogStatusColors = {
  pending: "bg-gray-100 text-gray-800 border-gray-200",
  fileCheck: "bg-blue-100 text-blue-800 border-blue-200",
  fabricOrder: "bg-yellow-100 text-yellow-800 border-yellow-200",
  fabricReceived: "bg-purple-100 text-purple-800 border-purple-200", 
  inProduction: "bg-orange-100 text-orange-800 border-orange-200",
  qcPacking: "bg-indigo-100 text-indigo-800 border-indigo-200",
  shipped: "bg-green-100 text-green-800 border-green-200"
} as const;

// 지연 상태 확인을 위한 유틸리티 함수
export const isOverdue = (deliveryRequest: Date | null): boolean => {
  if (!deliveryRequest) return false;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const requestDate = new Date(deliveryRequest.getFullYear(), deliveryRequest.getMonth(), deliveryRequest.getDate());
  return requestDate < today;
};

// 오늘이 마감일인지 확인하는 함수  
export const isToday = (deliveryRequest: Date | null): boolean => {
  if (!deliveryRequest) return false;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const requestDate = new Date(deliveryRequest.getFullYear(), deliveryRequest.getMonth(), deliveryRequest.getDate());
  return requestDate.getTime() === today.getTime();
};