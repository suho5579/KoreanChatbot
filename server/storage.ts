import { WorkLog, DropdownOption, InsertWorkLog, InsertDropdownOption, InsertComment, SelectComment, workLogs, dropdownOptions, comments } from "@shared/schema";
import { db } from "./db";
import { eq, and, gte, lt, desc, or } from "drizzle-orm";

export interface IStorage {
  // 작업일지 관련
  getWorkLogs(year?: number, month?: number): Promise<WorkLog[]>;
  getWorkLog(id: string): Promise<WorkLog | null>;
  createWorkLog(data: InsertWorkLog): Promise<WorkLog>;
  updateWorkLog(id: string, data: Partial<InsertWorkLog>): Promise<WorkLog | null>;
  deleteWorkLog(id: string): Promise<boolean>;
  
  // 드롭다운 옵션 관리
  getDropdownOptions(category: string): Promise<DropdownOption[]>;
  addDropdownOption(data: InsertDropdownOption): Promise<DropdownOption>;
  deleteDropdownOption(id: string): Promise<boolean>;
  
  // 통계 및 대시보드
  getWorkLogStats(): Promise<{
    todayDelivery: number;
    overdueOrders: number; 
    pendingPayment: number;
    missingFiles: number;
    recentOrders: WorkLog[];
  }>;
  
  // 댓글 관련
  getComments(workLogId: string, fieldKey?: string): Promise<SelectComment[]>;
  createComment(data: InsertComment): Promise<SelectComment>;
  deleteComment(id: string): Promise<boolean>;
}

// 메모리 스토리지 구현 (백업용)
export class MemStorage implements IStorage {
  private workLogs: WorkLog[] = [];
  private dropdownOptions: DropdownOption[] = [];
  private comments: SelectComment[] = [];
  private nextId = 1;

  constructor() {
    this.initializeDefaultOptions();
  }

  // 기본 드롭다운 옵션들 초기화
  private async initializeDefaultOptions() {
    const defaultOptions = [
      // 주문경로
      { category: "orderChannel", value: "스스", isDefault: 1 },
      { category: "orderChannel", value: "이메일", isDefault: 1 },
      { category: "orderChannel", value: "카톡관리자", isDefault: 1 },
      { category: "orderChannel", value: "재주문", isDefault: 1 },
      
      // 상담채널
      { category: "consultChannel", value: "톡톡", isDefault: 1 },
      { category: "consultChannel", value: "이메일", isDefault: 1 },
      { category: "consultChannel", value: "카톡관리자", isDefault: 1 },
      { category: "consultChannel", value: "전화", isDefault: 1 },
      { category: "consultChannel", value: "문자", isDefault: 1 },
      
      // 사이즈
      { category: "productSize", value: "40cm", isDefault: 1 },
      { category: "productSize", value: "50cm", isDefault: 1 },
      { category: "productSize", value: "60cm", isDefault: 1 },
      { category: "productSize", value: "70cm", isDefault: 1 },
      { category: "productSize", value: "55cm", isDefault: 1 },
      { category: "productSize", value: "35x50cm", isDefault: 1 },
      { category: "productSize", value: "45*32", isDefault: 1 },
      { category: "productSize", value: "쿨타월", isDefault: 1 },
      
      // 봉제실색
      { category: "threadColor", value: "배경색", isDefault: 1 },
      { category: "threadColor", value: "흰색", isDefault: 1 },
      { category: "threadColor", value: "말아박기", isDefault: 1 },
      { category: "threadColor", value: "재작업", isDefault: 1 },
      { category: "threadColor", value: "피라미드", isDefault: 1 },
      { category: "threadColor", value: "봉제 전 컨펌", isDefault: 1 },
      { category: "threadColor", value: "연한 회색", isDefault: 1 },
      
      // 포장방법
      { category: "packagingMethod", value: "OPP", isDefault: 1 },
      { category: "packagingMethod", value: "없음", isDefault: 1 },
      { category: "packagingMethod", value: "이중포장", isDefault: 1 },
      { category: "packagingMethod", value: "크래프트별도", isDefault: 1 },
      
      // 제작업체
      { category: "manufacturer", value: "씨에스", isDefault: 1 },
      { category: "manufacturer", value: "중국", isDefault: 1 },
      
      // 결제상태
      { category: "paymentStatus", value: "입금완료", isDefault: 1 },
      { category: "paymentStatus", value: "미입금", isDefault: 1 },
      { category: "paymentStatus", value: "입금확인필요", isDefault: 1 },
      { category: "paymentStatus", value: "절반입금", isDefault: 1 },
      { category: "paymentStatus", value: "무료", isDefault: 1 },
    ];

    for (const option of defaultOptions) {
      await this.addDropdownOption({
        category: option.category,
        value: option.value,
        isDefault: option.isDefault
      });
    }
  }

