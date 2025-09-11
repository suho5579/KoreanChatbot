import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertOrderSchema } from "@shared/schema";
import { z } from "zod";

export async function registerRoutes(app: Express): Promise<Server> {
  
  // Get all vendors
  app.get("/api/vendors", async (req, res) => {
    try {
      const vendors = await storage.getVendors();
      res.json(vendors);
    } catch (error) {
      res.status(500).json({ message: "업체 정보를 불러올 수 없습니다" });
    }
  });

  // Get all orders
  app.get("/api/orders", async (req, res) => {
    try {
      const { status, search } = req.query;
      
      let orders;
      if (search && typeof search === 'string') {
        orders = await storage.searchOrders(search);
      } else if (status && typeof status === 'string') {
        orders = await storage.getOrdersByStatus(status);
      } else {
        orders = await storage.getOrders();
      }
      
      res.json(orders);
    } catch (error) {
      res.status(500).json({ message: "주문 목록을 불러올 수 없습니다" });
    }
  });

  // Get order by ID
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

  // Create new order
  app.post("/api/orders", async (req, res) => {
    try {
      const validatedData = insertOrderSchema.parse(req.body);
      const order = await storage.createOrder(validatedData);
      res.status(201).json(order);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          message: "입력 정보 오류", 
          errors: error.errors 
        });
      }
      res.status(500).json({ message: "주문 생성에 실패했습니다" });
    }
  });

  // Update order
  app.patch("/api/orders/:id", async (req, res) => {
    try {
      const order = await storage.updateOrder(req.params.id, req.body);
      if (!order) {
        return res.status(404).json({ message: "주문을 찾을 수 없습니다" });
      }
      res.json(order);
    } catch (error) {
      res.status(500).json({ message: "주문 수정에 실패했습니다" });
    }
  });

  // Delete order
  app.delete("/api/orders/:id", async (req, res) => {
    try {
      const deleted = await storage.deleteOrder(req.params.id);
      if (!deleted) {
        return res.status(404).json({ message: "주문을 찾을 수 없습니다" });
      }
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ message: "주문 삭제에 실패했습니다" });
    }
  });

  // Get order statistics
  app.get("/api/orders/stats/summary", async (req, res) => {
    try {
      const orders = await storage.getOrders();
      
      const stats = {
        pending: orders.filter(o => o.status === 'pending').length,
        processing: orders.filter(o => o.status === 'processing').length,
        production: orders.filter(o => o.status === 'production').length,
        completed: orders.filter(o => o.status === 'completed').length,
        urgent: orders.filter(o => o.status === 'urgent').length,
        totalEstimatedCost: orders.reduce((sum, o) => sum + (parseFloat(o.estimatedCost || '0')), 0),
        totalActualCost: orders.reduce((sum, o) => sum + (parseFloat(o.actualCost || '0')), 0),
        savings: 0
      };
      
      stats.savings = stats.totalEstimatedCost - stats.totalActualCost;
      
      res.json(stats);
    } catch (error) {
      res.status(500).json({ message: "통계 정보를 불러올 수 없습니다" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
