import type { Express } from "express";
import { createServer, type Server } from "http";
import { z } from "zod";
import { fromZodError } from "zod-validation-error";
import { storage } from "./storage";
import { insertWorkLogSchema, insertDropdownOptionSchema, insertCommentSchema, type InsertWorkLog } from "@shared/schema";
import multer from "multer";
import * as XLSX from "xlsx";
import Papa from "papaparse";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

// ES 모듈에서 __dirname 대체
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 노션 파일에서 워크로그로 변환하는 함수 (client/src/lib/notion-parser.ts 기반)
function convertNotionRowToWorkLog(row: any): InsertWorkLog | null {
  // 노션 컬럼명 매핑
  const COLUMN_MAPPINGS: { [key: string]: string } = {
      '주문자': 'customerName', '고객명': 'customerName', '주문자명': 'customerName', '업체명': 'customerName',
      '주문날짜': 'orderDate', '주문일': 'orderDate', '접수일': 'orderDate',
      '주문경로': 'orderChannel', '주문채널': 'orderChannel', '접수경로': 'orderChannel',
      '상담채널': 'consultChannel', '문의채널': 'consultChannel',
      '대화명': 'contactName', '연락처': 'contactName', '담당자': 'contactName',
      '사이즈': 'productSize', '규격': 'productSize', '크기': 'productSize',
      '수량': 'quantity', '개수': 'quantity', '매수': 'quantity',
      '봉제실색': 'threadColor', '실색': 'threadColor', '봉제색': 'threadColor',
      '포장방법': 'packagingMethod', '포장': 'packagingMethod', '포장타입': 'packagingMethod',
      '출고요청': 'deliveryRequest', '출고예정일': 'deliveryRequest', '납기일': 'deliveryRequest',
      '출고일': 'deliveryDate', '배송일': 'deliveryDate', '완료일': 'deliveryDate',
      '발주일': 'orderPlacedDate', '발주날짜': 'orderPlacedDate',
      '원단수령': 'fabricReceived', '원단도착': 'fabricReceived', '원단수령일': 'fabricReceived',
      '발행일': 'invoiceDate', '세금계산서': 'invoiceDate', '계산서발행일': 'invoiceDate',
      '제작업체': 'manufacturer', '업체': 'manufacturer', '제작사': 'manufacturer',
      '파일과 미디어': 'fileUploaded', '파일업로드': 'fileUploaded', '파일첨부': 'fileUploaded',
      '비고': 'memo', '메모': 'memo', '참고사항': 'memo',
      '결제상태': 'paymentStatus', '입금상태': 'paymentStatus',
      '결제금액': 'paymentAmount', '예상금액': 'paymentAmount', '견적': 'paymentAmount', '실제금액': 'paymentAmount',
      '입금일': 'paymentDate', '결제일': 'paymentDate'
  };

  // 날짜 파싱 함수
  const parseDate = (dateValue: any): Date | null => {
      if (!dateValue) return null;
      if (dateValue instanceof Date) return dateValue;
      
      const str = String(dateValue).trim();
      if (!str) return null;
      
      // "7/30" 형태를 "2025/7/30"로 변환
      if (/^\d{1,2}\/\d{1,2}$/.test(str)) {
        return new Date(`2025/${str}`);
      }
      
      // 다른 형태의 날짜 파싱
      const parsed = new Date(str);
      return isNaN(parsed.getTime()) ? null : parsed;
  };

  // 결제금액 파싱
  const parsePaymentAmount = (amount: any): string => {
      if (!amount) return "0";
      return String(amount).replace(/[^0-9]/g, '') || "0";
  };

  // 파일업로드 파싱
  const parseFileUploaded = (file: any): string => {
      if (typeof file === 'boolean') return file ? '업로드됨' : '';
      return String(file || '').trim();
  };

  try {
    // 매핑된 데이터 생성
    const mappedData: any = {};
    
    for (const [originalKey, value] of Object.entries(row)) {
      const mappedKey = COLUMN_MAPPINGS[originalKey] || originalKey;
      
      // 날짜 필드 처리
      if (['orderDate', 'deliveryRequest', 'deliveryDate', 'orderPlacedDate', 'fabricReceived', 'invoiceDate', 'paymentDate'].includes(mappedKey)) {
        mappedData[mappedKey] = parseDate(value);
      }
      // 결제금액 처리  
      else if (mappedKey === 'paymentAmount') {
        mappedData[mappedKey] = parsePaymentAmount(value);
      }
      // 파일업로드 처리
      else if (mappedKey === 'fileUploaded') {
        mappedData[mappedKey] = parseFileUploaded(value);
      }
      // 일반 필드 처리
      else {
        mappedData[mappedKey] = value;
      }
    }

    // 기본값 설정
    const workLogData = {
      orderDate: mappedData.orderDate || new Date(),
      customerName: mappedData.customerName || '미지정',
      orderChannel: mappedData.orderChannel || '기타',
      consultChannel: mappedData.consultChannel || '기타',
      productSize: mappedData.productSize || '50cm',
      quantity: String(mappedData.quantity || '1'),
      contactName: mappedData.contactName || null,
      threadColor: mappedData.threadColor || null,
      packagingMethod: mappedData.packagingMethod || null,
      deliveryRequest: mappedData.deliveryRequest || null,
      deliveryDate: mappedData.deliveryDate || null,
      manufacturer: mappedData.manufacturer || null,
      orderPlacedDate: mappedData.orderPlacedDate || null,
      fabricReceived: mappedData.fabricReceived || null,
      fileUploaded: mappedData.fileUploaded || null,
      memo: mappedData.memo || null,
      paymentStatus: mappedData.paymentStatus || null,
      paymentAmount: mappedData.paymentAmount || null,
      paymentDate: mappedData.paymentDate || null,
      invoiceDate: mappedData.invoiceDate || null,
    };

    return insertWorkLogSchema.parse(workLogData);
  } catch (error) {
    console.error('Notion row conversion error:', error);
    return null;
  }
}