  // 작업일지 관련 메소드들
  async getWorkLogs(year?: number, month?: number): Promise<WorkLog[]> {
    let filteredLogs = [...this.workLogs];
    
    // 년도와 월로 필터링
    if (year !== undefined && month !== undefined) {
      filteredLogs = filteredLogs.filter(log => {
        const orderDate = new Date(log.orderDate);
        return orderDate.getFullYear() === year && orderDate.getMonth() + 1 === month;
      });
    }
    
    // 최신순으로 정렬
    return filteredLogs.sort((a, b) => 
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  async getWorkLog(id: string): Promise<WorkLog | null> {
    return this.workLogs.find(log => log.id === id) || null;
  }

  async createWorkLog(data: InsertWorkLog): Promise<WorkLog> {
    // UUID 생성 (기존 데이터와 일치하도록)
    const generateUUID = () => {
      return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        const r = Math.random() * 16 | 0;
        const v = c == 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
      });
    };

    const newLog: WorkLog = {
      ...data,
      contactName: data.contactName || null,
      threadColor: data.threadColor || null,
      packagingMethod: data.packagingMethod || null,
      deliveryRequest: data.deliveryRequest || null,
      deliveryDate: data.deliveryDate || null,
      manufacturer: data.manufacturer || null,
      orderPlacedDate: data.orderPlacedDate || null,
      fabricReceived: data.fabricReceived || null,
      fileUploaded: data.fileUploaded || null,
      memo: data.memo || null,
      paymentStatus: data.paymentStatus || null,
      paymentAmount: data.paymentAmount || null,
      paymentDate: data.paymentDate || null,
      invoiceDate: data.invoiceDate || null,
      id: generateUUID(),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    
    this.workLogs.push(newLog);
    return newLog;
  }

  async updateWorkLog(id: string, data: Partial<InsertWorkLog>): Promise<WorkLog | null> {
    const index = this.workLogs.findIndex(log => log.id === id);
    if (index === -1) return null;

    this.workLogs[index] = {
      ...this.workLogs[index],
      ...data,
      updatedAt: new Date(),
    };

    return this.workLogs[index];
  }

  async deleteWorkLog(id: string): Promise<boolean> {
    const index = this.workLogs.findIndex(log => log.id === id);
    if (index === -1) return false;

    this.workLogs.splice(index, 1);
    return true;
  }

  // 드롭다운 옵션 관련 메소드들
  async getDropdownOptions(category: string): Promise<DropdownOption[]> {
    return this.dropdownOptions.filter(option => option.category === category);
  }

  async addDropdownOption(data: InsertDropdownOption): Promise<DropdownOption> {
    // 중복 체크
    const existing = this.dropdownOptions.find(
      option => option.category === data.category && option.value === data.value
    );
    
    if (existing) return existing;

    const newOption: DropdownOption = {
      ...data,
      id: `do_${this.nextId++}`,
      isDefault: data.isDefault || 0,
      createdAt: new Date(),
    };

    this.dropdownOptions.push(newOption);
    return newOption;
  }

  async deleteDropdownOption(id: string): Promise<boolean> {
    const index = this.dropdownOptions.findIndex(option => option.id === id);
    if (index === -1) return false;

    // 기본 옵션은 삭제 불가
    if (this.dropdownOptions[index].isDefault === 1) return false;

    this.dropdownOptions.splice(index, 1);
    return true;
  }

  // 통계 및 대시보드
  async getWorkLogStats(): Promise<{
    todayDelivery: number;
    overdueOrders: number;
    pendingPayment: number;
    missingFiles: number;
    recentOrders: WorkLog[];
  }> {
    const today = new Date();
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);

    // 오늘 출고 예정
    const todayDelivery = this.workLogs.filter(log => {
      if (!log.deliveryRequest) return false;
      const deliveryDate = new Date(log.deliveryRequest);
      return deliveryDate >= todayStart && deliveryDate < todayEnd;
    }).length;

    // 지연된 주문들
    const overdueOrders = this.workLogs.filter(log => {
      if (!log.deliveryRequest || log.deliveryDate) return false;
      return new Date(log.deliveryRequest) < todayStart;
    }).length;

    // 결제 대기중
    const pendingPayment = this.workLogs.filter(log => 
      log.paymentStatus === "미입금" || log.paymentStatus === "입금확인필요"
    ).length;

    // 파일 미수신
    const missingFiles = this.workLogs.filter(log => 
      !log.fileUploaded || log.fileUploaded.trim() === ""
    ).length;

    // 최근 주문 10건
    const recentOrders = [...this.workLogs]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 10);

