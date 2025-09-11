import type { Express } from "express";
import { createServer, type Server } from "http";
import { z } from "zod";
import { fromZodError } from "zod-validation-error";
import { storage } from "./storage";
import { insertWorkLogSchema, insertDropdownOptionSchema, type InsertWorkLog } from "@shared/schema";
import multer from "multer";
import * as XLSX from "xlsx";
import Papa from "papaparse";
import fs from "fs";
import path from "path";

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
      const workLog = await storage.updateWorkLog(req.params.id, req.body);
      if (!workLog) {
        return res.status(404).json({ message: "작업일지를 찾을 수 없습니다" });
      }
      res.json(workLog);
    } catch (error) {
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

  // 업로드된 파일 처리 및 작업일지 생성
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

  return createServer(app);
}