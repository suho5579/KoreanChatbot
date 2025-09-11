import type { Express } from "express";
import { createServer, type Server } from "http";
import { z } from "zod";
import { fromZodError } from "zod-validation-error";
import { storage } from "./storage";
import { insertWorkLogSchema, insertDropdownOptionSchema } from "@shared/schema";
import multer from "multer";
import * as XLSX from "xlsx";
import Papa from "papaparse";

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
      fileSize: 10 * 1024 * 1024, // 10MB 제한
      files: 10 // 한 번에 10개 파일까지
    },
    fileFilter: (req, file, cb) => {
      // .md 파일과 이미지 파일만 허용
      const allowedTypes = ['.md', '.jpg', '.jpeg', '.png', '.gif'];
      const ext = file.originalname.toLowerCase().split('.').pop();
      if (allowedTypes.includes('.' + ext)) {
        cb(null, true);
      } else {
        cb(new Error('지원하지 않는 파일 형식입니다'));
      }
    }
  });

  // 벌크 파일 업로드 엔드포인트 (10개씩)
  app.post('/api/upload/bulk', upload.array('files', 10), async (req, res) => {
    try {
      const files = req.files as Express.Multer.File[];
      
      if (!files || files.length === 0) {
        return res.status(400).json({ message: '업로드할 파일이 없습니다' });
      }

      const results = [];
      
      for (const file of files) {
        try {
          // 파일 정보 저장
          const fileInfo = {
            id: `file_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            originalName: file.originalname,
            filename: file.filename,
            path: file.path,
            size: file.size,
            mimetype: file.mimetype,
            uploadedAt: new Date().toISOString()
          };
          
          results.push({
            success: true,
            file: fileInfo
          });
        } catch (error) {
          results.push({
            success: false,
            filename: file.originalname,
            error: error instanceof Error ? error.message : '알 수 없는 오류'
          });
        }
      }

      res.json({
        message: `${files.length}개 파일 업로드 완료`,
        results,
        successCount: results.filter(r => r.success).length,
        failCount: results.filter(r => !r.success).length
      });
    } catch (error) {
      res.status(500).json({ 
        message: '파일 업로드 중 오류가 발생했습니다',
        error: error instanceof Error ? error.message : '알 수 없는 오류'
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