    return {
      todayDelivery,
      overdueOrders,
      pendingPayment,
      missingFiles,
      recentOrders
    };
  }
  
  // 댓글 관련 메소드들
  async getComments(workLogId: string, fieldKey?: string): Promise<SelectComment[]> {
    let filtered = this.comments.filter(comment => comment.workLogId === workLogId);
    
    if (fieldKey) {
      filtered = filtered.filter(comment => comment.fieldKey === fieldKey);
    }
    
    return filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async createComment(data: InsertComment): Promise<SelectComment> {
    const newComment: SelectComment = {
      ...data,
      id: `comment_${this.nextId++}`,
      createdAt: new Date(),
    };
    
    this.comments.push(newComment);
    return newComment;
  }

  async deleteComment(id: string): Promise<boolean> {
    const index = this.comments.findIndex(comment => comment.id === id);
    if (index === -1) return false;

    this.comments.splice(index, 1);
    return true;
  }
}

// 데이터베이스 스토리지 구현
export class DatabaseStorage implements IStorage {
  constructor() {
    this.initializeDefaultOptions();
  }

  // 기본 드롭다운 옵션들 초기화
  private async initializeDefaultOptions() {
    const defaultOptions = [
      // 주문경로
      { category: "orderChannel", value: "스스", isDefault: 1 },
      { category: "orderChannel", value: "이메일", isDefault: 1 },
      { category: "orderChannel", value: "카톡관리자", isDefault: 1 },
      { category: "orderChannel", value: "재주문", isDefault: 1 },
      
      // 상담채널
      { category: "consultChannel", value: "톡톡", isDefault: 1 },
      { category: "consultChannel", value: "이메일", isDefault: 1 },
      { category: "consultChannel", value: "카톡관리자", isDefault: 1 },
      { category: "consultChannel", value: "전화", isDefault: 1 },
      { category: "consultChannel", value: "문자", isDefault: 1 },
      
      // 사이즈
      { category: "productSize", value: "40cm", isDefault: 1 },
      { category: "productSize", value: "50cm", isDefault: 1 },
      { category: "productSize", value: "60cm", isDefault: 1 },
      { category: "productSize", value: "70cm", isDefault: 1 },
      { category: "productSize", value: "55cm", isDefault: 1 },
      { category: "productSize", value: "35x50cm", isDefault: 1 },
      { category: "productSize", value: "45*32", isDefault: 1 },
      { category: "productSize", value: "쿨타월", isDefault: 1 },
      
      // 봉제실색
      { category: "threadColor", value: "배경색", isDefault: 1 },
      { category: "threadColor", value: "흰색", isDefault: 1 },
      { category: "threadColor", value: "말아박기", isDefault: 1 },
      { category: "threadColor", value: "재작업", isDefault: 1 },
      { category: "threadColor", value: "피라미드", isDefault: 1 },
      { category: "threadColor", value: "봉제 전 컨펌", isDefault: 1 },
      { category: "threadColor", value: "연한 회색", isDefault: 1 },
      
      // 포장방법
      { category: "packagingMethod", value: "OPP", isDefault: 1 },
      { category: "packagingMethod", value: "없음", isDefault: 1 },
      { category: "packagingMethod", value: "이중포장", isDefault: 1 },
      { category: "packagingMethod", value: "크래프트별도", isDefault: 1 },
      
      // 제작업체
      { category: "manufacturer", value: "씨에스", isDefault: 1 },
      { category: "manufacturer", value: "중국", isDefault: 1 },
      
      // 결제상태
      { category: "paymentStatus", value: "입금완료", isDefault: 1 },
      { category: "paymentStatus", value: "미입금", isDefault: 1 },
      { category: "paymentStatus", value: "입금확인필요", isDefault: 1 },
      { category: "paymentStatus", value: "절반입금", isDefault: 1 },
      { category: "paymentStatus", value: "무료", isDefault: 1 },
    ];

    // 기존 옵션이 있는지 확인 후 추가
    for (const option of defaultOptions) {
      const existing = await db
        .select()
        .from(dropdownOptions)
        .where(and(
          eq(dropdownOptions.category, option.category),
          eq(dropdownOptions.value, option.value)
        ))
        .limit(1);
      
      if (existing.length === 0) {
        await db.insert(dropdownOptions).values({
          category: option.category,
          value: option.value,
          isDefault: option.isDefault
        });
      }
    }
  }

  // 작업일지 관련 메소드들
  async getWorkLogs(year?: number, month?: number): Promise<WorkLog[]> {
    // 년도와 월로 필터링
    if (year !== undefined && month !== undefined) {
      const startDate = new Date(year, month - 1, 1);
      const endDate = new Date(year, month, 1);
      
      return await db
        .select()
        .from(workLogs)
        .where(and(
          gte(workLogs.orderDate, startDate),
          lt(workLogs.orderDate, endDate)
        ))
        .orderBy(desc(workLogs.createdAt));
    }
    
    // 전체 데이터 최신순으로 정렬
    return await db
      .select()
      .from(workLogs)
      .orderBy(desc(workLogs.createdAt));
  }

