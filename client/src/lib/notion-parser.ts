import { insertWorkLogSchema, type InsertWorkLog } from "@shared/schema";
import { z } from "zod";

// 노션 데이터를 WorkLog 형태로 변환하는 매핑 함수들

interface NotionRow {
  [key: string]: string | number | Date | null | undefined;
}

// 노션 컬럼명을 WorkLog 필드로 매핑하는 규칙 (실제 노션 파일 기준으로 완전 업데이트)
const COLUMN_MAPPINGS = {
  // 기본 정보
  '주문자': 'customerName',
  '고객명': 'customerName', 
  '주문자명': 'customerName',
  '업체명': 'customerName',
  
  '주문날짜': 'orderDate',
  '주문일': 'orderDate',
  '접수일': 'orderDate',
  
  '주문경로': 'orderChannel',
  '주문채널': 'orderChannel',
  '접수경로': 'orderChannel',
  
  '상담채널': 'consultChannel', 
  '문의채널': 'consultChannel',
  
  '대화명': 'contactName',
  '연락처': 'contactName',
  '담당자': 'contactName',
  
  // 제품 정보
  '사이즈': 'productSize',
  '규격': 'productSize',
  '크기': 'productSize',
  
  '수량': 'quantity',
  '개수': 'quantity',
  '매수': 'quantity',
  
  '봉제실색': 'threadColor',
  '실색': 'threadColor',
  '봉제색': 'threadColor',
  
  '포장방법': 'packagingMethod',
  '포장': 'packagingMethod',
  '포장타입': 'packagingMethod',
  
  // 일정 관리
  '출고요청': 'deliveryRequest',
  '출고예정일': 'deliveryRequest',
  '납기일': 'deliveryRequest',
  '배송요청일': 'deliveryRequest',
  
  '출고일': 'deliveryDate',
  '배송일': 'deliveryDate',
  '완료일': 'deliveryDate',
  
  '발주일': 'orderPlacedDate',
  '발주날짜': 'orderPlacedDate',
  
  '원단수령': 'fabricReceived',
  '원단도착': 'fabricReceived',
  '원단수령일': 'fabricReceived',
  
  '발행일': 'invoiceDate',
  '세금계산서': 'invoiceDate',
  '계산서발행일': 'invoiceDate',
  
  // 업무 관리
  '제작업체': 'manufacturer',
  '업체': 'manufacturer',
  '제작사': 'manufacturer',
  
  '파일과 미디어': 'fileUploaded',
  '파일업로드': 'fileUploaded',
  '파일첨부': 'fileUploaded',
  '디자인파일': 'fileUploaded',
  '파일': 'fileUploaded',
  
  '메모': 'memo',
  '비고': 'memo',
  '참고사항': 'memo',
  '특이사항': 'memo',
  
  // 결제 정보
  '결제상태': 'paymentStatus',
  '입금상태': 'paymentStatus',
  '결제': 'paymentStatus',
  
  '결제금액': 'paymentAmount',
  '금액': 'paymentAmount',
  '예상금액': 'paymentAmount',
  '견적': 'paymentAmount',
  '예상비용': 'paymentAmount',
  '실제금액': 'paymentAmount',
  '실비용': 'paymentAmount',
  '최종금액': 'paymentAmount',
  
  '입금일': 'paymentDate',
  '결제일': 'paymentDate',
  '입금날짜': 'paymentDate'
};

// 값 변환 함수들 (다양한 노션 날짜 형식 지원)
const parseDate = (value: any): Date | undefined => {
  if (!value) return undefined;
  if (value instanceof Date) return value;
  
  let dateString = String(value).trim();
  
  // 노션에서 사용하는 다양한 날짜 형식 처리
  if (dateString.includes('/')) {
    // "2025/07/30", "7/30" 등
    if (dateString.length <= 5) {
      // "7/30" → "2025/7/30"
      dateString = `2025/${dateString}`;
    }
    dateString = dateString.replace(/\//g, '-'); // 2025-07-30 형식으로 변환
  } else if (dateString.includes('-')) {
    // 이미 올바른 형식
  } else if (/^\d{8}$/.test(dateString)) {
    // "20250730" → "2025-07-30"
    dateString = `${dateString.slice(0,4)}-${dateString.slice(4,6)}-${dateString.slice(6,8)}`;
  }
  
  const parsed = new Date(dateString);
  return isNaN(parsed.getTime()) ? undefined : parsed;
};

const parseBoolean = (value: any): boolean => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const lower = value.toLowerCase().trim();
    return ['true', '예', 'yes', 'y', '1', '완료', '업로드됨'].includes(lower);
  }
  return Boolean(value);
};