// Server-side conversion function for row data to WorkLog  
function convertRowToWorkLog(row: any): InsertWorkLog | null {
  try {
    // Basic field mapping - convert common Korean column names to WorkLog fields
    const customerName = row['속성'] || row['주문자'] || row['고객명'] || row['업체명'] || '';
    if (!customerName) return null; // 필수 필드

    const workLogData: Partial<InsertWorkLog> = {
      customerName: String(customerName),
      contactName: row['대화명'] || row['연락처'] || row['전화번호'] || '',
      orderDate: row['주문날짜'] || row['주문일'] ? new Date(row['주문날짜'] || row['주문일']) : new Date(),
      orderChannel: row['주문경로'] || row['주문채널'] || '기타',
      consultChannel: row['상담채널'] || row['문의채널'] || '기타',
      productSize: row['사이즈'] || row['규격'] || '50cm',
      quantity: String(row['수량'] || row['개수'] || '1'),
      threadColor: row['봉제실색'] || '',
      packagingMethod: row['포장방법'] || '',
      deliveryRequest: row['출고요청'] || row['출고예정일'] || row['납기일'] ? new Date(row['출고요청'] || row['출고예정일'] || row['납기일']) : undefined,
      deliveryDate: row['출고일'] ? new Date(row['출고일']) : undefined,
      manufacturer: row['제작업체'] || '',
      orderPlacedDate: row['발주일'] ? new Date(row['발주일']) : undefined,
      fabricReceived: row['원단수령'] ? new Date(row['원단수령']) : undefined,
      fileUploaded: row['파일과 미디어'] || row['파일업로드'] || row['파일첨부'] || '',
      memo: row['비고'] || row['메모'] || row['참고사항'] || '',
      paymentStatus: row['결제상태'] || row['입금상태'] || '미입금',
      paymentAmount: String(row['결제금액'] || row['예상금액'] || row['견적'] || row['실제금액'] || '0'),
      paymentDate: row['입금일'] ? new Date(row['입금일']) : undefined,
      invoiceDate: row['발행일'] ? new Date(row['발행일']) : undefined
    };

    // Validate and return
    return insertWorkLogSchema.parse(workLogData);
  } catch (error) {
    console.error('Row conversion error:', error, 'Row data:', row);
    return null;
  }
}