  async getWorkLog(id: string): Promise<WorkLog | null> {
    const result = await db.select().from(workLogs).where(eq(workLogs.id, id)).limit(1);
    return result[0] || null;
  }

  async createWorkLog(data: InsertWorkLog): Promise<WorkLog> {
    const result = await db.insert(workLogs).values(data).returning();
    return result[0];
  }

  async updateWorkLog(id: string, data: Partial<InsertWorkLog>): Promise<WorkLog | null> {
    const result = await db
      .update(workLogs)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(workLogs.id, id))
      .returning();
    return result[0] || null;
  }

  async deleteWorkLog(id: string): Promise<boolean> {
    const result = await db.delete(workLogs).where(eq(workLogs.id, id));
    return (result.rowCount ?? 0) > 0;
  }

  // 드롭다운 옵션 관련 메소드들
  async getDropdownOptions(category: string): Promise<DropdownOption[]> {
    return await db
      .select()
      .from(dropdownOptions)
      .where(eq(dropdownOptions.category, category))
      .orderBy(desc(dropdownOptions.isDefault));
  }

  async addDropdownOption(data: InsertDropdownOption): Promise<DropdownOption> {
    // 중복 체크
    const existing = await db
      .select()
      .from(dropdownOptions)
      .where(and(
        eq(dropdownOptions.category, data.category),
        eq(dropdownOptions.value, data.value)
      ))
      .limit(1);
    
    if (existing.length > 0) return existing[0];

    const result = await db.insert(dropdownOptions).values(data).returning();
    return result[0];
  }

  async deleteDropdownOption(id: string): Promise<boolean> {
    // 기본 옵션인지 확인
    const option = await db
      .select()
      .from(dropdownOptions)
      .where(eq(dropdownOptions.id, id))
      .limit(1);
    
    if (!option[0] || option[0].isDefault === 1) return false;

    const result = await db.delete(dropdownOptions).where(eq(dropdownOptions.id, id));
    return (result.rowCount ?? 0) > 0;
  }

  // 통계 및 대시보드
  async getWorkLogStats(): Promise<{
    todayDelivery: number;
    overdueOrders: number;
    pendingPayment: number;
    missingFiles: number;
    recentOrders: WorkLog[];
  }> {
    const today = new Date();
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);

    // 모든 워크로그 가져오기
    const allLogs = await db.select().from(workLogs);

    // 오늘 출고 예정
    const todayDelivery = allLogs.filter(log => {
      if (!log.deliveryRequest) return false;
      const deliveryDate = new Date(log.deliveryRequest);
      return deliveryDate >= todayStart && deliveryDate < todayEnd;
    }).length;

    // 지연된 주문들
    const overdueOrders = allLogs.filter(log => {
      if (!log.deliveryRequest || log.deliveryDate) return false;
      return new Date(log.deliveryRequest) < todayStart;
    }).length;

    // 결제 대기중
    const pendingPayment = allLogs.filter(log => 
      log.paymentStatus === "미입금" || log.paymentStatus === "입금확인필요"
    ).length;

    // 파일 미수신
    const missingFiles = allLogs.filter(log => 
      !log.fileUploaded || log.fileUploaded.trim() === ""
    ).length;

    // 최근 주문 10건
    const recentOrders = await db
      .select()
      .from(workLogs)
      .orderBy(desc(workLogs.createdAt))
      .limit(10);

    return {
      todayDelivery,
      overdueOrders,
      pendingPayment,
      missingFiles,
      recentOrders
    };
  }
  
  // 댓글 관련 메소드들
  async getComments(workLogId: string, fieldKey?: string): Promise<SelectComment[]> {
    if (fieldKey) {
      return await db.select()
        .from(comments)
        .where(and(
          eq(comments.workLogId, workLogId),
          eq(comments.fieldKey, fieldKey)
        ))
        .orderBy(desc(comments.createdAt));
    }
    
    return await db.select()
      .from(comments)
      .where(eq(comments.workLogId, workLogId))
      .orderBy(desc(comments.createdAt));
  }

  async createComment(data: InsertComment): Promise<SelectComment> {
    const result = await db.insert(comments).values(data).returning();
    return result[0];
  }

  async deleteComment(id: string): Promise<boolean> {
    const result = await db.delete(comments).where(eq(comments.id, id));
    return (result.rowCount ?? 0) > 0;
  }
}

export const storage = new DatabaseStorage();