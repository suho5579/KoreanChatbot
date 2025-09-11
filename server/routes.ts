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

  // ============= 기존 주문 관리 API (호환성 유지) =============

  // Get all vendors
  app.get("/api/vendors", async (req, res) => {
    try {
      const vendors = await storage.getVendors();
      res.json(vendors);
    } catch (error) {
      res.status(500).json({ message: "업체 정보를 불러올 수 없습니다" });
    }
  });

  // Get all orders (기존 호환성)
  app.get("/api/orders", async (req, res) => {
    try {
      const { status, search } = req.query;
      
      let orders;
      if (status && typeof status === "string") {
        orders = await storage.getOrdersByStatus(status);
      } else if (search && typeof search === "string") {
        orders = await storage.searchOrders(search);
      } else {
        orders = await storage.getOrders();
      }
      
      res.json(orders);
    } catch (error) {
      res.status(500).json({ message: "주문 목록을 불러올 수 없습니다" });
    }
  });

  // Get order by ID (기존 호환성)
  app.get("/api/orders/:id", async (req, res) => {
    try {
      const order = await storage.getOrder(req.params.id);
      if (!order) {
        return res.status(404).json({ message: "주문을 찾을 수 없습니다" });
      }
      res.json(order);
    } catch (error) {
      res.status(500).json({ message: "주문 정보를 불러올 수 없습니다" });
    }
  });

  // Order statistics (기존 호환성)
  app.get("/api/orders/stats/summary", async (req, res) => {
    try {
      const orders = await storage.getOrders();
      
      const stats = {
        pending: orders.filter(o => o.status === "pending").length,
        processing: orders.filter(o => o.status === "processing").length,
        production: orders.filter(o => o.status === "production").length,
        completed: orders.filter(o => o.status === "completed").length,
        urgent: orders.filter(o => o.status === "urgent").length,
      };

      // Calculate totals
      const ordersWithCosts = orders.filter(o => o.estimatedCost && o.actualCost);
      let totalEstimatedCost = 0;
      let totalActualCost = 0;

      ordersWithCosts.forEach(order => {
        totalEstimatedCost += parseFloat(order.estimatedCost || "0");
        totalActualCost += parseFloat(order.actualCost || "0");
      });

      (stats as any).totalEstimatedCost = totalEstimatedCost;
      (stats as any).totalActualCost = totalActualCost;
      (stats as any).savings = totalEstimatedCost - totalActualCost;
      
      res.json(stats);
    } catch (error) {
      res.status(500).json({ message: "통계 정보를 불러올 수 없습니다" });
    }
  });

  return createServer(app);
}