const parseFileUploaded = (value: any): string => {
  if (typeof value === 'string') return value;
  if (typeof value === 'boolean') {
    return value ? '업로드됨' : '';
  }
  return String(value || '');
};

const parsePaymentAmount = (value: any): string => {
  if (typeof value === 'number') return value.toString();
  if (typeof value === 'string') {
    // "610,000원", "610000", "610,000" 등 다양한 형식 처리
    const cleaned = value.replace(/[^\d]/g, ''); // 숫자만 추출
    const parsed = parseInt(cleaned);
    return isNaN(parsed) ? '0' : parsed.toString();
  }
  return '0';
};

// 노션 행 데이터를 WorkLog로 변환
export function convertNotionRowToWorkLog(row: NotionRow): InsertWorkLog | null {
  try {
    const workLogData: Partial<InsertWorkLog> = {};
    
    // 컬럼 매핑 적용
    for (const [notionColumn, workLogField] of Object.entries(COLUMN_MAPPINGS)) {
      const value = row[notionColumn];
      if (value === null || value === undefined || value === '') continue;
      
      switch (workLogField) {
        case 'orderDate':
        case 'deliveryRequest':
        case 'deliveryDate':
        case 'orderPlacedDate':
        case 'fabricReceived':
        case 'paymentDate':
        case 'invoiceDate':
          workLogData[workLogField] = parseDate(value);
          break;
          
        case 'fileUploaded':
          workLogData[workLogField] = parseFileUploaded(value);
          break;
          
        case 'paymentAmount':
          workLogData[workLogField] = parsePaymentAmount(value);
          break;
          
        case 'quantity':
          workLogData[workLogField] = String(value); // 수량은 문자열로 저장
          break;
          
        default:
          // Type safe assignment for other string fields
          (workLogData as any)[workLogField] = String(value);
          break;
      }
    }
    
    // 필수 필드 기본값 설정
    if (!workLogData.customerName) return null; // 주문자는 필수
    if (!workLogData.orderDate) workLogData.orderDate = new Date();
    if (!workLogData.quantity) workLogData.quantity = "1";
    if (!workLogData.productSize) workLogData.productSize = "50cm";
    if (!workLogData.orderChannel) workLogData.orderChannel = "기타";
    if (!workLogData.consultChannel) workLogData.consultChannel = "기타";
    if (!workLogData.paymentStatus) workLogData.paymentStatus = "미입금";
    if (!workLogData.fileUploaded) workLogData.fileUploaded = "";
    if (!workLogData.paymentAmount) workLogData.paymentAmount = "0";
    
    // 스키마 검증
    return insertWorkLogSchema.parse(workLogData);
    
  } catch (error) {
    console.error('노션 데이터 변환 실패:', error, row);
    return null;
  }
}

// 여러 노션 행들을 WorkLog 배열로 변환
export function convertNotionDataToWorkLogs(rows: NotionRow[]): InsertWorkLog[] {
  const converted = rows
    .map(convertNotionRowToWorkLog)
    .filter((workLog): workLog is InsertWorkLog => workLog !== null);
    
  console.log(`노션 데이터 변환 완료: ${rows.length}행 중 ${converted.length}개 성공`);
  return converted;
}

// 월별 자동 분류를 위한 도우미 함수
export function groupWorkLogsByMonth(workLogs: InsertWorkLog[]) {
  const grouped = new Map<string, InsertWorkLog[]>();
  
  for (const workLog of workLogs) {
    const date = workLog.orderDate ? new Date(workLog.orderDate) : new Date();
    const key = `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}`;
    
    if (!grouped.has(key)) {
      grouped.set(key, []);
    }
    grouped.get(key)!.push(workLog);
  }
  
  return grouped;
}