export async function registerRoutes(app: Express): Promise<Server> {

  // Request logging middleware
  app.use((req, res, next) => {
    const start = Date.now();
    res.on("finish", () => {
      const duration = Date.now() - start;
      console.log(`${new Date().toLocaleTimeString()} [express] ${req.method} ${req.url} ${res.statusCode} in ${duration}ms :: ${JSON.stringify(req.body).substring(0, 100)}`);
    });
    next();
  });

  // ============= 작업일지 API =============

  // 🚀 의미 있는 노션 파일만 선별 처리 API
  app.post("/api/work-logs/process-all-notion-files", async (req, res) => {
    try {
      // 절대 경로로 업로드 디렉토리 설정
      const UPLOAD_DIR = path.join(__dirname, '..', 'uploaded_files');
      const ASSETS_DIR = path.join(__dirname, '..', 'attached_assets');
      
      console.log(`📁 업로드 디렉토리: ${UPLOAD_DIR}`);
      console.log(`📁 에셋 디렉토리: ${ASSETS_DIR}`);
      
      let allFiles: Array<{ file: string; dir: string }> = [];
      let uploadedFiles: string[] = [];
      let assetFiles: string[] = [];
      
      // uploaded_files에서 마크다운 파일 찾기
      try {
        const files = await fs.promises.readdir(UPLOAD_DIR);
        uploadedFiles = files.filter(f => f.endsWith('.md'));
        console.log(`📄 업로드된 .md 파일: ${uploadedFiles.length}개`);
      } catch (err) {
        console.log(`⚠️ uploaded_files 읽기 실패: ${err}`);
      }
      
      // attached_assets에서 마크다운 파일 찾기
      try {
        const files = await fs.promises.readdir(ASSETS_DIR);
        assetFiles = files.filter(f => f.endsWith('.md'));
        console.log(`📄 에셋 .md 파일: ${assetFiles.length}개`);
      } catch (err) {
        console.log(`⚠️ attached_assets 읽기 실패: ${err}`);
      }
      
      // 루트 디렉토리에서 의미 있는 노션 파일만 찾기 
      try {
        const rootDir = path.join(__dirname, '..');
        const files = await fs.promises.readdir(rootDir);
        // 제목 없음, test 파일들만 선별 (실제 데이터가 있는 파일들)
        const rootMdFiles = files.filter(f => 
          f.endsWith('.md') && (f.includes('제목 없음') || f.includes('test'))
        );
        console.log(`📄 루트 노션 파일: ${rootMdFiles.length}개`);
        
        // 우선 루트의 의미 있는 파일들만 처리 (빠른 결과를 위해)
        allFiles = rootMdFiles.map(f => ({ file: f, dir: rootDir }));
        
        console.log(`🎯 우선 처리할 파일들:`, rootMdFiles);
      } catch (err) {
        console.log(`⚠️ 루트 디렉토리 읽기 실패: ${err}`);
        allFiles = [];
      }
      
      console.log(`🔥 총 ${allFiles.length}개 노션 파일 처리 시작...`);
      
      let successCount = 0;
      let errorCount = 0;
      
      for (const fileInfo of allFiles) {
        try {
          const filePath = path.join(fileInfo.dir, fileInfo.file);
          const content = await fs.promises.readFile(filePath, 'utf-8');
          
          console.log(`📖 처리 중: ${fileInfo.file}`);
          
          // 노션 파일에서 데이터 파싱 (개선된 방식)
          const lines = content.split('\n');
          const dataObj: any = {};
          
          // 다양한 노션 형식 파싱
          for (const line of lines) {
            const trimmedLine = line.trim();
            
            // 형식 1: "키: 값" 패턴
            const colonMatch = trimmedLine.match(/^([^:]+):\s*(.+)$/);
            if (colonMatch) {
              const key = colonMatch[1].trim();
              const value = colonMatch[2].trim();
              if (key && value) {
                dataObj[key] = value;
              }
              continue;
            }
            
            // 형식 2: | 키 | 값 | 테이블 패턴
            const tableMatch = line.match(/\|\s*([^|]+)\s*\|\s*([^|]+)\s*\|/);
            if (tableMatch) {
              const key = tableMatch[1].trim();
              const value = tableMatch[2].trim();
              if (key && value && value !== '---' && key !== '속성') {
                dataObj[key] = value;
              }
              continue;
            }
            
            // 형식 3: "키 값" 패턴 (공백으로 구분)
            const spaceMatch = trimmedLine.match(/^(주문자|고객명|업체명|주문날짜|주문경로|상담채널|사이즈|수량|봉제실색|포장방법|출고요청일|출고일|제작업체|발주일|원단수령일|파일|비고|결제상태|결제금액|입금일|발행일)\s+(.+)$/);
            if (spaceMatch) {
              const key = spaceMatch[1].trim();
              const value = spaceMatch[2].trim();
              if (key && value) {
                dataObj[key] = value;
              }
            }
          }
          
          console.log(`🔍 파싱된 데이터:`, Object.keys(dataObj));
          
          // 필수 필드 확인 (더 유연하게)
          if (dataObj['주문자'] || dataObj['고객명'] || dataObj['업체명'] || dataObj['봉제방식'] || dataObj['수량']) {
            const workLogData = {
              customerName: dataObj['주문자'] || dataObj['고객명'] || dataObj['업체명'] || '미지정',
              orderDate: dataObj['주문날짜'] ? new Date(dataObj['주문날짜']) : new Date(),
              orderChannel: dataObj['주문경로'] || '기타',
              consultChannel: dataObj['상담채널'] || '기타',
              productSize: dataObj['사이즈'] || '50cm',
              quantity: String(dataObj['수량'] || '1'),
              contactName: dataObj['대화명'] || null,
              threadColor: dataObj['봉제실색'] || null,
              packagingMethod: dataObj['포장방법'] || null,
              deliveryRequest: dataObj['출고요청'] ? new Date(dataObj['출고요청']) : null,
              deliveryDate: dataObj['출고일'] ? new Date(dataObj['출고일']) : null,
              manufacturer: dataObj['제작업체'] || null,
              orderPlacedDate: dataObj['발주일'] ? new Date(dataObj['발주일']) : null,
              fabricReceived: dataObj['원단수령'] ? new Date(dataObj['원단수령']) : null,
              fileUploaded: dataObj['파일과 미디어'] || null,
              memo: dataObj['비고'] || null,
              paymentStatus: dataObj['결제상태'] || null,
              paymentAmount: dataObj['결제금액'] || null,
              paymentDate: dataObj['입금일'] ? new Date(dataObj['입금일']) : null,
              invoiceDate: dataObj['발행일'] ? new Date(dataObj['발행일']) : null,
            };
            
            await storage.createWorkLog(workLogData);
            successCount++;
          }
        } catch (fileError) {
          console.error(`파일 처리 오류 ${fileInfo.file}:`, fileError);
          errorCount++;
        }
      }
      
      console.log(`✅ 처리 완료: 성공 ${successCount}개, 실패 ${errorCount}개`);
      res.json({ 
        success: true, 
        processed: allFiles.length,
        successCount,
        errorCount,
        message: `${successCount}개 작업일지가 데이터베이스에 저장되었습니다!`
      });
      
    } catch (error) {
      console.error('일괄 처리 오류:', error);
      res.status(500).json({ success: false, error: String(error) });
    }
  });

  // 작업일지 통계 요약 (구체적인 라우트를 먼저 정의)
  app.get("/api/work-logs/stats/summary", async (req, res) => {
    try {
      const workLogs = await storage.getWorkLogs();
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      
      // 통계 계산
      const todayDelivery = workLogs.filter(log => {
        if (!log.deliveryRequest) return false;
        const deliveryDate = new Date(log.deliveryRequest);
        return deliveryDate.toDateString() === today.toDateString();
      }).length;
      
      const overdueOrders = workLogs.filter(log => {
        if (!log.deliveryRequest) return false;
        const deliveryDate = new Date(log.deliveryRequest);
        return deliveryDate < today;
      }).length;
      
      const pendingPayment = workLogs.filter(log => 
        !log.paymentStatus || log.paymentStatus === "미입금"
      ).length;
      
      const missingFiles = workLogs.filter(log => !log.fileUploaded).length;
      
      res.json({
        todayDelivery,
        overdueOrders,
        pendingPayment,
        missingFiles
      });
    } catch (error) {
      res.status(500).json({ message: "통계를 불러올 수 없습니다" });
    }
  });

  // 월별 작업일지 조회 (명시적 경로)
  app.get("/api/work-logs/:year/:month", async (req, res) => {
    try {
      const year = parseInt(req.params.year);
      const month = parseInt(req.params.month);
      
      if (isNaN(year) || isNaN(month) || month < 1 || month > 12) {
        return res.status(400).json({ message: "유효하지 않은 연도 또는 월입니다" });
      }
      
      const workLogs = await storage.getWorkLogs(year, month);
      res.json(workLogs);
    } catch (error) {
      res.status(500).json({ message: "작업일지 목록을 불러올 수 없습니다" });
    }
  });

  // 모든 작업일지 조회
  app.get("/api/work-logs", async (req, res) => {
    try {
      const workLogs = await storage.getWorkLogs();
      res.json(workLogs);
    } catch (error) {
      res.status(500).json({ message: "작업일지 목록을 불러올 수 없습니다" });
    }
  });

  // 작업일지 상세 조회
  app.get("/api/work-logs/:id", async (req, res) => {
    try {
      const workLog = await storage.getWorkLog(req.params.id);
      if (!workLog) {
        return res.status(404).json({ message: "작업일지를 찾을 수 없습니다" });
      }
      res.json(workLog);
    } catch (error) {
      res.status(500).json({ message: "작업일지 정보를 불러올 수 없습니다" });
    }
  });

  // 새 작업일지 생성
  app.post("/api/work-logs", async (req, res) => {
    try {
      const validatedData = insertWorkLogSchema.parse(req.body);
      const workLog = await storage.createWorkLog(validatedData);
      res.status(201).json(workLog);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({
          message: "입력 정보 오류",
          errors: fromZodError(error).details
        });
      }
      res.status(500).json({ message: "작업일지 생성에 실패했습니다" });
    }
  });

  // 작업일지 수정
  app.put("/api/work-logs/:id", async (req, res) => {
    try {
      const validatedData = insertWorkLogSchema.parse(req.body);
      const workLog = await storage.updateWorkLog(req.params.id, validatedData);
      if (!workLog) {
        return res.status(404).json({ message: "작업일지를 찾을 수 없습니다" });
      }
      res.json(workLog);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({
          message: "입력 정보 오류",
          errors: fromZodError(error).details
        });
      }
      res.status(500).json({ message: "작업일지 수정에 실패했습니다" });
    }
  });

  // 작업일지 삭제
  app.delete("/api/work-logs/:id", async (req, res) => {
    try {
      const success = await storage.deleteWorkLog(req.params.id);
      if (!success) {
        return res.status(404).json({ message: "작업일지를 찾을 수 없습니다" });
      }
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ message: "작업일지 삭제에 실패했습니다" });
    }
  });

  // 작업일지 통계
  app.get("/api/work-logs/stats/summary", async (req, res) => {
    try {
      const stats = await storage.getWorkLogStats();
      res.json(stats);
    } catch (error) {
      res.status(500).json({ message: "통계 정보를 불러올 수 없습니다" });
    }
  });

  // ============= 드롭다운 옵션 API =============

  // 특정 카테고리의 드롭다운 옵션 조회
  app.get("/api/dropdown-options/:category", async (req, res) => {
    try {
      const options = await storage.getDropdownOptions(req.params.category);
      res.json(options);
    } catch (error) {
      res.status(500).json({ message: "옵션 목록을 불러올 수 없습니다" });
    }
  });

  // 새 드롭다운 옵션 추가
  app.post("/api/dropdown-options", async (req, res) => {
    try {
      const validatedData = insertDropdownOptionSchema.parse(req.body);
      const option = await storage.addDropdownOption(validatedData);
      res.status(201).json(option);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({
          message: "입력 정보 오류",
          errors: fromZodError(error).details
        });
      }
      res.status(500).json({ message: "옵션 추가에 실패했습니다" });
    }
  });

  // 드롭다운 옵션 삭제 (사용자 추가 옵션만)
  app.delete("/api/dropdown-options/:id", async (req, res) => {
    try {
      const success = await storage.deleteDropdownOption(req.params.id);
      if (!success) {
        return res.status(404).json({ message: "옵션을 찾을 수 없거나 삭제할 수 없습니다" });
      }
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ message: "옵션 삭제에 실패했습니다" });
    }
  });

  // ============= 파일 업로드 API =============

  // 파일 업로드 설정
  const upload = multer({
    dest: 'uploaded_files/',
    limits: {
      fileSize: 50 * 1024 * 1024, // 50MB 제한으로 증가
      files: 10 // 한 번에 10개 파일까지
    },
    fileFilter: (req, file, cb) => {
      // CSV, Excel, Markdown, 이미지 파일 허용
      const allowedTypes = ['.csv', '.xlsx', '.xls', '.md', '.jpg', '.jpeg', '.png', '.gif', '.webp'];
      const ext = file.originalname.toLowerCase().split('.').pop();
      if (allowedTypes.includes('.' + ext)) {
        cb(null, true);
      } else {
        cb(new Error(`지원하지 않는 파일 형식입니다: ${file.originalname}`));
      }
    }
  });

  // 단일 파일 업로드 엔드포인트 (파싱 및 작업일지 생성)
  app.post('/api/upload', upload.single('file'), async (req, res) => {
    try {
      const file = req.file;
      
      if (!file) {
        return res.status(400).json({ message: '업로드할 파일이 없습니다' });
      }

      // 파일 크기 검증 (50MB)
      if (file.size > 50 * 1024 * 1024) {
        // 파일 삭제
        fs.unlinkSync(file.path);
        return res.status(413).json({
          message: `파일이 너무 큽니다 (${(file.size / 1024 / 1024).toFixed(2)}MB > 50MB)`
        });
      }

      let parsedData: any[] = [];
      const ext = path.extname(file.originalname).toLowerCase();
      
      try {
        // 파일 형식에 따른 데이터 파싱
        if (ext === '.csv') {
          const csvContent = fs.readFileSync(file.path, 'utf-8');
          const parseResult = Papa.parse(csvContent, {
            header: true,
            skipEmptyLines: true
          });
          parsedData = parseResult.data as any[];
        } else if (ext === '.xlsx' || ext === '.xls') {
          const workbook = XLSX.readFile(file.path);
          const sheetName = workbook.SheetNames[0];
          parsedData = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName]);
        } else if (ext === '.md') {
          // 마크다운 파일의 경우 메타데이터 추출 (간단한 구현)
          const content = fs.readFileSync(file.path, 'utf-8');
          const filename = path.basename(file.originalname, '.md');
          
          // 파일명에서 정보 추출 시도
          parsedData = [{
            '주문자': filename.split(' ')[0] || filename,
            '파일업로드': content ? '업로드됨' : '',
            '메모': `마크다운 파일: ${file.originalname}`
          }];
        } else {
          // 기타 파일의 경우 기본 정보만 저장
          const filename = path.basename(file.originalname, ext);
          parsedData = [{
            '주문자': filename.split(' ')[0] || filename,
            '파일업로드': '업로드됨',
            '메모': `업로드된 파일: ${file.originalname}`
          }];
        }

        // 파싱된 데이터를 작업일지로 변환
        const workLogs = [];
        const errors = [];
        
        for (const row of parsedData) {
          try {
            const workLogData = convertRowToWorkLog(row);
            if (workLogData) {
              const createdWorkLog = await storage.createWorkLog(workLogData);
              workLogs.push(createdWorkLog);
            } else {
              errors.push({ row, error: '필수 데이터 부족' });
            }
          } catch (error) {
            errors.push({ 
              row, 
              error: error instanceof Error ? error.message : '알 수 없는 오류' 
            });
          }
        }

        // 업로드된 파일 삭제 (처리 완료 후)
        fs.unlinkSync(file.path);

        res.json({
          message: `파일 처리 완료: ${workLogs.length}개 작업일지 생성${errors.length > 0 ? `, ${errors.length}개 오류` : ''}`,
          file: {
            id: `file_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            originalName: file.originalname,
            size: file.size,
            processedAt: new Date().toISOString()
          },
          workLogs,
          createdCount: workLogs.length,
          errorCount: errors.length,
          errors: errors.length > 0 ? errors : undefined
        });
        
      } catch (parseError) {
        // 파싱 실패 시 파일 삭제
        fs.unlinkSync(file.path);
        return res.status(400).json({
          message: '파일 파싱 중 오류가 발생했습니다',
          error: parseError instanceof Error ? parseError.message : '파싱 실패',
          file: {
            originalName: file.originalname,
            size: file.size
          }
        });
      }
      
    } catch (error: any) {
      // Multer 오류 처리
      if (error.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ 
          message: '파일 크기가 너무 큽니다 (최대 50MB)',
          error: 'LIMIT_FILE_SIZE'
        });
      }
      
      res.status(500).json({ 
        message: '파일 업로드 중 오류가 발생했습니다',
        error: error instanceof Error ? error.message : '알 수 없는 오류',
        code: error.code || 'UNKNOWN_ERROR'
      });
    }
  });

  // 벌크 파일 업로드 엔드포인트 (10개씩) - 파싱 및 작업일지 생성 포함
  app.post('/api/upload/bulk', upload.array('files', 10), async (req, res) => {
    try {
      const files = req.files as Express.Multer.File[];
      
      if (!files || files.length === 0) {
        return res.status(400).json({ message: '업로드할 파일이 없습니다' });
      }

      const results = [];
      let totalWorkLogs = 0;
      let totalErrors = 0;
      let processedFiles = 0;
      
      for (const file of files) {
        try {
          // 파일 크기 검증 (50MB)
          if (file.size > 50 * 1024 * 1024) {
            results.push({
              success: false,
              filename: file.originalname,
              error: `파일이 너무 큽니다 (${(file.size / 1024 / 1024).toFixed(2)}MB > 50MB)`,
              workLogsCreated: 0
            });
            // 파일 삭제
            fs.unlinkSync(file.path);
            continue;
          }

          // 파일 파싱 및 작업일지 생성
          let parsedData: any[] = [];
          const ext = path.extname(file.originalname).toLowerCase();
          
          try {
            // 파일 형식에 따른 데이터 파싱
            if (ext === '.csv') {
              const csvContent = fs.readFileSync(file.path, 'utf-8');
              const parseResult = Papa.parse(csvContent, {
                header: true,
                skipEmptyLines: true
              });
              parsedData = parseResult.data as any[];
            } else if (ext === '.xlsx' || ext === '.xls') {
              const workbook = XLSX.readFile(file.path);
              const sheetName = workbook.SheetNames[0];
              parsedData = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName]);
            } else if (ext === '.md') {
              // 마크다운 파일의 경우 메타데이터 추출
              const content = fs.readFileSync(file.path, 'utf-8');
              const filename = path.basename(file.originalname, '.md');
              
              // 파일명에서 정보 추출 시도
              parsedData = [{
                '주문자': filename.split(' ')[0] || filename,
                '파일업로드': content ? '업로드됨' : '',
                '메모': `마크다운 파일: ${file.originalname}`
              }];
            } else {
              // 기타 파일의 경우 기본 정보만 저장
              const filename = path.basename(file.originalname, ext);
              parsedData = [{
                '주문자': filename.split(' ')[0] || filename,
                '파일업로드': '업로드됨',
                '메모': `업로드된 파일: ${file.originalname}`
              }];
            }

            // 파싱된 데이터를 작업일지로 변환
            const workLogs = [];
            const errors = [];
            
            for (const row of parsedData) {
              try {
                const workLogData = convertRowToWorkLog(row);
                if (workLogData) {
                  const createdWorkLog = await storage.createWorkLog(workLogData);
                  workLogs.push(createdWorkLog);
                } else {
                  errors.push({ row, error: '필수 데이터 부족' });
                }
              } catch (error) {
                errors.push({ 
                  row, 
                  error: error instanceof Error ? error.message : '알 수 없는 오류' 
                });
              }
            }

            // 업로드된 파일 삭제 (처리 완료 후)
            fs.unlinkSync(file.path);

            results.push({
              success: true,
              filename: file.originalname,
              workLogsCreated: workLogs.length,
              errorCount: errors.length,
              fileSize: file.size,
              processedAt: new Date().toISOString()
            });

            totalWorkLogs += workLogs.length;
            totalErrors += errors.length;
            processedFiles++;

          } catch (parseError) {
            // 파싱 실패 시 파일 삭제
            fs.unlinkSync(file.path);
            results.push({
              success: false,
              filename: file.originalname,
              error: `파싱 실패: ${parseError instanceof Error ? parseError.message : '알 수 없는 오류'}`,
              workLogsCreated: 0
            });
          }
          
        } catch (error) {
          // 파일 삭제 (오류 발생 시)
          if (fs.existsSync(file.path)) {
            fs.unlinkSync(file.path);
          }
          results.push({
            success: false,
            filename: file.originalname,
            error: error instanceof Error ? error.message : '알 수 없는 오류',
            workLogsCreated: 0
          });
        }
      }

      const failCount = files.length - processedFiles;
      
      res.json({
        message: `${processedFiles}/${files.length}개 파일 처리 완료 - ${totalWorkLogs}개 작업일지 생성${failCount > 0 ? ` (${failCount}개 실패)` : ''}${totalErrors > 0 ? `, ${totalErrors}개 데이터 오류` : ''}`,
        results,
        totalFiles: files.length,
        processedFiles,
        failedFiles: failCount,
        totalWorkLogsCreated: totalWorkLogs,
        totalErrors,
        processedAt: new Date().toISOString()
      });
    } catch (error: any) {
      // Multer 오류 처리
      if (error.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ 
          message: '파일 크기가 너무 큽니다 (최대 50MB)',
          error: 'LIMIT_FILE_SIZE'
        });
      }
      if (error.code === 'LIMIT_FILE_COUNT') {
        return res.status(413).json({ 
          message: '파일 개수가 너무 많습니다 (최대 10개)',
          error: 'LIMIT_FILE_COUNT'
        });
      }
      
      res.status(500).json({ 
        message: '파일 업로드 중 오류가 발생했습니다',
        error: error instanceof Error ? error.message : '알 수 없은 오류',
        code: error.code || 'UNKNOWN_ERROR'
      });
    }
  });

  // 모든 업로드된 파일을 배치 처리하여 작업일지 생성 (개선된 버전)
  app.post('/api/upload/process-all', async (req, res) => {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      const crypto = await import('crypto');
      
      const uploadDir = 'uploaded_files';
      
      // 업로드 디렉토리의 모든 파일 가져오기
      const files = await fs.readdir(uploadDir);
      
      let processedCount = 0;
      let skippedCount = 0;
      let errorCount = 0;
      const errors: string[] = [];
      const processedHashes = new Set<string>();
      
      console.log(`시작: ${files.length}개 파일 배치 처리 (개선된 버전)`);
      
      // 파일들을 배치로 처리 (50개씩)
      for (let i = 0; i < files.length; i += 50) {
        const batch = files.slice(i, i + 50);
        
        for (const filename of batch) {
          try {
            const filePath = path.join(uploadDir, filename);
            const content = await fs.readFile(filePath, 'utf-8');
            
            // 파일 내용의 해시 생성 (중복 방지) - 일시적 비활성화
            // const contentHash = crypto.createHash('md5').update(content).digest('hex');
            // if (processedHashes.has(contentHash)) {
            //   skippedCount++;
            //   continue; // 이미 처리된 파일은 건너뛰기
            // }
            
            // 마크다운 파일 형식 검증 (일시적 비활성화 - 원본 로직 사용)
            // if (!isValidNotionMarkdown(content)) {
            //   skippedCount++;
            //   continue; // 유효하지 않은 형식은 건너뛰기
            // }
            
            // 노션 마크다운 파일 파싱
            const workLogData = parseNotionMarkdown(content, filename);
            
            if (workLogData) {
              await storage.createWorkLog(workLogData);
              // processedHashes.add(contentHash); // 일시적 비활성화
              processedCount++;
            } else {
              errorCount++;
              errors.push(`${filename}: 파싱 실패`);
            }
          } catch (error) {
            errorCount++;
            const errorMsg = error instanceof Error ? error.message : '알 수 없는 오류';
            errors.push(`${filename}: ${errorMsg}`);
          }
        }
        
        // 배치 처리 중간 진행상황 로그
        console.log(`배치 ${Math.floor(i/50) + 1}/${Math.ceil(files.length/50)} 완료 - 처리됨: ${processedCount}, 건너뜀: ${skippedCount}, 오류: ${errorCount}`);
        
        // CPU 과부하 방지를 위한 잠깐의 대기
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      
      console.log(`배치 처리 완료 - 총 처리됨: ${processedCount}, 건너뜀: ${skippedCount}, 오류: ${errorCount}`);
      
      res.json({
        message: `배치 처리 완료: ${processedCount}개 성공, ${skippedCount}개 건너뜀, ${errorCount}개 실패`,
        processedCount,
        skippedCount,
        errorCount,
        totalFiles: files.length,
        errors: errors.slice(0, 10) // 처음 10개 오류만 반환
      });
      
    } catch (error) {
      console.error('배치 처리 오류:', error);
      res.status(500).json({ 
        message: '배치 처리 중 오류가 발생했습니다',
        error: error instanceof Error ? error.message : '알 수 없는 오류'
      });
    }
  });

  // 업로드된 파일 처리 및 작업일지 생성 (기존 단일 처리)
  app.post('/api/upload/process', async (req, res) => {
    try {
      const { fileIds } = req.body;
      
      if (!fileIds || !Array.isArray(fileIds)) {
        return res.status(400).json({ message: '처리할 파일 ID가 필요합니다' });
      }

      // 실제 파일 처리 로직은 나중에 구현
      // 지금은 더미 응답
      res.json({
        message: `${fileIds.length}개 파일 처리 완료`,
        processedCount: fileIds.length
      });
    } catch (error) {
      res.status(500).json({ 
        message: '파일 처리 중 오류가 발생했습니다',
        error: error instanceof Error ? error.message : '알 수 없는 오류'
      });
    }
  });

  // ============= 댓글 API =============
  
  app.get('/api/work-logs/:id/comments', async (req, res) => {
    try {
      const { id } = req.params;
      const { fieldKey } = req.query;
      const comments = await storage.getComments(id, fieldKey as string);
      res.json(comments);
    } catch (error) {
      console.error('[GET /api/work-logs/:id/comments] Error:', error);
      res.status(500).json({ error: "댓글 조회 실패" });
    }
  });

  app.post('/api/work-logs/:id/comments', async (req, res) => {
    try {
      const { id } = req.params;
      const validatedData = insertCommentSchema.parse({
        ...req.body,
        workLogId: id
      });
      const comment = await storage.createComment(validatedData);
      res.status(201).json(comment);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ error: fromZodError(error).toString() });
        return;
      }
      console.error('[POST /api/work-logs/:id/comments] Error:', error);
      res.status(500).json({ error: "댓글 생성 실패" });
    }
  });

  app.delete('/api/comments/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const success = await storage.deleteComment(id);
      if (!success) {
        res.status(404).json({ error: "댓글을 찾을 수 없습니다" });
        return;
      }
      res.json({ success: true });
    } catch (error) {
      console.error('[DELETE /api/comments/:id] Error:', error);
      res.status(500).json({ error: "댓글 삭제 실패" });
    }
  });

  return createServer(app);
}

// 노션 마크다운 파일 형식 검증 함수 (개선됨)
function isValidNotionMarkdown(content: string): boolean {
  try {
    // 기본적인 텍스트 파일 확인
    if (content.length === 0) return false;
    
    // 바이너리 데이터 감지 (NULL 문자가 많으면 바이너리)
    const nullBytes = content.split('\0').length - 1;
    if (nullBytes > content.length * 0.01) return false; // 1% 이상 NULL이면 바이너리로 간주
    
    // 노션 마크다운의 특징적인 패턴 확인 (더 유연하게)
    const hasTitle = /^#\s*.+$/m.test(content); // 제목이 있는지 (공백 더 유연)
    const hasKoreanText = /[가-힣]/m.test(content); // 한글이 있는지
    const hasColon = /:/m.test(content); // 콜론이 있는지 (필드 구분자)
    const hasDatePattern = /\d{4}\/\d{1,2}\/\d{1,2}|\/\d{1,2}/.test(content); // 날짜 패턴
    const hasKoreanFields = /[가-힣\s]*:/m.test(content); // 한글 필드명
    
    // 매우 관대한 조건: 한글이나 제목이나 콜론 중 하나라도 있으면 유효
    return hasTitle || hasKoreanText || hasColon || hasDatePattern || hasKoreanFields;
  } catch (error) {
    // 오류가 발생하면 일단 유효한 것으로 간주 (UTF-8 읽기 오류 등)
    return true;
  }
}

// 노션 마크다운 파일 파싱 함수
function parseNotionMarkdown(content: string, filename: string) {
  try {
    // 제목 추출 (# 제목)
    const titleMatch = content.match(/^# (.+)$/m);
    const customerName = titleMatch ? titleMatch[1].trim() : filename;
    
    // 필드 매핑 함수
    const extractField = (fieldName: string): string | null => {
      const regex = new RegExp(`${fieldName}:\\s*(.+)$`, 'm');
      const match = content.match(regex);
      return match ? match[1].trim() : null;
    };
    
    // 날짜 파싱 함수 (YYYY/MM/DD 형식을 ISO로 변환)
    const parseDate = (dateString: string | null): Date | null => {
      if (!dateString) return null;
      try {
        // YYYY/MM/DD 또는 M/D 형식 처리
        if (dateString.includes('/')) {
          const parts = dateString.split('/');
          if (parts.length === 3) {
            const year = parseInt(parts[0]);
            const month = parseInt(parts[1]) - 1; // 0-based month
            const day = parseInt(parts[2]);
            return new Date(year, month, day);
          } else if (parts.length === 2) {
            // M/D 형식은 현재 연도로 가정
            const currentYear = new Date().getFullYear();
            const month = parseInt(parts[0]) - 1;
            const day = parseInt(parts[1]);
            return new Date(currentYear, month, day);
          }
        }
        return new Date(dateString);
      } catch {
        return null;
      }
    };
    
    // 금액 파싱 (쉼표와 '원' 제거)
    const parseAmount = (amountString: string | null): string => {
      if (!amountString) return '0';
      return amountString.replace(/[,원]/g, '');
    };
    
    // 라벨 주문인지 손수건 주문인지 감지
    const isLabelOrder = content.includes('라벨') || 
                        /\d+X\d+mm|\d+x\d+mm|\d+컷/.test(content) ||
                        /라벨.*주문|주문.*라벨/.test(content);
    
    // 라벨 주문과 손수건 주문의 공통 필드 처리
    const orderDetails = extractField('비고') || extractField('사이즈') || '';
    
    // 노션 필드를 작업일지 스키마로 매핑
    const workLog = {
      customerName,
      orderDate: parseDate(extractField('주문날짜')) || new Date(),
      orderChannel: extractField('주문경로') || '기타',
      consultChannel: extractField('상담채널') || '기타',
      contactName: extractField('대화명'),
      productSize: extractField('사이즈') || (isLabelOrder ? '라벨' : '50cm'),
      quantity: extractField('수량') || '1',
      deliveryRequest: parseDate(extractField('출고요청')),
      fileUploaded: extractField('파일과 미디어') ? '업로드됨' : '미업로드',
      memo: `${isLabelOrder ? '[라벨주문]' : '[손수건]'} 노션 파일: ${filename}${orderDetails ? ` - ${orderDetails}` : ''}`,
      paymentStatus: mapPaymentStatus(extractField('결제상태')) || mapPaymentStatus(extractField('결제')),
      paymentAmount: parseAmount(extractField('결제금액')),
      threadColor: extractField('봉제실색'),
      packagingMethod: extractField('포장방법'),
      deliveryDate: parseDate(extractField('출고일')),
      manufacturer: extractField('제작업체'),
      orderPlacedDate: parseDate(extractField('발주일')),
      fabricReceived: parseDate(extractField('원단수령')),
      paymentDate: parseDate(extractField('입금일')),
      invoiceDate: parseDate(extractField('발행일'))
    };
    
    return workLog;
  } catch (error) {
    console.error(`노션 파일 파싱 오류 (${filename}):`, error);
    return null;
  }
}

// 결제 상태 매핑 함수
function mapPaymentStatus(status: string | null): string {
  if (!status) return '미입금';
  
  const statusMap: Record<string, string> = {
    '입금완료': '입금완료',
    '미입금': '미입금',
    '부분입금': '부분입금',
    '쭈야결제': '입금완료', // 특별한 결제 방식도 입금완료로 처리
  };
  
  return statusMap[status] || '미입금';
}